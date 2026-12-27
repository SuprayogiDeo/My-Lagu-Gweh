// Bilah bawah menciut, pencarian, halaman artis & album. Semua tambahan ada di berkas ini.
(()=>{
const diam=matchMedia('(prefers-reduced-motion:reduce)'), HALUS='cubic-bezier(.32,.72,0,1)';
const ms=t=>diam.matches?0:t;
const norm=t=>polos(t)||(t||'').toLowerCase();
const nama=s=>(s.artist||'').replace(/\s+/g,' ').trim();
// "A, B" dihitung sebagai lagu milik artis pertama
const utama=s=>nama(s).split(',')[0].trim();
const lagunya=a=>allSongs().filter(s=>norm(utama(s))===norm(a));
function daftarArtis(songsnya=allSongs()){
  const m=new Map();
  for(const s of songsnya){const a=utama(s);if(!a)continue;const k=norm(a);if(!m.has(k))m.set(k,{nama:a,lagu:[]});m.get(k).lagu.push(s)}
  return [...m.values()].sort((a,b)=>a.nama.localeCompare(b.nama));
}
const gambar=(src,kelas)=>{const e=elemen('span','sampul'+(kelas?' '+kelas:''),src?'':'♪');if(src){const i=new Image();i.src=src;i.alt='';i.loading='lazy';e.append(i)}return e};
// tombol acak berupa ikon, sama seperti di pemutar
const tombolAcak=(label,fn,kelas)=>{
  const b=btn('',label,fn,kelas);
  b.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h3l9 10h5m-3-3 3 3-3 3M3 17h3l3-3m4-4 2-3h5m-3-3 3 3-3 3"/></svg>';
  return b;
};
const coverDari=l=>l.find(s=>s.cover)?.cover;

// ---- album: dari nama album di bank.json; kalau belum ada, lagu dengan gambar sampul yang persis sama ----
const sidik=new Map();
function sidikGambar(u){
  if(!sidik.has(u))sidik.set(u,(async()=>{
    const r=await caches.match(u)||await fetch(u);if(!r.ok)throw 0;
    const b=new Uint8Array(await r.arrayBuffer());let h=2166136261;
    for(let i=0;i<b.length;i++)h=Math.imul(h^b[i],16777619);
    return b.length+':'+(h>>>0);
  })().catch(()=>{sidik.delete(u);return u}));
  return sidik.get(u);
}
async function albumDari(a){
  const m=new Map(), sampulnya=new Map(), lagu=lagunya(a);
  // yang punya nama album didahulukan, supaya yang belum punya nama bisa ikut ke sana
  for(const s of [...lagu.filter(s=>s.album),...lagu.filter(s=>!s.album&&s.cover)]){
    const sidikNya=s.cover?await sidikGambar(s.cover):'';
    const k=s.album?'n:'+norm(s.album):sampulnya.get(sidikNya)||'g:'+sidikNya;
    if(s.album&&sidikNya)sampulnya.set(sidikNya,k);
    if(!m.has(k))m.set(k,{nama:s.album||'',artis:a,lagu:[]});
    m.get(k).lagu.push(s);
  }
  return [...m.values()].filter(x=>x.nama||x.lagu.length>1)
    .map(x=>({...x,cover:coverDari(x.lagu),nama:x.nama||'Tanpa nama album'}));
}

function barisLagu(s,ids,sumbernya,depan){
  const li=baris(depan||sampul(s),s.title,[nama(s)||'Lagu dari HP',durasi[s.id]?jam(durasi[s.id]):'',bisa(s)?'↓':''].filter(Boolean).join(' · '),()=>{catatCari();putar(ids,s.id,sumbernya)});
  li.dataset.lagu=s.id;if(s.id===cur)li.className='aktif';
  li.append(btn('⋮','Menu '+s.title,()=>menu(s),'titik'));geserAntre(li,s.id);
  return li;
}
const kartuAlbum=al=>{
  const k=btn('',al.nama,()=>bukaAlbum(al,k.querySelector('.sampul')),'kartu');
  k.append(gambar(al.cover),elemen('b','',al.nama),elemen('small','',al.lagu.length+' lagu'));
  return k;
};
const barisArtis=a=>{
  const li=baris(gambar(coverDari(a.lagu),'jbulat'),a.nama,'Artis · '+a.lagu.length+' lagu',()=>{catatCari();bukaArtis(a.nama)});
  li.append(elemen('span','jnomor','›'));return li;
};

// ================= bilah bawah =================
const kiri=btn('','Tampilkan menu',()=>ciutkan(false),'jsisi ki'), kanan=btn('','Cari',()=>{ciutkan(false);buka('cari')},'jsisi ka');
kiri.append(elemen('i'));kanan.append(elemen('i'));document.body.append(kiri,kanan);
const ikonTab=(tombol,tab)=>{
  const gaya=getComputedStyle(document.querySelector('nav [data-tab="'+tab+'"] span'),'::before'), m=gaya.maskImage&&gaya.maskImage!=='none'?gaya.maskImage:gaya.webkitMaskImage;
  tombol.firstChild.style.webkitMaskImage=m;tombol.firstChild.style.maskImage=m;
};
let waktuGerak;
function ciutkan(ya){
  if(ya===document.body.classList.contains('jciut'))return;
  if(ya&&document.body.classList.contains('cu-active'))return;
  if(ya){
    const tab=document.querySelector('nav button.on')?.dataset.tab??'beranda';ikonTab(kiri,tab);ikonTab(kanan,'cari');
    document.body.classList.toggle('jtabcari',tab==='cari'); // di tab Cari tombol cari kanan tidak perlu
  }
  // transisi hanya aktif selama menciut/melebar, supaya animasi pemutar tidak terganggu
  document.body.classList.add('jgerak');clearTimeout(waktuGerak);
  waktuGerak=setTimeout(()=>document.body.classList.remove('jgerak'),520);
  document.body.classList.toggle('jciut',ya);
}
function pantau(ambil,maks){
  let dulu=0,jarak=0;
  return()=>{
    const y=Math.max(0,Math.min(ambil(),maks())), d=y-dulu;dulu=y;
    if(document.body.classList.contains('halpl')&&!tumpuk.length)return ciutkan(false); // halaman playlist punya sendiri
    if(y<12){jarak=0;return ciutkan(false)}
    jarak=Math.sign(d)===Math.sign(jarak)?jarak+d:d;
    if(jarak>28&&y>60)ciutkan(true);else if(jarak<-28)ciutkan(false);
  };
}

// ================= halaman bertumpuk =================
const tumpuk=[];
function warnaDari(src,el){
  if(!src)return;
  const i=new Image();
  i.onload=()=>{try{
    const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d');x.drawImage(i,0,0,1,1);
    const [r,g,b]=x.getImageData(0,0,1,1).data, k=Math.min(1,105/Math.max(r,g,b,1));
    el.style.setProperty('--jw',`rgb(${r*k|0},${g*k|0},${b*k|0})`);
  }catch{}};
  i.src=src;
}
function halaman(judul,cover,kelas){
  const hal=elemen('section','jhal '+kelas), isi=elemen('div','jisi'), atas=elemen('div','jatas'), pop=elemen('div','jpop'), tirai=elemen('div','jtirai');
  tirai.hidden=true;
  const tutupPop=()=>{pop.classList.remove('buka');tirai.hidden=true};
  tirai.onclick=tutupPop;
  atas.append(btn('‹','Kembali',()=>kembali()),elemen('b','',judul),btn('⋯','Menu',()=>{pop.classList.add('buka');tirai.hidden=false}));
  isi.append(atas);hal.append(isi,tirai,pop);
  const ciut=pantau(()=>hal.scrollTop,()=>hal.scrollHeight-hal.clientHeight);
  hal.onscroll=()=>{atas.classList.toggle('padat',hal.scrollTop>(kelas==='jalbum'?260:240));tutupPop();ciut()};
  warnaDari(cover,hal);
  return {hal,isi,pop,tutupPop};
}
function isiPop(p,lagu,teks){
  p.pop.replaceChildren();
  const item=(t,fn)=>p.pop.append(btn(t,t,()=>{p.tutupPop();fn()}));
  const semua=lagu.every(s=>favorit.has(s.id));
  item(semua?'♥ Hapus semua dari favorit':'♡ Favoritkan semua ('+lagu.length+')',()=>{lagu.forEach(s=>{if(favorit.has(s.id)===semua)suka(s.id)});isiPop(p,lagu,teks);pesan(semua?'Dihapus dari favorit':'Ditambahkan ke favorit')});
  item('↗ Bagikan',async()=>{
    const d={title:teks,text:teks,url:location.origin+location.pathname};
    try{if(navigator.share)await navigator.share(d);else{await navigator.clipboard.writeText(teks+' '+d.url);pesan('Tautan disalin')}}catch{}
  });
  item('⇥ Putar berikutnya',()=>{if(cur===null)return putar(lagu.map(s=>s.id),lagu[0].id,teks);antre.unshift(...lagu.map(s=>s.id));ingat();pesan('Diputar berikutnya')});
  if(lagu.some(s=>s.isBank&&!bisa(s)))item('↓ Unduh semua',()=>unduhDaftar(lagu));
}
const acakPutar=(lagu,n)=>{const ids=kocok(lagu.map(s=>s.id));putar(ids,ids[0],n)};

function pasangHalaman(p){
  document.body.append(p.hal);tumpuk.push(p);document.body.classList.add('jbuka');ciutkan(false);
  document.activeElement?.blur();
}
function bukaArtis(a){
  // yang paling populer di dunia (peringkat Deezer, diisi isi_album.py) di atas; kalau sama, urut judul
  const lagu=lagunya(a).sort((x,y)=>(y.pop||0)-(x.pop||0));if(!lagu.length)return;
  const cover=coverDari(lagu), p=halaman(a,cover,'jartis'), ids=lagu.map(s=>s.id);p.artis=a;
  const hero=elemen('div','jhero');
  if(cover){const i=new Image();i.src=cover;i.alt='';hero.append(i)}
  hero.append(elemen('h1','',a),btn('▶','Putar '+a,()=>putar(ids,ids[0],a),'jputar'));
  const badan=elemen('div');p.isi.append(hero,badan);
  const bagian=(judul,songsnya,aksi)=>{
    const j=elemen('div','jjudul'), ul=elemen('ul','jdaftar');j.append(elemen('h2','',judul));
    if(aksi)j.append(tombolAcak('Acak lagu '+a,()=>acakPutar(lagu,a),'jikon'));
    ul.append(...songsnya.map(s=>barisLagu(s,ids,a)));badan.append(j,ul);
  };
  albumDari(a).then(al=>{
    if(!al.length)bagian('Lagu',lagu,true); // tanpa album: semua lagu langsung tampil
    else{
      const atas=lagu.slice(0,5);
      bagian('Lagu',atas,true); // urutannya sudah dari yang terpopuler
      const pendek=x=>/ - (single|ep)$/i.test(x.nama);
      for(const [judul,isi] of [['Album',al.filter(x=>!pendek(x))],['Single & EP',al.filter(pendek)]]){
        if(!isi.length)continue;
        const j=elemen('div','jjudul'), rak=elemen('div','jrak');j.append(elemen('h2','',judul));
        rak.append(...isi.map(kartuAlbum));badan.append(j,rak);
      }
      const diAlbum=new Set(al.flatMap(x=>x.lagu.map(s=>s.id))), sisa=lagu.slice(5).filter(s=>!diAlbum.has(s.id));
      if(sisa.length)bagian('Lagu lainnya',sisa);
    }
    badan.animate([{opacity:0},{opacity:1}],ms(250));
  });
  isiPop(p,lagu,a);pasangHalaman(p);
  p.hal.animate([{translate:'100% 0'},{translate:'0 0'}],{duration:ms(420),easing:HALUS});
  tumpuk.at(-2)?.hal.animate([{translate:'0 0'},{translate:'-24% 0'}],{duration:ms(420),easing:HALUS});
}
const inset=r=>`inset(${r.top}px ${innerWidth-r.right}px ${innerHeight-r.bottom}px ${r.left}px round 12px)`;
function gerakSampul(p,balik){
  const r=p.asal.getBoundingClientRect(), t=p.sampul.getBoundingClientRect(), o={duration:ms(balik?400:480),easing:HALUS,fill:balik?'forwards':'none'};
  const kecil={transform:`translate(${r.left-t.left}px,${r.top-t.top}px) scale(${r.width/t.width})`}, penuhnya={transform:'none'};
  p.sampul.animate(balik?[penuhnya,kecil]:[kecil,penuhnya],o);
  const a={clipPath:inset(r)}, b={clipPath:'inset(0px 0px 0px 0px round 0px)'};
  return p.hal.animate(balik?[b,a]:[a,b],o);
}
function bukaAlbum(al,asal){
  const p=halaman(al.nama,al.cover,'jalbum'), ids=al.lagu.map(s=>s.id);
  const besar=elemen('div','jsampul');
  if(al.cover){const i=new Image();i.src=al.cover;i.alt='';besar.append(i)}
  const aksi=elemen('div','jaksi');
  aksi.append(tombolAcak('Acak',()=>acakPutar(al.lagu,al.nama)),btn('▶ Putar','Putar',()=>putar(ids,ids[0],al.nama),'jputar'),
    btn('＋','Simpan sebagai playlist',()=>buatPlaylist([...ids])));
  const ul=elemen('ul','jdaftar');
  ul.append(...al.lagu.map((s,i)=>barisLagu(s,ids,al.nama,elemen('span','jnomor',String(i+1)))));
  p.isi.append(besar,elemen('h1','',al.nama),btn(al.artis,'Buka artis '+al.artis,()=>{
    if(tumpuk.at(-2)?.hal.classList.contains('jartis'))kembali();else bukaArtis(al.artis);
  },'jlink'),elemen('p','jket',al.lagu.length+' lagu'),aksi,ul);
  isiPop(p,al.lagu,al.artis+' – '+al.nama);
  p.asal=asal?.isConnected&&asal.getBoundingClientRect().width?asal:null;p.sampul=besar;
  pasangHalaman(p);
  if(p.asal){
    gerakSampul(p,false);
    for(const e of [...p.isi.children].filter(e=>e!==besar))e.animate([{opacity:0},{opacity:0,offset:.35},{opacity:1}],ms(480));
  }else p.hal.animate([{translate:'0 8%',opacity:0},{translate:'0 0',opacity:1}],{duration:ms(380),easing:HALUS});
}
function tutupAtas(langsung){
  const p=tumpuk.pop();if(!p)return;
  p.hal.style.pointerEvents='none';p.tutupPop();ciutkan(false);
  const bawah=tumpuk.at(-1);
  if(!bawah)document.body.classList.remove('jbuka');
  if(langsung)return p.hal.remove();
  let a;
  const r=p.asal?.isConnected&&p.asal.getBoundingClientRect();
  if(r&&r.width&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth){
    p.hal.scrollTo(0,0);a=gerakSampul(p,true);
    for(const e of [...p.isi.children].filter(e=>e!==p.sampul))e.animate([{opacity:1},{opacity:0}],{duration:ms(180),fill:'forwards'});
  }else{
    a=p.hal.animate([{translate:'0 0'},{translate:'100% 0'}],{duration:ms(380),easing:HALUS,fill:'forwards'});
    bawah?.hal.animate([{translate:'-24% 0'},{translate:'0 0'}],{duration:ms(380),easing:HALUS});
  }
  a.onfinish=a.oncancel=()=>p.hal.remove();
  setTimeout(()=>p.hal.remove(),600);
}
// tombol ‹ memakai riwayat browser, sama seperti tombol kembali Android
let menunggu=false;
window.geserIOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
function kembali(){
  if(history.state?.n){menunggu=true;history.back()}else tutupAtas();
}
// dipanggil app.js lebih dulu saat tombol kembali; true = sudah ditangani di sini
window.jelajahKembali=e=>{
  const dariTombol=menunggu;menunggu=false;
  if(!tumpuk.length||$('menu').open||(!dariTombol&&pemutar.classList.contains('penuh')))return false;
  const t=tumpuk.at(-1);
  if(t.pop.classList.contains('buka')){t.tutupPop();history.pushState({n:(e.state?.n||0)+1},'')}else tutupAtas(!dariTombol&&geserIOS);
  return true;
};
addEventListener('click',()=>setTimeout(()=>{
  if(!tumpuk.length)return;
  for(let n=history.state?.n||0;n<lapisan()+tumpuk.length+1;)history.pushState({n:++n},'');
}));
function tutupSemua(){
  while(tumpuk.length)tumpuk.pop().hal.remove();
  document.body.classList.remove('jbuka');
}

// ================= pencarian =================
const input=$('cari'), bungkus=elemen('div','jcari-wrap'), hasil=elemen('div');
input.before(bungkus);
const batal=btn('✕','Batal mencari',()=>{input.value='';fokus=false;kirim=false;input.blur();gambarCari()},'jbatal');
bungkus.append(input,batal);bungkus.after(hasil);
input.enterKeyHint='search';input.placeholder='Artis, lagu, atau album';input.autocomplete='off';
let fokus=false, kirim=false, sumberCari='bank', saring='Teratas', tanda='', mode='';
function catatCari(){
  const q=input.value.trim();if(view!=='cari'||q.length<2)return;
  tulis('riwayatCari',[q,...baca('riwayatCari',[]).filter(x=>x.toLowerCase()!==q.toLowerCase())].slice(0,8));
}
const isiQ=q=>{input.value=q;kirim=true;fokus=true;catatCari();input.blur();gambarCari()};
input.onfocus=()=>{fokus=true;gambarCari()};
input.oninput=()=>{kirim=false;gambarCari()};
input.onkeydown=e=>{if(e.key==='Enter'&&input.value.trim()){e.preventDefault();isiQ(input.value.trim())}};
const judulBagian=(t,aksi,fn)=>{const d=elemen('div','jjudul');d.append(elemen('h2','',t));if(aksi)d.append(btn(aksi,aksi,fn));return d};
const daftar=(...isi)=>{const u=elemen('ul');u.append(...isi);return u};
function gambarCari(){
  const aktif=view==='cari', q=input.value.trim();
  document.body.classList.toggle('jcari',aktif);
  document.body.classList.toggle('jfokus',aktif&&(fokus||!!q));
  bungkus.hidden=hasil.hidden=!aktif;input.hidden=!aktif;
  if(!aktif){fokus=false;kirim=false;tanda='';hasil.replaceChildren();return}
  const semua=sumberCari==='bank'?bankSongs:[...songs,...bankSongs.filter(bisa)];
  const baru=!fokus&&!q?'akar':!q?'riwayat':kirim?'hasil':'ketik';
  const t=[baru,q,sumberCari,saring,semua.length,baru==='riwayat'?baca('riwayatCari',[]).join('|'):''].join('§');
  if(t===tanda){tandaiAktif();return}
  tanda=t;
  const isi=[];
  if(baru==='akar'){
    const petak=elemen('div','jpetak');
    for(const a of daftarArtis(bankSongs).sort((x,y)=>y.lagu.length-x.lagu.length).slice(0,20)){
      const b=btn('',a.nama,()=>bukaArtis(a.nama));const c=coverDari(a.lagu);
      if(c){const i=new Image();i.src=c;i.alt='';i.loading='lazy';b.append(i)}
      b.append(elemen('b','',a.nama));petak.append(b);
    }
    isi.push(judulBagian('Jelajahi artis'),petak);
  }else{
    const seg=elemen('div','jseg'+(sumberCari==='hp'?' hp':''));
    for(const [k,label] of [['bank','Bank Musik'],['hp','Di HP ini']])seg.append(btn(label,label,()=>{
      sumberCari=k;seg.classList.toggle('hp',k==='hp');setTimeout(gambarCari,ms(300));
    }));
    seg.onpointerdown=e=>e.preventDefault(); // papan ketik tetap terbuka
    isi.push(seg);
    if(baru==='riwayat'){
      const r=baca('riwayatCari',[]);
      if(r.length)isi.push(judulBagian('Baru dicari','Hapus',()=>{tulis('riwayatCari',[]);gambarCari()}),...r.map(x=>btn(x,x,()=>isiQ(x),'jsaran')));
      else isi.push(elemen('p','jkosong','Ketik nama artis atau judul lagu.'));
    }else{
      const n=norm(q), cocok=semua.filter(s=>norm(s.title).includes(n)||norm(nama(s)).includes(n)||norm(s.album).includes(n));
      const artis=daftarArtis(semua).filter(a=>norm(a.nama).includes(n)).sort((a,b)=>norm(b.nama).startsWith(n)-norm(a.nama).startsWith(n));
      const ids=cocok.map(s=>s.id), lagu=m=>daftar(...cocok.slice(0,m).map(s=>barisLagu(s,ids,'Pencarian')));
      if(baru==='ketik'){
        const saran=[...new Set([...artis.map(a=>a.nama),...cocok.filter(s=>norm(s.title).startsWith(n)).map(s=>s.title)])].slice(0,4);
        isi.push(...saran.map(x=>btn(x,x,()=>isiQ(x),'jsaran')),daftar(...artis.slice(0,2).map(barisArtis)),lagu(30));
      }else{
        const chip=elemen('div','jchip');
        for(const c of ['Teratas','Artis','Album','Lagu'])chip.append(btn(c,c,()=>{saring=c;gambarCari()},c===saring?'on':''));
        isi.push(chip);
        if(saring==='Artis'&&artis.length)isi.push(daftar(...artis.map(barisArtis)));
        if(saring==='Lagu'&&cocok.length)isi.push(lagu(100));
        if(saring==='Teratas')isi.push(daftar(...artis.slice(0,3).map(barisArtis)),lagu(30));
        if(saring==='Album'||saring==='Teratas'){
          const wadah=elemen('div','jrak'), punya=[...new Set([...artis.map(a=>a.nama),...cocok.map(utama)].filter(Boolean))].slice(0,12);
          isi.push(wadah);
          Promise.all(punya.map(albumDari)).then(x=>{
            if(!wadah.isConnected)return;
            const al=x.flat().filter(a=>norm(a.nama).includes(n)||norm(a.artis).includes(n)||a.lagu.some(s=>norm(s.title).includes(n)));
            if(al.length){wadah.append(...al.map(kartuAlbum));wadah.animate([{opacity:0},{opacity:1}],ms(250))}
            else if(saring==='Album')wadah.append(elemen('p','jkosong','Tidak ada album.'));
          });
        }
      }
      const kosong=saring==='Artis'&&kirim?!artis.length:saring==='Album'&&kirim?false:!cocok.length&&!artis.length;
      if(kosong)isi.push(elemen('p','jkosong','Tidak ada hasil untuk “'+q+'”.'));
    }
  }
  hasil.replaceChildren(...isi);
  // pudar + geser hanya saat ganti mode, bukan tiap huruf
  if(baru!==mode){mode=baru;if(!window.waveraTabSwitch)hasil.animate([{opacity:0,translate:'0 10px'},{opacity:1,translate:'0 0'}],{duration:ms(280),easing:HALUS})}
}
function tandaiAktif(){for(const li of document.querySelectorAll('li[data-lagu]'))li.classList.toggle('aktif',li.dataset.lagu===String(cur))}

// ================= sambungan ke app.js =================
const renderAsli=render, bukaAsli=buka, menuAsli=menu;
render=function(...a){renderAsli(...a);gambarCari();tandaiAktif()};
buka=function(v){tutupSemua();ciutkan(false);if(v!=='cari'){input.value='';input.blur()}mode='';bukaAsli(v)};
menu=function(s){
  menuAsli(s);
  const m=$('menu'), a=utama(s);if(!a)return;
  const tambah=(t,fn)=>m.lastElementChild.before(btn(t,t,()=>{m.close();if(pemutar.classList.contains('penuh'))tutupPemutar();setTimeout(fn,ms(60))}));
  if(tumpuk.at(-1)?.artis!==a)tambah('☺ Lihat artis',()=>bukaArtis(a));
  albumDari(a).then(al=>{const x=al.find(y=>y.lagu.some(z=>z.id===s.id));if(x&&m.open&&m.firstElementChild?.textContent===s.title)tambah('◉ Lihat album',()=>bukaAlbum(x))});
};
addEventListener('scroll',pantau(()=>scrollY,()=>document.documentElement.scrollHeight-innerHeight),{passive:true});
gambarCari();
// ================= full player: tombol ⋯ ke album atau artis =================
const popPutar=elemen('div','mputar'), tiraiPutar=elemen('div','mtirai');
const tutupPopPutar=()=>document.body.classList.remove('mbuka');
tiraiPutar.onclick=tutupPopPutar;
const lagunyaKini=()=>allSongs().find(x=>x.id===cur);
// pemutar turun dan halaman masuk saling menyusul, tidak menunggu satu per satu
function dariPemutar(fn){
  tutupPopPutar(); tutupPemutar();
  setTimeout(()=>{fn();for(let n=history.state?.n||0;n<lapisan()+tumpuk.length+1;)history.pushState({n:++n},'')},ms(160));
}
const keArtis=a=>dariPemutar(()=>{if(tumpuk.at(-1)?.artis!==a)bukaArtis(a)});
function menuPutar(tombol){
  const s=lagunyaKini(); if(!s)return;
  const a=utama(s), isi=(t,ket,fn)=>{const b=btn('',t,fn);b.append(elemen('b','',t));if(ket)b.append(elemen('small','',ket));return b};
  popPutar.replaceChildren();
  if(a){
    popPutar.append(isi('Buka artis',a,()=>keArtis(a)));
    albumDari(a).then(al=>{const x=al.find(y=>y.lagu.some(z=>z.id===s.id));if(x&&s.id===cur)popPutar.prepend(isi('Buka album',x.nama,()=>dariPemutar(()=>bukaAlbum(x))))});
  }
  popPutar.append(isi('Opsi lainnya','',()=>{tutupPopPutar();menu(s)}));
  const r=tombol.getBoundingClientRect();
  popPutar.style.right=Math.max(12,innerWidth-r.right)+'px'; popPutar.style.bottom=innerHeight-r.top+8+'px';
  document.body.classList.add('mbuka');
}
const tombolLain=btn('⋯','Menu lagu',e=>{e.stopPropagation();menuPutar(tombolLain)});
tombolLain.id='lain'; $('suka').after(tombolLain);
document.body.append(tiraiPutar,popPutar);
$('artis').addEventListener('click',e=>{
  const s=lagunyaKini(), a=s&&utama(s);
  if(!a||!pemutar.classList.contains('penuh')||barusanGeser)return;
  e.stopPropagation(); keArtis(a);
});
})();
