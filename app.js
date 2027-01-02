const $=id=>document.getElementById(id), audio=new Audio();
let db, songs=[], bankSongs=[], lists=[], view='beranda', queue=[], order=[], geserAktif=false, cur=null, shuffle=false, repeat=0, antre=[], jangkar=null, url, sumber=null;
const baca=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const tulis=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const favorit=new Set(baca('favorit',[])), durasi=baca('durasi',{});
const BATAS_DURASI_AUDIO={'musik/eńau & Ari Lesmana - Sesi Potret.mp3':266};
const durasiLagu=s=>{
  const aktual=Number(durasi[s?.id]), batas=BATAS_DURASI_AUDIO[s?.url];
  if(Number.isFinite(batas))return Number.isFinite(aktual)&&aktual>0?Math.min(aktual,batas):batas;
  return Number.isFinite(aktual)&&aktual>0?aktual:0;
};
function durasiEfektif(){
  const s=allSongs().find(x=>x.id===cur), batas=BATAS_DURASI_AUDIO[s?.url];
  return Number.isFinite(batas)&&Number.isFinite(audio.duration)?Math.min(audio.duration,batas):audio.duration;
}
let lanjut=baca('lanjut',true); // setelah antrean habis, terus putar lagu acak
const plural=(n,w)=>n+' '+w+(n===1?'':'s'); // "1 song", "2 songs"
const jam=t=>isFinite(t)?Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0'):'0:00';
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const store=(s,m='readonly')=>db.transaction(s,m).objectStore(s);

async function start(){
  const o=indexedDB.open('laguku',1);
  o.onupgradeneeded=()=>['songs','lists'].forEach(s=>o.result.createObjectStore(s,{keyPath:'id',autoIncrement:true}));
  db=await req(o);
  try{
    const res=await fetch('bank.json');
    if(res.ok){
      const data=await res.json();
      bankSongs=data.map((item,idx)=>({id:'bank:'+item.url,title:item.title,url:item.url,artist:item.artist,album:item.album,pop:item.pop,cover:item.cover,gdrive_id:item.gdrive_id||null,video_duration:Number(item.video_duration)||0,isBank:true}));
    }
  }catch{}
  window.gabungFavorit?.();
  await cekCache().catch(()=>{});
  await load();
  cekLaguBaru().catch(()=>{}); // daftar lagu tadi dari simpanan; cek yang baru tanpa menahan tampilan
  if(!cur)lanjutkan();
  navigator.storage?.persist?.();
  await unduhSemua();
  await hitungDurasi();
  semuaLirik();
}
const allSongs=()=>[...bankSongs,...songs];

// ---- penyimpanan offline ----
const M='laguku-musik', penuh=u=>new URL(u,location.href).href, sedang=new Map();
let tersimpan=new Set(), posisiUlang=0, percobaan=0, tunggu;
const bisa=s=>!!s&&(!s.isBank||tersimpan.has(penuh(s.url)));
async function cekCache(){
  if(!('caches' in window))return;
  tersimpan=new Set((await (await caches.open(M)).keys()).map(r=>r.url));
}
function simpan(u){
  const k=penuh(u);
  if(tersimpan.has(k))return Promise.resolve(true);
  if(!sedang.has(k))sedang.set(k,caches.open(M).then(c=>c.add(u))
    .then(()=>{tersimpan.add(k);render();return true},()=>false)
    .finally(()=>{sedang.delete(k);render()}));
  render();
  return sedang.get(k);
}
// simpan lagu yang diputar + 2 lagu berikutnya, satu per satu
async function siapkan(){}
// unduh semua lagu Bank Musik otomatis, satu per satu
let mengunduh=false;
async function unduhSemua(){ // otomatis hanya sampul; lagu diunduh manual
  if(!('caches' in window))return;
  await cekCache();
  const c=await caches.open(M);
  for(const s of bankSongs){
    if(!navigator.onLine)break;
    if(s.cover&&!await c.match(s.cover))await c.add(s.cover).catch(()=>{});
  }
}
async function unduhDaftar(daftar){
  const perlu=daftar.filter(s=>!bisa(s)); if(!perlu.length)return;
  if(!navigator.onLine)return pesan('You need internet to download');
  let gagal=0;
  for(const [i,s] of perlu.entries()){
    $('status').textContent='Downloading '+(i+1)+'/'+perlu.length+'…';
    if(!await simpan(s.url))gagal++;
  }
  $('status').textContent='';
  pesan(gagal?gagal+' songs failed to download, try again':'Download complete');
}
addEventListener('online',()=>bankSongs.length?unduhSemua():start());

// lagu tidak bisa diputar: lanjut ke lagu berikutnya yang tersedia offline
let menungguSinyal=false, sedangPulih=false;
function lompat(){
  const i=order.indexOf(jangkar), urut=[...order.slice(i+1),...order.slice(0,Math.max(i,0))];
  let id=urut.find(x=>siapMain(allSongs().find(s=>s.id===x)));
  if(id===undefined){ // antrean ini tidak ada yang diunduh: pakai semua lagu yang diunduh
    const ada=allSongs().filter(bisa).map(s=>s.id).filter(x=>x!==cur);
    if(ada.length){queue=ada;cur=id=ada[Math.random()*ada.length|0];susun()}
  }
  kabarLuring();
  if(id!==undefined){menungguSinyal=false;return play(id)}
  menungguSinyal=true; audio.pause(); window.statusPutar?.('paused'); $('kini').textContent='No internet and no offline songs yet';
}
// koneksi putus di tengah lagu
const sinyalKembali=ms=>new Promise(ok=>{if(navigator.onLine)return ok(true);const selesai=v=>{clearTimeout(t);removeEventListener('online',ya);ok(v)},ya=()=>selesai(true),t=setTimeout(selesai,ms,false);addEventListener('online',ya)});
async function pulihkan(){
  clearTimeout(tunggu);
  const s=allSongs().find(x=>x.id===cur); if(!s||sedangPulih)return;
  sedangPulih=true;
  try{
    await cekCache();
    posisiUlang=audio.currentTime||posisiUlang;
    // sinyal hilang sebentar: tunggu dulu. Layar mati: jangan menunggu, sistem bisa menghentikan app
    if(!siapMain(s)&&!navigator.onLine&&!document.hidden){kabarLuring();window.statusPutar?.('buffering');await sinyalKembali(15000)}
    if(cur!==s.id)return; // pengguna sudah memilih lagu lain
    if((bisa(s)||navigator.onLine)&&percobaan<3){
      percobaan++; audio.load(); audio.play().catch(()=>{});
    }else if(audio.error||!navigator.onLine||bisa(s))lompat();
  }finally{sedangPulih=false}
}
// keterangan mode offline
function kabarLuring(){
  let p=$('luring');
  if(!p){p=Object.assign(document.createElement('div'),{id:'luring',role:'status'});document.body.append(p)}
  p.hidden=navigator.onLine;
  if(!navigator.onLine)p.textContent=allSongs().some(bisa)?'You\u2019re offline \u00b7 downloaded songs only':'You\u2019re offline';
}
addEventListener('offline',kabarLuring);
setTimeout(()=>$('kerangka')?.remove(),10000);
addEventListener('online',()=>{
  kabarLuring(); percobaan=0;
  if(menungguSinyal){menungguSinyal=false;if(cur!==null)play(cur,true)} // lanjut sendiri
});
async function load(){
  songs=await req(store('songs').getAll());
  lists=await req(store('lists').getAll());
  // playlist lama memakai nomor urut; ubah ke id berdasarkan file
  if(bankSongs.length)for(const l of lists)if(l.ids.some(i=>String(i).startsWith('bank_'))){
    l.ids=l.ids.map(i=>String(i).startsWith('bank_')?bankSongs[i.slice(5)]?.id:i).filter(i=>i!==undefined);
    await req(store('lists','readwrite').put(l));
  }
  render();
  $('kerangka')?.remove();
}
const current=()=>lists.find(l=>l.id===view);
// cari & urutkan di daftar lagu dan playlist
let urutDaftar=baca('urutDaftar',{});
const bisaAtur=()=>!!current()||['','favorit','offline'].includes(view), jenisDaftar=()=>current()?'pl':view||'lagu';
// tiap kata boleh cocok di judul, artis, atau album, urutannya bebas
window.cocokCari=(s,q)=>q.split(/\s+/).filter(Boolean).every(k=>{const n=t=>polos(t)||(t||'').toLowerCase();return (n(s.title)+' '+n(s.artist)+' '+n(s.album)).includes(n(k))});
function urutkan(daftar){
  if(!bisaAtur())return daftar;
  const u=urutDaftar[jenisDaftar()]||'', az=(a,b)=>(a||'').localeCompare(b||'','id',{sensitivity:'base'}), judul=(a,b)=>az(a.title,b.title);
  if(u==='artis')return [...daftar].sort((a,b)=>az(a.artist,b.artist)||judul(a,b));
  if(u==='sering')return [...daftar].sort((a,b)=>(hitung[b.id]||0)-(hitung[a.id]||0)||judul(a,b));
  return u==='judul'||!current()?[...daftar].sort(judul):daftar; // playlist: bawaan tetap urutan buatan sendiri
}
// baris alat hidup terus (tidak dibuat ulang) supaya papan ketik tidak tertutup saat mengetik
const alat=document.createElement('li'); alat.id='alat'; alat.className='bagian';
alat.innerHTML='<input id="saring" type="search" placeholder="Search this list" aria-label="Search this list" autocomplete="off" enterkeyhint="search"><select id="urut" aria-label="Sort"></select>';
const [saring,urut]=alat.children;
saring.oninput=()=>render();
saring.onkeydown=e=>{if(e.key==='Enter')saring.blur()};
urut.onchange=()=>{urutDaftar[jenisDaftar()]=urut.value;tulis('urutDaftar',urutDaftar);render()};
function gambarAlat(){
  if(!bisaAtur())return;
  const pl=!!current(), s=urut;
  if(s.dataset.pl!==String(pl)){
    s.dataset.pl=pl;
    s.replaceChildren(...[...(pl?[['','Playlist order'],['judul','Title A–Z']]:[['','Title A–Z']]),['artis','Artist A–Z'],['sering','Most played']].map(([v,t])=>new Option(t,v)));
  }
  s.value=urutDaftar[jenisDaftar()]||'';
}
const shown=()=>{
  const l=current(), q=view==='cari'?$('cari').value:bisaAtur()?saring.value:'', gabungan=allSongs();
  const all=l?l.ids.map(i=>gabungan.find(s=>s.id===i)).filter(Boolean):gabungan;
  return urutkan(all.filter(s=>(view!=='offline'||bisa(s))&&(view!=='favorit'||favorit.has(s.id))&&cocokCari(s,q)));
};
function btn(text,label,fn,cls){const b=document.createElement('button');b.textContent=text;b.title=label;b.setAttribute('aria-label',label);b.onclick=fn;if(cls)b.className=cls;return b}
async function saveList(l){await req(store('lists','readwrite').put(l));await load()}

function sampul(s,malas){ // malas: di daftar panjang, gambar baru diambil saat hampir terlihat
  const d=document.createElement('span'); d.className='sampul'; d.textContent=s.title[0].toUpperCase();
  d.style.background='hsl('+[...s.title].reduce((h,x)=>(h*31+x.charCodeAt(0))%360,0)+' 35% 32%)';
  if(s.cover){const i=new Image();i.decoding='sync';if(malas)i.loading='lazy';i.src=s.cover;i.alt='';i.onerror=()=>i.remove();d.append(i)}
  return d;
}
function suka(id){
  favorit.has(id)?favorit.delete(id):favorit.add(id);
  tulis('favorit',[...favorit]); render();
}
function tampilKini(){
  const s=allSongs().find(x=>x.id===cur);
  $('kini').textContent=s?s.title:'Nothing played yet'; $('artis').textContent=s?s.artist||'From phone':'';
  const g=s?sampul(s):Object.assign(document.createElement('span'),{className:'sampul',textContent:'♫'});
  g.id='besar'; $('besar').replaceWith(g); warnai(s?.cover);
}
let waktuPesan;
function pesan(t){const p=$('pesan');p.textContent=t;p.hidden=false;clearTimeout(waktuPesan);waktuPesan=setTimeout(()=>p.hidden=true,2000)}
// geser baris ke kanan: masuk antrean
function geserAntre(li,id){
  let x0=null,y0,geser=false;
  li.onpointerdown=e=>{x0=e.clientX;y0=e.clientY;geser=false};
  li.onpointermove=e=>{if(x0===null)return;const dx=e.clientX-x0;if(dx>15&&dx>Math.abs(e.clientY-y0))geser=true;if(geser)li.style.transform='translateX('+Math.min(Math.max(dx,0),110)+'px)'};
  li.onpointerup=e=>{
    if(geser&&e.clientX-x0>80){if(cur===null)pesan('Play a song first');else{antre.push(id);ingat();pesan('Added to queue')}}
    x0=null;li.style.transform='';
  };
  li.onpointercancel=()=>{x0=null;li.style.transform=''};
  li.addEventListener('click',e=>{if(geser){geser=false;e.stopPropagation();e.preventDefault()}},true);
}
// warna latar pemutar diambil dari sampul
// latar warna dari sampul (3 warna dominan, digelapkan supaya lirik putih terbaca)
const WARNA_AWAL=['rgb(70,66,82)','rgb(48,52,70)','rgb(62,48,58)'];
function palet(img){
  const c=document.createElement('canvas');c.width=c.height=32;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,32,32);
  const d=x.getImageData(0,0,32,32).data, ember=new Map();
  for(let i=0;i<d.length;i+=4){
    const k=(d[i]>>5)+','+(d[i+1]>>5)+','+(d[i+2]>>5), e=ember.get(k)||[0,0,0,0];
    e[0]+=d[i];e[1]+=d[i+1];e[2]+=d[i+2];e[3]++;ember.set(k,e);
  }
  const urut=[...ember.values()].map(e=>{const w=[e[0]/e[3],e[1]/e[3],e[2]/e[3]];return {w,n:e[3]*(1+(Math.max(...w)-Math.min(...w))/64)}}).sort((a,b)=>b.n-a.n);
  const pilih=[];
  for(const {w} of urut){if(pilih.every(p=>Math.hypot(p[0]-w[0],p[1]-w[1],p[2]-w[2])>60))pilih.push(w);if(pilih.length===3)break}
  while(pilih.length<3)pilih.push(pilih[0].map(v=>v*(pilih.length===1?.7:1.25)));
  return pilih.map(w=>{const terang=.299*w[0]+.587*w[1]+.114*w[2], k=Math.min(1,95/(terang||1));return `rgb(${w.map(v=>Math.round(Math.min(255,v*k)))})`});
}
function lukis(warna){
  warna.forEach((w,i)=>document.documentElement.style.setProperty('--c'+(i+1),w));
  const f=$('besar').closest('footer'); f.style.setProperty('--warna',warna[0]);
  let l=$('latar'); if(!l){l=elemen('div');l.id='latar';l.setAttribute('aria-hidden','true');f.prepend(l)}
  const kunci=warna.join(); if(l.lastChild?.dataset.w===kunci)return;
  // memudar hanya saat ganti lagu di pemutar yang sedang terbuka; saat dibuka, latar sudah jadi
  const pudar=l.lastChild&&f.classList.contains('penuh')&&!f.classList.contains('gerak');
  const baru=elemen('div',pudar?'lapis pudar':'lapis'); baru.dataset.w=kunci; baru.style.background=warna[0]; baru.style.setProperty('--dasar',warna[0]);
  warna.forEach(w=>{const b=elemen('i');b.style.setProperty('--w',w);baru.append(b)});
  l.append(baru);
  setTimeout(()=>{baru.classList.remove('pudar');while(baru.parentNode&&baru.previousSibling)baru.previousSibling.remove()},1300);
}
function warnai(src){
  if(!src)return lukis(WARNA_AWAL);
  const i=new Image();
  const berlaku=()=>allSongs().find(x=>x.id===cur)?.cover===src;
  i.onload=()=>{if(berlaku())try{lukis(palet(i))}catch{lukis(WARNA_AWAL)}};
  i.onerror=()=>{if(berlaku())lukis(WARNA_AWAL)};
  i.src=src;
}
// Halaman langsung dirender (ketukan cepat tidak tertahan), lalu isinya meluncur masuk searah perpindahan.
const URUT_HALAMAN=['beranda','cari','cutube','playlist','','favorit'];
const kedalaman=v=>typeof v==='number'||v==='offline'?1:0;
function geserHalaman(lama,baru){
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const masuk=kedalaman(baru)-kedalaman(lama);
  const x=masuk?masuk*48:Math.sign(URUT_HALAMAN.indexOf(baru)-URUT_HALAMAN.indexOf(lama))*22;
  for(const el of [$('judulTab'),$('lagu'),$('cutubeRoot')]){
    if(!el||el.hidden)continue;
    el.getAnimations().filter(a=>a.id==='pindah').forEach(a=>a.cancel());
    // CuTube sudah disiapkan di belakang layar, jadi tampil seketika
    if(!masuk&&el.id==='cutubeRoot')continue;
    const dari=el.id==='cutubeRoot'?{opacity:0}:{translate:x+'px 0',opacity:masuk?0:1};
    el.animate([dari,{translate:el.id==='cutubeRoot'?'none':'0 0',opacity:1}],{id:'pindah',duration:masuk?360:260,easing:'cubic-bezier(.32,.72,0,1)'});
  }
}
function buka(v){
  if(v==='cutube'&&view!=='cutube')window.cuTubePreviousView=view;
  if(v===view)return;
  const fokus=document.activeElement;
  if(fokus&&/^(INPUT|TEXTAREA|SELECT)$/.test(fokus.tagName))fokus.blur();
  document.documentElement.classList.remove('vt-halaman');
  const lama=view; if(lama!==v)saring.value='';
  view=v;
  window.waveraTabSwitch=true;
  try{render()}finally{window.waveraTabSwitch=false;}
  window.scrollTo({top:0,left:0,behavior:'instant'});
  geserHalaman(lama,v);
}
function menu(s){
  const m=$('menu'), l=current(), judul=document.createElement('b');
  judul.textContent=s.title; m.replaceChildren(judul);
  const item=(teks,fn)=>m.append(btn(teks,teks,async()=>{m.close();await fn()}));
  item(favorit.has(s.id)?'♥ Remove from favorites':'♡ Add to favorites',()=>suka(s.id));
  if(s.isBank&&!bisa(s))item('↓ Download song',()=>unduhDaftar([s]));
  if(s.isBank&&bisa(s))item('✕ Remove download',async()=>{await (await caches.open(M)).delete(s.url,{ignoreVary:true});await cekCache();render()});
  if(!s.isBank)item('🗑 Delete song from phone',async()=>{
    if(!confirm('Delete "'+s.title+'"?'))return;
    await req(store('songs','readwrite').delete(s.id));
    antre=antre.filter(x=>x!==s.id);
    if(cur===s.id){audio.pause();audio.removeAttribute('src');audio.load();cur=null;tulis('terakhir',null)}
    await load(); tampilKini();
  });
  if(cur!==null){
    item('⇥ Play next',()=>{antre.unshift(s.id);ingat()});
    item('≡ Add to queue',()=>{antre.push(s.id);ingat()});
  }
  for(const p of lists)if(!p.sementara&&p.peran!=='pengikut'&&!p.ids.includes(s.id))item('+ '+p.name,()=>{p.ids.push(s.id);return saveList(p)});
  item('+ New playlist',()=>buatPlaylist([s.id]));
  if(l){
    const i=l.ids.indexOf(s.id);
    if(i>0)item('↑ Move up',()=>{[l.ids[i-1],l.ids[i]]=[l.ids[i],l.ids[i-1]];return saveList(l)});
    item('✕ Remove from playlist',()=>{l.ids=l.ids.filter(x=>x!==s.id);return saveList(l)});
  }
  item('Cancel',()=>{});
  m.className='';m.showModal();
}
function baris(gambar,judul,sub,fn){
  const li=document.createElement('li'), b=btn('',judul,fn,'judul'), n=document.createElement('b'), k=document.createElement('small');
  n.textContent=judul; k.textContent=sub; b.append(n,k); li.append(gambar,b); return li;
}
const riwayat=baca('riwayat',[]), hitung=baca('hitung',{});
let terhitung=false;
// catatan waktu putar untuk Wrapped akhir tahun (belum ditampilkan): [detik unix, id lagu]
function catatPutar(id){const c=baca('putaran',[]);c.push([Math.floor(Date.now()/1000),id]);tulis('putaran',c.slice(-30000))}
const elemen=(tag,kelas,teks)=>Object.assign(document.createElement(tag),{className:kelas||'',textContent:teks||''});
const cariLagu=ids=>ids.map(i=>allSongs().find(s=>s.id===i)).filter(Boolean);
// dari mana antrean berasal: id playlist, atau nama halaman/rak
const tandaiSumber=nama=>sumber=nama??current()?.id??{favorit:'Favorites',offline:'Available offline',cari:'Search'}[view]??'All songs';
function putar(ids,id,nama){queue=[...ids];cur=id;tandaiSumber(nama);susun();play(id)}
function kolase(songs,foto){
  if(foto){const k=elemen('span','sampul'), i=new Image(); i.src=foto; i.alt=''; k.append(i); return k}
  const k=elemen('span','kolase');
  const isi=songs.slice(0,songs.length>=4?4:1);
  if(!isi.length)return elemen('span','sampul','☰');
  if(isi.length===1)k.classList.add('satu');
  k.append(...isi.map(sampul)); return k;
}
function rak(nama,songs){
  const li=elemen('li','bagian'), g=elemen('div','geser');
  li.append(elemen('h2','',nama),g); li.dataset.k=songs.map(s=>s.id).join();
  for(const s of songs){
    const b=btn('','Play '+s.title,()=>putar(songs.map(x=>x.id),s.id,nama),'kartu');
    b.oncontextmenu=e=>{e.preventDefault();menu(s)};
    b.append(sampul(s),elemen('b','',s.title),elemen('small','',s.artist||'From phone')); g.append(b);
  }
  return li;
}
// kartu besar, petak cepat, peringkat, artis: isi beranda dibuat padat tanpa data tambahan
function tombolLagu(kelas,s,ids,nama,...isi){
  const b=btn('','Play '+s.title,()=>putar(ids,s.id,nama),kelas);
  b.oncontextmenu=e=>{e.preventDefault();menu(s)};
  b.append(...isi); return b;
}
const teksLagu=s=>{const t=elemen('span','teks');t.append(elemen('b','',s.title),elemen('small','',s.artist||'From phone'));return t};
function kartuSorot(s,ids,label){
  const li=elemen('li','bagian sorot'), latar=elemen('span','latar');
  if(s.cover){const i=new Image();i.src=s.cover;i.alt='';i.onerror=()=>i.remove();latar.append(i)}
  const t=teksLagu(s);t.prepend(elemen('em','',label));
  li.dataset.k=s.id+label; li.dataset.lagu=s.id;
  const b=tombolLagu('utama',s,ids,label,sampul(s),t,elemen('span','mainkan'));
  b.onclick=()=>String(cur)===String(s.id)?toggle():putar(ids,s.id,label);
  li.append(latar,b);
  return li;
}
function tandaiSorot(){
  const li=document.querySelector('#lagu>.sorot'); if(!li)return;
  const main=li.dataset.lagu===String(cur)&&!audio.paused;
  li.querySelector('.mainkan').classList.toggle('jeda',main);
  li.querySelector('.utama').setAttribute('aria-label',(main?'Pause ':'Play ')+li.querySelector('.teks b').textContent);
}
audio.addEventListener('play',tandaiSorot);
audio.addEventListener('pause',tandaiSorot);
function petak(nama,songs){
  const li=elemen('li','bagian'), g=elemen('div','petak'), ids=songs.map(s=>s.id);
  for(const s of songs)g.append(tombolLagu('ubin',s,ids,nama,sampul(s),teksLagu(s)));
  li.dataset.k=ids.join(); li.append(elemen('h2','',nama),g); return li;
}
function peringkat(nama,songs){
  const li=elemen('li','bagian'), g=elemen('div','geser peringkat'), ids=songs.map(s=>s.id);
  songs.forEach((s,i)=>g.append(tombolLagu('urut',s,ids,nama,sampul(s),elemen('i','',String(i+1)),teksLagu(s))));
  li.dataset.k=ids.join(); li.append(elemen('h2','',nama),g); return li;
}
function rakArtis(semua){
  const peta=new Map();
  for(const s of semua){const a=(s.artist||'').split(',')[0].trim();if(a)(peta.get(a)||peta.set(a,[]).get(a)).push(s)}
  const atas=[...peta].filter(x=>x[1].length>1).sort((x,y)=>y[1].length-x[1].length).slice(0,12);
  if(!atas.length)return null;
  const li=elemen('li','bagian'), g=elemen('div','geser artis-geser');
  for(const [a,l] of atas){
    const b=btn('','Play song '+a,()=>putar(l.map(x=>x.id),l[0].id,a),'artis-bulat');
    b.append(sampul(l.find(x=>x.cover)||l[0]),elemen('b','',a),elemen('small','',plural(l.length,'song'))); g.append(b);
  }
  li.dataset.k=atas.map(x=>x[0]+x[1].length).join(); li.append(elemen('h2','','Artists in your library'),g); return li;
}
// acak yang tetap sama sepanjang hari supaya beranda tidak berubah tiap digambar ulang
function acakHarian(daftar){
  const hari=new Date().toDateString();
  const nilai=s=>[...hari+s.id].reduce((h,c)=>(Math.imul(h,31)+c.charCodeAt(0))|0,7);
  return [...daftar].sort((a,b)=>nilai(a)-nilai(b));
}
// panah geser rak untuk mouse; di layar sentuh disembunyikan lewat CSS
function pasangPanah(){
  document.querySelectorAll('#lagu>li.bagian>.geser').forEach(g=>{
    const li=g.parentElement;
    let p=li.querySelector(':scope>.panah');
    if(!p){
      p=elemen('div','panah');
      const tombol=(teks,label,arah)=>{const b=elemen('button','',teks);b.type='button';b.setAttribute('aria-label',label);
        b.onclick=()=>g.scrollBy({left:arah*g.clientWidth*.85,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});return b};
      p.append(tombol('‹','Scroll left',-1),tombol('›','Scroll right',1)); li.append(p);
      g.addEventListener('scroll',()=>batasPanah(g),{passive:true});
    }
    batasPanah(g);
  });
}
function batasPanah(g){
  const p=g.parentElement.querySelector(':scope>.panah'); if(!p)return;
  const max=g.scrollWidth-g.clientWidth;
  p.hidden=max<=4;
  p.children[0].disabled=g.scrollLeft<=4; p.children[1].disabled=g.scrollLeft>=max-4;
}
addEventListener('resize',()=>document.querySelectorAll('#lagu>li.bagian>.geser').forEach(batasPanah));
function beranda(){
  const semua=allSongs();
  if(!semua.length)return [];
  const baru=cariLagu(riwayat).slice(0,7);
  const sering=cariLagu(Object.keys(hitung).map(k=>k.startsWith('bank:')?k:+k).sort((x,y)=>hitung[y]-hitung[x])).slice(0,12);
  const fav=cariLagu([...favorit]).slice(0,12);
  const pilihan=acakHarian(semua.filter(s=>!hitung[s.id]));
  const utama=baru[0]||pilihan[0]||semua[0];
  const out=[kartuSorot(utama,(baru.length?baru:pilihan).map(s=>s.id),baru.length?'Continue listening':'Today\'s picks')];
  if(baru.length>1)out.push(petak('Recently played',baru.slice(1,7)));
  if(sering.length)out.push(peringkat('Most played',sering));
  if(fav.length)out.push(rak('Your favorites',fav));
  if(pilihan.length)out.push(rak('Give these a try',pilihan.slice(0,12)));
  const artis=rakArtis(semua); if(artis)out.push(artis);
  return out;
}
function pasang(ul,isi){
  if(!ul.children.length)ul.textContent='';
  const lama=new Map([...ul.children].map(e=>[e.sig,e]));
  const pakai=isi.map(e=>{e.sig=e.outerHTML;return lama.get(e.sig)||e});
  [...ul.children].forEach(e=>{if(!pakai.includes(e))e.remove()});
  pakai.forEach((e,i)=>{if(ul.children[i]!==e)ul.insertBefore(e,ul.children[i]||null)});
  while(ul.children.length>isi.length)ul.lastChild.remove();
}
function render(){
  if(view==='cutube'){
    document.body.classList.add('cu-active');
    const root=$('cutubeRoot'); if(root)root.hidden=false;
    document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.tab==='cutube'));
    if(window.renderCuTube&&!root?.firstChild)window.renderCuTube(); // jangan bangun ulang: pencarian & video tetap jalan
    return;
  }
  if(window.closeCuTube)window.closeCuTube();
  document.body.classList.remove('cu-active');
  const cutubeRoot=$('cutubeRoot'); if(cutubeRoot)cutubeRoot.hidden=true;
  const l=current(), daftar=view==='playlist', f=favorit.has(cur);
  if(cur!==lirikId)tampilLirik();
  gambarAlat();
  gambarAntre();
  $('suka').textContent=f?'♥':'♡'; $('suka').classList.toggle('on',f);
  $('judulTab').textContent=l?l.name:{beranda:'Music','':'Songs',favorit:'Favorites',playlist:'Playlist',cari:'Search',offline:'Available offline'}[view];
  $('cari').hidden=view!=='cari'; $('baru').hidden=$('hapusPl').hidden=$('ubahPl').hidden=$('tambahLagu').hidden=true; if($('versi'))$('versi').hidden=view!=='beranda';
  const pustaka=['playlist','','favorit'].includes(view);
  const tab=l||view==='offline'||pustaka?'playlist':view;
  $('pustaka').hidden=!!l||!pustaka;
  document.querySelectorAll('#pustaka button').forEach(b=>{b.classList.toggle('on',b.dataset.pustaka===view);b.setAttribute('aria-pressed',b.dataset.pustaka===view)});
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.tab===tab));
  const berkepala=!!l||view==='favorit'||view==='offline';
  $('status').hidden=$('infoLirik').hidden=view!=='';
  $('putarSemua').hidden=true;
  const posisi=[...document.querySelectorAll('.geser')].map(e=>e.scrollLeft);
  let isi, utuh=[];
  if(view==='beranda'){
    $('acakSemua').hidden=!allSongs().length; isi=beranda();
  }else if(daftar){
    $('acakSemua').hidden=true;
    const ikon=t=>Object.assign(document.createElement('span'),{className:'sampul',textContent:t});
    isi=[baris(ikon('+'),'Create playlist','Name it, then add songs',()=>buatPlaylist([])),
      baris(ikon('↓'),'Available offline',plural(allSongs().filter(bisa).length,'song'),()=>buka('offline')),
      ...lists.filter(p=>!p.sementara).map(p=>{const li=baris(kolase(cariLagu(p.ids),p.foto),p.name,plural(p.ids.length,'song'),()=>buka(p.id));li.dataset.k=p.id;li.append(btn('⋮','Menu '+p.name,()=>menuPlaylist(p.id),'titik'));return li})];
    const baru=cariLagu(riwayat.slice(0,10)); if(baru.length)isi.push(rak('Recently played',baru));
  }else{
    const items=shown(); $('acakSemua').hidden=!items.length;
    utuh=l?cariLagu(l.ids):view===''?allSongs():allSongs().filter(s=>view==='offline'?bisa(s):favorit.has(s.id));
    isi=items.map(s=>{
      const durasiTampil=durasiLagu(s), info=[s.artist||'From phone',durasiTampil?jam(durasiTampil):'',bisa(s)?'↓':''].filter(Boolean).join(' · ');
      const li=baris(sampul(s,true),s.title,info,()=>{queue=shown().map(x=>x.id);cur=s.id;tandaiSumber();susun();play(s.id)});
      li.dataset.k=s.id; if(s.id===cur)li.className='aktif';
      if(!navigator.onLine&&!bisa(s))li.classList.add('redup');
      li.append(btn('⋮','Menu '+s.title,()=>menu(s),'titik'));
      geserAntre(li,s.id);
      return li;
    });
  }
  if(bisaAtur()&&utuh.length){
    if(!shown().length)isi.push(elemen('li','bagian','No matching songs.'));
    isi.unshift(alat);
  }
  if(l||berkepala&&utuh.length){
    const items=utuh, menit=Math.round(items.reduce((n,s)=>n+durasiLagu(s),0)/60);
    const li=elemen('li','bagian kepala');
    li.dataset.k=view; li.append(kolase(items,l?.foto),elemen('small','',plural(items.length,'song')+(menit?' · '+menit+' min':'')));
    if(l){}
    if(l&&items.some(s=>s.isBank)){
      const semua=items.every(bisa);
      li.append(btn(semua?'✓ Downloaded':'↓ Download all','Download all songs in playlist',()=>unduhDaftar(cariLagu(current().ids)),'pil2'));
    }
    if(l)li.append(btn('+ Add songs','Add songs',()=>pilihLagu(current()),'pil'),btn('⋮','Playlist menu',()=>menuPlaylist(view),'titik'));
    isi.unshift(li); $('putarSemua').hidden=!items.length;
  }
  if(l){
    const saran=allSongs().filter(s=>!l.ids.includes(s.id)).slice(0,5);
    if(saran.length){
      const li=elemen('li','bagian'); li.dataset.k='saran'+l.id;
      li.append(elemen('h2','','Suggested'),...saran.map(s=>barisPilih(s,l.id))); isi.push(li);
    }
  }
  $('lagu').classList.toggle('pl-grid',daftar);
  $('lagu').classList.toggle('dl-lagu',['','favorit','offline'].includes(view));
  pasang($('lagu'),isi);
  tandaiSorot();
  pasangPanah();
  document.querySelectorAll('.geser').forEach((e,i)=>e.scrollLeft=posisi[i]||0);
  if(!isi.length)$('lagu').textContent='No songs here.';
}
function kocok(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function susun(){
  if(!shuffle)order=[...queue];
  else order=queue.includes(cur)?[cur,...kocok(queue.filter(i=>i!==cur))]:kocok([...queue]);
}
// lagu berikutnya disiapkan di memori supaya pergantian tanpa jeda saat layar mati
let sedangSiap=false;
const cadangan=new Map(), siapMain=s=>!!s&&(bisa(s)||cadangan.has(s.id));
// ∞ Lanjut: antrean diisi dari sekarang (bukan setelah habis), supaya lagu berikutnya
// terlihat di antrean dan sudah diunduh sebelum layar mati / keluar dari app
const otomatis=new Set();
// Mix otomatis (∞): pilih lagu yang mirip dengan yang sedang diputar.
// Daftar gaya per artis; artis yang belum terdaftar tetap bisa terpilih lewat artis, playlist, dan favorit.
const GAYA={
  'id-pop':'Aisha Retno|Aziz Hedra|Bernadya|HIVI!|Ifan Seventeen|Nadhif Basalamah|Rio Clappy|Suara Kayu|Feby Putri|Sherina|Stephanie Poetri|The Lantis|Ziva Magnolya|Umay Shahab|Natania Karin|Arash Buana|Raissa Anggiani|MASDO|Cup of Joe|Paul Partohap|Kendis|Adis|yuji|putri dahlia',
  'id-indie':'Aku Jeje|Batas Senja|Fourtwnty|Fiersa Besari|Hindia|Rara Sekar|Nadin Amizah|Nosstress|Payung Teduh|Sal Priadi|Reality Club|eńau|Ari Lesmana|.Feast',
  'id-band':'Dewa 19|Killing Me Inside|Naff|Nidji|SAMSONS|Seventeen|Stand Here Alone|The Rock',
  'pop':'Adele|Alex Crichton|Ariana Grande|Billie Eilish|Bruno Mars|Charlie Puth|Selena Gomez|FIFTY FIFTY|Gracie Abrams|Katy Perry|Lady Gaga|Madison Beer|Miley Cyrus|Olivia Rodrigo|P!nk|Nate Ruess|ROSÉ|Rihanna|Sabrina Carpenter|Sia|Taylor Swift|Tyla|SIENNA SPIRO|The Script|Conan Gray|JENNIE',
  'rnb':'Daniel Caesar|H.E.R.|Kali Uchis|Dave|Tems|GIVĒON|Justine Skye|Tyga|Kaash Paige|Keyshia Cole|LEEHI|NIKI|keshi|Joji|Ravyn Lenae|SZA|The Weeknd|Anderson .Paak|Silk Sonic|Nicki Minaj',
  'indie':'Cafuné|Cigarettes After Sex|Clairo|Djo|Dr. Dog|Gigi Perez|Lana Del Rey|Lizzy McAlpine|Mitski|New West|Ricky Montgomery|Rex Orange County|She & Him|Suki Waterhouse|The 1975|The Marías|Tom Rosenthal|Vancouver Sleep Clinic|wave to earth|yung kai|sombr|Henry Moodie|Hildir Svensson|Six Dior|Skyline|Underground|Laufey',
  'rock':'Arctic Monkeys|Bleachers|Bring Me The Horizon|Coldplay|Green Day|Keane|My Chemical Romance|Neck Deep|Oasis|Radiohead|The Smiths|the cranberries|Young the Giant'
};
const gayaArtis=new Map(Object.entries(GAYA).flatMap(([g,d])=>d.split('|').map(a=>[a.toLowerCase(),g])));
const namaArtis=s=>(s.artist||'').toLowerCase().split(/\s*(?:,|&|\bfeat\.?)\s*/).filter(Boolean);
const gayaLagu=s=>gayaArtis.get((s.artist||'').toLowerCase())||namaArtis(s).map(a=>gayaArtis.get(a)).find(Boolean);
function mixMirip(calon,jumlah){
  const semua=new Map(allSongs().map(s=>[s.id,s])), acuan=semua.get(cur);
  if(!acuan)return kocok(calon).slice(0,jumlah);
  const artis=namaArtis(acuan), g=gayaLagu(acuan), sePl=new Set(lists.filter(l=>l.ids.includes(cur)).flatMap(l=>l.ids)), baru=new Set(riwayat.slice(0,15));
  const sisa=calon.map(id=>{
    const s=semua.get(id), gs=gayaLagu(s), samaArtis=namaArtis(s).some(a=>artis.includes(a));
    let n=Math.random()*3;
    if(samaArtis)n+=4;
    if(g&&gs){if(gs===g)n+=5;else if(gs.startsWith('id-')===g.startsWith('id-'))n+=1;} // bahasa sama lebih nyambung
    if(sePl.has(id))n+=3;
    if(favorit.has(cur)&&favorit.has(id))n+=1;
    if(baru.has(id))n-=4;
    return {id,n,artis:namaArtis(s)};
  });
  const hasil=[], dipakai={};
  while(hasil.length<jumlah&&sisa.length){
    // artis yang sudah terpilih diturunkan supaya tidak itu-itu saja
    let t=0,nt=-1e9;
    sisa.forEach((c,i)=>{const n=c.n-3*Math.max(0,...c.artis.map(a=>dipakai[a]||0));if(n>nt){nt=n;t=i}});
    const [c]=sisa.splice(t,1); hasil.push(c.id); c.artis.forEach(a=>dipakai[a]=(dipakai[a]||0)+1);
  }
  return hasil;
}
function isiTakHingga(){
  if(!lanjut||repeat||cur===null||window.cuTubeVideoActive?.())return;
  const i=order.indexOf(jangkar); if(i<0||order.length-1-i>=5)return;
  const ada=allSongs().filter(s=>navigator.onLine||bisa(s)).map(s=>s.id), lewat=new Set([...order,...antre]);
  let calon=ada.filter(x=>!lewat.has(x));
  if(!calon.length)calon=ada.filter(x=>!order.slice(i).includes(x)&&!antre.includes(x)); // semua sudah lewat: putaran baru
  if(!calon.length)return;
  const baru=mixMirip(calon,10);
  order=[...order.filter(x=>!baru.includes(x)),...baru]; queue=[...new Set([...queue,...baru])];
  baru.forEach(x=>otomatis.add(x)); ingat();
  if(pemutar.classList.contains('antrean'))gambarAntre();
}
async function pramuat(){
  if(sedangSiap)return; sedangSiap=true;
  try{await siapkanBerikut()}finally{sedangSiap=false}
}
const bolehCadang=()=>{const c=navigator.connection;return !(c&&(c.saveData||c.type==='cellular'))}; // iPhone tidak memberi tahu jenis jaringan
async function siapkanBerikut(){
  if(repeat===2||!('caches' in window))return;
  const i=order.indexOf(jangkar), urut=[...new Set([...antre,...order.slice(i+1),...order.slice(0,3)])].filter(x=>x!==cur);
  const mau=urut.slice(0,bolehCadang()?3:1);
  for(const [id,u] of cadangan)if(id!==cur&&!mau.includes(id)){URL.revokeObjectURL(u);cadangan.delete(id)}
  for(const id of mau){
    const s=allSongs().find(x=>x.id===id); if(!s?.isBank||cadangan.has(id))continue;
    const r=await (await caches.open(M)).match(s.url,{ignoreVary:true})||(navigator.onLine?await fetch(s.url):null); if(r?.status!==200)continue;
    const b=await r.blob();
    cadangan.set(id,URL.createObjectURL(new Blob([b],{type:'audio/mpeg'})));
  }
}
// catat penyebab kalau pemutaran gagal, ditampilkan saat app dibuka lagi
const catat=sebab=>tulis('gagal',{sebab,lagu:allSongs().find(x=>x.id===cur)?.title});
document.addEventListener('visibilitychange',()=>{const g=!document.hidden&&baca('gagal');if(g){pesan('Couldn\'t play '+g.lagu+' ('+g.sebab+')');tulis('gagal',null)}});
function muat(s){
  URL.revokeObjectURL(url);
  if(s.isBank&&cadangan.has(s.id))audio.src=cadangan.get(s.id);
  else if(s.isBank)audio.src=s.url;
  else{url=URL.createObjectURL(s.file);audio.src=url}
  tampilKini();
  if('mediaSession' in navigator)navigator.mediaSession.metadata=new MediaMetadata({title:s.title,artist:s.artist||'',artwork:s.cover?[{src:s.cover,sizes:'500x500',type:'image/jpeg'}]:[]});
}
function play(id,dariAntre){
  const s=allSongs().find(x=>x.id===id); if(!s)return;
  cur=id; if(!dariAntre)jangkar=id; clearTimeout(tunggu); percobaan=0; posisiUlang=0;
  menungguSinyal=false;
  if(!navigator.onLine&&!siapMain(s))return lompat();
  muat(s); audio.play().catch(e=>{if(e.name!=='AbortError')catat(e.name)});
  terhitung=false; const n=riwayat.indexOf(id); if(n>=0)riwayat.splice(n,1); riwayat.unshift(id); riwayat.length=Math.min(riwayat.length,20); tulis('riwayat',riwayat);
  ingat(); render(); siapkan();
}
// ---- lanjut dari lagu terakhir ----
let terakhirSimpan=0;
function ingat(){
  if(cur===null)return;
  terakhirSimpan=Date.now();
  tulis('terakhir',{id:cur,t:posisiUlang||audio.currentTime||0,queue,order,shuffle,repeat,antre,jangkar,sumber});
}
function lanjutkan(){
  const x=baca('terakhir'), s=x&&allSongs().find(v=>v.id===x.id); if(!s)return;
  ({queue,order,shuffle}=x); repeat=+x.repeat===1&&x.repeat!==true?1:x.repeat?2:0; antre=x.antre||[]; jangkar=x.jangkar??x.id; sumber=x.sumber??null; cur=x.id; posisiUlang=Math.max(0,Number(x.t)||0);
  $('acak').classList.toggle('on',shuffle); labelUlang();
  muat(s); render();
}
// ---- durasi di daftar lagu, dihitung sekali lalu diingat ----
async function hitungDurasi(){
  for(const s of allSongs()){
    if(durasi[s.id]||(s.isBank&&!navigator.onLine&&!bisa(s)))continue;
    const a=new Audio(), u=s.isBank?s.url:URL.createObjectURL(s.file);
    const d=await new Promise(ok=>{a.preload='metadata';a.onloadedmetadata=()=>ok(a.duration);a.onerror=()=>ok(0);setTimeout(ok,8000,0);a.src=u});
    a.removeAttribute('src'); a.load(); if(!s.isBank)URL.revokeObjectURL(u);
    if(isFinite(d)&&d){durasi[s.id]=d;tulis('durasi',durasi);render()}
  }
}
function step(d){
  if(window.cuTubeVideoActive?.())return;
  const ada=new Set(allSongs().map(s=>s.id)); order=order.filter(i=>ada.has(i)); if(!order.length)return;
  while(d>0&&antre.length){const id=antre.shift();if(allSongs().some(s=>s.id===id&&(navigator.onLine||siapMain(s))))return play(id,true)}
  if(d<0&&cur!==jangkar)return play(jangkar);
  let i=order.indexOf(jangkar)+d;
  if(shuffle&&i>=order.length){kocok(order);if(order.length>1&&order[0]===jangkar)order.push(order.shift());i=0}
  const n=order.length;
  for(let k=0;k<n;k++){
    const id=order[((i+d*k)%n+n)%n];
    if(navigator.onLine||siapMain(allSongs().find(s=>s.id===id)))return play(id);
  }
  lompat();
}
function toggle(){
  if(window.cuTubeVideoActive?.())return pesan('Close the CuTube video to play music.');
  if(cur===null){queue=shown().map(s=>s.id);tandaiSumber();susun();return play(order[0])}
  audio.paused?audio.play():audio.pause();
}
$('tambah').onclick=()=>$('file').click();
$('file').onchange=async e=>{
  try{
    for(const f of e.target.files){
      if(songs.some(s=>s.file.name===f.name&&s.file.size===f.size))continue;
      const song={title:f.name.replace(/\.[^.]+$/,''),file:f};
      song.id=await req(store('songs','readwrite').add(song)); songs.push(song);
    }
  }catch{alert('Couldn\'t save the song. Check your phone storage.')}
  e.target.value=''; await load(); hitungDurasi();
};
function bukaLayar(...isi){const m=$('menu');m.replaceChildren(...isi);m.className='layar';if(!m.open)m.showModal();m.scrollTop=0}
function buatPlaylist(awal){
  let foto;
  const file=elemen('input'), pilih=btn('📷','Choose playlist photo',()=>file.click(),'fotoBaru'), ket=elemen('small','ket','Add a photo (optional)');
  file.type='file'; file.accept='image/*'; file.hidden=true;
  file.onchange=async()=>{try{foto=await kecilkan(file.files[0]);const i=new Image();i.src=foto;i.alt='';pilih.replaceChildren(i);ket.textContent='Change photo'}catch{pesan('Couldn\'t read that photo')}};
  const nama=elemen('input'); nama.value='Playlist #'+(lists.length+1); nama.maxLength=60; nama.setAttribute('aria-label','Playlist name');
  const ok=btn('Create','Create playlist',async()=>{
    ok.disabled=true;
    const id=await req(store('lists','readwrite').put({name:nama.value.trim()||'Playlist',foto,ids:[...awal]}));
    $('menu').close(); await load(); buka(id);
  },'utama');
  bukaLayar(btn('✕ Cancel','Cancel',()=>$('menu').close()),elemen('h2','','New playlist'),pilih,file,ket,nama,ok);
  nama.blur();
}
function barisPilih(s,id){
  const r=elemen('div','pilih'), t=elemen('span'), ada=()=>lists.find(l=>l.id===id)?.ids.includes(s.id);
  const b=btn('','Add or remove '+s.title,async()=>{
    const l=lists.find(l=>l.id===id); if(!l)return;
    l.ids=ada()?l.ids.filter(i=>i!==s.id):[...l.ids,s.id];
    tanda(); await saveList(l);
  },'bulat');
  const tanda=()=>b.textContent=ada()?'✓':'⊕';
  t.append(elemen('b','',s.title),elemen('small','',s.artist||'From phone')); r.append(sampul(s),t,b); tanda();
  r.dataset.k=s.id; r.kata=(s.title+' '+(s.artist||'')).toLowerCase(); return r;
}
function pilihLagu(l){
  const cari=elemen('input'), daftar=elemen('div'), isi=allSongs().map(s=>barisPilih(s,l.id));
  cari.type='search'; cari.placeholder='Search songs or artists';
  cari.oninput=()=>isi.forEach(r=>r.hidden=!r.kata.includes(cari.value.toLowerCase()));
  daftar.append(...isi);
  bukaLayar(elemen('h2','','Add songs'),cari,daftar,btn('Done','Done',()=>$('menu').close(),'utama'));
}
function aturLagu(id){
  const l=lists.find(l=>l.id===id), daftar=elemen('div');
  const simpan=async()=>{await saveList(l);aturLagu(id)};
  cariLagu(l.ids).forEach(s=>{
    const r=elemen('div','pilih'), i=l.ids.indexOf(s.id);
    r.append(sampul(s),elemen('span','',s.title),
      btn('↑','Move up '+s.title,()=>{if(i>0){[l.ids[i-1],l.ids[i]]=[l.ids[i],l.ids[i-1]];simpan()}},'bulat'),
      btn('✕','Remove '+s.title,()=>{l.ids.splice(i,1);simpan()},'bulat'));
    daftar.append(r);
  });
  bukaLayar(elemen('h2','','Reorder or remove'),daftar,btn('Done','Done',()=>$('menu').close(),'utama'));
}
function menuPlaylist(id){
  const m=$('menu'), l=lists.find(l=>l.id===id); if(!l)return;
  const item=(teks,fn)=>btn(teks,teks,()=>{m.close();fn()});
  m.replaceChildren(elemen('b','',l.name),
    item('+ Add songs',()=>pilihLagu(l)),
    item('✎ Edit name and photo',()=>{view=id;render();$('ubahPl').click()}),
    item('≡ Reorder or remove songs',()=>aturLagu(id)),
    item('🗑 Delete playlist',()=>{view=id;render();$('hapusPl').click()}),
    item('Cancel',()=>{}));
  m.className='';m.showModal();
}
$('hapusPl').onclick=async()=>{if(!confirm('Delete this playlist? The songs stay.'))return;await req(store('lists','readwrite').delete(current().id));view='playlist';await load()};
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>buka(b.dataset.tab));
document.querySelectorAll('#pustaka button').forEach(b=>b.onclick=()=>buka(b.dataset.pustaka));
$('putarSemua').onclick=()=>{
  const ids=shown().filter(s=>navigator.onLine||bisa(s)).map(s=>s.id); if(!ids.length)return;
  shuffle=false; $('acak').classList.remove('on'); putar(ids,ids[0]);
};
$('acakSemua').onclick=()=>{
  queue=shown().filter(s=>navigator.onLine||bisa(s)).map(s=>s.id); if(!queue.length)return;
  shuffle=true; $('acak').classList.add('on'); cur=null; tandaiSumber(); susun(); play(order[0]);
};
$('cari').oninput=render;
$('play').onclick=toggle; $('next').onclick=()=>step(1); $('prev').onclick=()=>step(-1);
$('acak').onclick=e=>{e.target.classList.toggle('on',shuffle=!shuffle);susun()};
function labelUlang(){const b=$('ulang');b.textContent=['Repeat','Repeat all','Repeat one'][repeat];b.classList.toggle('on',repeat>0)}
$('ulang').onclick=()=>{repeat=(repeat+1)%3;labelUlang();ingat()};
addEventListener('online',render); addEventListener('offline',render);
audio.onerror=pulihkan;
audio.onwaiting=()=>{clearTimeout(tunggu);tunggu=setTimeout(()=>{if(!audio.paused)pulihkan()},!navigator.onLine||bisa(allSongs().find(x=>x.id===cur))?8000:20000)};
audio.onplaying=()=>{clearTimeout(tunggu);percobaan=0;isiTakHingga();pramuat().catch(()=>{})};
audio.addEventListener('error',()=>catat('error '+audio.error?.code));
audio.onloadedmetadata=()=>{if(posisiUlang){audio.currentTime=Math.min(posisiUlang,durasiEfektif());posisiUlang=0}};
audio.onplay=()=>$('play').textContent='⏸\uFE0E';
audio.onpause=()=>$('play').textContent='▶\uFE0E';
function setelahLaguSelesai(dipotong=false){
  if(repeat===2){
    if(dipotong)audio.currentTime=0;
    return audio.play();
  }
  // antrean habis: dengan ∞ Lanjut, teruskan dengan lagu acak dari koleksi
  if(!repeat&&!antre.length&&order.indexOf(jangkar)>=order.length-1){
    if(!lanjut)return;
    const ada=allSongs().filter(s=>navigator.onLine||bisa(s)).map(s=>s.id);
    const lain=ada.filter(i=>!order.includes(i));
    if(lain.length){kocok(lain);order.push(...lain);queue.push(...lain)}
    else{ // semua koleksi sudah lewat: kocok ulang untuk putaran baru
      const baru=kocok(ada.filter(i=>i!==jangkar));
      if(!baru.length)return;
      order=[jangkar,...baru]; queue=[...order];
    }
    sumber='Random song from your library';
  }
  step(1);
}
audio.onended=()=>setelahLaguSelesai(false);
audio.ontimeupdate=()=>{
  const d=durasiEfektif();
  if(!audio.paused&&Number.isFinite(d)&&d>0&&Number.isFinite(audio.duration)&&d<audio.duration-.05&&audio.currentTime>=d-.03){
    audio.pause(); audio.currentTime=d; setelahLaguSelesai(true); return;
  }
  if(!geserAktif){$('geser').value=d>0?Math.min(audio.currentTime,d)/d*100:0;$('lewat').textContent=jam(Math.min(audio.currentTime,d))}
  if(!audio.paused&&Date.now()-terakhirSimpan>3000){ingat();pramuat().catch(()=>{})} // coba lagi kalau unduhan lagu berikutnya sempat gagal
  if(!terhitung&&cur!==null&&audio.currentTime>Math.min(30,d/2)){terhitung=true;hitung[cur]=(hitung[cur]||0)+1;tulis('hitung',hitung);catatPutar(cur)}
};
audio.ondurationchange=()=>$('total').textContent=jam(durasiEfektif());
audio.addEventListener('pause',()=>{if(audio.currentTime)ingat()});
addEventListener('pagehide',ingat);
const pemutar=document.querySelector('footer');
let barusanGeser=false;
pemutar.onclick=e=>{
  if(window.cuTubeVideoActive?.()||barusanGeser||cur===null||pemutar.classList.contains('penuh')||e.target.closest('button'))return;
  bukaPemutar();
};
$('tutup').onclick=e=>{e.stopPropagation();tutupPemutar()};
// ---- tombol kembali: tutup menu > pemutar > halaman, baru keluar ----
const lapisan=()=>(view==='beranda'?0:current()||view==='offline'?2:1)+pemutar.classList.contains('penuh')+(pemutar.classList.contains('penuh')&&pemutar.classList.contains('antrean'))+$('menu').open;
addEventListener('click',()=>setTimeout(()=>{
  for(let n=history.state?.n||0;n<lapisan()+1;)history.pushState({n:++n},'');
}));
addEventListener('popstate',e=>{
  if(window.jelajahKembali?.(e))return;
  if(window.cuTubeKembali?.())return;
  if($('menu').open)$('menu').close();
  else if(pemutar.classList.contains('penuh')&&pemutar.classList.contains('antrean'))pemutar.classList.remove('antrean');
  else if(pemutar.classList.contains('penuh')){tutupPemutar();if(window.geserIOS)lembarTurun?.beres?.()} // iPhone: geser-kembali sudah beranimasi
  else if(view!=='beranda')buka(current()||view==='offline'?'playlist':'beranda');
  else if(e.state?.n)history.go(-e.state.n);
  else pesan('Press again to exit');
});
// ketuk area gelap di luar menu untuk menutup
$('menu').addEventListener('click',e=>{const m=$('menu');if(e.target===m&&e.clientY<m.getBoundingClientRect().top)m.close()});
audio.addEventListener('play',()=>pemutar.classList.add('main'));
audio.addEventListener('pause',()=>pemutar.classList.remove('main'));
$('suka').onclick=()=>suka(cur);
$('geser').oninput=e=>{geserAktif=true;$('lewat').textContent=jam(e.target.value/100*durasiEfektif())};
$('geser').onchange=e=>{geserAktif=false;const d=durasiEfektif();if(d)audio.currentTime=Math.min(e.target.value/100*d,d)};
if('mediaSession' in navigator){
  const m=navigator.mediaSession;
  m.setActionHandler('play',toggle);m.setActionHandler('pause',toggle);
  m.setActionHandler('nexttrack',()=>step(1));m.setActionHandler('previoustrack',()=>step(-1));
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
// ---- lirik ----
let geserAuto, lirikId=null, baris_=[], aktifIdx=-1, jeda=0, vLirik=null;
const kunci=id=>'lirik:'+id, polos=t=>(t||'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');
const berwaktu=v=>!!v&&/\[\d+:\d+/.test(v.t);
const namaFileLirik=s=>{
  const audio=s.url.split('/').pop();
  const alias={
    'Tom Rosenthal - Home.mp3':'Tom Rosenthal - Home (Cover).txt'
  };
  return alias[audio]||audio.replace(/\.mp3$/i,'')+'.txt';
};
async function lirikRepo(s){
  if(!s?.isBank)return null;
  const file=namaFileLirik(s);
  const r=await fetch('lirik/'+encodeURIComponent(file),{cache:'no-store'});
  if(!r.ok)return null;
  const t=(await r.text()).replace(/^\uFEFF/,'').trim();
  return t?{t,file}:null;
}
async function ambilLirik(s,ke){
  const ada=baca(kunci(s.id)), d=durasiLagu(s)||(s.id===cur&&isFinite(audio.duration)?durasiEfektif():0);
  if(ke===undefined){
    // File pemilik aplikasi menjadi sumber utama, termasuk di atas cache manual lama.
    try{
      const lokal=await lirikRepo(s);
      if(lokal){
        const sama=ada?.source==='repo'&&ada.t===lokal.t;
        const v={t:lokal.t,geser:sama&&Number.isFinite(+ada.geser)?+ada.geser:0,cocok:1,source:'repo',file:lokal.file};
        tulis(kunci(s.id),v);return v;
      }
    }catch{}
    // Cache repo tetap dapat dipakai jika jaringan sedang tidak tersedia.
    if(ada?.source==='repo')return ada;
    // Lirik manual hanya dipakai untuk lagu yang tidak memiliki file repo.
    if(ada?.source==='manual')return ada;
    // Kompatibilitas untuk lirik manual versi lama jika tidak ada file repo.
    if(ada?.manual&&!ada?.source)return ada;
    // Versi alternatif hanya bertahan setelah pengguna memilihnya secara eksplisit.
    if(ada?.source==='lrclib-alternate')return ada;
  }
  // hasil geser otomatis (geser.json) hanya untuk lagu tanpa file lirik repo
  if(ke===undefined&&s.isBank&&!ada?.manual&&!(ada?.geser&&!ada.lr))try{
    geserAuto??=fetch('geser.json',{cache:'no-cache'}).then(r=>r.ok?r.json():{});
    const g=(await geserAuto)[s.url.split('/').pop().replace(/\.mp3$/i,'')], lr=g&&g.id+':'+g.geser;
    if(g&&ada?.lr!==lr){
      const x=await (await fetch('https://lrclib.net/api/get/'+g.id,{signal:AbortSignal.timeout(10000)})).json();
      if(x.syncedLyrics){const v={t:x.syncedLyrics,geser:g.geser,cocok:1,lr,source:'lrclib'};tulis(kunci(s.id),v);return v}
    }else if(g)return ada;
  }catch{geserAuto=null}
  // Lirik otomatis yang sudah tersimpan tetap dapat digunakan jika tidak ada file lokal.
  if(ke===undefined&&berwaktu(ada)&&(ada.cocok||ada.geser||!d||!navigator.onLine))return ada;
  if(!s.artist)return ada;
  const judul=s.title.replace(/\(.*?\)/g,'').trim(), artis=s.artist.split(/,|&| feat| ft\./i)[0].trim();
  const beda=x=>d?Math.abs(x.duration-d):0;
  const cari=async q=>{
    const r=await fetch('https://lrclib.net/api/search?'+new URLSearchParams(q),{signal:AbortSignal.timeout(10000)});
    if(!r.ok)throw 0;
    return (await r.json()).filter(x=>polos(x.trackName).includes(polos(judul))&&(polos(x.artistName).includes(polos(artis))||polos(artis).includes(polos(x.artistName))));
  };
  try{
    let hasil=await cari({track_name:judul,artist_name:artis});
    if(!hasil.some(x=>x.syncedLyrics))hasil=hasil.concat(await cari({q:artis+' '+judul}));
    // yang berwaktu diutamakan, lalu durasi paling mirip dengan file
    const versi=[...new Map(hasil.filter(x=>x.syncedLyrics).sort((p,q)=>beda(p)-beda(q)).map(x=>[x.syncedLyrics,x])).values()];
    const x=versi[(ke||0)%versi.length]||hasil.find(x=>x.plainLyrics);
    if(!x)return ada;
    const v={t:x.syncedLyrics||x.plainLyrics,geser:0,cocok:d?1:0,source:ke===undefined?'lrclib':'lrclib-alternate'};
    if(ke!==undefined)v.ke=ke;
    tulis(kunci(s.id),v);return v;
  }catch{return ada}
}
let mengambil=false;
async function semuaLirik(){
  if(mengambil)return; mengambil=true;
  for(const s of bankSongs){if(!navigator.onLine)break;await ambilLirik(s)}
  mengambil=false;
  const hasil=bankSongs.map(s=>({s,v:baca(kunci(s.id))}));
  const tersedia=hasil.filter(x=>typeof x.v?.t==='string'&&x.v.t.trim()).length;
  const bertimestamp=hasil.filter(x=>berwaktu(x.v)).length;
  const belum=hasil.filter(x=>!(typeof x.v?.t==='string'&&x.v.t.trim()));
  $('infoLirik').textContent=bankSongs.length
    ?'Lyrics available '+tersedia+'/'+bankSongs.length+' · synced '+bertimestamp+'/'+bankSongs.length+(belum.length?'. Not found: '+belum.map(x=>x.s.title).join(', '):'')
    :'';
}
addEventListener('online',semuaLirik);
function urai(t){
  const out=[];
  for(const l of t.split('\n')){
    const tanda=[...l.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)], isi=l.replace(/\[[^\]]*\]/g,'').trim();
    for(const m of tanda)out.push({w:+m[1]*60+ +m[2],isi});
  }
  return out.sort((x,y)=>x.w-y.w);
}
async function tampilLirik(){
  lirikId=cur; jeda=0; baris_=[]; aktifIdx=-1;
  const p=$('panel'), s=allSongs().find(x=>x.id===cur);
  p.className=''; p.replaceChildren();
  if(!s||!pemutar.classList.contains('lirik')){lirikId=null;return}
  p.textContent='Finding lyrics…';
  const v=await ambilLirik(s); if(lirikId!==s.id||cur!==s.id)return;
  vLirik=v;
  p.textContent='';
  const baru=t=>{const e=document.createElement('p');e.textContent=t;p.append(e);return e};
  if(v){
    baris_=urai(v.t);
    if(baris_.length)for(const b of baris_){b.el=baru(b.isi);b.el.onclick=()=>{
      audio.currentTime=Math.max(0,b.w+v.geser+.01);audio.play().catch(()=>{})
      jeda=0;aktifIdx=-1;sorot();
    }}
    else{
      p.className='polos';
      v.t.split('\n').forEach(baru);
    }
  }else baru(navigator.onLine?'Lyrics not found.':'Lyrics not saved yet.');
  sorot();
}
function sorot(){
  if(!baris_.length)return;
  const g=vLirik?.geser||0;
  let i=-1; while(i+1<baris_.length&&baris_[i+1].w+g<=audio.currentTime+.4)i++;
  if(i===aktifIdx||Date.now()<jeda)return; aktifIdx=i;
  baris_.forEach((b,n)=>b.el.classList.toggle('kini',n===i));
  $('panel').classList.remove('gulir');
  const e=baris_[Math.max(i,0)].el, p=$('panel'); luncur(p,e.offsetTop-p.clientHeight*.4+e.clientHeight/2);
}
// lirik ala Apple Music: baris bergerak menyusul satu per satu
const PEGAS=CSS.supports('animation-timing-function','linear(0,1)')
  ?'linear('+Array.from({length:41},(_,i)=>i===40?1:+(1-(1+9*i/40)*Math.exp(-9*i/40)).toFixed(4)).join(',')+')'
  :'cubic-bezier(.4,0,.2,1)';
    function tepi(p){
  const t=p.clientHeight;
  for(const e of p.querySelectorAll(':scope>p')){
    const tengah=e.offsetTop-p.scrollTop+e.offsetHeight/2, jarak=Math.min(tengah,t-tengah);
    e.style.setProperty('--buram',e.classList.contains('kini')?'0px':jarak<t*.1?'2.4px':jarak<t*.2?'1.2px':'0px');
  }
}
function luncur(p,tujuan){
  const awal=p.scrollTop;
  p.scrollTop=tujuan;
  const d=p.scrollTop-awal;
  tepi(p);
  if(!d||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  let k=0;
  for(const e of p.children){
    const atas=e.offsetTop-p.scrollTop;
    if(atas+e.offsetHeight<-Math.abs(d)||atas>p.clientHeight+Math.abs(d))continue;
    const sisa=parseFloat(getComputedStyle(e).translate.split(' ')[1])||0;
    e.getAnimations().forEach(a=>a.id==='luncur'&&a.cancel());
    e.animate([{translate:`0 ${d+sisa}px`},{translate:'0 0'}],{id:'luncur',duration:1000,delay:Math.min(k++,8)*45,easing:PEGAS,fill:'backwards'});
  }
}
setInterval(()=>{if(!audio.paused&&!document.hidden&&pemutar.classList.contains('lirik'))sorot()},100);
function tempel(s,v){
  const m=$('menu'), t=document.createElement('textarea'); t.value=v?.t||''; t.placeholder='Paste lyrics or the contents of an .lrc file';
  m.replaceChildren(t,btn('Save','Save lyrics',()=>{m.close();t.value.trim()?tulis(kunci(s.id),{t:t.value,geser:0,manual:1,source:'manual'}):localStorage.removeItem(kunci(s.id));tampilLirik()}),btn('Cancel','Cancel',()=>m.close()));
  m.className='';m.showModal();
}
audio.addEventListener('timeupdate',sorot);
const segarkan=()=>{aktifIdx=-1;jeda=0;sorot()};
for(const t of ['emptied','loadedmetadata','play','seeked'])audio.addEventListener(t,segarkan);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)segarkan()});
// saat lirik digulir dengan jari, jangan ditarik balik selama 3 detik
for(const t of ['touchmove','wheel'])$('panel').addEventListener(t,()=>{jeda=Date.now()+3000;aktifIdx=-1;$('panel').classList.add('gulir')},{passive:true});
$('tbLirik').onclick=()=>{pemutar.classList.remove('antrean');pemutar.classList.toggle('lirik');tampilLirik();$(pemutar.classList.contains('lirik')?'panel':'besar').animate([{opacity:0},{opacity:1}],{duration:300,easing:'ease-out'})};
// ---- nama dan foto playlist ----
function kecilkan(f){
  if(f.type==='image/gif'&&f.size<2e6)return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(f)});
  return createImageBitmap(f).then(g=>{
    const c=document.createElement('canvas'), n=Math.min(g.width,g.height); c.width=c.height=500;
    c.getContext('2d').drawImage(g,(g.width-n)/2,(g.height-n)/2,n,n,0,0,500,500);
    return c.toDataURL('image/jpeg',.85);
  });
}
$('ubahPl').onclick=()=>{
  const l=current(); if(!l)return;
  let foto=l.foto;
  const m=$('menu'), nama=elemen('input'), file=elemen('input'), info=elemen('b','',foto?'Photo set':'No photo yet');
  nama.value=l.name; nama.maxLength=60; nama.setAttribute('aria-label','Playlist name');
  file.type='file'; file.accept='image/*'; file.hidden=true;
  file.onchange=async()=>{try{foto=await kecilkan(file.files[0]);info.textContent='New photo selected'}catch{info.textContent='Couldn\'t read that photo'}};
  m.replaceChildren(elemen('b','','Edit playlist'),nama,file,info,
    btn('🖼 Choose photo','Choose photo',()=>file.click()),
    btn('Remove photo','Remove photo',()=>{foto=undefined;info.textContent='Photo will be removed'}),
    btn('Save','Save playlist',async()=>{l.name=nama.value.trim()||l.name;l.foto=foto;m.close();await saveList(l)}),
    btn('Cancel','Cancel',()=>m.close()));
  m.className='';m.showModal();nama.blur();
};
// ---- antrean: geser ≡ untuk urutkan, geser baris ke kiri untuk hapus ----
let menyeret=false, tandaAntre='';
// bunyi "tik" pendek dan pelan saat menyeret antrean
let ac, tidur;
function tik(){
  const A=window.AudioContext||window.webkitAudioContext; if(!A)return;
  ac??=new A(); ac.resume(); clearTimeout(tidur);
  const o=ac.createOscillator(), g=ac.createGain(), t=ac.currentTime;
  o.frequency.value=1800;
  g.gain.setValueAtTime(.04,t); g.gain.exponentialRampToValueAtTime(.001,t+.03);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t+.035);
  tidur=setTimeout(()=>ac.suspend(),1500);
}
function barisAntre(s,kotak,simpan){
  const r=elemen('div','antre'), t=elemen('div','teks'), pegang=elemen('i','','≡');
  t.append(elemen('b','',s.title),elemen('small','',s.artist||'From phone'));
  r.lagu=s.id; r.append(sampul(s),t,pegang); kotak.append(r);
  const selesai=()=>{simpan([...kotak.children].map(e=>e.lagu));ingat();tandaAntre='';gambarAntre()};
  pegang.onpointerdown=e=>{
    if(menyeret)return;
    e.stopPropagation(); e.preventDefault(); menyeret=true; r.classList.add('diseret');
    const awal=jangkar, daftar=$('daftarAntre'), pegangY=e.clientY-r.getBoundingClientRect().top;
    navigator.vibrate?.(12); tik(); pemutar.classList.add('tarik');
    const gerak=ev=>{
      if(ev.pointerId!==e.pointerId)return;
      const b=daftar.getBoundingClientRect();
      if(ev.clientY<b.top+40)daftar.scrollTop-=12; else if(ev.clientY>b.bottom-60)daftar.scrollTop+=12;
      const lain=[...kotak.children].find(x=>{const k=x.getBoundingClientRect();return x!==r&&!x.getAnimations().length&&ev.clientY>k.top&&ev.clientY<k.bottom});
      if(lain){
        const lama=lain.getBoundingClientRect().top;
        r.compareDocumentPosition(lain)&4?lain.after(r):lain.before(r);
        lain.animate([{translate:'0 '+(lama-lain.getBoundingClientRect().top)+'px'},{translate:'0 0'}],{duration:220,easing:'cubic-bezier(.2,.9,.3,1.2)'});
        navigator.vibrate?.(6); tik();
      }
      // baris yang dipegang menempel di jari
      r.style.translate='';
      r.style.translate='0 '+(ev.clientY-pegangY-r.getBoundingClientRect().top)+'px';
    };
    const lepas=ev=>{
      if(ev.pointerId!==e.pointerId)return;
      removeEventListener('pointermove',gerak); removeEventListener('pointerup',lepas); removeEventListener('pointercancel',lepas);
      const dari=r.style.translate||'0 0'; r.style.translate='';
      pemutar.classList.remove('tarik'); tik();
      r.animate([{translate:dari},{translate:'0 0'}],{duration:180,easing:'ease-out'}).onfinish=()=>{
        menyeret=false; r.classList.remove('diseret');
        // lagu sudah berganti di tengah seretan: urutan lama tidak dipakai
        if(jangkar===awal)selesai(); else{tandaAntre='';gambarAntre()}
      };
    };
    addEventListener('pointermove',gerak); addEventListener('pointerup',lepas); addEventListener('pointercancel',lepas);
  };
  let x0=null,y0;
  r.onpointerdown=e=>{x0=e.clientX;y0=e.clientY};
  r.onpointermove=e=>{if(x0===null)return;const dx=e.clientX-x0;r.style.left=-dx>Math.abs(e.clientY-y0)?dx+'px':''};
  r.onpointerup=e=>{if(x0===null)return;const dx=e.clientX-x0;x0=null;r.style.left='';if(dx<-80&&-dx>Math.abs(e.clientY-y0)){r.remove();selesai()}};
  r.onpointercancel=()=>{x0=null;r.style.left=''};
}
function gambarAntre(){
  if(!pemutar.classList.contains('antrean')||menyeret)return;
  $('kAcak').classList.toggle('on',shuffle);
  $('kUlang').classList.toggle('on',repeat>0); $('kUlang').classList.toggle('satu',repeat===2); $('kUlang').setAttribute('aria-label',['Repeat','Repeat all','Repeat one'][repeat]);
  $('kLanjut').classList.toggle('on',lanjut);
  for(const [id,on] of [['kAcak',shuffle],['kUlang',repeat>0],['kLanjut',lanjut]])$(id).setAttribute('aria-pressed',on);
  const nama=typeof sumber==='number'?lists.find(l=>l.id===sumber)?.name:sumber;
  $('sumberAntre').textContent=!nama?'':nama.startsWith('Random song')?nama:'From '+nama;
  const i=order.indexOf(jangkar), sisa=cariLagu(order.slice(i+1)), milik=cariLagu(antre);
  const tanda=JSON.stringify([milik,sisa].map(a=>a.map(s=>s.id)).concat(lanjut,repeat));
  if(tanda===tandaAntre)return; tandaAntre=tanda;
  const d=$('daftarAntre'), posisi=d.scrollTop;
  d.replaceChildren();
  const bagian=(judul,isi,simpan)=>{
    if(judul)d.append(elemen('h3','',judul));
    const kotak=elemen('div'); d.append(kotak);
    for(const s of isi)barisAntre(s,kotak,simpan);
  };
  if(milik.length)bagian('Your queue',milik,ids=>antre=ids);
  if(sisa.length)bagian(milik.length?'Up next':'',sisa,ids=>order.splice(i+1,order.length,...ids));
  else if(!milik.length)d.append(elemen('p','',repeat?'Repeating this song.':lanjut?'After this, random songs from your library.':'The queue ends after this song.'));
  d.scrollTop=posisi;
}
$('tbAntre').onclick=()=>{
  const buka=pemutar.classList.toggle('antrean');
  if(buka){pemutar.classList.remove('lirik');tampilLirik();pemutar.scrollTop=0;tandaAntre='';gambarAntre();$('daftarAntre').scrollTop=0}
  if(!matchMedia('(prefers-reduced-motion:reduce)').matches)$(buka?'antrean':'besar').animate([{opacity:0,translate:'0 16px'},{opacity:1,translate:'0 0'}],{duration:250,easing:'ease-out'});
};
$('kAcak').onclick=()=>{$('acak').click();ingat();gambarAntre()};
$('kUlang').onclick=()=>{$('ulang').click();gambarAntre()};
$('kLanjut').onclick=()=>{
  tulis('lanjut',lanjut=!lanjut);
  if(lanjut)isiTakHingga();
  else{ // ∞ dimatikan: buang lagu tambahan yang belum diputar
    const i=order.indexOf(jangkar), buang=new Set(order.slice(i+1).filter(x=>otomatis.has(x)));
    order=order.filter(x=>!buang.has(x)); queue=queue.filter(x=>!buang.has(x)); ingat();
  }
  gambarAntre();
};
start().catch(()=>$('lagu').textContent='Storage couldn\'t be opened. Don\'t use private mode.');

// ---- cuplikan 20 detik saat memilih lagu untuk playlist ----
const coba=new Audio(); let cobaBaris=null, cobaAwal=0, lanjutUtama=false;
function stopCuplikan(sambung=true){
  if(!cobaBaris)return;
  coba.pause(); cobaBaris.classList.remove('dicoba'); cobaBaris=null;
  if(sambung&&lanjutUtama)audio.play().catch(()=>{});
}
function cuplik(r){
  if(r===cobaBaris)return stopCuplikan();
  const s=allSongs().find(x=>String(x.id)===r.dataset.k); if(!s)return;
  if(!navigator.onLine&&!bisa(s))return pesan('This song isn\'t downloaded');
  const utama=cobaBaris?lanjutUtama:!audio.paused;
  stopCuplikan(false); lanjutUtama=utama; audio.pause();
  cobaBaris=r; r.classList.add('dicoba');
  if(coba.src.startsWith('blob:'))URL.revokeObjectURL(coba.src);
  coba.src=s.isBank?s.url:URL.createObjectURL(s.file);
  coba.onloadedmetadata=()=>{cobaAwal=Math.min(45,coba.duration/3);coba.currentTime=cobaAwal};
  coba.play().catch(()=>{});
}
coba.ontimeupdate=()=>{if(coba.currentTime>cobaAwal+20)stopCuplikan()};
coba.onended=()=>stopCuplikan();
audio.addEventListener('play',()=>stopCuplikan(false));
$('menu').addEventListener('close',()=>stopCuplikan());
$('menu').addEventListener('click',e=>{const r=e.target.closest('.pilih[data-k]');if(r&&!e.target.closest('button'))cuplik(r)});
// baris "Suggested" di halaman playlist juga bisa dicoba
$('lagu').addEventListener('click',e=>{const r=e.target.closest('.pilih[data-k]');if(r&&!e.target.closest('button'))cuplik(r)});

// ---- notifikasi dan layar kunci: status putar dan bilah waktu ----
if('mediaSession' in navigator){
  const m=navigator.mediaSession;
  const posisi=()=>{
    m.playbackState=audio.paused?'paused':'playing';
    const d=durasiEfektif();
    if(m.setPositionState&&isFinite(d)&&d>0)try{m.setPositionState({duration:d,position:Math.min(audio.currentTime,d),playbackRate:audio.playbackRate||1})}catch{}
  };
  for(const t of ['loadedmetadata','playing','pause','seeked','ratechange','durationchange'])audio.addEventListener(t,posisi);
  try{m.setActionHandler('seekto',e=>{audio.currentTime=Math.min(e.seekTime,durasiEfektif());posisi()})}catch{}
}
// ---- sinkronisasi versi otomatis tanpa dialog update ----
if('serviceWorker' in navigator){
  let lama=navigator.serviceWorker.controller, updateTertunda=false, timerUpdate=null;
  let terakhirInteraksi=Date.now();

  const amanDiterapkan=()=>{
    const videoAktif=[...document.querySelectorAll('video')].some(v=>!v.paused&&!v.ended);
    const fokus=document.activeElement;
    const sedangMengetik=!!fokus?.matches?.('input,textarea,select,[contenteditable="true"]');
    return document.visibilityState!=='hidden'
      && audio.paused
      && !videoAktif
      && !sedangMengetik
      && !document.querySelector('dialog[open]')
      && Date.now()-terakhirInteraksi>=8000;
  };

  const cobaTerapkan=()=>{
    if(!updateTertunda||document.hidden)return;
    clearTimeout(timerUpdate);
    if(!amanDiterapkan()){
      timerUpdate=setTimeout(cobaTerapkan,4000);
      return;
    }
    timerUpdate=setTimeout(()=>{
      if(amanDiterapkan())location.reload();
      else cobaTerapkan();
    },900);
  };

  const catatInteraksi=()=>{
    terakhirInteraksi=Date.now();
    if(updateTertunda)cobaTerapkan();
  };
  ['pointerdown','touchstart','keydown'].forEach(event=>
    document.addEventListener(event,catatInteraksi,{capture:true,passive:true})
  );

  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(!lama){lama=navigator.serviceWorker.controller;return}
    lama=navigator.serviceWorker.controller;
    updateTertunda=true;
    cobaTerapkan();
  });

  ['pause','ended'].forEach(event=>audio.addEventListener(event,cobaTerapkan));
  document.addEventListener('focusout',()=>setTimeout(cobaTerapkan,0),true);
  document.addEventListener('close',()=>setTimeout(cobaTerapkan,0),true);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden){
      navigator.serviceWorker.getRegistration().then(r=>r?.update()).catch(()=>{});
      cobaTerapkan();
    }
  });
  window.addEventListener('online',()=>navigator.serviceWorker.getRegistration().then(r=>r?.update()).catch(()=>{}));
  window.addEventListener('focus',cobaTerapkan);
}

// ---- versi app dan panduan agar musik tidak berhenti ----
const VERSI='2.0';
function panduan(){
  const m=$('menu');
  m.replaceChildren(elemen('b','','Keep the music playing'),
    elemen('p','','With the screen off, battery saver can stop the music.'),
    elemen('p','','Open Settings → Apps → Chrome → Battery → choose "Unrestricted".'),
    elemen('small','','WAVERA version '+VERSI),
    btn('Got it','Got it',()=>m.close(),'utama'));
  m.className='';m.showModal();
  tulis('panduan',1);
}
$('lagu').after(Object.assign(btn('WAVERA version '+VERSI+' · Help','Version and help',panduan),{id:'versi'}));
if(/Android/i.test(navigator.userAgent))setTimeout(()=>{if(!baca('panduan')&&!$('menu').open)panduan()},1500);

// file lagu yang dipotong heningnya: buang salinan lama sekali saja, lalu unduh ulang
if(!baca('rapi13')&&'caches' in window)caches.open(M).then(async c=>{
  for(const u of ["musik/Hindia - Evakuasi.mp3", "musik/Hindia - Evaluasi.mp3"]){await c.delete(u,{ignoreVary:true});delete durasi[bankSongs.find(s=>s.url===u)?.id]}
  tulis('rapi13',1); unduhSemua();
});

// ---- bilah waktu: bagian yang sudah diputar terisi ----
const isiBilah=()=>$('geser').style.setProperty('--isi',($('geser').value||0)+'%');
for(const t of ['timeupdate','emptied','loadedmetadata','seeked'])audio.addEventListener(t,isiBilah);
$('geser').addEventListener('input',isiBilah);

// ---- lagu baru muncul saat app dibuka lagi ----
async function cekLaguBaru(){
  if(document.hidden||!navigator.onLine||!bankSongs.length)return;
  const res=await fetch('bank.json',{cache:'no-cache'}); if(!res.ok)return;
  const data=await res.json(), lama=new Set(bankSongs.map(s=>s.url));
  const baru=data.filter(x=>!lama.has(x.url)).length;
  const lamaPerUrl=new Map(bankSongs.map(s=>[s.url,s]));
  const metadataVideoBerubah=data.some(x=>{
    const lamaSong=lamaPerUrl.get(x.url);
    return !lamaSong
      ||(lamaSong.gdrive_id||null)!==(x.gdrive_id||null)
      ||Number(lamaSong.video_duration||0)!==Number(x.video_duration||0);
  });
  if(!baru&&!metadataVideoBerubah&&data.length===lama.size)return;
  bankSongs=data.map(x=>({id:'bank:'+x.url,title:x.title,url:x.url,artist:x.artist,album:x.album,pop:x.pop,cover:x.cover,gdrive_id:x.gdrive_id||null,video_duration:Number(x.video_duration)||0,isBank:true}));
  await load(); render();
  if(baru)pesan(plural(baru,'new song'));
  await unduhSemua(); await hitungDurasi(); semuaLirik();
}
document.addEventListener('visibilitychange',()=>cekLaguBaru().catch(()=>{}));
