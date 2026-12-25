// Animasi pemutar: seluruh pemutar penuh naik dan turun sebagai satu lembar
const hemat=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
// selama lembar bergerak: {tinggi, dy (jarak dari atas), bayang (pemutar mini di belakangnya)}
let lembarTurun=null;
// salinan pemutar mini supaya tempatnya tidak kosong; daftar panjang tidak ikut disalin
function salinMini(){
  const m=pemutar.cloneNode(false); m.className=pemutar.classList.contains('main')?'main':'';
  m.removeAttribute('style'); m.style.pointerEvents='none';
  for(const n of pemutar.children)if(!['panel','antrean','latar','bawah'].includes(n.id))m.append(n.cloneNode(true));
  const k=pemutar.querySelector('.kontrol'); if(k)m.append(k.cloneNode(true));
  m.setAttribute('aria-hidden','true'); m.inert=true;
  document.body.append(m); return m;
}
function mulaiTarik(){
  const sudah=pemutar.classList.contains('penuh');
  // dari mini: lembar berangkat dari posisi pemutar mini, mengikuti jari
  const awal=sudah?0:pemutar.getBoundingClientRect().top;
  const bayang=salinMini();
  pemutar.classList.add('penuh','gerak'); pemutar.scrollTop=0;
  pemutar.style.borderRadius='28px 28px 0 0'; pemutar.style.willChange='transform';
  lembarTurun={tinggi:pemutar.offsetHeight,awal,dy:awal,sudah,bayang};
  tarik(0);
}
// geser = perpindahan jari sejak mulai (positif ke bawah)
function tarik(geser){
  const l=lembarTurun;
  l.dy=Math.max(0,Math.min(l.tinggi,l.awal+geser));
  pemutar.style.transform=`translateY(${l.dy}px)`;
  pemutar.classList.toggle('naik',!l.sudah||l.dy<30); // masih menutupi area poni?
}
function jalankan(buka,v){
  const l=lembarTurun, ke=buka?0:l.tinggi;
  l.beres=()=>{
    if(!buka)pemutar.classList.remove('penuh');
    clearTimeout(l.waktu); pemutar.classList.remove('gerak','naik');
    pemutar.style.transform=pemutar.style.borderRadius=pemutar.style.willChange='';
    l.bayang.remove(); l.animasi?.cancel(); l.sudut?.cancel(); lembarTurun=null;
  };
  if(hemat())return l.beres();
  // melambatnya landai supaya tidak seperti berhenti di dekat poni;
  // kurva berangkat 2x kecepatan rata-rata, durasinya disamakan dengan sentakan jari
  const durasi=v?Math.max(220,Math.min(340,2000*Math.abs(ke-l.dy)/Math.abs(v))):320;
  l.animasi=pemutar.animate([{transform:`translateY(${l.dy}px)`},{transform:`translateY(${ke}px)`}],{duration:durasi,easing:'cubic-bezier(.33,.66,.5,1)',fill:'forwards'});
  if(buka){
    // sudut melurus dan warna status bar berganti sambil naik, bukan sesudah sampai
    l.sudut=pemutar.animate([{borderRadius:'28px 28px 0 0'},{borderRadius:'0px'}],{duration:durasi*.4,delay:durasi*.6,fill:'forwards'});
    l.waktu=setTimeout(()=>pemutar.classList.add('naik'),durasi*.65);
  }else l.waktu=setTimeout(()=>pemutar.classList.remove('naik'),durasi*.1);
  l.animasi.onfinish=l.beres;
}
// v = kecepatan jari saat dilepas (px per detik, positif ke bawah)
function lepasTarik(v,batal){
  const l=lembarTurun;
  // sentakan mengikuti arahnya; dilepas pelan mengikuti jarak
  const buka=batal?l.sudah:Math.abs(v)>400?v<0:l.dy<l.tinggi*(l.sudah?.5:.7);
  jalankan(buka,v);
}
// ketuk: pemutar mini melebar jadi layar penuh (dan sebaliknya); warnanya sudah sampai atas sejak awal
function morf(buka){
  const l=lembarTurun, b=$('besar');
  pemutar.style.transform=pemutar.style.borderRadius='';
  const rm=l.bayang.getBoundingClientRect(), cm=l.bayang.querySelector('#besar').getBoundingClientRect(), r=pemutar.getBoundingClientRect(), cb=b.getBoundingClientRect();
  const anim=[], beres=()=>{
    if(!buka)pemutar.classList.remove('penuh');
    pemutar.classList.remove('gerak','naik'); pemutar.style.willChange='';
    anim.forEach(a=>a.cancel()); l.bayang.remove(); lembarTurun=null;
  };
  l.beres=beres;
  if(hemat())return beres();
  pemutar.classList.add('naik');
  const opsi={duration:420,easing:'cubic-bezier(.32,.72,0,1)',fill:'both',direction:buka?'normal':'reverse'};
  // 'reverse' juga membalik kurva; saat menutup dipakai urutan bingkai terbalik
  const gerak=(el,f,o={})=>anim.push(el.animate(buka?f:[...f].reverse(),{...opsi,...o,direction:'normal'}));
  gerak(pemutar,[{clipPath:`inset(${rm.top-r.top}px ${r.right-rm.right}px ${r.bottom-rm.bottom}px ${rm.left-r.left}px round 30px)`},{clipPath:'inset(0px 0px 0px 0px round 0px)'}]);
  gerak(b,[{transformOrigin:'0 0',transform:`translate(${cm.left-cb.left}px,${cm.top-cb.top}px) scale(${cm.width/cb.width})`},{transformOrigin:'0 0',transform:'none'}]);
  for(const n of pemutar.children)if(n!==b&&n.id!=='latar')gerak(n,[{opacity:0},{opacity:1}],buka?{duration:260,delay:120}:{duration:160});
  if(!buka)l.waktu=setTimeout(()=>pemutar.classList.remove('naik'),120);
  anim[0].onfinish=beres;
}
function bukaPemutar(){
  if(lembarTurun||pemutar.classList.contains('penuh'))return;
  mulaiTarik(); morf(true);
}
function tutupPemutar(){
  lembarTurun?.beres?.();
  if(!pemutar.classList.contains('penuh'))return;
  mulaiTarik(); morf(false);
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
    // penuh: tarik ke bawah menutup; mini: geser ke atas membuka
    g.arah=Math.abs(dx)>Math.abs(dy)?(e.target.id==='pegang'?'-':'x'):(g.penuh?dy>0:dy<0)?'y':'-';
    if(g.arah==='-')return;
    barusanGeser=true; pemutar.setPointerCapture(e.pointerId);
    if(g.arah==='y'){mulaiTarik();g.y0=g.penuh?e.clientY:g.y}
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
