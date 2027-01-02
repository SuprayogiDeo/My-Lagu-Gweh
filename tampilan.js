// status tombol untuk ikon
audio.addEventListener('play',()=>document.body.classList.add('jalan'));
audio.addEventListener('pause',()=>document.body.classList.remove('jalan'));

// Satu sumber status untuk ikon, pembaca layar, dan indikator buffering pemutar.
const tombolPutar=$('play');
const labelStatusPutar={
  idle:'Play',loading:'Loading song',playing:'Pause',paused:'Play',
  buffering:'Loading song',error:'Try playing again',ended:'Play again'
};
function statusPutar(status){
  tombolPutar.dataset.state=status;
  tombolPutar.classList.toggle('memuat',status==='buffering'||status==='loading');
  tombolPutar.setAttribute('aria-label',labelStatusPutar[status]||'Play');
  tombolPutar.title=labelStatusPutar[status]||'Play';
  tombolPutar.setAttribute('aria-pressed',String(status==='playing'||status==='buffering'||status==='loading'));
  if(status==='buffering'||status==='loading')tombolPutar.setAttribute('aria-busy','true');
  else tombolPutar.removeAttribute('aria-busy');
}
statusPutar(cur===null?'idle':audio.paused?'paused':'playing');
audio.addEventListener('play',()=>statusPutar('loading'));
audio.addEventListener('waiting',()=>{if(!audio.paused)statusPutar('buffering')});
audio.addEventListener('stalled',()=>{if(!audio.paused&&audio.readyState<3)statusPutar('buffering')});
// 'stalled' bisa muncul saat lagu masih jalan dari cadangan: kalau waktunya bergerak, berarti sedang diputar
let detikTadi=0;
audio.addEventListener('timeupdate',()=>{
  if(tombolPutar.classList.contains('memuat')&&!audio.paused&&audio.readyState>=3&&audio.currentTime>detikTadi)statusPutar('playing');
  detikTadi=audio.currentTime;
});
audio.addEventListener('playing',()=>statusPutar('playing'));
audio.addEventListener('pause',()=>statusPutar(cur===null?'idle':'paused'));
audio.addEventListener('ended',()=>{if(audio.paused)statusPutar('ended')});
audio.addEventListener('error',()=>statusPutar('error'));
const tandaUlang=()=>$('ulang').classList.toggle('satu',$('ulang').textContent==='Repeat one');
new MutationObserver(tandaUlang).observe($('ulang'),{childList:true}); tandaUlang();
for(const [id,n] of [['acak','Shuffle'],['ulang','Repeat'],['tbLirik','Lyrics'],['tbAntre','Queue']])$(id).setAttribute('aria-label',n);

// Status panel lirik/antrean diumumkan sebagai tombol toggle untuk pembaca layar.
function sinkronPanelTekan(){
  $('tbLirik').setAttribute('aria-pressed',String(pemutar.classList.contains('lirik')));
  $('tbAntre').setAttribute('aria-pressed',String(pemutar.classList.contains('antrean')));
}
new MutationObserver(sinkronPanelTekan).observe(pemutar,{attributes:true,attributeFilter:['class']});
sinkronPanelTekan();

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

// ---- perpindahan halus: sampul, judul, dan tombol meluncur dari posisi lama ke posisi baru ----
const LENTUR=CSS.supports('animation-timing-function','linear(0, 1)')
  ?'linear(0,.03 2%,.17 7%,.45 14%,.69 22%,.85 31%,.94 42%,.98 55%,1)':'cubic-bezier(.32,.72,0,1)';
let sedangPindah=false, antreanHalus=[];
function prosesAntreanHalus(){
  if(sedangPindah||!antreanHalus.length)return;
  const berikut=antreanHalus.shift();
  halus(berikut.jenis,berikut.ubah);
  if(!sedangPindah)prosesAntreanHalus();
}
function halus(jenis,ubah){
  // Simpan ketukan selama transisi berjalan, lalu jalankan berurutan agar aksi terakhir tidak hilang.
  if(sedangPindah){antreanHalus.push({jenis,ubah});return}
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return ubah();
  const akar=document.documentElement, panelBesar=[$('panel'),$('antrean')];
  const bagian=()=>[$('besar'),pemutar.querySelector('.info'),$('bawah')];
  const selesai=()=>{
    akar.classList.remove(jenis);sedangPindah=false;
    prosesAntreanHalus();
  };
  // sampul yang disembunyikan (antrean) mengecil ke pojok, tidak hilang begitu saja
  const hantu=a=>{
    const img=$('besar').querySelector('img'); if(!img)return;
    const h=img.cloneNode(); h.alt=''; h.setAttribute('aria-hidden','true');
    Object.assign(h.style,{position:'fixed',left:a.x+'px',top:a.y+'px',width:a.width+'px',height:a.height+'px',objectFit:'cover',borderRadius:'12px',zIndex:9,pointerEvents:'none'});
    document.body.append(h);
    h.animate([{translate:'0 0',scale:1,opacity:1},{translate:`${24-a.x-a.width/2}px ${70-a.y-a.height/2}px`,scale:.16,opacity:0}],{duration:420,easing:LENTUR,fill:'forwards'});
    setTimeout(()=>h.remove(),450);
  };
  const ganti=()=>{
    const awal=bagian().map(e=>e.getBoundingClientRect());
    akar.classList.add(jenis); ubah();
    for(const e of [...panelBesar,$('besar'),pemutar.querySelector('.info')])e.getAnimations().forEach(a=>a.cancel());
    bagian().forEach((e,i)=>{
      const a=awal[i], b=e.getBoundingClientRect(), opsi={duration:520,easing:LENTUR};
      if(!i&&a.width&&!b.width)return void hantu(a);
      if(!b.width||!b.height)return;
      if(!i&&!a.width)return void e.animate([{translate:`${24-b.x-b.width/2}px ${70-b.y-b.height/2}px`,scale:.16,opacity:0},{translate:'0 0',scale:1,opacity:1}],opsi);
      if(!a.width||!a.height)return void e.animate([{opacity:0},{opacity:1}],{duration:260,easing:'ease-out'});
      // sampul ikut membesar/mengecil; teks dan tombol hanya digeser supaya tidak gepeng
      if(!i)e.animate([{translate:`${a.x+a.width/2-b.x-b.width/2}px ${a.y+a.height/2-b.y-b.height/2}px`,scale:a.width/b.width},{translate:'0 0',scale:1}],opsi);
      else e.animate([{translate:`${a.x-b.x}px ${a.y-b.y}px`,opacity:i===1?0:1},{translate:'0 0',opacity:1}],opsi);
    });
    for(const e of panelBesar)if(e.offsetHeight)e.animate([{opacity:0,translate:'0 36px'},{opacity:1,translate:'0 0'}],{duration:520,easing:LENTUR});
    // riwayat tombol "kembali" dicatat setelah tampilan baru terpasang
    for(let n=history.state?.n||0;n<lapisan()+1;)history.pushState({n:++n},'');
    setTimeout(selesai,540);
  };
  sedangPindah=true;
  // isi lama (lirik/antrean) memudar singkat dulu, tidak hilang mendadak
  const lama=panelBesar.filter(e=>e.offsetHeight).map(e=>e.animate([{opacity:1},{opacity:0}],{duration:80,fill:'forwards'}));
  if(!lama.length)return ganti();
  setTimeout(()=>{lama.forEach(a=>a.cancel());ganti()},80);
}
for(const id of ['tbLirik','tbAntre']){
  const lama=$(id).onclick;
  $(id).onclick=e=>halus('vt-pemutar',()=>lama.call($(id),e));
}
