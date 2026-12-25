// status tombol untuk ikon
audio.addEventListener('play',()=>document.body.classList.add('jalan'));
audio.addEventListener('pause',()=>document.body.classList.remove('jalan'));
const tandaUlang=()=>$('ulang').classList.toggle('satu',$('ulang').textContent==='Ulang 1');
new MutationObserver(tandaUlang).observe($('ulang'),{childList:true}); tandaUlang();
for(const [id,n] of [['acak','Acak'],['ulang','Ulang'],['tbLirik','Lirik'],['tbAntre','Antrean']])$(id).setAttribute('aria-label',n);

// pemutar <-> lirik: sampul dan judul meluncur ke tempat barunya
const gantiLirik=$('tbLirik').onclick;
$('tbLirik').onclick=e=>{
  const bagian=()=>[$('besar'),pemutar.querySelector('.info')], awal=bagian().map(x=>x.getBoundingClientRect());
  gantiLirik.call($('tbLirik'),e);
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  bagian().forEach((el,i)=>{
    const a=awal[i], b=el.getBoundingClientRect(); if(!a.width||!b.width)return;
    const s=i?1:a.width/b.width;
    el.animate([{transformOrigin:'0 0',translate:`${a.left-b.left}px ${a.top-b.top}px`,scale:s},{transformOrigin:'0 0',translate:'0 0',scale:1}],{duration:450,easing:'cubic-bezier(.2,.9,.25,1)'});
  });
  if(pemutar.classList.contains('lirik'))$('panel').animate([{opacity:0,translate:'0 40px'},{opacity:1,translate:'0 0'}],{duration:450,easing:'cubic-bezier(.2,.9,.25,1)'});
};
pemutar.addEventListener('click',e=>{if(pemutar.classList.contains('penuh')&&pemutar.classList.contains('lirik')&&e.target.closest('#besar')&&!barusanGeser)$('tbLirik').click()});

// PC: volume dan tombol keyboard
const vol=Object.assign(document.createElement('input'),{id:'volume',type:'range',min:0,max:1,step:.01,value:audio.volume});
vol.setAttribute('aria-label','Volume'); vol.oninput=()=>audio.volume=vol.value; pemutar.querySelector('.alat').append(vol);
document.addEventListener('keydown',e=>{
  if(e.target.closest('input,textarea,button,dialog')||e.ctrlKey||e.metaKey||e.altKey||cur===null)return;
  if(e.code==='Space'){e.preventDefault();toggle()}
  if(e.code==='ArrowRight'){e.preventDefault();audio.currentTime+=5}
  if(e.code==='ArrowLeft'){e.preventDefault();audio.currentTime-=5}
});

// ---- halaman lirik: kontrol memudar sendiri (khusus layar HP) ----
const bawah=$('bawah'), sempit=matchMedia('(max-width:899px)');
let waktuKontrol, disentuh=false, diLirikTadi=false, y0=null;
const diLirik=()=>sempit.matches&&pemutar.classList.contains('penuh')&&pemutar.classList.contains('lirik');
const tersembunyi=()=>pemutar.classList.contains('sembunyi');
function jadwalSembunyi(){
  clearTimeout(waktuKontrol);
  if(diLirik()&&!audio.paused&&!disentuh&&!tersembunyi())waktuKontrol=setTimeout(()=>{if(!audio.paused)sembunyikan()},3000);
}
function sembunyikan(){
  clearTimeout(waktuKontrol);
  if(!diLirik()||samakan||tersembunyi())return; // saat "Samakan", ketukan baris harus langsung kena
  bawah.style.setProperty('--tb',bawah.scrollHeight+'px'); bawah.offsetHeight;
  pemutar.classList.add('sembunyi');
}
function tampilkan(){pemutar.classList.remove('sembunyi');jadwalSembunyi()}
new MutationObserver(()=>{const kini=diLirik();if(kini!==diLirikTadi){diLirikTadi=kini;tampilkan()}}).observe(pemutar,{attributes:true,attributeFilter:['class']});
sempit.addEventListener('change',()=>{diLirikTadi=diLirik();tampilkan()});
audio.addEventListener('play',jadwalSembunyi);
// jeda singkat saat ganti lagu tidak dihitung sebagai "dijeda"
audio.addEventListener('pause',()=>setTimeout(()=>{if(audio.paused)tampilkan()},400));
// arah jari dibaca dari sentuhan, jadi gulir otomatis lirik tidak berpengaruh
pemutar.addEventListener('touchstart',e=>{
  disentuh=true; clearTimeout(waktuKontrol);
  y0=e.target.closest('#panel')?e.touches[0].clientY:null;
},{passive:true});
pemutar.addEventListener('touchmove',e=>{
  if(y0===null||!diLirik())return;
  const y=e.touches[0].clientY, dy=y-y0;
  if(Math.abs(dy)<10)return;
  dy<0?sembunyikan():tampilkan(); y0=y; // jari naik = membaca ke bawah
},{passive:true});
for(const t of ['touchend','touchcancel'])pemutar.addEventListener(t,e=>{if(!e.touches.length){disentuh=false;jadwalSembunyi()}},{passive:true});
// ketukan pertama saat tersembunyi hanya memunculkan kontrol
pemutar.addEventListener('click',e=>{
  if(!tersembunyi())return void setTimeout(jadwalSembunyi);
  e.stopPropagation(); e.preventDefault(); tampilkan();
},true);

// ---- perpindahan halus: tampilan lama memudar ke yang baru (View Transitions) ----
// browser lama (mis. iOS di bawah 18) tetap memakai animasi sebelumnya
function halus(jenis,ubah){
  if(!document.startViewTransition||matchMedia('(prefers-reduced-motion:reduce)').matches)return ubah();
  const akar=document.documentElement;
  akar.classList.remove('vt-tab','vt-pemutar'); akar.classList.add(jenis);
  const t=document.startViewTransition(()=>{
    ubah();
    // animasi lama dibatalkan supaya tidak dobel dengan transisi
    for(const el of [$('lagu'),$('panel'),$('besar'),$('antrean'),pemutar.querySelector('.info')])el.getAnimations().forEach(a=>a.cancel());
  });
  // tampilan baru berubah sesudah klik selesai, jadi riwayat tombol "kembali" dicatat di sini
  t.updateCallbackDone.then(()=>{for(let n=history.state?.n||0;n<lapisan()+1;)history.pushState({n:++n},'')},()=>{});
  t.ready.catch(()=>{});
  t.finished.finally(()=>akar.classList.remove(jenis));
}
const bukaTanpaTransisi=buka;
buka=v=>v===view?bukaTanpaTransisi(v):halus('vt-tab',()=>bukaTanpaTransisi(v));
for(const id of ['tbLirik','tbAntre']){
  const lama=$(id).onclick;
  $(id).onclick=e=>halus('vt-pemutar',()=>lama.call($(id),e));
}
