// Animasi pemutar: satu nilai p (0 = mini, 1 = penuh) untuk buka, tarik, dan tutup
const hemat=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
let p=0, raf=0, adegan=null;
function siapAdegan(){
  if(adegan)return;
  pemutar.classList.add('gerak'); // efek berat dimatikan selama bergerak
  const buka=pemutar.classList.contains('penuh');
  pemutar.classList.remove('penuh');
  const kecil=$('besar').getBoundingClientRect(), tinggi=pemutar.getBoundingClientRect().top;
  // isi panel (ratusan baris) dilepas sebentar: menyalinnya yang bikin tersendat
  const mini=pemutar.cloneNode(false);
  for(const n of pemutar.children)mini.append(n.cloneNode(!['panel','antrean','latar'].includes(n.id)));
  mini.style.cssText='pointer-events:none;z-index:5;opacity:0';
  mini.querySelector('#besar').style.visibility='hidden';
  pemutar.classList.add('penuh');
  document.body.append(mini);
  pemutar.style.borderRadius='28px 28px 0 0';
  const c=$('besar'); c.style.transition='none'; pemutar.scrollTop=0;
  const r=c.getBoundingClientRect();
  let bayang=null;
  if(r.width){ // mode lirik tidak menampilkan sampul
    bayang=c.cloneNode(true); bayang.removeAttribute('id');
    bayang.style.cssText+=`;position:fixed;margin:0;z-index:6;pointer-events:none;transform-origin:0 0;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px;border-radius:12px;font-size:4rem;will-change:transform`;
    document.body.append(bayang); c.style.visibility='hidden';
  }
  pemutar.style.willChange='transform,opacity';
  adegan={kecil,r,tinggi,bayang,mini};
  p=buka?1:0;
}
function gambar(x){
  p=x;
  const {kecil:k,r,tinggi,bayang,mini}=adegan;
  mini.style.opacity=Math.max(0,Math.min(1,1-x*4));
  pemutar.style.transform=`translateY(${(1-x)*tinggi}px)`;
  pemutar.style.opacity=Math.max(0,Math.min(1,x*3));
  if(bayang){const s=k.width/r.width;bayang.style.transform=`translate(${(k.left-r.left)*(1-x)}px,${(k.top-r.top)*(1-x)}px) scale(${s+(1-s)*x})`}
}
function selesai(tujuan){
  adegan.bayang?.remove(); adegan.mini.remove();
  pemutar.classList.remove('gerak');
  pemutar.style.borderRadius='';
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
    for(let i=0;i<4;i++){v+=(220*(tujuan-p)-30*v)*dt/4;p=Math.max(0,p+v*dt/4)}
    if(Math.abs(tujuan-p)<.002&&Math.abs(v)<.05)return selesai(tujuan);
    gambar(p); raf=requestAnimationFrame(maju);
  };
  raf=requestAnimationFrame(maju);
}
function bukaPemutar(){siapAdegan();gambar(p);pegas(1)}
function tutupPemutar(){if(!pemutar.classList.contains('penuh'))return;siapAdegan();gambar(p);pegas(0)}

// ---- tarik turun: seluruh pemutar mengikuti jari sebagai satu lembar ----
// tanpa salinan atau pengukuran ulang; lepasannya dijalankan browser (WAAPI), bukan rAF
let lembarTurun=null;
function mulaiTarik(){
  cancelAnimationFrame(raf); if(adegan)selesai(1);
  pemutar.classList.add('gerak');
  pemutar.style.borderRadius='28px 28px 0 0'; pemutar.style.willChange='transform';
  lembarTurun={tinggi:pemutar.offsetHeight,dy:0};
}
function tarik(dy){
  lembarTurun.dy=Math.max(0,dy);
  pemutar.style.transform=`translateY(${lembarTurun.dy}px)`;
}
// v = kecepatan jari saat dilepas (px per detik)
function lepasTarik(v,batal){
  const {tinggi,dy}=lembarTurun;
  const tutup=!batal&&(Math.abs(v)>400?v>0:dy>tinggi*.5), ke=tutup?tinggi:0;
  const beres=()=>{
    if(tutup)pemutar.classList.remove('penuh');
    pemutar.classList.remove('gerak');
    pemutar.style.transform=pemutar.style.borderRadius=pemutar.style.willChange='';
    lembarTurun=null; p=tutup?0:1;
    if(tutup&&!hemat())pemutar.animate([{opacity:0,translate:'0 24px'},{opacity:1,translate:'0 0'}],{duration:220,easing:'ease-out'});
  };
  if(hemat())return beres();
  // kurva ini berangkat 4x kecepatan rata-rata: durasinya disamakan dengan sentakan jari
  const durasi=Math.max(220,Math.min(420,4000*Math.abs(ke-dy)/(Math.abs(v)||1)));
  const a=pemutar.animate([{transform:`translateY(${dy}px)`},{transform:`translateY(${ke}px)`}],{duration:durasi,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'});
  a.onfinish=()=>{beres();a.cancel()};
}

// ---- geser: samping ganti lagu, bawah tutup ----
let g=null;
const bagianGeser=()=>pemutar.classList.contains('penuh')?[$('besar')]:[$('besar'),pemutar.querySelector('.info')];
pemutar.addEventListener('pointerdown',e=>{
  barusanGeser=false;
  const penuh=pemutar.classList.contains('penuh');
  // pemutar penuh bisa ditarik dari mana saja, kecuali kontrol dan daftar yang bisa digulir
  const dikecualikan=!penuh?'button,input,#panel':'button:not(#tutup),input,#daftarAntre'+(pemutar.classList.contains('lirik')?',#panel':'');
  g=cur!==null&&e.isPrimary&&!lembarTurun&&!e.target.closest(dikecualikan)
    ?{x:e.clientX,y:e.clientY,penuh,arah:'',jejak:[e]}:null;
});
pemutar.addEventListener('pointermove',e=>{
  if(!g)return;
  const dx=e.clientX-g.x, dy=e.clientY-g.y;
  if(!g.arah){
    if(Math.hypot(dx,dy)<8)return;
    g.arah=Math.abs(dx)>Math.abs(dy)?(e.target.id==='pegang'?'-':'x'):g.penuh&&dy>0?'y':'-';
    if(g.arah==='-')return;
    barusanGeser=true; pemutar.setPointerCapture(e.pointerId);
    if(g.arah==='y'){mulaiTarik();g.y0=e.clientY}
  }
  g.jejak.push(e); if(g.jejak.length>4)g.jejak.shift();
  if(g.arah==='x')for(const el of bagianGeser())el.style.translate=dx+'px';
  if(g.arah==='y')tarik(e.clientY-g.y0);
});
function lepas(e){
  if(!g)return;
  const {arah,x,jejak}=g, a=jejak[0], dt=Math.max(16,e.timeStamp-a.timeStamp), batal=e.type==='pointercancel';
  g=null;
  // sentakan mengikuti arahnya; dilepas pelan mengikuti separuh layar
  if(arah==='y')lepasTarik(batal?0:(e.clientY-a.clientY)/dt*1000,batal);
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

// daftar antrean sudah paling atas: tarik turun menutup pemutar
let t=null;
const daftarA=$('daftarAntre');
daftarA.addEventListener('touchstart',e=>{
  const s=e.touches[0];
  t=daftarA.scrollTop<=0&&e.touches.length===1&&!lembarTurun&&!e.target.closest('i')&&pemutar.classList.contains('penuh')?{x:s.clientX,y:s.clientY,aktif:false,jejak:[]}:null;
},{passive:true});
daftarA.addEventListener('touchmove',e=>{
  if(!t)return;
  const s=e.touches[0], dy=s.clientY-t.y;
  if(!t.aktif){
    if(dy<=0||Math.abs(s.clientX-t.x)>dy){t=null;return}
    e.preventDefault();
    if(dy<8)return;
    t.aktif=true; mulaiTarik(); t.y0=s.clientY;
  }else e.preventDefault();
  t.jejak.push([s.clientY,e.timeStamp]); if(t.jejak.length>4)t.jejak.shift();
  tarik(s.clientY-t.y0);
},{passive:false});
function usai(){
  if(!t?.aktif){t=null;return}
  const a=t.jejak[0], z=t.jejak.at(-1), v=(z[0]-a[0])/Math.max(16,z[1]-a[1])*1000;
  t=null; lepasTarik(v,false);
}
daftarA.addEventListener('touchend',usai);
daftarA.addEventListener('touchcancel',usai);

// pegangan di atas antrean: ketuk juga menutup
$('pegang').onclick=()=>{if(!barusanGeser)tutupPemutar()};
$('pegang').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();tutupPemutar()}};

// ---- menu, antrean, buat playlist: tarik turun untuk menutup ----
const lembar=$('menu');
let l=null;
lembar.addEventListener('touchstart',e=>{
  const t=e.touches[0];
  l=e.touches.length===1&&!e.target.closest('i,textarea,input:not([type=checkbox])')?{x:t.clientX,y:t.clientY,t:e.timeStamp,atas:lembar.scrollTop<=0,d:0,aktif:false}:null;
},{passive:true});
lembar.addEventListener('touchmove',e=>{
  if(!l)return;
  const dx=e.touches[0].clientX-l.x, dy=e.touches[0].clientY-l.y;
  if(!l.aktif){
    if(Math.hypot(dx,dy)<6)return;
    if(!l.atas||dy<=Math.abs(dx))return l=null;
    l.aktif=true; lembar.style.transition='none';
  }
  e.preventDefault(); l.d=Math.max(0,dy); lembar.style.transform=`translateY(${l.d}px)`;
},{passive:false});
function lepasLembar(e){
  if(!l?.aktif)return l=null;
  const tutup=e.type==='touchend'&&(l.d>120||(l.d>40&&l.d/(e.timeStamp-l.t)>.5));
  l=null; lembar.style.transition=''; lembar.offsetWidth; lembar.style.transform='';
  if(tutup)lembar.close();
}
lembar.addEventListener('touchend',lepasLembar);
lembar.addEventListener('touchcancel',lepasLembar);
// isi layar berganti (langkah playlist) dengan pudar halus
new MutationObserver(()=>{if(lembar.open&&!hemat()&&lembar.className==='layar')for(const e of lembar.children)e.animate([{opacity:0},{opacity:1}],220)}).observe(lembar,{childList:true});
