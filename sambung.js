// Remote antar perangkat (satu akun): hanya satu perangkat yang bersuara, yang lain jadi remote.
(()=>{
  const ID=baca('perangkat',null)||(()=>{const x=Math.random().toString(36).slice(2,10);tulis('perangkat',x);return x})();
  const UA=navigator.userAgent;
  let NAMA=/iPhone/.test(UA)?'iPhone':/iPad/.test(UA)?'iPad':/Android/.test(UA)?'Android':/Windows/.test(UA)?'Windows PC':/Mac/.test(UA)?'Mac':'Computer';
  const JENIS=/iPhone|iPad|Android/.test(UA)?'hp':'pc';
  if(NAMA==='Android')navigator.userAgentData?.getHighEntropyValues(['model']).then(d=>{if(d.model&&d.model!=='K')NAMA=d.model}).catch(()=>{});
  const playAsli=play, toggleAsli=toggle, stepAsli=step;
  let uid=null, lepas=[], jauh=null, terakhirPerintah=null, antrean=[];
  const fb=()=>window.akun?.fb();
  const dok=n=>fb().fs.doc(fb().db,'users',uid,'data',n);
  const kirim=(n,isi)=>fb().fs.setDoc(dok(n),isi).catch(e=>console.warn('sambung',e));

  // perangkat lain dianggap aktif selama masih berkabar (jeda: 10 menit)
  const segar=()=>!!jauh&&jauh.id!==ID&&navigator.onLine&&Date.now()-jauh.t<(jauh.main?90000:600000);
  const remote=()=>segar()&&audio.paused;
  // hanya ketukan pengguna yang diteruskan; lanjut otomatis ke lagu berikutnya tetap di perangkat ini
  const diketuk=()=>!audio.ended&&!!navigator.userActivation?.isActive;
  let mulai=0; // kapan pengguna terakhir memulai pemutaran di sini
  audio.addEventListener('play',()=>{if(navigator.userActivation?.isActive)mulai=Date.now()});
  const posisi=()=>Math.min((jauh.pos||0)+(jauh.main?(Date.now()-jauh.t)/1000:0),jauh.dur||1e9);

  function kabarkan(){
    if(!uid||cur===null)return;
    const s=allSongs().find(x=>x.id===cur); if(!s)return;
    jauh={id:ID,nama:NAMA,jenis:JENIS,lagu:String(s.id),judul:s.title,artis:s.artist||'',main:!audio.paused,
      mulai,pos:audio.currentTime||0,dur:durasiEfektif()||0,antre:queue.slice(0,100).map(String),t:Date.now()};
    kirim('putar',jauh); gambar();
  }
  audio.addEventListener('playing',kabarkan);
  for(const n of ['pause','seeked'])audio.addEventListener(n,()=>{if(jauh?.id===ID)kabarkan()});
  setInterval(()=>{if(!audio.paused)kabarkan()},20000);

  const perintah=(aksi,lebih={})=>{
    const n=Math.max(Date.now(),(antrean.at(-1)?.n||0)+1);
    antrean=[...antrean.filter(x=>n-x.n<10000),{ke:jauh.id,aksi,...lebih,n}].slice(-5);
    kirim('perintah',{daftar:antrean});
    if(aksi==='toggle'){jauh={...jauh,pos:posisi(),main:!jauh.main,t:Date.now()};gambar()} // tombol langsung berubah
  };
  function jalankan(p){
    if(p.aksi==='toggle'||p.aksi==='putar')mulai=Date.now();
    if(p.aksi==='toggle')toggleAsli();
    else if(p.aksi==='next')stepAsli(1);
    else if(p.aksi==='prev')stepAsli(-1);
    else if(p.aksi==='seek')audio.currentTime=p.pos;
    else if(p.aksi==='putar'&&allSongs().some(s=>s.id===p.lagu)){if(p.antre?.length)queue=p.antre;cur=p.lagu;susun();playAsli(p.lagu)}
  }

  // saat jadi remote, tombol dan pilihan lagu mengatur perangkat yang sedang memutar
  play=function(id,...a){
    const s=allSongs().find(x=>x.id===id);
    if(s?.isBank&&diketuk()&&remote()){perintah('putar',{lagu:id,antre:queue.slice(0,100).map(String)});return pesan('Playing on '+jauh.nama)}
    return playAsli(id,...a);
  };
  toggle=function(...a){return diketuk()&&remote()?perintah('toggle'):toggleAsli(...a)};
  step=function(d,...a){return diketuk()&&remote()?perintah(d<0?'prev':'next'):stepAsli(d,...a)};
  $('play').onclick=()=>toggle(); $('next').onclick=()=>step(1); $('prev').onclick=()=>step(-1);

  function pindahkeSini(){
    const x=jauh, s=allSongs().find(v=>v.id===x.lagu); if(!s)return pesan('This song is only on '+x.nama);
    const di=posisi(); lembar.close();
    queue=x.antre?.length?x.antre:[x.lagu]; cur=s.id; susun();
    audio.addEventListener('loadedmetadata',()=>{audio.currentTime=di},{once:true});
    playAsli(s.id);
  }

  const ikon=d=>'<svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor" aria-hidden="true">'+d+'</svg>';
  const GAMBAR={play:ikon('<path d="M8 5.5v13l11-6.500z"/>'),pause:ikon('<path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"/>'),
    next:ikon('<path d="M5 5l10 7-10 7zM16 5h3v14h-3z"/>'),prev:ikon('<path d="M19 5L9 12l10 7zM5 5h3v14H5z"/>'),
    pc:ikon('<path d="M3 4h18v12H3zm2 2v8h14V6zm3 14h8v-2h-3v-2h-2v2H8z"/>'),hp:ikon('<path d="M7 2h10a2 2 0 012 2v16a2 2 0 01-2 2H7a2 2 0 01-2-2V4a2 2 0 012-2zm0 3v13h10V5z"/>')};
  const tombol=(isi,label,fn,cls='')=>{const b=btn('',label,fn,cls);b.innerHTML=isi;return b};

  const bilah=Object.assign(elemen('div'),{id:'sambung',hidden:true});
  const lembar=Object.assign(elemen('dialog'),{id:'sambungLembar'});
  document.body.append(bilah,lembar);
  lembar.addEventListener('click',e=>{if(e.target===lembar)lembar.close()});

  const diLabel=()=>{const e=elemen('span','sb-di');e.innerHTML=GAMBAR[jauh.jenis]||GAMBAR.pc;e.append('on '+jauh.nama);return e};
  const sampulJauh=()=>{const s=allSongs().find(v=>v.id===jauh.lagu);return s?sampul(s):elemen('span','sampul')};
  let sidik='';
  function gambar(){
    const tampil=remote()&&!document.body.classList.contains('cu-active')&&!$('besar').closest('footer').classList.contains('penuh');
    bilah.hidden=!tampil; document.body.classList.toggle('jadiRemote',tampil);
    if(!remote()){if(lembar.open)lembar.close();sidik='';return}
    // letaknya menggantikan pemutar kecil
    const f=document.querySelector('footer').getBoundingClientRect(), n=document.querySelector('nav').getBoundingClientRect();
    bilah.style.bottom=(f.height?innerHeight-f.bottom:n.top>innerHeight/2?innerHeight-n.top+8:16)+'px';
    const kini=[jauh.lagu,jauh.main,jauh.nama].join('|');
    if(kini!==sidik){
      sidik=kini;
      const teks=elemen('span','sb-teks');teks.append(elemen('b','',jauh.judul),diLabel());
      const buka=btn('','Remote player',()=>{isiLembar();lembar.showModal()},'sb-buka');buka.append(sampulJauh(),teks);
      bilah.replaceChildren(buka,tombol(jauh.main?GAMBAR.pause:GAMBAR.play,jauh.main?'Pause':'Play',()=>perintah('toggle')),tombol(GAMBAR.next,'Next',()=>perintah('next')));
      if(lembar.open)isiLembar();
    }
    const g=lembar.querySelector('input'); if(g&&!g.matches(':active'))g.value=jauh.dur?posisi()/jauh.dur*100:0;
  }
  function isiLembar(){
    const geser=Object.assign(elemen('input'),{type:'range',min:0,max:100,step:.1,ariaLabel:'Playback position'});
    geser.onchange=()=>{if(!jauh.dur)return;const pos=geser.value/100*jauh.dur;perintah('seek',{pos});jauh={...jauh,pos,t:Date.now()}};
    const kendali=elemen('div','sb-kendali');
    kendali.append(tombol(GAMBAR.prev,'Previous',()=>perintah('prev')),tombol(jauh.main?GAMBAR.pause:GAMBAR.play,jauh.main?'Pause':'Play',()=>perintah('toggle'),'sb-utama'),tombol(GAMBAR.next,'Next',()=>perintah('next')));
    lembar.replaceChildren(sampulJauh(),elemen('h2','',jauh.judul),elemen('p','',jauh.artis),geser,kendali,diLabel(),
      btn('Play on this device','Play on this device',pindahkeSini,'sb-sini'),btn('Close','Close',()=>lembar.close(),'sb-tutup'));
  }

  function dengar(){
    const u=fb()?.auth.currentUser, baru=u?.emailVerified?u.uid:null;
    if(baru===uid)return;
    lepas.forEach(f=>f?.()); lepas=[]; uid=baru; jauh=null; terakhirPerintah=null;
    if(!uid)return gambar();
    lepas.push(fb().fs.onSnapshot(dok('putar'),d=>{
      if(!d.exists()||d.metadata?.hasPendingWrites)return;
      jauh=d.data();
      if(jauh.id!==ID&&jauh.main&&Date.now()-jauh.t<15000&&!audio.paused&&(jauh.mulai||0)>mulai)audio.pause(); // satu suara saja
      gambar();
    },e=>console.warn('sambung',e)));
    lepas.push(fb().fs.onSnapshot(dok('perintah'),d=>{
      if(d.metadata?.hasPendingWrites)return;
      const semua=(d.exists()&&d.data().daftar)||[];
      // saat pertama mendengar, hanya perintah yang baru saja dikirim yang dijalankan
      if(terakhirPerintah===null)terakhirPerintah=Date.now()-10000;
      for(const p of semua)if(p.n>terakhirPerintah&&p.ke===ID)jalankan(p);
      terakhirPerintah=Math.max(terakhirPerintah,...semua.map(p=>p.n));
    },e=>console.warn('sambung',e)));
  }
  setInterval(()=>{dengar();gambar()},1000);
})();
