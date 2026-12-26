const encoder = new TextEncoder();
const labels = { all: '投稿總數', pending: '未審查', approved: '已通過', rejected: '已駁回' };

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } });
}
function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function unb64url(s) {
  const raw = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - s.length % 4) % 4));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
async function hmac(secret, value) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
}
async function issueToken(env) {
  const payload = b64url(encoder.encode(JSON.stringify({ exp: Date.now() + 8 * 60 * 60 * 1000 })));
  return payload + '.' + b64url(await hmac(env.ADMIN_SESSION_SECRET, payload));
}
async function validToken(req, env) {
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
  const [payload, sig, extra] = token.split('.');
  if (!payload || !sig || extra || !env.ADMIN_SESSION_SECRET) return false;
  try {
    const key = await crypto.subtle.importKey('raw', encoder.encode(env.ADMIN_SESSION_SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
    if (!await crypto.subtle.verify('HMAC', key, unb64url(sig), encoder.encode(payload))) return false;
    return JSON.parse(new TextDecoder().decode(unb64url(payload))).exp > Date.now();
  } catch { return false; }
}
async function readJson(req, max = 3_000_000) {
  const len = Number(req.headers.get('Content-Length') || 0);
  if (len > max) throw new Error('資料太大');
  const text = await req.text();
  if (new TextEncoder().encode(text).length > max) throw new Error('資料太大');
  return JSON.parse(text);
}
function decodeImage(data) {
  if (!data) return { bytes: null, mime: null };
  const m = String(data).match(/^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!m) throw new Error('圖片格式不支援');
  const raw = atob(m[2]);
  if (raw.length > 2_000_000) throw new Error('照片請控制在 2 MB 以內');
  const bytes = Uint8Array.from(raw, c => c.charCodeAt(0));
  const good = m[1] === 'image/png' ? bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71
    : m[1] === 'image/jpeg' ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
      : String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';
  if (!good) throw new Error('圖片內容不正確');
  return { bytes, mime: m[1] };
}
function clientIp(req) { return req.headers.get('CF-Connecting-IP') || 'unknown'; }

async function login(req, env) {
  if (!env.ADMIN_USER || !env.ADMIN_PASSWORD || !env.ADMIN_SESSION_SECRET) return json({ error: '管理員登入尚未設定' }, 503);
  const d = await readJson(req, 8192), ip = clientIp(req), now = Date.now();
  const row = await env.DB.prepare('SELECT attempts, locked_until, window_start FROM auth_attempts WHERE ip=?').bind(ip).first();
  if (row?.locked_until > now) return json({ error: '登入次數過多，請稍後再試' }, 429);
  if (String(d.username || '') === env.ADMIN_USER && String(d.password || '') === env.ADMIN_PASSWORD) {
    await env.DB.prepare('DELETE FROM auth_attempts WHERE ip=?').bind(ip).run();
    return json({ ok: true, token: await issueToken(env) });
  }
  const windowStart = row && now - row.window_start < 15 * 60 * 1000 ? row.window_start : now;
  const attempts = row && windowStart === row.window_start ? row.attempts + 1 : 1;
  const locked = attempts >= 8 ? now + 15 * 60 * 1000 : 0;
  await env.DB.prepare('INSERT INTO auth_attempts(ip,attempts,locked_until,window_start) VALUES(?,?,?,?) ON CONFLICT(ip) DO UPDATE SET attempts=excluded.attempts,locked_until=excluded.locked_until,window_start=excluded.window_start').bind(ip, attempts, locked, windowStart).run();
  return json({ error: locked ? '登入錯誤太多次，請 15 分鐘後再試' : '帳號或密碼不正確' }, 401);
}
async function ensureIgTable(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS ig_posts (submission_id INTEGER PRIMARY KEY, key TEXT NOT NULL, image BLOB, state TEXT NOT NULL, error TEXT NOT NULL DEFAULT '', media_id TEXT, updated INTEGER NOT NULL)").run();
}
async function graph(env, path, params, method = 'POST') {
  const token = env.IG_ACCESS_TOKEN.trim();
  const host = token.startsWith('IG') ? 'https://graph.instagram.com/' : 'https://graph.facebook.com/';
  const q = new URLSearchParams({ ...params, access_token: token });
  const r = await fetch(host + path + (method === 'GET' ? '?' + q : ''), method === 'GET' ? {} : { method, body: q });
  const j = await r.json();
  if (!r.ok || j.error) throw Object.assign(new Error('IG：' + (j.error?.error_user_msg || j.error?.message || r.status)), { fromIg: true });
  return j;
}
async function publish(req, env, url, id) {
  if (!env.IG_ACCESS_TOKEN || !env.IG_USER_ID) return json({ error: '尚未設定 IG_ACCESS_TOKEN / IG_USER_ID' }, 503);
  const sub = await env.DB.prepare('SELECT status FROM submissions WHERE id=?').bind(id).first();
  if (sub?.status !== 'approved') return json({ error: '請先通過這則投稿' }, 400);
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes[0] !== 255 || bytes[1] !== 216 || bytes.length > 1_800_000) return json({ error: '圖片格式或大小不正確' }, 400);
  const key = crypto.randomUUID(), now = Date.now(), force = url.searchParams.get('force') === '1' ? 1 : 0;
  // 同一則投稿只允許一個發佈流程，避免重複貼文
  const claim = await env.DB.prepare("INSERT INTO ig_posts(submission_id,key,image,state,updated) VALUES(?,?,?,'publishing',?) ON CONFLICT(submission_id) DO UPDATE SET key=excluded.key,image=excluded.image,state='publishing',error='',updated=excluded.updated WHERE ig_posts.state='failed' OR (?=1 AND ig_posts.state!='published' AND ig_posts.updated<?)")
    .bind(id, key, bytes, now, force, now - 120000).run();
  if (!claim.meta.changes) return json({ error: '這則已發過或正在發佈中，請先到 IG 確認' }, 409);
  const set = (state, error = '', media = null) => env.DB.prepare('UPDATE ig_posts SET state=?,error=?,media_id=?,updated=? WHERE submission_id=?').bind(state, error, media, Date.now(), id).run();
  let sending = false;
  try {
    const box = await graph(env, env.IG_USER_ID.trim() + '/media', { image_url: url.origin + '/ig/' + key + '.jpg', caption: '匿名投稿 #' + id });
    let code = '';
    for (let i = 0; i < 15 && code !== 'FINISHED'; i++) {
      await new Promise(r => setTimeout(r, 2000));
      code = (await graph(env, box.id, { fields: 'status_code' }, 'GET')).status_code;
      if (code === 'ERROR' || code === 'EXPIRED') throw new Error('IG 無法處理圖片');
    }
    if (code !== 'FINISHED') throw new Error('IG 處理太久，請稍後再試');
    sending = true;
    const post = await graph(env, env.IG_USER_ID.trim() + '/media_publish', { creation_id: box.id });
    await set('published', '', post.id);
    await env.DB.prepare('UPDATE ig_posts SET image=NULL WHERE submission_id=?').bind(id).run();
    return json({ ok: true });
  } catch (e) {
    // 已送出發佈卻沒收到明確回覆時，不可直接重試
    await set(sending && !e.fromIg ? 'unknown' : 'failed', e.message);
    return json({ error: e.message }, 502);
  }
}
async function dashboard(req, env, url) {
  await ensureIgTable(env);
  const status = url.searchParams.get('status') || 'pending';
  const countsRow = await env.DB.prepare("SELECT COUNT(*) AS all_count, SUM(status='pending') AS pending, SUM(status='approved') AS approved, SUM(status='rejected') AS rejected FROM submissions").first();
  const counts = { all: countsRow.all_count || 0, pending: countsRow.pending || 0, approved: countsRow.approved || 0, rejected: countsRow.rejected || 0 };
  const query = status === 'all' ? env.DB.prepare('SELECT id,body,created,status,note,image IS NOT NULL AS hasImage FROM submissions ORDER BY created DESC LIMIT 500')
    : env.DB.prepare('SELECT id,body,created,status,note,image IS NOT NULL AS hasImage FROM submissions WHERE status=? ORDER BY created DESC LIMIT 500').bind(status);
  const { results = [] } = await query.all();
  const posts = (await env.DB.prepare('SELECT submission_id,state,error FROM ig_posts').all()).results || [];
  const igMap = new Map(posts.map(p => [p.submission_id, p]));
  return json({ counts, rows: results.map(r => ({ ...r, igState: igMap.get(r.id)?.state || '', igError: igMap.get(r.id)?.error || '', statusLabel: labels[r.status] || r.status, createdLabel: new Date(r.created).toLocaleString('zh-TW') })) });
}

export async function onRequest(context) {
  const { request: req, env, next } = context;
  const url = new URL(req.url), path = url.pathname;
  if (req.method === 'OPTIONS' && (path.startsWith('/api/') || path.startsWith('/admin/api/'))) return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': url.origin, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '600' } });
  try {
    const pic = path.match(/^\/ig\/([0-9a-f-]{36})\.jpg$/);
    if (pic && (req.method === 'GET' || req.method === 'HEAD')) {
      const row = await env.DB.prepare('SELECT image FROM ig_posts WHERE key=?').bind(pic[1]).first();
      return row?.image ? new Response(new Uint8Array(row.image), { headers: { 'Content-Type': 'image/jpeg' } }) : new Response('Not found', { status: 404 });
    }
    if (path === '/api/submissions' && req.method === 'POST') {
      const d = await readJson(req), body = String(d.body || '').trim();
      if (!body || body.length > 4000) return json({ error: '請填寫心得內容（最多 4000 字）' }, 400);
      const image = decodeImage(d.image);
      await env.DB.prepare('INSERT INTO submissions(body,created,image,mime) VALUES(?,?,?,?)').bind(body, Date.now(), image.bytes, image.mime).run();
      return json({ ok: true }, 201);
    }
    if (path === '/admin/api/login' && req.method === 'POST') return login(req, env);
    if (path.startsWith('/admin/api/')) {
      if (!await validToken(req, env)) return json({ error: '登入已失效，請重新登入' }, 401);
      if (path === '/admin/api/dashboard' && req.method === 'GET') return dashboard(req, env, url);
      let m = path.match(/^\/admin\/api\/image\/(\d+)$/);
      if (m && req.method === 'GET') {
        const row = await env.DB.prepare('SELECT image,mime FROM submissions WHERE id=?').bind(Number(m[1])).first();
        return row?.image ? new Response(new Uint8Array(row.image), { headers: { 'Content-Type': row.mime, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } }) : json({ error: '找不到圖片' }, 404);
      }
      m = path.match(/^\/admin\/api\/publish\/(\d+)$/);
      if (m && req.method === 'POST') { await ensureIgTable(env); return await publish(req, env, url, Number(m[1])); }
      m = path.match(/^\/admin\/api\/review\/(\d+)$/);
      if (m && req.method === 'POST') {
        const d = await readJson(req, 20_000), status = String(d.status || ''), note = String(d.note || '').slice(0, 500);
        if (!['pending', 'approved', 'rejected'].includes(status)) return json({ error: '審核狀態不正確' }, 400);
        const result = await env.DB.prepare('UPDATE submissions SET status=?,note=? WHERE id=?').bind(status, note, Number(m[1])).run();
        return result.meta.changes ? json({ ok: true }) : json({ error: '找不到投稿' }, 404);
      }
      return json({ error: '找不到 API' }, 404);
    }
  } catch (e) { return json({ error: e.message || '伺服器處理失敗' }, 400); }
  return next();
}
