const $=id=>document.getElementById(id), audio=new Audio();
let db, songs=[], bankSongs=[], lists=[], view='', queue=[], order=[], geserAktif=false, cur=null, shuffle=false, repeat=false, url;
const baca=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}};
const tulis=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
const favorit=new Set(baca('favorit',[])), durasi=baca('durasi',{});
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
      bankSongs=data.map((item,idx)=>({id:'bank:'+item.url,title:item.title,url:item.url,artist:item.artist,cover:item.cover,isBank:true}));
    }
  }catch{}
  await cekCache().catch(()=>{});
  await load();
  if(!cur)lanjutkan();
  navigator.storage?.persist?.();
  await unduhSemua();
  hitungDurasi();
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
async function siapkan(){
  const i=order.indexOf(cur);
  for(const id of order.slice(i,i+3)){
    const s=allSongs().find(x=>x.id===id);
    if(s?.isBank&&navigator.onLine)await simpan(s.url);
  }
}
// unduh semua lagu Bank Musik otomatis, satu per satu
let mengunduh=false;
async function unduhSemua(){
  if(mengunduh||!('caches' in window))return;
  mengunduh=true;
  const info=$('status'), jumlah=()=>bankSongs.filter(bisa).length;
  try{
    await cekCache();
    const c=await caches.open(M);
    for(const s of bankSongs){
      if(!navigator.onLine)break;
      if(s.cover&&!await c.match(s.cover))await c.add(s.cover).catch(()=>{});
      if(bisa(s))continue;
      info.textContent='Mengunduh '+(jumlah()+1)+'/'+bankSongs.length+'…';
      await simpan(s.url);
    }
    info.textContent=!bankSongs.length?'':jumlah()===bankSongs.length?'Semua lagu tersimpan offline':jumlah()+'/'+bankSongs.length+' lagu tersimpan, sisanya dilanjutkan saat online';
  }finally{mengunduh=false}
}
addEventListener('online',()=>bankSongs.length?unduhSemua():start());

// lagu tidak bisa diputar: lanjut ke lagu berikutnya yang tersedia offline
function lompat(){
  const i=order.indexOf(cur), urut=[...order.slice(i+1),...order.slice(0,Math.max(i,0))];
  const id=urut.find(x=>bisa(allSongs().find(s=>s.id===x)));
  if(id!==undefined)return play(id);
  audio.pause(); $('kini').textContent='Tidak ada internet dan belum ada lagu tersimpan offline';
}
// koneksi putus di tengah lagu
async function pulihkan(){
  clearTimeout(tunggu);
  const s=allSongs().find(x=>x.id===cur); if(!s)return;
  await cekCache();
  if(bisa(s)&&percobaan<2){
    percobaan++; posisiUlang=audio.currentTime||posisiUlang;
    audio.load(); audio.play().catch(()=>{});
  }else lompat();
}
async function load(){
  songs=await req(store('songs').getAll());
  lists=await req(store('lists').getAll());
  // playlist lama memakai nomor urut; ubah ke id berdasarkan file
  if(bankSongs.length)for(const l of lists)if(l.ids.some(i=>String(i).startsWith('bank_'))){
    l.ids=l.ids.map(i=>String(i).startsWith('bank_')?bankSongs[i.slice(5)]?.id:i).filter(i=>i!==undefined);
    await req(store('lists','readwrite').put(l));
  }
  render();
}
const current=()=>lists.find(l=>l.id===view);
const shown=()=>{
  const l=current(), q=view==='cari'?$('cari').value.toLowerCase():'', gabungan=allSongs();
  const all=l?l.ids.map(i=>gabungan.find(s=>s.id===i)).filter(Boolean):gabungan;
  return all.filter(s=>(view!=='offline'||bisa(s))&&(view!=='favorit'||favorit.has(s.id))&&(s.title+' '+(s.artist||'')).toLowerCase().includes(q));
};
function btn(text,label,fn,cls){const b=document.createElement('button');b.textContent=text;b.title=label;b.setAttribute('aria-label',label);b.onclick=fn;if(cls)b.className=cls;return b}
async function saveList(l){await req(store('lists','readwrite').put(l));await load()}

function sampul(s){
  const d=document.createElement('span'); d.className='sampul'; d.textContent=s.title[0].toUpperCase();
  d.style.background='hsl('+[...s.title].reduce((h,x)=>(h*31+x.charCodeAt(0))%360,0)+' 35% 32%)';
  if(s.cover){const i=new Image();i.src=s.cover;i.alt='';i.onerror=()=>i.remove();d.append(i)}
  return d;
}
function suka(id){
  favorit.has(id)?favorit.delete(id):favorit.add(id);
  tulis('favorit',[...favorit]); render();
}
function tampilKini(){
  const s=allSongs().find(x=>x.id===cur);
  $('kini').textContent=s?s.title:'Belum ada lagu diputar'; $('artis').textContent=s?s.artist||'Lagu dari HP':'';
  const g=s?sampul(s):Object.assign(document.createElement('span'),{className:'sampul',textContent:'♫'});
  g.id='besar'; $('besar').replaceWith(g);
}
function buka(v){view=v;render();scrollTo(0,0)}
function menu(s){
  const m=$('menu'), l=current(), judul=document.createElement('b');
  judul.textContent=s.title; m.replaceChildren(judul);
  const item=(teks,fn)=>m.append(btn(teks,teks,async()=>{m.close();await fn()}));
  item(favorit.has(s.id)?'♥ Hapus dari favorit':'♡ Tambah ke favorit',()=>suka(s.id));
  for(const p of lists)if(!p.ids.includes(s.id))item('+ '+p.name,()=>{p.ids.push(s.id);return saveList(p)});
  item('+ Playlist baru',()=>{const name=prompt('Nama playlist')?.trim();if(name)return saveList({name,ids:[s.id]})});
  if(l){
    const i=l.ids.indexOf(s.id);
    if(i>0)item('↑ Naikkan urutan',()=>{[l.ids[i-1],l.ids[i]]=[l.ids[i],l.ids[i-1]];return saveList(l)});
    item('✕ Keluarkan dari playlist',()=>{l.ids=l.ids.filter(x=>x!==s.id);return saveList(l)});
  }
  if(!s.isBank)item('🗑 Hapus lagu dari HP',async()=>{
    if(!confirm('Hapus "'+s.title+'"?'))return;
    await req(store('songs','readwrite').delete(s.id));
    if(cur===s.id){audio.pause();audio.removeAttribute('src');audio.load();cur=null;tulis('terakhir',null)}
    await load(); tampilKini();
  });
  item('Batal',()=>{});
  m.showModal();
}
function baris(gambar,judul,sub,fn){
  const li=document.createElement('li'), b=btn('',judul,fn,'judul'), n=document.createElement('b'), k=document.createElement('small');
  n.textContent=judul; k.textContent=sub; b.append(n,k); li.append(gambar,b); return li;
}
function render(){
  const l=current(), daftar=view==='playlist', f=favorit.has(cur);
  $('suka').textContent=f?'♥':'♡'; $('suka').classList.toggle('on',f);
  $('judulTab').textContent=l?l.name:{'':'Lagu',favorit:'Favorit',playlist:'Playlist',cari:'Cari',offline:'Tersimpan offline'}[view];
  $('cari').hidden=view!=='cari'; $('baru').hidden=!daftar; $('hapusPl').hidden=!l;
  const tab=l||view==='offline'?'playlist':view;
  document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.tab===tab));
  let isi;
  if(daftar){
    $('acakSemua').hidden=true;
    const ikon=t=>Object.assign(document.createElement('span'),{className:'sampul',textContent:t});
    isi=[baris(ikon('↓'),'Tersimpan offline',allSongs().filter(bisa).length+' lagu',()=>buka('offline')),
      ...lists.map(p=>baris(ikon('☰'),p.name,p.ids.length+' lagu',()=>buka(p.id)))];
  }else{
    const items=shown(); $('acakSemua').hidden=!items.length;
    isi=items.map(s=>{
      const info=[s.artist||'Lagu dari HP',durasi[s.id]?jam(durasi[s.id]):'',bisa(s)?'↓':''].filter(Boolean).join(' · ');
      const li=baris(sampul(s),s.title,info,()=>{queue=shown().map(x=>x.id);cur=s.id;susun();play(s.id)});
      if(s.id===cur)li.className='aktif';
      if(!navigator.onLine&&!bisa(s))li.classList.add('redup');
      li.append(btn('⋮','Menu '+s.title,()=>menu(s),'titik'));
      return li;
    });
  }
  $('lagu').replaceChildren(...isi);
  if(!isi.length)$('lagu').textContent='Tidak ada lagu di sini.';
}
function kocok(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function susun(){
  if(!shuffle)order=[...queue];
  else order=queue.includes(cur)?[cur,...kocok(queue.filter(i=>i!==cur))]:kocok([...queue]);
}
function muat(s){
  URL.revokeObjectURL(url);
  if(s.isBank)audio.src=s.url;
  else{url=URL.createObjectURL(s.file);audio.src=url}
  tampilKini();
  if('mediaSession' in navigator)navigator.mediaSession.metadata=new MediaMetadata({title:s.title,artist:s.artist||'',artwork:s.cover?[{src:s.cover,sizes:'500x500',type:'image/jpeg'}]:[]});
}
function play(id){
  const s=allSongs().find(x=>x.id===id); if(!s)return;
  cur=id; clearTimeout(tunggu); percobaan=0; posisiUlang=0;
  if(!navigator.onLine&&!bisa(s))return lompat();
  muat(s); audio.play().catch(()=>{});
  ingat(); render(); siapkan();
}
// ---- lanjut dari lagu terakhir ----
let terakhirSimpan=0;
function ingat(){
  if(cur===null)return;
  terakhirSimpan=Date.now();
  tulis('terakhir',{id:cur,t:posisiUlang||audio.currentTime||0,queue,order,shuffle,repeat});
}
function lanjutkan(){
  const x=baca('terakhir'), s=x&&allSongs().find(v=>v.id===x.id); if(!s)return;
  ({queue,order,shuffle,repeat}=x); cur=x.id; posisiUlang=x.t;
  $('acak').classList.toggle('on',shuffle); $('ulang').classList.toggle('on',repeat);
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
  const ada=new Set(allSongs().map(s=>s.id)); order=order.filter(i=>ada.has(i)); if(!order.length)return;
  let i=order.indexOf(cur)+d;
  if(shuffle&&i>=order.length){kocok(order);if(order.length>1&&order[0]===cur)order.push(order.shift());i=0}
  const n=order.length;
  for(let k=0;k<n;k++){
    const id=order[((i+d*k)%n+n)%n];
    if(navigator.onLine||bisa(allSongs().find(s=>s.id===id)))return play(id);
  }
  lompat();
}
function toggle(){
  if(cur===null){queue=shown().map(s=>s.id);susun();return play(order[0])}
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
  }catch{alert('Lagu gagal disimpan. Cek ruang penyimpanan HP.')}
  e.target.value=''; await load(); hitungDurasi();
};
$('baru').onclick=()=>{const name=prompt('Nama playlist')?.trim();if(name)saveList({name,ids:[]})};
$('hapusPl').onclick=async()=>{if(!confirm('Hapus playlist ini? Lagunya tetap ada.'))return;await req(store('lists','readwrite').delete(current().id));view='playlist';await load()};
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{buka(b.dataset.tab);if(view==='cari')$('cari').focus()});
$('acakSemua').onclick=()=>{
  queue=shown().filter(s=>navigator.onLine||bisa(s)).map(s=>s.id); if(!queue.length)return;
  shuffle=true; $('acak').classList.add('on'); cur=null; susun(); play(order[0]);
};
$('cari').oninput=render;
$('play').onclick=toggle; $('next').onclick=()=>step(1); $('prev').onclick=()=>step(-1);
$('acak').onclick=e=>{e.target.classList.toggle('on',shuffle=!shuffle);susun()};
$('ulang').onclick=e=>e.target.classList.toggle('on',repeat=!repeat);
addEventListener('online',render); addEventListener('offline',render);
audio.onerror=pulihkan;
audio.onwaiting=()=>{clearTimeout(tunggu);tunggu=setTimeout(()=>{if(!audio.paused&&(!navigator.onLine||bisa(allSongs().find(x=>x.id===cur))))pulihkan()},8000)};
audio.onplaying=()=>clearTimeout(tunggu);
audio.onloadedmetadata=()=>{if(posisiUlang){audio.currentTime=posisiUlang;posisiUlang=0}};
audio.onplay=()=>$('play').textContent='⏸\uFE0E';
audio.onpause=()=>$('play').textContent='▶\uFE0E';
audio.onended=()=>{if(repeat)return audio.play(); if(shuffle||order.indexOf(cur)<order.length-1)step(1)};
audio.ontimeupdate=()=>{
  if(!geserAktif){$('geser').value=audio.currentTime/audio.duration*100||0;$('lewat').textContent=jam(audio.currentTime)}
  if(!audio.paused&&Date.now()-terakhirSimpan>3000)ingat();
};
audio.ondurationchange=()=>$('total').textContent=jam(audio.duration);
audio.addEventListener('pause',()=>{if(audio.currentTime)ingat()});
addEventListener('pagehide',ingat);
const pemutar=document.querySelector('footer');
pemutar.onclick=e=>{
  if(cur===null||pemutar.classList.contains('penuh')||e.target.closest('button'))return;
  pemutar.classList.add('penuh'); history.pushState({pemutar:1},'');
};
$('tutup').onclick=e=>{e.stopPropagation();pemutar.classList.remove('penuh');if(history.state?.pemutar)history.back()};
addEventListener('popstate',()=>pemutar.classList.remove('penuh'));
$('suka').onclick=()=>suka(cur);
$('geser').oninput=e=>{geserAktif=true;$('lewat').textContent=jam(e.target.value/100*audio.duration)};
$('geser').onchange=e=>{geserAktif=false;if(audio.duration)audio.currentTime=e.target.value/100*audio.duration};
if('mediaSession' in navigator){
  const m=navigator.mediaSession;
  m.setActionHandler('play',toggle);m.setActionHandler('pause',toggle);
  m.setActionHandler('nexttrack',()=>step(1));m.setActionHandler('previoustrack',()=>step(-1));
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
start().catch(()=>$('lagu').textContent='Penyimpanan browser tidak bisa dibuka. Jangan pakai mode samaran.');
