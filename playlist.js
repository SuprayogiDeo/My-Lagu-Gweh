// halaman playlist: kepala ala Apple Music, bar bawah mengecil, menu, dan lembar Edit
(()=>{
const body=document.body, lagu=$('lagu'), svg=d=>`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const tombol=(isi,label,fn,cls)=>{const b=btn('',label,fn,cls);b.innerHTML=isi;return b};
const isiLagu=()=>cariLagu(current().ids);
const atas=elemen('div','plAtas'), judul=elemen('b'), cari=elemen('input','plCari'), pop=elemen('div','plPop'), tirai=elemen('div','plTirai'), ed=elemen('div','plEd');
cari.type='search'; cari.placeholder='Cari di playlist';
const P={x:0,v:0,t:0},C={x:0,v:0,t:0}; let jalan=0,lalu=0,lama=0,diam,tarik=null;
function detak(w){const dt=Math.min(.032,(w-lalu)/1000);lalu=w;let gerak=false;
  for(const s of[P,C]){s.v+=(260*(s.t-s.x)-30*s.v)*dt;s.x+=s.v*dt;if(Math.abs(s.t-s.x)>.002||Math.abs(s.v)>.02)gerak=true;else{s.x=s.t;s.v=0}}
  body.style.setProperty('--k',P.x);body.style.setProperty('--c',Math.max(0,Math.min(1,C.x)));jalan=gerak?requestAnimationFrame(detak):0}
const mulai=()=>{if(!jalan){lalu=performance.now();jalan=requestAnimationFrame(detak)}};
const tutupPop=()=>body.classList.remove('plMenu');
function menu(){
  const item=(d,t,fn,c)=>tombol(svg(d)+`<span>${t}</span>`,t,()=>{tutupPop();fn()},c);
  const baris=elemen('div','plTiga');
  baris.append(item('M12 4v15M6 13l6 6 6-6','Unduh',()=>unduhDaftar(isiLagu())),
    item('M12 3l3 6 6 1-4 4 1 6-6-3-6 3 1-6-4-4 6-1z','Favorit',()=>{const l=current();l.fav=!l.fav;saveList(l);pesan(l.fav?'Ditandai favorit':'Favorit dilepas')},current().fav?'aktif':''),
    item('M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1','Bagikan',bagikan));
  pop.replaceChildren(
    baris,
    item('M9 3h6l-1 7 4 4H6l4-4zM12 14v7',current().pin?'Lepas sematan':'Sematkan',()=>{const l=current();l.pin=!l.pin;saveList(l)}),
    item('M4 20l4-1L19 8l-3-3L5 16z','Edit',edit),
    item('M4 6h16M4 12h16M4 18h10','Putar berikutnya',()=>{const x=isiLagu().map(s=>s.id);if(!x.length)return;
      if(cur===null){queue=x;cur=x[0];tandaiSumber();susun();play(cur)}else{antre.unshift(...x);ingat();pesan('Diputar berikutnya')}}),
    item('M12 5v14M5 12h14','Tambah lagu',()=>pilihLagu(current())),
    item('M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13','Hapus playlist',()=>$('hapusPl').click(),'merah'));
  body.classList.add('plMenu');
}
function edit(){
  const l=current(); let foto=l.foto, ids=[...l.ids];
  const nama=elemen('input'), file=elemen('input'), ket=elemen('textarea'), sampulEd=tombol('','Ganti sampul',()=>file.click(),'plFoto'), daftar=elemen('div','plBaris');
  const tutup=()=>body.classList.remove('plEdit');
  const gambar=()=>{sampulEd.replaceChildren(kolase(cariLagu(ids),foto),elemen('span','','Ganti foto'))};
  nama.value=l.name; nama.maxLength=60; nama.setAttribute('aria-label','Nama playlist');
  ket.value=l.ket||''; ket.rows=2; ket.maxLength=200; ket.placeholder='Deskripsi';
  file.type='file'; file.accept='image/*'; file.hidden=true;
  file.onchange=async()=>{try{foto=await kecilkan(file.files[0]);gambar()}catch{}};
  const hapus=tombol(svg('M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'),'Keluarkan yang dipilih',()=>{
    daftar.querySelectorAll('.dipilih').forEach(r=>r.animate([{opacity:1},{opacity:0,translate:'-40px 0'}],200).onfinish=()=>r.remove());hapus.classList.remove('siap')},'plHapus');
  for(const s of cariLagu(ids)){
    const r=elemen('div','er'), ket=elemen('div'), pegang=elemen('span','pg','≡');
    ket.append(elemen('b','',s.title),elemen('small','',s.artist||'Lagu dari HP'));
    r.dataset.id=s.id;
    r.append(tombol('','Pilih '+s.title,()=>{r.classList.toggle('dipilih');hapus.classList.toggle('siap',!!daftar.querySelector('.dipilih'))},'pilih'),sampul(s),ket,pegang);
    pegang.onpointerdown=e=>{e.preventDefault();const dy=e.clientY-r.getBoundingClientRect().top;r.classList.add('angkat');
      const gerak=v=>{const o=[...daftar.children].find(x=>{const b=x.getBoundingClientRect();return x!==r&&!x.getAnimations().length&&v.clientY>b.top&&v.clientY<b.bottom});
        if(o){const t=o.getBoundingClientRect().top;r.compareDocumentPosition(o)&4?o.after(r):o.before(r);o.animate([{translate:'0 '+(t-o.getBoundingClientRect().top)+'px'},{translate:'0 0'}],220);tik()}
        r.style.translate='';r.style.translate='0 '+(v.clientY-dy-r.getBoundingClientRect().top)+'px'};
      const lepas=()=>{removeEventListener('pointermove',gerak);removeEventListener('pointerup',lepas);removeEventListener('pointercancel',lepas);r.style.translate='';r.classList.remove('angkat')};
      addEventListener('pointermove',gerak);addEventListener('pointerup',lepas);addEventListener('pointercancel',lepas)};
    daftar.append(r);
  }
  const kepala=elemen('div','plKpl'), isi=elemen('div','plIsi');
  // tarik bagian atas ke bawah untuk menutup
  let y0=null,y=0,v=0,t0=0;
  kepala.onpointerdown=e=>{if(e.target.closest('button'))return;y0=e.clientY;y=v=0;t0=e.timeStamp;kepala.setPointerCapture(e.pointerId);ed.style.transition='none'};
  kepala.onpointermove=e=>{if(y0===null)return;const d=Math.max(0,e.clientY-y0);v=(d-y)/Math.max(1,e.timeStamp-t0);y=d;t0=e.timeStamp;ed.style.translate='0 '+d+'px'};
  kepala.onpointerup=kepala.onpointercancel=()=>{if(y0===null)return;y0=null;ed.style.transition=ed.style.translate='';if(v>.4||(v>-.4&&y>ed.offsetHeight/2))tutup()};
  kepala.append(tombol('✕','Batal',tutup,'bulat'),tombol('✓','Simpan',async()=>{
    // lagu yang tidak tampil (belum termuat) tetap dipertahankan
    const tampil=new Set(cariLagu(l.ids).map(s=>String(s.id))), baru=[...daftar.children].map(r=>ids.find(i=>String(i)===r.dataset.id));
    l.name=nama.value.trim()||l.name; l.foto=foto; l.ket=ket.value.trim(); l.ids=[...baru,...l.ids.filter(i=>!tampil.has(String(i)))]; tutup(); await saveList(l);
  },'bulat ok'));
  gambar(); isi.append(sampulEd,file,nama,ket,daftar); ed.replaceChildren(kepala,isi,hapus);
  ed.offsetHeight; body.classList.add('plEdit');
}
function hias(){
  const l=current(), k=l&&lagu.querySelector('li.kepala');
  body.classList.toggle('halpl',!!k);
  if(!k){P.t=C.t=0;tutupPop();mulai();return}
  judul.textContent=l.name;
  const h=k.querySelector('h2'); if(h&&h.textContent!==l.name)h.textContent=l.name;
  let d=k.querySelector('.plKet');
  if(!d&&l.ket){d=elemen('p','plKet');(k.querySelector('h2')||k.lastChild).after(d)}
  if(d&&d.textContent!==(l.ket||''))d.textContent=l.ket||'';
  if(k.querySelector('.plAksi'))return;
  const aksi=elemen('div','plAksi');
  aksi.append(tombol(svg('M3 6.500h2.500c6 0 7 11 13 11H20M3 17.500h2.500c6 0 7-11 13-11H20M17.500 3.500l3 3-3 3M17.500 14.500l3 3-3 3'),'Acak',()=>$('putarSemua').click(),'bulat'),
    tombol(svg('M8 5l11 7-11 7z')+'Putar','Putar',()=>{const x=isiLagu();if(!x.length)return;queue=x.map(s=>s.id);cur=queue[0];tandaiSumber();susun();play(cur)},'putar'),
    tombol(svg('M12 4v15M6 13l6 6 6-6'),'Unduh',()=>unduhDaftar(isiLagu()),'bulat'));
  k.querySelector('small').before(elemen('h2','',l.name)); k.append(aksi);
  if(l.ket)k.querySelector('h2').after(elemen('p','plKet',l.ket));
}
// ---- bagikan lewat link: hanya lagu Bank Musik, tiap lagu diringkas jadi kode pendek ----
const kode=u=>{let h=2166136261;for(const c of u)h=Math.imul(h^c.charCodeAt(0),16777619);return(h>>>0).toString(36)};
async function bagikan(){
  const l=current(), x=isiLagu().filter(s=>s.isBank); if(!x.length)return pesan('Tidak ada lagu yang bisa dibagikan');
  const url=location.origin+location.pathname+'#pl='+encodeURIComponent(JSON.stringify([l.name,l.ket||'',x.map(s=>kode(s.url)).join('.')]));
  try{if(navigator.share)await navigator.share({title:l.name,url});else{await navigator.clipboard.writeText(url);pesan('Link disalin')}}catch{}
}
async function impor(teks){
  try{
    const [n,ket,k]=JSON.parse(decodeURIComponent(teks.split('#pl=')[1])), peta=new Map(bankSongs.map(s=>[kode(s.url),s.id]));
    const ids=k.split('.').map(c=>peta.get(c)).filter(i=>i!==undefined);
    if(!ids.length)return pesan('Lagu di link tidak ditemukan');
    if(!confirm('Simpan playlist “'+n+'” ('+ids.length+' lagu)?'))return;
    const id=await req(store('lists','readwrite').put({name:String(n).slice(0,60),ket:String(ket).slice(0,200),ids}));
    await load(); buka(id);
  }catch{pesan('Link tidak valid')}
}
let hash=location.hash.startsWith('#pl=')?location.hash:'';
function susunDaftar(){
  if(hash&&bankSongs.length&&db){const h=hash;hash='';history.replaceState(null,'',location.pathname);impor(h)}
  if(view!=='playlist')return;
  if(!lagu.querySelector('.plTempel')){const li=elemen('li','plTempel');li.append(btn('Tempel link playlist','Tempel link playlist',()=>{const t=prompt('Tempel link playlist');if(t)impor(t)},'pil2'));lagu.append(li)}
  // sematan paling atas, lalu favorit
  const nilai=p=>(p.pin?2:0)+(p.fav?1:0), urut=[...lists].sort((a,b)=>nilai(b)-nilai(a));
  const li=urut.map(p=>[...lagu.children].find(x=>x.dataset.k==String(p.id))).filter(Boolean);
  li.forEach((x,i)=>{if(i&&li[i-1].nextSibling!==x)li[i-1].after(x)});
  if(li.length){const pertama=[...lagu.children].find(x=>li.includes(x));if(pertama!==li[0]){pertama.before(li[0]);li.forEach((x,i)=>{if(i)li[i-1].after(x)})}}
}
new MutationObserver(susunDaftar).observe(lagu,{childList:true}); susunDaftar();
atas.append(tombol(svg('M15 5l-7 7 7 7'),'Kembali',()=>buka('playlist'),'bulat'),judul,tombol('⋯','Menu playlist',menu,'bulat'));
tirai.onclick=tutupPop;
cari.oninput=()=>{const q=cari.value.toLowerCase();lagu.querySelectorAll('li:not(.kepala)').forEach(li=>li.hidden=!li.textContent.toLowerCase().includes(q))};
const ki=tombol(svg('M4 6h16M4 12h16M4 18h10'),'Buka menu',()=>{P.t=0;mulai()},'plSisi ki'), ka=tombol(svg('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5'),'Cari',()=>{P.t=0;C.t=1;mulai();scrollTo({top:0,behavior:'smooth'});cari.focus()},'plSisi ka');
body.append(atas,cari,tirai,pop,ed,ki,ka);
new MutationObserver(hias).observe(lagu,{childList:true}); new MutationObserver(hias).observe($('judulTab'),{childList:true,characterData:true,subtree:true}); hias();
addEventListener('scroll',()=>{if(!body.classList.contains('halpl'))return;
  const y=Math.max(0,scrollY), d=y-lama; lama=y;
  P.t=y<20?0:Math.max(0,Math.min(1,P.t+d/110)); if(y>8&&!cari.value)C.t=0;
  atas.classList.toggle('berjudul',y>260);
  clearTimeout(diam);diam=setTimeout(()=>{P.t=P.t>.5?1:0;mulai()},140);mulai()},{passive:true});
// kotak cari muncul hanya kalau ditarik lagi saat sudah mentok di atas
addEventListener('touchstart',e=>{tarik=scrollY<=0&&body.classList.contains('halpl')&&e.target.closest('#lagu')?{y:e.touches[0].clientY,c:C.t}:null},{passive:true});
addEventListener('touchmove',e=>{if(!tarik)return;const d=e.touches[0].clientY-tarik.y;if(d>0){C.t=Math.min(1,tarik.c+d/80);mulai()}},{passive:true});
addEventListener('touchend',()=>{if(!tarik)return;tarik=null;C.t=C.t>.45?1:0;mulai()});
})();
