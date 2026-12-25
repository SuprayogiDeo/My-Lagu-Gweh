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
  pop.replaceChildren(
    item('M4 20l4-1L19 8l-3-3L5 16z','Edit',edit),
    item('M12 5v14M5 12h14','Tambah lagu',()=>pilihLagu(current())),
    item('M12 4v15M6 13l6 6 6-6','Unduh offline',()=>unduhDaftar(isiLagu())),
    item('M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13','Hapus playlist',()=>$('hapusPl').click(),'merah'));
  body.classList.add('plMenu');
}
function edit(){
  const l=current(); let foto=l.foto, ids=[...l.ids];
  const nama=elemen('input'), file=elemen('input'), sampulEd=tombol('','Ganti sampul',()=>file.click(),'plFoto'), daftar=elemen('div','plBaris');
  const tutup=()=>body.classList.remove('plEdit');
  const gambar=()=>{sampulEd.replaceChildren(kolase(cariLagu(ids),foto),elemen('span','','Ganti foto'))};
  nama.value=l.name; nama.maxLength=60; nama.setAttribute('aria-label','Nama playlist');
  file.type='file'; file.accept='image/*'; file.hidden=true;
  file.onchange=async()=>{try{foto=await kecilkan(file.files[0]);gambar()}catch{}};
  for(const s of cariLagu(ids)){
    const r=elemen('div','er'), ket=elemen('div'), pegang=elemen('span','pg','≡');
    ket.append(elemen('b','',s.title),elemen('small','',s.artist||'Lagu dari HP'));
    r.dataset.id=s.id;
    r.append(tombol('−','Keluarkan '+s.title,()=>{r.animate([{opacity:1},{opacity:0,translate:'-40px 0'}],200).onfinish=()=>r.remove()},'buang'),sampul(s),ket,pegang);
    pegang.onpointerdown=e=>{e.preventDefault();const dy=e.clientY-r.getBoundingClientRect().top;r.classList.add('angkat');
      const gerak=v=>{const o=[...daftar.children].find(x=>{const b=x.getBoundingClientRect();return x!==r&&!x.getAnimations().length&&v.clientY>b.top&&v.clientY<b.bottom});
        if(o){const t=o.getBoundingClientRect().top;r.compareDocumentPosition(o)&4?o.after(r):o.before(r);o.animate([{translate:'0 '+(t-o.getBoundingClientRect().top)+'px'},{translate:'0 0'}],220);tik()}
        r.style.translate='';r.style.translate='0 '+(v.clientY-dy-r.getBoundingClientRect().top)+'px'};
      const lepas=()=>{removeEventListener('pointermove',gerak);removeEventListener('pointerup',lepas);removeEventListener('pointercancel',lepas);r.style.translate='';r.classList.remove('angkat')};
      addEventListener('pointermove',gerak);addEventListener('pointerup',lepas);addEventListener('pointercancel',lepas)};
    daftar.append(r);
  }
  const kepala=elemen('div','plKpl'), isi=elemen('div','plIsi');
  kepala.append(tombol('✕','Batal',tutup,'bulat'),tombol('✓','Simpan',async()=>{
    // lagu yang tidak tampil (belum termuat) tetap dipertahankan
    const tampil=new Set(cariLagu(l.ids).map(s=>String(s.id))), baru=[...daftar.children].map(r=>ids.find(i=>String(i)===r.dataset.id));
    l.name=nama.value.trim()||l.name; l.foto=foto; l.ids=[...baru,...l.ids.filter(i=>!tampil.has(String(i)))]; tutup(); await saveList(l);
  },'bulat ok'));
  gambar(); isi.append(sampulEd,file,nama,daftar); ed.replaceChildren(kepala,isi);
  ed.offsetHeight; body.classList.add('plEdit');
}
function hias(){
  const l=current(), k=l&&lagu.querySelector('li.kepala');
  body.classList.toggle('halpl',!!k);
  if(!k){P.t=C.t=0;tutupPop();mulai();return}
  judul.textContent=l.name;
  const h=k.querySelector('h2'); if(h&&h.textContent!==l.name)h.textContent=l.name;
  if(k.querySelector('.plAksi'))return;
  const aksi=elemen('div','plAksi');
  aksi.append(tombol(svg('M3 7h3l12 10h3M3 17h3L18 7h3'),'Acak',()=>$('putarSemua').click(),'bulat'),
    tombol(svg('M8 5l11 7-11 7z')+'Putar','Putar',()=>{const x=isiLagu();if(!x.length)return;queue=x.map(s=>s.id);cur=queue[0];tandaiSumber();susun();play(cur)},'putar'),
    tombol(svg('M12 4v15M6 13l6 6 6-6'),'Unduh',()=>unduhDaftar(isiLagu()),'bulat'));
  k.querySelector('small').before(elemen('h2','',l.name)); k.append(aksi);
}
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
