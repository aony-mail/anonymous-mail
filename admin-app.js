const API='/admin/api';
const $=s=>document.querySelector(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let token=sessionStorage.getItem('mail_admin_token')||'';
async function call(path,body){const r=await fetch(API+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});const j=await r.json().catch(()=>({error:'伺服器回應格式錯誤'}));if(!r.ok)throw Error(j.error||'連線失敗');return j;}
// 把投稿畫成 1080x1350 的 JPEG
async function makeImage(x){
  let photo=null;
  if(x.hasImage){const r=await fetch(API+'/image/'+x.id,{headers:{Authorization:'Bearer '+token}});if(!r.ok)throw Error('讀不到投稿附圖');photo=await createImageBitmap(await r.blob());}
  const c=document.createElement('canvas');c.width=1080;c.height=1350;const g=c.getContext('2d');
  g.fillStyle='#fffdf8';g.fillRect(0,0,1080,1350);
  g.fillStyle='#c94f36';g.font='bold 36px system-ui,"Microsoft JhengHei",sans-serif';g.fillText('匿名郵件　#'+x.id,80,110);
  const maxH=photo?550:1130;let size=52,lines;
  for(;size>=24;size-=2){
    g.font=size+'px system-ui,"Microsoft JhengHei",sans-serif';lines=[];
    for(const para of x.body.replace(/\r/g,'').split('\n')){let line='';for(const ch of para){if(g.measureText(line+ch).width>920){lines.push(line);line=ch}else line+=ch}lines.push(line)}
    if(lines.length*size*1.5<=maxH)break;
  }
  if(size<24)throw Error('內文太長，放不進一張圖');
  g.fillStyle='#262520';g.textBaseline='top';lines.forEach((l,i)=>g.fillText(l,80,170+i*size*1.5));
  if(photo){const k=Math.min(920/photo.width,560/photo.height),w=photo.width*k,h=photo.height*k;g.drawImage(photo,(1080-w)/2,740+(560-h)/2,w,h);}
  return new Promise(res=>c.toBlob(res,'image/jpeg',0.9));
}
async function postToIg(id){
  const x=rows.find(r=>r.id===Number(id));
  const retry=x.igState==='unknown'||x.igState==='publishing';
  if(!confirm(retry?'上次結果不明。請先到 IG 確認沒有這篇，再按確定重發。':'確定把 #'+id+' 發到 IG？'))return;
  $('#status').textContent='發佈中，約需 30 秒，請不要關閉頁面…';
  const blob=await makeImage(x);
  if(x.status!=='approved')await call('/review/'+id,{status:'approved',note:$(`[data-note="${id}"]`)?.value||''});
  const r=await fetch(API+'/publish/'+id+(retry?'?force=1':''),{method:'POST',headers:{'Content-Type':'image/jpeg',Authorization:'Bearer '+token},body:blob});
  const j=await r.json().catch(()=>({error:'伺服器回應格式錯誤'}));
  if(!r.ok)throw Error(j.error||'發佈失敗');
}
let rows=[];
function authView(){ $('#login').classList.toggle('hidden',!!token);$('#dash').classList.toggle('hidden',!token); }
async function load(){try{const d=await call('/dashboard?status='+encodeURIComponent($('#filter').value));rows=d.rows;for(const k of ['all','pending','approved','rejected'])$('#'+k).textContent=d.counts[k]??0;$('#status').textContent=`目前顯示 ${d.rows.length} 封投稿`;$('#list').innerHTML=d.rows.map(x=>`<article class="item"><div class="muted">#${x.id}　${esc(x.statusLabel)}　·　${esc(x.createdLabel)}</div><p class="body">${esc(x.body)}</p>${x.hasImage?`<img alt="投稿附圖" data-image="${x.id}">`:''}<label class="formrow">管理備註<textarea data-note="${x.id}" rows="2">${esc(x.note||'')}</textarea></label>${x.igError?`<p class="error">${esc(x.igError)}</p>`:''}<div class="actions"><button data-review="${x.id}" data-state="approved">通過</button><button class="reject" data-review="${x.id}" data-state="rejected">駁回</button>${x.igState==='published'?'<span class="muted">✓ 已發到 IG</span>':`<button data-ig="${x.id}">${x.status==='approved'?'發到 IG':'通過並發到 IG'}</button>`}${x.status!=='pending'?`<button class="secondary" data-review="${x.id}" data-state="pending">移回未審查</button>`:''}</div></article>`).join('')||'<div class="box">這個收件匣目前沒有投稿。</div>';for(const im of $('#list').querySelectorAll('[data-image]')){const rr=await fetch(API+'/image/'+im.dataset.image,{headers:{Authorization:'Bearer '+token}});if(rr.ok)im.src=URL.createObjectURL(await rr.blob())}}catch(e){$('#status').textContent=e.message;if(/登入|授權|token/i.test(e.message)){token='';sessionStorage.removeItem('mail_admin_token');authView();}}}
$('#loginForm').onsubmit=async e=>{e.preventDefault();$('#loginError').textContent='';try{const d=await call('/login',Object.fromEntries(new FormData(e.currentTarget)));token=d.token;sessionStorage.setItem('mail_admin_token',token);authView();await load()}catch(err){$('#loginError').textContent=err.message}};
$('#filter').onchange=load;$('#refresh').onclick=load;$('#logout').onclick=()=>{token='';sessionStorage.removeItem('mail_admin_token');authView()};$('#list').onclick=async e=>{const p=e.target.closest('[data-ig]');if(p){p.disabled=true;let msg='';try{await postToIg(p.dataset.ig)}catch(err){msg=err.message}await load();if(msg)$('#status').textContent=msg;p.disabled=false;return;}const b=e.target.closest('[data-review]');if(!b)return;b.disabled=true;try{await call('/review/'+b.dataset.review,{status:b.dataset.state,note:$(`[data-note="${b.dataset.review}"]`)?.value||''});await load()}catch(err){$('#status').textContent=err.message}finally{b.disabled=false}};
authView();if(token)load();
