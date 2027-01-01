// 發 IG 前的排版編輯器：畫出 1080x1350 圖片，預覽和實際發出的完全相同
(()=>{
const FONTS={sans:'system-ui,"Noto Sans TC","Microsoft JhengHei",sans-serif',serif:'"Noto Serif TC","Songti TC","PMingLiU",serif',kai:'"BiauKai","DFKai-SB","Kaiti TC",serif'};
const DEFAULTS={font:'sans',size:52,line:1.5,align:'left',valign:'top',bold:false,bg:'#fffdf8',color:'#262520',accent:'#c94f36',photoH:560,photoPos:'bottom'};
const KEY='mail_layout_style';
const saved=()=>{try{return {...DEFAULTS,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{return {...DEFAULTS}}};

// **文字** 代表粗體
function wrap(g,text,o){
  const lines=[];let bold=false;
  const font=b=>(b||o.bold?'bold ':'')+o.size+'px '+FONTS[o.font];
  for(const para of text.replace(/\r/g,'').split('\n')){
    let line=[],width=0;
    para.split('**').forEach((part,i)=>{
      if(i)bold=!bold;
      g.font=font(bold);
      for(const ch of part){
        const w=g.measureText(ch).width;
        if(width+w>920&&line.length){lines.push({line,width});line=[];width=0}
        line.push({ch,w,font:font(bold)});width+=w;
      }
    });
    lines.push({line,width});
  }
  return lines;
}
// 回傳 false 代表文字超出版面
function draw(c,o,data){
  const g=c.getContext('2d');c.width=1080;c.height=1350;
  g.fillStyle=o.bg;g.fillRect(0,0,1080,1350);
  g.textBaseline='top';g.textAlign='left';
  g.fillStyle=o.accent;g.font='bold 36px '+FONTS[o.font];g.fillText(data.title,80,75);
  let top=170,bottom=1290;
  if(data.photo){
    const h=Number(o.photoH),k=Math.min(920/data.photo.width,h/data.photo.height),pw=data.photo.width*k,ph=data.photo.height*k;
    const y=o.photoPos==='top'?top:bottom-h;
    g.drawImage(data.photo,(1080-pw)/2,y+(h-ph)/2,pw,ph);
    if(o.photoPos==='top')top+=h+40;else bottom-=h+40;
  }
  const lines=wrap(g,data.text,o),step=o.size*o.line,total=lines.length*step,fits=total<=bottom-top;
  let y=o.valign==='middle'&&fits?top+(bottom-top-total)/2:top;
  g.fillStyle=o.color;
  g.save();g.beginPath();g.rect(0,top,1080,bottom-top);g.clip();
  for(const {line,width} of lines){
    let x=o.align==='center'?(1080-width)/2:o.align==='right'?1000-width:80;
    for(const s of line){g.font=s.font;g.fillText(s.ch,x,y);x+=s.w}
    y+=step;
  }
  g.restore();
  return fits;
}

const select=(name,label,opts)=>`<label>${label}<select name="${name}">${opts.map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label>`;
const range=(name,label,min,max,step)=>`<label>${label} <output data-for="${name}"></output><input type="range" name="${name}" min="${min}" max="${max}" step="${step}"></label>`;
const color=(name,label)=>`<label>${label}<input type="color" name="${name}"></label>`;

// 開啟編輯器；按「發到 IG」回傳 JPEG，取消回傳 null
window.openLayoutEditor=({id,body,photo,warning})=>new Promise(resolve=>{
  const d=document.createElement('dialog');d.className='editor';
  d.innerHTML=`<form method="dialog"><div class="ed-grid"><div class="ed-preview"><canvas aria-label="IG 圖片預覽"></canvas></div><div>
  <h2>排版 #${id}</h2>
  <label>標題<input name="title"></label>
  <label>內文（可調整換行，用 **文字** 加粗；只影響圖片，不會改原投稿）<textarea name="text" rows="7"></textarea></label>
  <div class="ed-row">${select('font','字型',[['sans','黑體'],['serif','明體'],['kai','楷體']])}${select('align','對齊',[['left','靠左'],['center','置中'],['right','靠右']])}${select('valign','垂直位置',[['top','靠上'],['middle','置中']])}</div>
  ${range('size','字級',24,96,2)}${range('line','行距',1.1,2.2,0.1)}
  <label class="ed-check"><input type="checkbox" name="bold">全部粗體</label>
  <div class="ed-row">${color('bg','背景色')}${color('color','文字色')}${color('accent','標題色')}</div>
  ${photo?range('photoH','圖片高度',200,900,20)+select('photoPos','圖片位置',[['bottom','在文字下方'],['top','在文字上方']]):''}
  <p class="error" data-msg></p>${warning?`<p class="error">${warning}</p>`:''}
  <div class="actions"><button type="button" data-send>發到 IG</button><button type="button" class="secondary" data-save>下載圖片</button><button type="button" class="secondary" data-reset>恢復預設樣式</button><button class="secondary" value="cancel">取消</button></div>
  </div></div></form>`;
  document.body.append(d);
  const f=d.querySelector('form'),c=d.querySelector('canvas'),send=d.querySelector('[data-send]');
  let o=saved(),result=null;
  const fill=()=>{for(const k in DEFAULTS){const el=f.elements[k];if(!el)continue;if(el.type==='checkbox')el.checked=o[k];else el.value=o[k]}};
  const render=()=>{
    for(const k in DEFAULTS){const el=f.elements[k];if(!el)continue;o[k]=el.type==='checkbox'?el.checked:el.type==='range'?Number(el.value):el.value}
    for(const out of d.querySelectorAll('output'))out.value=o[out.dataset.for];
    const fits=draw(c,o,{title:f.elements.title.value,text:f.elements.text.value,photo});
    send.disabled=!fits;
    d.querySelector('[data-msg]').textContent=fits?'':'文字超出版面，請縮小字級、行距或圖片高度。';
    try{localStorage.setItem(KEY,JSON.stringify(o))}catch{}
  };
  f.elements.title.value='匿名郵件　#'+id;f.elements.text.value=body;
  fill();
  // 長文先自動縮到放得下
  const data={title:f.elements.title.value,text:body,photo};
  while(!draw(c,o,data)&&o.size>24){o.size-=2}
  f.elements.size.value=o.size;render();
  f.oninput=render;
  f.onkeydown=e=>{if(e.key==='Enter'&&e.target.tagName==='INPUT')e.preventDefault()};
  d.querySelector('[data-reset]').onclick=()=>{o={...DEFAULTS};fill();render()};
  d.querySelector('[data-save]').onclick=()=>c.toBlob(b=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='mail-'+id+'.jpg';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)},'image/jpeg',0.9);
  send.onclick=()=>c.toBlob(b=>{result=b;d.close()},'image/jpeg',0.9);
  d.onclose=()=>{d.remove();resolve(result)};
  d.showModal();
});
})();
