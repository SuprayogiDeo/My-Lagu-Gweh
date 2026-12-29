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
// Satu badan dari pemutar mini sampai layar penuh. Semua ditentukan satu angka p (0 = mini, 1 = penuh),
// jadi buka, tutup, dan geser memakai gerakan yang sama.
const antara=(a,b,t)=>a+(b-a)*t, batas=x=>Math.max(0,Math.min(1,x));
function mulaiTarik(){
  const sudah=pemutar.classList.contains('penuh'), bayang=salinMini(), diMini=bayang.getBoundingClientRect();
  const sm=bayang.querySelector('#besar'), cm=sm.getBoundingClientRect();
  // bilah bawah yang menciut menggeser mini player lewat translate; geseran itu harus ikut disimpan
  const geserAwal=parseFloat(getComputedStyle(bayang).translate.split(' ')[1])||0;
  pemutar.classList.add('penuh','gerak'); pemutar.scrollTop=0;
  const r=pemutar.getBoundingClientRect(), b=$('besar'), cb=b.getBoundingClientRect();
  sm.style.visibility='hidden';
  // salinan mini harus di atas lembar (z-index footer 5), kalau tidak judul dan tombolnya tertutup
  Object.assign(bayang.style,{zIndex:6,background:'none',border:'0',boxShadow:'none',backdropFilter:'none',webkitBackdropFilter:'none'});
  const isi=[...pemutar.children].filter(n=>n!==b&&n.id!=='latar');
  lembarTurun={geserAwal,sudah,bayang,b,isi,rm:diMini,cm,cb,r,jarak:Math.max(1,diMini.top-r.top),p:sudah?1:0,p0:sudah?1:0,v:0,raf:0};
  gambar();
}
function gambar(){
  const l=lembarTurun, {rm,cm,cb,r}=l, p=batas(l.p), atas=(1-p)*l.jarak;
  // lengkung mengecil pelan menuju puncak, tidak melurus mendadak
  const bulat=antara(30,36,p)*batas((1-p)/.25);
  pemutar.style.clipPath=`inset(${atas}px ${(1-p)*(r.right-rm.right)}px ${(1-p)*(r.bottom-rm.bottom)}px ${(1-p)*(rm.left-r.left)}px round ${bulat}px)`;
  const q=Math.max(0,Math.min(1.08,l.p));
  const x=antara(cm.left+cm.width/2,cb.left+cb.width/2,p), y=r.top+atas+antara(cm.top+cm.height/2-rm.top,cb.top+cb.height/2-r.top,p);
  l.b.style.translate=`${x-(cb.left+cb.width/2)}px ${y-(cb.top+cb.height/2)}px`;
  l.b.style.scale=antara(cm.width/cb.width,1,q);
  for(const n of l.isi){n.style.translate=`0 ${atas}px`;n.style.opacity=batas((p-.35)/.55)}
  l.bayang.style.translate=`0 ${atas-l.jarak+l.geserAwal}px`; l.bayang.style.opacity=1-batas(p*6);
}
// geser = perpindahan jari sejak mulai (positif ke bawah)
function tarik(geser){
  const l=lembarTurun;
  const p=l.p0-geser/l.jarak;
  l.p=p>1?1+Math.min(.6,p-1)*.12:Math.max(0,p); gambar(); // lewat puncak terasa lentur
}
// pegas; v = kecepatan awal dalam p per detik
function jalankan(buka,v=0){
  const l=lembarTurun, tuju=buka?1:0;
  l.beres=()=>{
    cancelAnimationFrame(l.raf);
    if(!buka)pemutar.classList.remove('penuh');
    pemutar.classList.remove('gerak'); pemutar.style.clipPath='';
    for(const n of [l.b,...l.isi])n.style.translate=n.style.scale=n.style.opacity='';
    l.bayang.remove(); lembarTurun=null; clearTimeout(l.jaga);
    // warna penuh memudar ke kaca, tidak berganti mendadak
    if(!buka&&!hemat())pemutar.animate([{backgroundColor:getComputedStyle(pemutar).getPropertyValue('--c1')||'#333',offset:0}],{duration:360,easing:'ease-out'});
    // Safari kadang tidak menggambar ulang kaca buram mini player: paksa sekali
    if(!buka){pemutar.style.webkitBackdropFilter=pemutar.style.backdropFilter='none';
      requestAnimationFrame(()=>requestAnimationFrame(()=>pemutar.style.webkitBackdropFilter=pemutar.style.backdropFilter=''))}
  };
  l.jaga=setTimeout(()=>lembarTurun===l&&l.beres(),1200); // kalau animasi macet, tetap diselesaikan
  if(hemat())return l.beres();
  l.v=v; let lalu=performance.now();
  const detak=w=>{
    const dt=Math.max(0,Math.min(.032,(w-lalu)/1000)); lalu=w;
    for(let i=0;i<4;i++){l.v+=(260*(tuju-l.p)-(buka?27:32)*l.v)*dt/4;l.p+=l.v*dt/4}
    if(Math.abs(tuju-l.p)<.002&&Math.abs(l.v)<.02)return l.beres();
    gambar(); l.raf=requestAnimationFrame(detak);
  };
  l.raf=requestAnimationFrame(detak);
}
// v = kecepatan jari saat dilepas (px per detik, positif ke bawah)
function lepasTarik(v,batal){
  const l=lembarTurun;
  // sentakan mengikuti arahnya; dilepas pelan memilih posisi terdekat
  jalankan(batal?l.sudah:Math.abs(v)>400?v<0:l.p>.5,batal?0:-v/l.jarak);
}
function bukaPemutar(){
  if(lembarTurun||pemutar.classList.contains('penuh'))return;
  mulaiTarik(); jalankan(true);
}
function tutupPemutar(){
  lembarTurun?.beres?.();
  if(!pemutar.classList.contains('penuh'))return;
  mulaiTarik(); jalankan(false);
}

// ---- geser: samping ganti lagu, bawah tutup ----
let g=null;
const AMBANG_GESER=10, DOMINASI_GESER=1.18;
const bagianGeser=()=>pemutar.classList.contains('penuh')?[$('besar')]:[$('besar'),pemutar.querySelector('.info')];
pemutar.addEventListener('pointerdown',e=>{
  barusanGeser=false;
  if(lembarTurun&&lembarTurun.raf&&e.isPrimary&&!g&&!e.target.closest('button,input')){
    const l=lembarTurun; cancelAnimationFrame(l.raf); clearTimeout(l.jaga); l.raf=0; l.p0=l.p;
    g={id:e.pointerId,x:e.clientX,y:e.clientY,y0:e.clientY,lastX:e.clientX,lastY:e.clientY,penuh:true,arah:'y',jejak:[e]};
    barusanGeser=true; try{pemutar.setPointerCapture(e.pointerId)}catch{}
    return;
  }
  const penuh=pemutar.classList.contains('penuh');
  const kontrol=penuh
    ?'button:not(#tutup),input,textarea,select,a,[data-no-player-swipe],#daftarAntre'+(pemutar.classList.contains('lirik')?',#panel':'')
    :'button,input,textarea,select,a,[data-no-player-swipe],#panel';
  const mouseUtama=e.pointerType!=='mouse'||e.button===0;
  g=cur!==null&&e.isPrimary&&mouseUtama&&!lembarTurun&&!document.body.classList.contains('cu-active')&&!e.target.closest(kontrol)
    ?{id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,penuh,arah:'',jejak:[e]}:null;
});
pemutar.addEventListener('pointermove',e=>{
  if(!g||e.pointerId!==g.id)return;
  const dx=e.clientX-g.x, dy=e.clientY-g.y, ax=Math.abs(dx), ay=Math.abs(dy);
  g.lastX=e.clientX;g.lastY=e.clientY;
  if(!g.arah){
    const jarak=Math.hypot(dx,dy);
    if(jarak<AMBANG_GESER)return;
    // Kunci sumbu hanya ketika arahnya jelas dominan; diagonal ringan tidak memicu aksi keliru.
    if(ax>ay*DOMINASI_GESER)g.arah=e.target.closest('#pegang')?'-':'x';
    else if(ay>ax*DOMINASI_GESER)g.arah=(g.penuh?dy>0:dy<0)?'y':'-';
    else if(jarak<18)return;
    else{g=null;return}
    if(g.arah==='-')return;
    barusanGeser=true;
    try{pemutar.setPointerCapture(e.pointerId)}catch{g=null;return}
    if(g.arah==='y'){mulaiTarik();g.y0=g.penuh?e.clientY:g.y}
  }
  g.jejak.push(e); if(g.jejak.length>4)g.jejak.shift();
  if(g.arah==='x')for(const el of bagianGeser())el.style.translate=dx+'px';
  if(g.arah==='y')tarik(e.clientY-g.y0);
});
function lepas(e){
  if(!g||e.pointerId!==g.id)return;
  const {arah,x,jejak,lastX}=g, a=jejak[0], dt=Math.max(16,e.timeStamp-a.timeStamp), batal=e.type==='pointercancel';
  const akhirX=batal?lastX:e.clientX, finY=batal?g.lastY:e.clientY;
  g=null;
  // Gestur yang dibatalkan kembali ke posisi awal; jalur horizontal tetap memantul halus ke tempatnya.
  if(arah==='y')lepasTarik(batal?0:(finY-a.clientY)/dt*1000,batal);
  if(arah==='x'){
    const dx=akhirX-x, v=(akhirX-a.clientX)/dt;
    const lanjut=!batal&&(Math.abs(dx)>60||(Math.abs(dx)>20&&Math.abs(v)>.5&&dx*v>0));
    gantiGeser(dx,lanjut);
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
function usai(e){
  if(!t?.aktif){t=null;return}
  const a=t.jejak[0], z=t.jejak.at(-1);
  t=null;
  // Interupsi sistem/browser tidak boleh menutup pemutar; kembalikan lembar ke posisi asal.
  if(e.type==='touchcancel'){lepasTarik(0,true);return}
  const v=a&&z?(z[0]-a[0])/Math.max(16,z[1]-a[1])*1000:0;
  lepasTarik(v,false);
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

// ganti lagu: sampul baru muncul lembut, tidak berkedip
audio.addEventListener('loadstart',()=>{
  if(hemat()||lembarTurun||!pemutar.classList.contains('penuh'))return;
  $('besar').animate([{opacity:.3,scale:.94},{opacity:1,scale:1}],{duration:420,easing:'cubic-bezier(.32,.72,0,1)'});
});
