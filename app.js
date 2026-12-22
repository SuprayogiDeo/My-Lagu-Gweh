const $=id=>document.getElementById(id), audio=new Audio();
let db, songs=[], bankSongs=[], lists=[], view='', queue=[], order=[], geserAktif=false, cur=null, shuffle=false, repeat=false, url;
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
      bankSongs=data.map((item,idx)=>({id:'bank_'+idx,title:item.title,url:item.url,artist:item.artist,cover:item.cover,isBank:true}));
    }
  }catch{}
  await cekCache().catch(()=>{});
  await load();
  navigator.storage?.persist?.();
  unduhSemua();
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
  $('daftar').replaceChildren(new Option('Semua lagu',''),new Option('✓ Tersimpan offline','offline'),...lists.map(l=>new Option(l.name,l.id)));
  $('daftar').value=view;
  render();
}
const current=()=>lists.find(l=>l.id==view);
const shown=()=>{
  const l=current(), q=$('cari').value.toLowerCase(), gabungan=allSongs();
  const all=l?l.ids.map(i=>gabungan.find(s=>s.id===i)).filter(Boolean):gabungan;
  return all.filter(s=>view!=='offline'||bisa(s)).filter(s=>(s.title+' '+(s.artist||'')).toLowerCase().includes(q));
};
function btn(text,label,fn,cls){const b=document.createElement('button');b.textContent=text;b.title=label;b.setAttribute('aria-label',label);b.onclick=fn;if(cls)b.className=cls;return b}
async function saveList(l){await req(store('lists','readwrite').put(l));await load()}

function sampul(s){
  const d=document.createElement('span'); d.className='sampul'; d.textContent=s.title[0].toUpperCase();
  d.style.background='hsl('+[...s.title].reduce((h,x)=>(h*31+x.charCodeAt(0))%360,0)+' 35% 32%)';
  if(s.cover){const i=new Image();i.src=s.cover;i.alt='';i.onerror=()=>i.remove();d.append(i)}
  return d;
}
function render(){
  const l=current(), items=shown(), gabungan=allSongs();
  $('hapusPl').hidden=!l;
  $('lagu').replaceChildren(...items.map(s=>{
    const li=document.createElement('li');
    if(s.id===cur)li.className='aktif';
    if(!navigator.onLine&&!bisa(s))li.classList.add('redup');
    li.append(btn(s.title,'Putar '+s.title,()=>{queue=shown().map(x=>x.id);cur=s.id;susun();play(s.id)},'judul'));
    const judul=li.querySelector('.judul'), nama=document.createElement('b'), artis=document.createElement('small');
    nama.textContent=s.title; artis.textContent=s.artist||'Lagu dari HP'; judul.textContent=''; judul.append(nama,artis);
    li.prepend(sampul(s));
    if(bisa(s)){
      const ikon=document.createElement('span');
      ikon.className='unduhan'; ikon.title='Tersimpan offline';
      ikon.setAttribute('role','img'); ikon.setAttribute('aria-label','Tersimpan offline');
      ikon.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m-5-5 5 5 5-5M5 21h14"/></svg>';
      li.append(ikon);
    }
    if(l){
      li.append(btn('↑','Naikkan',()=>{const i=l.ids.indexOf(s.id);if(i>0){[l.ids[i-1],l.ids[i]]=[l.ids[i],l.ids[i-1]];saveList(l)}}),
        btn('✕','Keluarkan dari playlist',()=>{l.ids=l.ids.filter(i=>i!==s.id);saveList(l)}));
    }else{
      if(lists.length){
        const sel=document.createElement('select');sel.setAttribute('aria-label','Tambahkan ke playlist');
        sel.append(new Option('+',''),...lists.map(p=>new Option(p.name,p.id)));
        sel.onchange=()=>{const p=lists.find(x=>x.id==sel.value);if(!p.ids.includes(s.id))p.ids.push(s.id);saveList(p)};
        li.append(sel);
      }
      if(!s.isBank){
        li.append(btn('✕','Hapus lagu',async()=>{if(!confirm('Hapus "'+s.title+'"?'))return;await req(store('songs','readwrite').delete(s.id));await load()}));
      }
    }
    return li;
  }));
  if(!items.length)$('lagu').textContent=gabungan.length?'Tidak ada lagu di sini.':'Belum ada lagu di Bank Musik.';
}
function kocok(a){for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function susun(){
  if(!shuffle)order=[...queue];
  else order=queue.includes(cur)?[cur,...kocok(queue.filter(i=>i!==cur))]:kocok([...queue]);
}
function play(id){
  const s=allSongs().find(x=>x.id===id); if(!s)return;
  cur=id; URL.revokeObjectURL(url);
  clearTimeout(tunggu); percobaan=0; posisiUlang=0;
  if(!navigator.onLine&&!bisa(s))return lompat();
  if(s.isBank){
    audio.src=s.url;
  }else{
    url=URL.createObjectURL(s.file);
    audio.src=url;
  }
  audio.play().catch(()=>{}); $('kini').textContent=s.title;
  if('mediaSession' in navigator)navigator.mediaSession.metadata=new MediaMetadata({title:s.title,artist:s.artist||'',artwork:s.cover?[{src:s.cover,sizes:'500x500',type:'image/jpeg'}]:[]});
  render();
  siapkan();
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
  if(!cur){queue=shown().map(s=>s.id);susun();return play(order[0])}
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
  e.target.value=''; await load();
};
$('baru').onclick=()=>{const name=prompt('Nama playlist')?.trim();if(name)saveList({name,ids:[]})};
$('hapusPl').onclick=async()=>{if(!confirm('Hapus playlist ini? Lagunya tetap ada.'))return;await req(store('lists','readwrite').delete(current().id));view='';await load()};
$('daftar').onchange=e=>{view=e.target.value;render()};
$('cari').oninput=render;
$('play').onclick=toggle; $('next').onclick=()=>step(1); $('prev').onclick=()=>step(-1);
$('acak').onclick=e=>{e.target.classList.toggle('on',shuffle=!shuffle);susun()};
$('ulang').onclick=e=>e.target.classList.toggle('on',repeat=!repeat);
addEventListener('online',render); addEventListener('offline',render);
audio.onerror=pulihkan;
audio.onwaiting=()=>{clearTimeout(tunggu);tunggu=setTimeout(()=>{if(!audio.paused&&(!navigator.onLine||bisa(allSongs().find(x=>x.id===cur))))pulihkan()},8000)};
audio.onplaying=()=>clearTimeout(tunggu);
audio.onloadedmetadata=()=>{if(posisiUlang){audio.currentTime=posisiUlang;posisiUlang=0}};
audio.onplay=()=>$('play').textContent='⏸';
audio.onpause=()=>$('play').textContent='▶';
audio.onended=()=>{if(repeat)return audio.play(); if(shuffle||order.indexOf(cur)<order.length-1)step(1)};
audio.ontimeupdate=()=>{if(!geserAktif)$('geser').value=audio.currentTime/audio.duration*100||0};
$('geser').oninput=()=>geserAktif=true;
$('geser').onchange=e=>{geserAktif=false;if(audio.duration)audio.currentTime=e.target.value/100*audio.duration};
if('mediaSession' in navigator){
  const m=navigator.mediaSession;
  m.setActionHandler('play',toggle);m.setActionHandler('pause',toggle);
  m.setActionHandler('nexttrack',()=>step(1));m.setActionHandler('previoustrack',()=>step(-1));
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
start().catch(()=>$('lagu').textContent='Penyimpanan browser tidak bisa dibuka. Jangan pakai mode samaran.');
