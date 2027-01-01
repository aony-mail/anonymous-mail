const API='/admin/api';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let token=sessionStorage.getItem('mail_admin_token')||'';
async function call(path,body){const r=await fetch(API+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});const j=await r.json().catch(()=>({error:'伺服器回應格式錯誤'}));if(!r.ok)throw Error(j.error||'連線失敗');return j;}
async function loadPhoto(x){
  if(!x.hasImage)return null;
  const r=await fetch(API+'/image/'+x.id,{headers:{Authorization:'Bearer '+token}});
  if(!r.ok)throw Error('讀不到投稿附圖');
  return createImageBitmap(await r.blob());
}
async function postToIg(id){
  const x=rows.find(r=>r.id===Number(id));
  const retry=x.igState==='unknown'||x.igState==='publishing';
  const blob=await openLayoutEditor({id:x.id,body:x.body,photo:await loadPhoto(x),warning:retry?'上次結果不明。請先到 IG 確認沒有這篇，再重發。':''});
  if(!blob)return;
  $('#status').textContent='發佈中，約需 30 秒，請不要關閉頁面…';
  if(x.status!=='approved')await call('/review/'+id,{status:'approved',note:$(`[data-note="${id}"]`)?.value||''});
  const r=await fetch(API+'/publish/'+id+(retry?'?force=1':''),{method:'POST',headers:{'Content-Type':'image/jpeg',Authorization:'Bearer '+token},body:blob});
  const j=await r.json().catch(()=>({error:'伺服器回應格式錯誤'}));
  if(!r.ok)throw Error(j.error||'發佈失敗');
}
let rows=[];
function authView(){ $('#login').classList.toggle('hidden',!!token);$('#dash').classList.toggle('hidden',!token); }
async function loadUsers(){
  const me=await call('/me');$('#users').classList.toggle('hidden',!me.owner);
  if(!me.owner)return;
  const {users}=await call('/users');
  $('#userList').innerHTML=users.map(u=>`<li><span>${esc(u.username)}${u.active?'':'（已停用）'}</span><span class="actions"><button type="button" class="secondary" data-user="${esc(u.username)}" data-act="password">重設密碼</button><button type="button" class="secondary" data-user="${esc(u.username)}" data-act="${u.active?'disable':'enable'}">${u.active?'停用':'啟用'}</button></span></li>`).join('')||'<li class="muted">還沒有其他帳號。</li>';
}
$('#userForm').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget;try{await call('/users',Object.fromEntries(new FormData(f)));f.reset();$('#userMsg').textContent='帳號已建立';await loadUsers()}catch(err){$('#userMsg').textContent=err.message}};
$('#userList').onclick=async e=>{const b=e.target.closest('[data-user]');if(!b)return;const data={username:b.dataset.user,action:b.dataset.act};if(data.action==='password'){data.password=$('#userForm').password.value;if(!data.password){$('#userMsg').textContent='先在上方密碼欄輸入新密碼，再按重設密碼';return}}try{await call('/users/update',data);$('#userForm').reset();$('#userMsg').textContent='已更新 '+data.username;await loadUsers()}catch(err){$('#userMsg').textContent=err.message}};
async function load(){try{await loadUsers();const d=await call('/dashboard?status='+encodeURIComponent($('#filter').value));rows=d.rows;for(const k of ['all','pending','approved','rejected'])$('#'+k).textContent=d.counts[k]??0;$('#status').textContent=`目前顯示 ${d.rows.length} 封投稿`;$('#list').innerHTML=d.rows.map(x=>`<article class="item"><div class="muted">#${x.id}　${esc(x.statusLabel)}　·　${esc(x.createdLabel)}</div><p class="body">${esc(x.body)}</p>${x.hasImage?`<img alt="投稿附圖" data-image="${x.id}">`:''}<label class="formrow">管理備註<textarea data-note="${x.id}" rows="2">${esc(x.note||'')}</textarea></label>${x.igError?`<p class="error">${esc(x.igError)}</p>`:''}<div class="actions"><button data-review="${x.id}" data-state="approved">通過</button><button class="reject" data-review="${x.id}" data-state="rejected">駁回</button>${x.igState==='published'?'<span class="muted">✓ 已發到 IG</span>':`<button data-ig="${x.id}">${x.status==='approved'?'發到 IG':'通過並發到 IG'}</button>`}${x.status!=='pending'?`<button class="secondary" data-review="${x.id}" data-state="pending">移回未審查</button>`:''}</div></article>`).join('')||'<div class="box">這個收件匣目前沒有投稿。</div>';for(const im of $('#list').querySelectorAll('[data-image]')){const rr=await fetch(API+'/image/'+im.dataset.image,{headers:{Authorization:'Bearer '+token}});if(rr.ok)im.src=URL.createObjectURL(await rr.blob())}}catch(e){$('#status').textContent=e.message;if(/登入|授權|token/i.test(e.message)){token='';sessionStorage.removeItem('mail_admin_token');authView();}}}
$('#loginForm').onsubmit=async e=>{e.preventDefault();$('#loginError').textContent='';try{const d=await call('/login',Object.fromEntries(new FormData(e.currentTarget)));token=d.token;sessionStorage.setItem('mail_admin_token',token);authView();await load()}catch(err){$('#loginError').textContent=err.message}};
$('#filter').onchange=load;$('#refresh').onclick=load;$('#logout').onclick=()=>{token='';sessionStorage.removeItem('mail_admin_token');authView()};$('#list').onclick=async e=>{const p=e.target.closest('[data-ig]');if(p){p.disabled=true;let msg='';try{await postToIg(p.dataset.ig)}catch(err){msg=err.message}await load();if(msg)$('#status').textContent=msg;p.disabled=false;return;}const b=e.target.closest('[data-review]');if(!b)return;b.disabled=true;try{await call('/review/'+b.dataset.review,{status:b.dataset.state,note:$(`[data-note="${b.dataset.review}"]`)?.value||''});await load()}catch(err){$('#status').textContent=err.message}finally{b.disabled=false}};
authView();if(token)load();
