import { drawEffect } from './effects.js';

const $ = id => document.getElementById(id);
const root = $('studio');
const labels = {Avatar:'Avatar',Title:'Título',Username:'Usuario',Subtitle:'Subtítulo',Bg:'Fondo'};
const designs = [
  ['Nebulosa','#130f3b','#7231e8','orbit'],
  ['Aurora','#05213d','#009b99','wave'],
  ['Eclipse','#080e21','#254487','stars'],
  ['Sakura','#451345','#e14879','orbit'],
  ['Solar','#35103d','#ff7438','wave'],
  ['Ónix','#080a10','#384052','none']
];
let layer = 'Title', scale = 1, drag, frame;
const canvas = $('artboard'), ctx = canvas.getContext('2d');
const field = key => form.elements[currentType+'Card'+key];
const get = key => getFormValue(currentType+'Card'+key);
const set = (key,value) => setFieldValue(field(key),value);
const num = key => Number(get(key)) || 0;
const clamp = (n,min,max) => Math.max(min,Math.min(max,n));
const layers = new Map();
const refresh = () => {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(draw);
};
const histories = {welcome:[],goodbye:[]}, future = {welcome:[],goodbye:[]};
function snapshot() {
  return Object.fromEntries([...form.elements].filter(el=>el.name.startsWith(currentType+'Card'))
    .map(el=>[el.name,getFormValue(el.name)]));
}
function remember() {
  const stack = histories[currentType];
  stack.push(snapshot());
  if (stack.length>35) stack.shift();
  future[currentType].length=0;
}
function changed() {
  setDirty(true);
  refresh();
}
function restore(source,dest) {
  const state = source[currentType].pop();
  if (!state) return;
  dest[currentType].push(snapshot());
  for (const [name,value] of Object.entries(state)) setFieldValue(form.elements[name],value);
  inspect();
  changed();
}
$('undo').onclick = () => restore(histories,future);
$('redo').onclick = () => restore(future,histories);

const images = new Map();
function image(src) {
  if (!src) return;
  if (!images.has(src)) {
    const img = new Image();
    img.onload = refresh;
    img.src = src;
    images.set(src,img);
  }
  const img = images.get(src);
  return img.naturalWidth ? img : null;
}
const files = {};
function background() {
  const input = form.elements[currentType+'Image'];
  const file = input.files[0];
  const old = files[currentType];
  if (old && old.file !== file) {
    URL.revokeObjectURL(old.url);
    images.delete(old.url);
    delete files[currentType];
  }
  if (file) {
    files[currentType] ??= {file,url:URL.createObjectURL(file)};
    return image(files[currentType].url);
  }
  if (getFormValue(currentType==='welcome'?'removeWelcomeImage':'removeGoodbyeImage')) return;
  return image(input.closest('.card').querySelector('img.preview')?.src);
}
function backdrop(w,h) {
  const img = background();
  if (img) {
    const k = Math.max(w/img.width,h/img.height);
    ctx.save();
    ctx.filter = 'blur('+num('Blur')+'px)';
    ctx.drawImage(img,(w-img.width*k)/2,(h-img.height*k)/2,img.width*k,img.height*k);
    ctx.restore();
  } else {
    const a=(num('BgAngle')-90)*Math.PI/180, x=Math.cos(a)*w/2, y=Math.sin(a)*h/2;
    const grad = get('BgType')==='linear' ? ctx.createLinearGradient(w/2-x,h/2-y,w/2+x,h/2+y)
      : ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,Math.max(w,h)/2);
    grad.addColorStop(0,get('BgColor'));
    grad.addColorStop(1,get('BgColor2'));
    ctx.fillStyle = get('BgType')==='solid' ? get('BgColor') : grad;
    ctx.fillRect(0,0,w,h);
  }
  drawEffect(ctx,w,h,get('Effect'));
  ctx.globalAlpha = num('OverlayOpacity');
  ctx.fillStyle = get('OverlayColor');
  ctx.fillRect(0,0,w,h);
  ctx.globalAlpha = 1;
}
function draw() {
  const w=clamp(num('Width'),200,2000), h=clamp(num('Height'),100,2000);
  if (canvas.width!==w) canvas.width=w;
  if (canvas.height!==h) canvas.height=h;
  ctx.clearRect(0,0,w,h);
  layers.clear();
  $('dimensions').textContent=w+' × '+h+' px';
  $('undo').disabled=!histories[currentType].length;
  $('redo').disabled=!future[currentType].length;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(0,0,w,h,Math.max(0,num('BorderRadius')));
  ctx.clip();
  backdrop(w,h);
  ctx.restore();
  if (get('BorderEnabled') && num('BorderWidth')) {
    const b=num('BorderWidth');
    ctx.strokeStyle=get('BorderColor');
    ctx.lineWidth=b;
    ctx.beginPath();
    ctx.roundRect(b/2,b/2,w-b,h-b,Math.max(0,num('BorderRadius')));
    ctx.stroke();
  }
  const horizontal=get('Layout')==='horizontal', minimal=get('Layout')==='minimal';
  const name=$('sampleName').value || 'Alex';
  const replace = value => previewTokens(value,name).replaceAll('{user}',name).replaceAll('{username}',name)
    .replaceAll('{server}',document.querySelector('h1').textContent)
    .replaceAll('{count}',$('sampleCount').value || '128')
    .replaceAll('{inviter}',getFormValue('welcomeTrackInvites')?'Invitador':getFormValue('inviteFallback'));
  if (!minimal) {
    const size=clamp(num('AvatarSize'),16,500), r=size/2;
    const x=(horizontal?120:w/2)+num('AvatarX'),y=(horizontal?h/2:r)+num('AvatarY');
    layers.set('Avatar',{x:x-r,y:y-r,w:size,h:size});
    ctx.save();
    ctx.beginPath();
    if (get('AvatarRound')) ctx.arc(x,y,r,0,Math.PI*2);
    else ctx.rect(x-r,y-r,size,size);
    ctx.save();
    ctx.clip();
    const avatar=image(root.dataset.avatar);
    if (avatar) ctx.drawImage(avatar,x-r,y-r,size,size);
    else {
      ctx.fillStyle='#8263ef';ctx.fillRect(x-r,y-r,size,size);
      ctx.font='bold '+r+'px sans-serif';ctx.textAlign='center';ctx.fillStyle='#fff';
      ctx.fillText(name[0],x,y+r/3);
    }
    ctx.restore();
    if (num('AvatarBorderW')) {
      ctx.lineWidth=num('AvatarBorderW');ctx.strokeStyle=get('AvatarBorder');ctx.stroke();
    }
    ctx.restore();
  }
  for (const key of ['Username','Title','Subtitle']) {
    if (key==='Username' && (!get(key) || minimal)) continue;
    const text = key==='Username' ? replace(get('Name') || '{username}') : replace(get(key));
    const x=(horizontal?240:w/2)+num(key+'X');
    const offset=horizontal?{Username:-90,Title:-40,Subtitle:20}:{Title:-20,Subtitle:40};
    const y=(horizontal||minimal?h/2+offset[key]:0)+num(key+'Y');
    const size=clamp(num(key+'Size'),8,200);
    ctx.save();
    ctx.font='700 '+size+'px "'+get(key+'Font')+'",sans-serif';
    ctx.textAlign=horizontal?'left':'center';
    ctx.textBaseline='middle';
    ctx.fillStyle=get(key+'Color');
    if (get(key+'Shadow')) {
      ctx.shadowColor=get(key+'ShadowColor')||'#000';
      ctx.shadowBlur=key==='Username'?6:num(key+'ShadowBlur');
      ctx.shadowOffsetY=2;
    }
    const width=Math.max(20,ctx.measureText(text).width);
    layers.set(key,{x:horizontal?x:x-width/2,y:y-size/2,w:width,h:size});
    ctx.fillText(text,x,y);
    ctx.restore();
  }
  if (get('WatermarkEnabled')) {
    const icon=image(root.dataset.icon),size=num('WatermarkSize'),pos=get('WatermarkPos');
    ctx.save();
    ctx.globalAlpha=num('WatermarkOpacity');
    if (icon) ctx.drawImage(icon,pos.endsWith('left')?20:w-size-20,pos.startsWith('top')?20:h-size-20,size,size);
    ctx.restore();
  }
  const box=layers.get(layer);
  $('selection').hidden=!box;
  $('align').disabled=!box;
  if(box) Object.assign($('selection').style,{left:box.x/w*100+'%',top:box.y/h*100+'%',width:box.w/w*100+'%',height:box.h/h*100+'%'});
}
function inspect() {
  const controls=$('controls');
  controls.replaceChildren();
  const heading=document.createElement('strong');
  heading.textContent=labels[layer];
  controls.append(heading);
  for(const btn of $('layers').children) btn.setAttribute('aria-pressed',btn.dataset.layer===layer);
  for(const btn of root.querySelectorAll('[data-kind]')) btn.setAttribute('aria-pressed',btn.dataset.kind===currentType);
  const fields = layer==='Bg' ? ['BgType','BgColor','BgColor2','BgAngle','Effect','OverlayOpacity','BorderRadius']
    : layer==='Avatar' ? ['AvatarSize','AvatarRound','AvatarBorder','AvatarBorderW','AvatarX','AvatarY']
    : [layer,...(layer==='Username'?['Name']:[]),...['Font','Size','Color','Shadow','X','Y'].map(key=>layer+key)];
  const names={BgType:'Relleno',BgColor:'Color inicial',BgColor2:'Color final',BgAngle:'Ángulo',Effect:'Efecto',
    OverlayOpacity:'Opacidad de capa',BorderRadius:'Radio',AvatarRound:'Circular',AvatarBorder:'Borde',AvatarBorderW:'Grosor',
    Size:'Tamaño',Font:'Tipografía',Color:'Color',Shadow:'Sombra',X:'Posición X',Y:'Posición Y',Username:'Mostrar nombre'};
  for(const key of fields) {
    const input=field(key).cloneNode(true);
    input.removeAttribute('name');
    input.removeAttribute('id');
    setFieldValue(input,get(key));
    const label=document.createElement('label');
    label.textContent=names[key]||names[key.slice(layer.length)]||'Contenido';
    if (input.type==='checkbox') label.prepend(input);
    else label.append(input);
    input.dataset.key=key;
    input.onfocus=()=>input.dataset.fresh='1';
    input.oninput=()=>{
      if (!input.validity.valid || (input.type==='number' && input.value==='')) return;
      if(input.dataset.fresh || input.type==='checkbox' || input.tagName==='SELECT') remember();
      delete input.dataset.fresh;
      set(key,input.type==='checkbox'?input.checked:input.value);
      changed();
    };
    input.onblur=()=>setFieldValue(input,get(key));
    controls.append(label);
  }
  refresh();
}
function select(key) { layer=key;inspect(); }
for(const [key,label] of Object.entries(labels)) {
  const btn=document.createElement('button');
  btn.dataset.layer=key;
  btn.textContent=label;
  btn.onclick=()=>select(key);
  $('layers').append(btn);
}
for(const [name,first,last,effect] of designs) {
  const btn=document.createElement('button'), thumb=document.createElement('canvas');
  thumb.width=220;thumb.height=100;
  const c=thumb.getContext('2d'),gradient=c.createLinearGradient(0,0,220,100);
  gradient.addColorStop(0,first);gradient.addColorStop(1,last);
  c.fillStyle=gradient;c.fillRect(0,0,220,100);
  drawEffect(c,220,100,effect);
  c.fillStyle='#fff';c.beginPath();c.arc(110,31,16,0,Math.PI*2);c.fill();
  c.fillRect(65,56,90,7);c.fillRect(83,71,54,3);
  btn.append(thumb,name);
  btn.onclick=()=>{
    remember();
    const preset={BgType:'linear',BgColor:first,BgColor2:last,BgAngle:130,Effect:effect,
      TitleColor:'#ffffff',UsernameColor:'#ffffff',SubtitleColor:'#e3ddff',AvatarBorder:'#ffffff',
      TitleFont:'Montserrat',TitleShadow:true,TitleShadowColor:'#131124',TitleShadowBlur:12,
      BorderEnabled:false,BorderRadius:24,OverlayOpacity:0};
    for(const [key,value] of Object.entries(preset)) set(key,value);
    $('hint').textContent=background()?'La imagen de fondo cubre el degradado. Puedes quitarla en Configuración.':'Plantilla '+name+' aplicada. Puedes deshacer el cambio.';
    select('Bg');changed();
  };
  $('designs').append(btn);
}
function move(x,y) {
  set(layer+'X',clamp(Math.round(x),-2000,2000));
  set(layer+'Y',clamp(Math.round(y),-2000,2000));
  for(const axis of ['X','Y']) {
    const input=$('controls').querySelector('[data-key="'+layer+axis+'"]');
    if(input) input.value=get(layer+axis);
  }
  changed();
}
function point(e) {
  const r=canvas.getBoundingClientRect();
  return [(e.clientX-r.left)*canvas.width/r.width,(e.clientY-r.top)*canvas.height/r.height];
}
canvas.onpointerdown=e=>{
  if(drag || e.button!==0) return;
  const [x,y]=point(e);
  const hit=[...layers].reverse().find(([,b])=>x>=b.x && x<=b.x+b.w && y>=b.y && y<=b.y+b.h);
  select(hit?.[0]||'Bg');
  if(!hit) return;
  canvas.setPointerCapture(e.pointerId);
  drag={x,y,id:e.pointerId,dx:num(layer+'X'),dy:num(layer+'Y'),center:hit[1].x+hit[1].w/2};
};
canvas.onpointermove=e=>{
  if(!drag || drag.id!==e.pointerId) return;
  const [x,y]=point(e);
  if(!drag.moved) {remember();drag.moved=true;}
  const delta=canvas.width/2-drag.center;
  const snap=$('snap').getAttribute('aria-pressed')==='true' && Math.abs(x-drag.x-delta)<9;
  $('guide').style.display=snap?'block':'none';
  move(drag.dx+(snap?delta:x-drag.x),drag.dy+y-drag.y);
};
canvas.onlostpointercapture=()=>{drag=null;$('guide').style.display='none';};
$('align').onclick=()=>{
  const b=layers.get(layer);
  if(!b) return;
  remember();move(num(layer+'X')+canvas.width/2-b.x-b.w/2,num(layer+'Y'));
};
$('snap').onclick=e=>e.currentTarget.setAttribute('aria-pressed',e.currentTarget.getAttribute('aria-pressed')!=='true');
document.addEventListener('keydown',e=>{
  if(!document.body.classList.contains('designing') || e.target.matches('input,textarea,select')) return;
  if((e.ctrlKey||e.metaKey) && ['z','y'].includes(e.key.toLowerCase())) {
    e.preventDefault();
    $(e.shiftKey || e.key.toLowerCase()==='y'?'redo':'undo').click();
  }
  const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(!dir || !layers.has(layer)) return;
  e.preventDefault();
  if(!e.repeat) remember();
  const step=e.shiftKey?10:1;
  move(num(layer+'X')+step*dir[0],num(layer+'Y')+step*dir[1]);
});
function zoom(amount) {
  scale=clamp(amount,0.5,2);
  $('sheet').style.width=scale*100+'%';
  $('zoom').textContent=Math.round(100*scale)+'%';
}
$('less').onclick=()=>zoom(scale-0.25);
$('more').onclick=()=>zoom(scale+0.25);
$('zoom').onclick=()=>zoom(1);
function mode(design) {
  document.body.classList.toggle('designing',design);
  sessionStorage.setItem('mode-'+guildId,design?'studio':'settings');
  window.scrollTo(0,0);
  if(design) { clearTimeout(previewTimer);inspect(); }
  else {
    for(const type of ['welcome','goodbye']) { histories[type]=[];future[type]=[]; }
    updatePreview();
  }
}
$('configMode').onclick=()=>mode(false);
$('designMode').onclick=()=>mode(true);
$('advanced').onclick=()=>{
  const tab=layer==='Bg'?'card':layer==='Avatar'?'avatar':'text';
  document.querySelector('[data-tab="'+currentType+'-'+tab+'"]').click();
  mode(false);
};
for(const btn of root.querySelectorAll('[data-kind]')) btn.onclick=()=>{
  document.querySelector('[data-preview="'+btn.dataset.kind+'"]').click();
  inspect();
};
for(const id of ['sampleName','sampleCount']) {
  const input=$(id).cloneNode();
  input.removeAttribute('id');
  const label=document.createElement('label');
  label.textContent=id==='sampleName'?'Nombre':'Miembros';
  input.oninput=()=>{$(id).value=input.value;refresh();};
  $(id).addEventListener('input',()=>input.value=$(id).value);
  label.append(input);
  $('sampleControls').append(label);
}
$('exportCard').onclick=async()=>{
  const button=$('exportCard');
  button.disabled=true;
  const type=currentType;
  try {
    const res=await fetch('/guilds/'+guildId+'/preview/'+type,{method:'POST',body:previewData(type)});
    if(!res.ok || !res.headers.get('content-type')?.startsWith('image/png')) throw Error();
    const link=document.createElement('a');
    link.href=URL.createObjectURL(await res.blob());link.download=type+'.png';link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    $('hint').textContent='PNG generado con el mismo motor que usa el bot.';
  } catch { $('hint').textContent='No se pudo exportar. Comprueba la sesión y la imagen de fondo.'; }
  finally { button.disabled=false; }
};
mode(sessionStorage.getItem('mode-'+guildId)!=='settings');
document.fonts.addEventListener('loadingdone',refresh);
