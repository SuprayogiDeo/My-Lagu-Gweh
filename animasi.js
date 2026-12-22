// Animasi pemutar: satu nilai p (0 = mini, 1 = penuh) untuk buka, tarik, dan tutup
const hemat=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
let p=0, raf=0, adegan=null;
function siapAdegan(){
  if(adegan)return;
  const buka=pemutar.classList.contains('penuh');
  pemutar.classList.remove('penuh');
  const kecil=$('besar').getBoundingClientRect(), tinggi=pemutar.getBoundingClientRect().top;
  pemutar.classList.add('penuh');
  const c=$('besar'); c.style.transition='none'; pemutar.scrollTop=0;
  const r=c.getBoundingClientRect();
  let bayang=null;
  if(r.width){ // mode lirik tidak menampilkan sampul
    bayang=c.cloneNode(true); bayang.removeAttribute('id');
    bayang.style.cssText+=`;position:fixed;margin:0;z-index:6;pointer-events:none;transform-origin:0 0;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:12px;font-size:4rem;will-change:transform`;
    document.body.append(bayang); c.style.visibility='hidden';
  }
  pemutar.style.willChange='transform,opacity';
  adegan={kecil,r,tinggi,bayang};
  p=buka?1:0;
}
function gambar(x){
  p=x;
  const {kecil:k,r,tinggi,bayang}=adegan;
  pemutar.style.transform=`translateY(${(1-x)*tinggi}px)`;
  pemutar.style.opacity=Math.max(0,Math.min(1,x*5));
  if(bayang){const s=k.width/r.width;bayang.style.transform=`translate(${(k.left-r.left)*(1-x)}px,${(k.top-r.top)*(1-x)}px) scale(${s+(1-s)*x})`}
}
function selesai(tujuan){
  adegan.bayang?.remove();
  pemutar.style.transform=pemutar.style.opacity=pemutar.style.willChange='';
  if(!tujuan)pemutar.classList.remove('penuh');
  const c=$('besar'); c.style.visibility=''; c.offsetWidth; c.style.transition='';
  adegan=null; p=tujuan;
}
// pegas: v = kecepatan awal (satuan p per detik)
function pegas(tujuan,v=0){
  cancelAnimationFrame(raf);
  if(hemat())return selesai(tujuan);
  let t0=performance.now();
  const maju=t=>{
    let dt=Math.max(0,Math.min(.032,(t-t0)/1000)); t0=t;
    for(let i=0;i<4;i++){v+=(320*(tujuan-p)-32*v)*dt/4;p+=v*dt/4}
    if(Math.abs(tujuan-p)<.002&&Math.abs(v)<.05)return selesai(tujuan);
    gambar(p); raf=requestAnimationFrame(maju);
  };
  raf=requestAnimationFrame(maju);
}
function bukaPemutar(){siapAdegan();gambar(p);pegas(1)}
function tutupPemutar(){if(!pemutar.classList.contains('penuh'))return;siapAdegan();gambar(p);pegas(0)}

// ---- geser: samping ganti lagu, bawah tutup ----
let g=null;
const bagianGeser=()=>pemutar.classList.contains('penuh')?[$('besar')]:[$('besar'),pemutar.querySelector('.info')];
pemutar.addEventListener('pointerdown',e=>{
  barusanGeser=false;
  const penuh=pemutar.classList.contains('penuh');
  g=cur!==null&&e.isPrimary&&!e.target.closest('button,input,#panel')&&(!penuh||e.target.closest('#besar,.info'))
    ?{x:e.clientX,y:e.clientY,penuh,arah:'',jejak:[e]}:null;
});
pemutar.addEventListener('pointermove',e=>{
  if(!g)return;
  const dx=e.clientX-g.x, dy=e.clientY-g.y;
  if(!g.arah){
    if(Math.hypot(dx,dy)<8)return;
    g.arah=Math.abs(dx)>Math.abs(dy)?'x':g.penuh&&dy>0?'y':'-';
    if(g.arah==='-')return;
    barusanGeser=true; pemutar.setPointerCapture(e.pointerId);
    if(g.arah==='y'){cancelAnimationFrame(raf);siapAdegan();g.p0=p}
  }
  g.jejak.push(e); if(g.jejak.length>4)g.jejak.shift();
  if(g.arah==='x')for(const el of bagianGeser())el.style.translate=dx+'px';
  if(g.arah==='y')gambar(Math.min(1,g.p0-dy/adegan.tinggi));
});
function lepas(e){
  if(!g)return;
  const {arah,x,jejak}=g, a=jejak[0], dt=Math.max(16,e.timeStamp-a.timeStamp), batal=e.type==='pointercancel';
  g=null;
  if(arah==='y'){
    const v=batal?0:(e.clientY-a.clientY)/dt*1000, tutup=!batal&&(1-p)*adegan.tinggi+v*.2>adegan.tinggi*.3;
    pegas(tutup?0:1,-v/adegan.tinggi);
  }
  if(arah==='x'){
    const dx=batal?0:e.clientX-x, v=(e.clientX-a.clientX)/dt;
    gantiGeser(dx,Math.abs(dx)>60||(Math.abs(dx)>20&&Math.abs(v)>.5&&dx*v>0));
  }
}
pemutar.addEventListener('pointerup',lepas);
pemutar.addEventListener('pointercancel',lepas);
function gantiGeser(dx,ganti){
  const lama=bagianGeser(), jauh=pemutar.classList.contains('penuh')?innerWidth:120, s=Math.sign(dx)||1;
  const gerak=(els,dari,ke,opsi,o=[1,1])=>els.map(el=>{el.style.translate='';return el.animate([{translate:dari+'px',opacity:o[0]},{translate:ke+'px',opacity:o[1]}],opsi)});
  if(hemat()){lama.forEach(el=>el.style.translate='');if(ganti)step(s<0?1:-1);return}
  if(!ganti)return gerak(lama,dx,0,{duration:380,easing:'cubic-bezier(.3,1.4,.5,1)'});
  const keluar=gerak(lama,dx,s*jauh,{duration:170,easing:'ease-in',fill:'forwards'},[1,0]);
  keluar[0].onfinish=()=>{
    step(s<0?1:-1);
    keluar.forEach(a=>a.cancel());
    gerak(bagianGeser(),-s*jauh,0,{duration:320,easing:'cubic-bezier(.2,.9,.25,1)'},[0,1]);
  };
}
