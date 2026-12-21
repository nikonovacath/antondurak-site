// One snow bank per card. Heights are in 3px steps, independent of screen density.
const banks = new Map(), visible = new Set();
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const watch = new IntersectionObserver(entries => {
  for (const {target,isIntersecting} of entries) {
    if (!banks.has(target)) continue;
    if (isIntersecting) visible.add(target);
    else visible.delete(target);
  }
});
const title = document.querySelector('h1');
const baseline = document.createElement('span');
baseline.style.display = 'inline-block';
title.append(baseline);

// Sample the rendered font so snow follows the stepped tops of the letters.
function traceTitle(bank) {
  const {canvas, heights} = bank;
  const style = getComputedStyle(title);
  const mask = document.createElement('canvas');
  mask.width = title.offsetWidth;
  mask.height = title.offsetHeight;
  const ctx = mask.getContext('2d');
  ctx.font = style.fontSize + ' ' + style.fontFamily;
  ctx.letterSpacing = style.letterSpacing;
  ctx.textAlign = 'center';
  ctx.fillText(title.textContent,mask.width/2,baseline.offsetTop);
  const pixels = ctx.getImageData(0,0,mask.width,mask.height).data;
  canvas.height = mask.height + 12;
  bank.edges = heights.map((_,i)=>{
    const x = Math.floor((i+.5)*mask.width/heights.length);
    for(let y=0;y<mask.height*.65;y++){
      if(pixels[(y*mask.width+x)*4+3]>128) return y+12;
    }
    return 0;
  });
  paint(bank);
}
function paint(bank) {
  const {canvas, heights} = bank;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  ctx.fillStyle = '#fff';
  heights.forEach((h,i) => {
    if(bank.edges) ctx.fillRect(i,bank.edges[i]-h*3,1,h*3);
    else ctx.fillRect(i,4-h,1,h);
  });
}
const resize = new ResizeObserver(entries => {
  for (const {target} of entries) {
    const bank = banks.get(target);
    if (!bank || !target.offsetWidth) continue;
    const size = Math.max(1,Math.floor((target.offsetWidth-(target===title ? 0 : 48))/3));
    if (size === bank.heights.length) continue;
    const old = bank.heights;
    bank.heights = Array.from({length:size}, (_,i) =>
      old[Math.floor(i*old.length/size)] ?? (Math.random()<.35 ? 1 : 0));
    bank.canvas.width = size;
    if(target===title) traceTitle(bank);
    else paint(bank);
  }
});
function syncCards() {
  for (const card of banks.keys()) {
    if (card.isConnected) continue;
    resize.unobserve(card);
    watch.unobserve(card);
    visible.delete(card);
    banks.delete(card);
  }
  for (const card of document.querySelectorAll('h1, article, form')) {
    if (banks.has(card)) continue;
    const canvas = document.createElement('canvas');
    canvas.height = 4;
    canvas.className = 'snowbank';
    canvas.setAttribute('aria-hidden','true');
    card.append(canvas);
    banks.set(card,{canvas,heights:[]});
    resize.observe(card);
    watch.observe(card);
  }
}
new MutationObserver(syncCards).observe(document.querySelector('#feed'),{childList:true});
syncCards();
document.fonts.ready.then(()=>{
  const bank=banks.get(title);
  if(bank?.heights.length) traceTitle(bank);
});

setInterval(()=>{
  if (document.hidden || quiet.matches) return;
  for (const card of visible) {
    const bank = banks.get(card);
    const h = bank.heights;
    let changed = false;
    for (let k=0;k<h.length/24;k++) {
      const i = Math.floor(Math.random()*h.length);
      if(bank.edges && !bank.edges[i]) continue;
      const cap = 2 + Math.round(1 + Math.sin(i*.19)*.65 + Math.sin(i*.073)*.35);
      if (h[i]>=cap || h[i]>Math.min(h[i-1]??0,h[i+1]??0)) continue;
      h[i]++;
      changed = true;
    }
    if (changed) paint(bank);
  }
},280);

function brush(card,from,to,radius,speed) {
  const bank = banks.get(card);
  if (!bank) return;
  const {heights:h,canvas} = bank;
  const rect = canvas.getBoundingClientRect();
  const scale = h.length/rect.width;
  const left = Math.max(0,Math.floor((Math.min(from,to)-radius-rect.left)*scale));
  const right = Math.min(h.length,Math.ceil((Math.max(from,to)+radius-rect.left)*scale));
  let changed = false;
  for(let i=left;i<right;i++){
    if (!h[i] || (bank.edges && !bank.edges[i])) continue;
    const height=h[i];
    h[i]=0;
    changed=true;
    if (quiet.matches || Math.random()>.62) continue;
    const flake=document.createElement('i');
    flake.className='snow-puff';
    const size = 2+Math.floor(Math.random()*(height+1));
    flake.style.width=size+'px';
    flake.style.height=Math.min(height*3,size)+'px';
    flake.style.left=(rect.left+i/scale)+'px';
    flake.style.top=(rect.top+(bank.edges?.[i] ?? rect.height)-height*3)+'px';
    document.body.append(flake);
    // Initial momentum follows the brush, then gravity takes over.
    const impulse=Math.min(1,speed/1.2);
    const vx=Math.sign(to-from)*(25+impulse*130)*Math.random()+Math.random()*48-24;
    const vy=(35+impulse*150)*Math.random();
    const duration=.32+vy/900+Math.random()*.14;
    const frames=Array.from({length:17},(_,j)=>{
      const t=duration*j/16;
      const x=vx*t*(1-.45*t), y=490*t*t-vy*t;
      return {transform:'translate('+x+'px,'+y+'px)',opacity:Math.min(1,(16-j)/8)};
    });
    flake.animate(frames,{duration:duration*1000,delay:Math.random()*55,fill:'both'}).onfinish=()=>flake.remove();
  }
  if(changed) paint(bank);
}
function near(x,y,margin){
  for(const card of visible){
    const r=card.getBoundingClientRect();
    if(card===title && x>=r.left && x<=r.right && y>=r.top-margin && y<=r.bottom) return card;
    if (Math.abs(y-r.top)<margin && x>=r.left && x<=r.right) return card;
  }
}
let swipe, mouse;
document.addEventListener('pointerdown', e=>{
  if(e.pointerType==='mouse' || !e.isPrimary || e.target.closest('button,input,textarea,a,label')) return;
  const card=near(e.clientX,e.clientY,24);
  if(card) swipe={card,id:e.pointerId,x:e.clientX,y:e.clientY,time:e.timeStamp};
},{passive:true});
document.addEventListener('pointermove', e=>{
  const x=e.clientX,y=e.clientY;
  if(e.pointerType==='mouse'){
    const card=near(x,y,13);
    const speed=mouse ? Math.abs(x-mouse.x)/Math.max(1,e.timeStamp-mouse.time) : 0;
    if(card) brush(card,mouse?.card===card ? mouse.x : x,x,15,speed);
    mouse={card,x,time:e.timeStamp};
  } else if(swipe?.id===e.pointerId){
    const dx=Math.abs(x-swipe.x),dy=Math.abs(y-swipe.y);
    if(dy>Math.max(14,dx)){ swipe=null; return; }
    if(dx<7 || dx<dy) return;
    brush(swipe.card,swipe.x,x,36,dx/Math.max(1,e.timeStamp-swipe.time));
    swipe.time=e.timeStamp;
    swipe.x=x;
    swipe.y=y;
  }
},{passive:true});
for(const event of ['pointerup','pointercancel']) document.addEventListener(event,()=>{swipe=null});
