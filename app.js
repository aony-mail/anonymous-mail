const $=s=>document.querySelector(s),cats=['全部','生活','心情','地方大小事','求助','其他'];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=t=>new Date(t).toLocaleDateString('zh-TW',{year:'numeric',month:'long',day:'numeric'});
const API_BASE='';
const api=async(path,data)=>{const r=await fetch(API_BASE+path,data===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)}),j=await r.json();if(!r.ok)throw Error(j.error||'操作失敗');return j;};
function toast(s){const t=$('#toast');t.textContent=s;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),3200);}
function cover(post,index=0){return post.hasImage?`<img src="/api/posts/${post.id}/image" alt="投稿圖片">`:`<div class="story-art art-${index%4}" aria-hidden="true"><span>${['午後拾光','附近日常','街角來信','生活採集'][index%4]}</span><i></i><b></b></div>`;}
function topArticle(p,index){return `<a class="lead-card" href="/post/${p.id}"><div class="lead-cover">${cover(p,index)}<span class="cover-chip">${esc(p.category)}</span></div><div class="lead-copy"><div class="overline">本週社群故事　/　${date(p.created)}</div><h2>${esc(p.title)}</h2><p>${esc(p.body.slice(0,170))}${p.body.length>170?'…':''}</p><span class="read-link">閱讀投稿　↗</span></div></a>`;}
function card(p,index){return `<article class="story-card"><a href="/post/${p.id}" class="card-cover">${cover(p,index)}<span class="cover-chip">${esc(p.category)}</span></a><div class="card-info"><div class="overline">${date(p.created)} <span>· 匿名郵件</span></div><a class="card-title" href="/post/${p.id}">${esc(p.title)}</a><p>${esc(p.body.slice(0,105))}${p.body.length>105?'…':''}</p><div class="card-bottom"><button data-like="${p.id}" aria-label="按讚">♡ <span>${p.likes}</span></button><a href="/post/${p.id}#comments">閱讀留言　${p.comments} ↗</a></div></div></article>`;}
async function home(){
 const posts=await api('/api/posts').catch(()=>[]);let pick='全部',sort='new';const app=$('#app');
 const render=()=>{const arr=posts.filter(p=>pick==='全部'||p.category===pick);if(sort==='likes')arr.sort((a,b)=>b.likes-a.likes);if(sort==='comments')arr.sort((a,b)=>b.comments-a.comments);
 const lead=arr[0];const rest=arr.slice(1);
 app.innerHTML=`<section class="intro"><div class="overline">AN INDEPENDENT COMMUNITY JOURNAL</div><h1>這座城市，<br><em>有很多種</em>心情。</h1><div class="intro-bottom"><p>不具名地寫下來。<br>那些日常、疑問，還有想被聽見的事。</p><a href="/submit" class="circle-cta">寫一封<br>匿名來信 <b>↘</b></a></div><span class="issue">VOL. 01 <i>✳</i> OPEN CALL</span></section>
 ${lead?`<section class="lead-section"><div class="section-title"><span>EDITOR'S PICK</span><h2>最近的故事</h2></div>${topArticle(lead,posts.indexOf(lead))}</section>`:''}
 <section class="archive"><div class="archive-head"><div><span class="overline">THE COMMUNITY ARCHIVE</span><h2>每一個人的附近</h2></div><select id="sort"><option value="new" ${sort==='new'?'selected':''}>最新投稿</option><option value="likes" ${sort==='likes'?'selected':''}>最多按讚</option><option value="comments" ${sort==='comments'?'selected':''}>最多留言</option></select></div>
 <nav class="filters">${cats.map(c=>`<button class="${pick===c?'active':''}" data-cat="${c}">${c}</button>`).join('')}</nav>
 <div class="story-grid">${rest.map(p=>card(p,posts.indexOf(p))).join('')||(!lead?'<div class="first-note"><span>✳</span><h3>這裡還很安靜。</h3><p>第一封匿名來信，等你寫下。</p><a href="/submit">打開投稿信箱　↗</a></div>':'<p class="no-more">其他分類還沒有投稿</p>')}</div></section>`
 $('#sort').onchange=e=>{sort=e.target.value;render();};
 };
 render();
 app.onclick=async e=>{const c=e.target.closest('[data-cat]'),l=e.target.closest('[data-like]');if(c){pick=c.dataset.cat;render();}if(l){e.preventDefault();e.stopPropagation();try{await api('/api/posts/'+l.dataset.like+'/like',{});posts=await api('/api/posts');render();}catch(err){toast(err.message);}}};
}
const puns=['有什麼「信」事？寫下來吧','今天「郵」什麼想說的？','別再「郵」豫了，寫就對了','話「函」在心裡很久了嗎？','放心寫，我們「匿」挺你','「郵」你投稿真好','「鴨」力很大嗎？寫出來吧','歡迎來這裡「豹」怨','「鵝」想聽你說','先別「蕉」慮，慢慢打','把秘密「蕉」出來','心事太多？「蒜」了，全寫下來','放心，我們會「鹽」守秘密','你說的，我們都「梨」解','今天過得「柚」好嗎？','你有一封「瓜」號信要寄嗎？'];
function submitPage(){const app=$('#app');const pun=puns[Math.floor(Math.random()*puns.length)];app.innerHTML=`<section class="write-page"><form id="form" class="letter-form"><div class="form-top"><span>匿名郵件</span><span>投稿內容僅供管理員審核</span></div><label for="body">匿名郵件<textarea id="body" name="body" maxlength="4000" required rows="12" placeholder="${pun}"></textarea><span class="count" id="count">0 / 4000</span></label><label class="upload-label">附上圖片 <small>選填 · PNG、JPG 或 WebP，最多 2 MB</small><input id="image" type="file" accept="image/png,image/jpeg,image/webp"></label><div id="preview"></div><p class="error" id="error"></p><button type="submit" class="send">送出投稿</button><small class="form-foot">投稿會先送交管理員審核。請勿填寫他人個資。</small></form></section>`;
 const f=$('#form');f.body.oninput=()=>$('#count').textContent=f.body.value.length+' / 4000';
 $('#image').onchange=()=>{const file=$('#image').files[0];$('#preview').innerHTML=file?`<div class="file-note">已選擇：${esc(file.name)}</div>`:'';};
 f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('[type=submit]');b.disabled=true;try{const file=$('#image').files[0];let image=null;if(file){if(file.size>2000000)throw Error('照片請控制在 2 MB 以內');image=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});}const data=Object.fromEntries(new FormData(f));data.image=image;await api('/api/submissions',data);app.innerHTML='<section class="sent"><h1>投稿已收到</h1><p>管理員審核後會處理你的心得。</p><button class="send" id="again" type="button">再投稿一篇</button></section>';$('#again').onclick=submitPage;}catch(err){$('#error').textContent=err.message;}finally{b.disabled=false;}};
}
async function postPage(id){
 const app=$('#app'),p=await api('/api/posts/'+id);
 app.innerHTML=`<section class="article-page"><a class="back" href="/">← 所有故事</a><article><header class="article-head"><span class="tag">${esc(p.category)}</span><span class="overline">${date(p.created)}　·　匿名郵件</span></header><h1>${esc(p.title)}</h1><div class="article-body">${esc(p.body)}</div>${p.hasImage?`<img class="article-image" src="/api/posts/${id}/image" alt="投稿圖片">`:''}<div class="article-actions"><button id="like">♡ 喜歡這篇　${p.likes}</button><button id="share">分享故事 ↗</button></div><section id="comments" class="comments"><div class="section-title"><span>COMMUNITY NOTES</span><h2>留一句話　<small>${p.replies.length}</small></h2></div>${p.replies.map(r=>`<div class="comment"><span>匿名讀者　·　${date(r.created)}</span><p>${esc(r.body)}</p></div>`).join('')||'<p class="no-more">還沒有人留言，留下一句話吧。</p>'}<form id="comment-form"><label>你的留言<textarea name="body" maxlength="1000" required rows="3" placeholder="寫一段友善的回應…"></textarea></label><button class="send">送出留言　↗</button></form></section></article></section>`;
 $('#like').onclick=async()=>{try{await api('/api/posts/'+id+'/like',{});await postPage(id);}catch(e){toast(e.message);}};
 $('#share').onclick=async()=>{try{await navigator.clipboard.writeText(location.href);toast('文章網址已複製');}catch{toast(location.href);}};
 $('#comment-form').onsubmit=async e=>{e.preventDefault();try{await api('/api/posts/'+id+'/comment',Object.fromEntries(new FormData(e.currentTarget)));await postPage(id);}catch(err){toast(err.message);}};
}
const path=location.pathname;
submitPage();


