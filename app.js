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
      bankSongs=data.map((item,idx)=>({id:'bank_'+idx,title:item.title,url:item.url,isBank:true}));
    }
  }catch{}
  await load();
  navigator.storage?.persist?.();
}
const allSongs=()=>[...bankSongs,...songs];
async function load(){
  songs=await req(store('songs').getAll());
  lists=await req(store('lists').getAll());
  $('daftar').replaceChildren(new Option('Semua lagu',''),...lists.map(l=>new Option(l.name,l.id)));
  $('daftar').value=view;
  render();
}
const current=()=>lists.find(l=>l.id==view);
const shown=()=>{
  const l=current(), q=$('cari').value.toLowerCase(), gabungan=allSongs();
  const all=l?l.ids.map(i=>gabungan.find(s=>s.id===i)).filter(Boolean):gabungan;
  return all.filter(s=>s.title.toLowerCase().includes(q));
};
function btn(text,label,fn,cls){const b=document.createElement('button');b.textContent=text;b.title=label;b.setAttribute('aria-label',label);b.onclick=fn;if(cls)b.className=cls;return b}
async function saveList(l){await req(store('lists','readwrite').put(l));await load()}

function render(){
  const l=current(), items=shown(), gabungan=allSongs();
  $('hapusPl').hidden=!l;
  $('lagu').replaceChildren(...items.map(s=>{
    const li=document.createElement('li');
    if(s.id===cur)li.className='aktif';
    li.append(btn(s.title,'Putar '+s.title,()=>{queue=shown().map(x=>x.id);cur=s.id;susun();play(s.id)},'judul'));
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
  if(s.isBank){
    audio.src=s.url;
  }else{
    url=URL.createObjectURL(s.file);
    audio.src=url;
  }
  audio.play(); $('kini').textContent=s.title;
  if('mediaSession' in navigator)navigator.mediaSession.metadata=new MediaMetadata({title:s.title});
  render();
}
function step(d){
  const ada=new Set(allSongs().map(s=>s.id)); order=order.filter(i=>ada.has(i)); if(!order.length)return;
  let i=order.indexOf(cur)+d;
  if(shuffle&&i>=order.length){kocok(order);if(order.length>1&&order[0]===cur)order.push(order.shift());i=0}
  play(order[(i+order.length)%order.length]);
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
audio.onplay=()=>$('play').textContent='⏸';
audio.onpause=()=>$('play').textContent='▶';
audio.onended=()=>{if(repeat)return audio.play(); if(shuffle||order.indexOf(cur)<order.length-1)step(1)};
audio.ontimeupdate=()=>{if(!geserAktif)$('geser').value=audio.currentTime/audio.duration*100||0};
$('geser').oninput=()=>geserAktif=true;
$('geser').onchange=e=>{geserAktif=false;if(audio.duration)audio.currentTime=e.target.value/100*audio.duration};
$('offline').onclick=async e=>{
  const b=e.target; b.disabled=true;
  try{
    const c=await caches.open('laguku-musik'); let n=0;
    for(const s of bankSongs){b.textContent='Menyimpan '+(++n)+'/'+bankSongs.length;if(!await c.match(s.url))await c.add(s.url)}
    b.textContent='✓ Tersimpan offline';
  }catch{b.textContent='Gagal, coba lagi'}
  b.disabled=false;
};
if('mediaSession' in navigator){
  const m=navigator.mediaSession;
  m.setActionHandler('play',toggle);m.setActionHandler('pause',toggle);
  m.setActionHandler('nexttrack',()=>step(1));m.setActionHandler('previoustrack',()=>step(-1));
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js');
start().catch(()=>$('lagu').textContent='Penyimpanan browser tidak bisa dibuka. Jangan pakai mode samaran.');
