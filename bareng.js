// Bagikan dan kolaborasi playlist. Isi playlist bersama disimpan satu dokumen; tiap perangkat menyimpan salinannya.
(()=>{
const A=()=>window.akun, fb=()=>A()?.fb(), aku=()=>{const u=fb()?.auth.currentUser;return u?.emailVerified?u:null};
const s=x=>x===undefined?'':JSON.stringify(x), unik=a=>[...new Set(a)], bank=i=>typeof i==='string';
const ref=bid=>fb().fs.doc(fb().db,'berbagi',bid);
const ambil=()=>req(store('lists').getAll()), taruh=l=>req(store('lists','readwrite').put(l)), buang=id=>req(store('lists','readwrite').delete(id));
const jauh={}, pantau={}, sibuk={};
const isi=l=>({name:l.name,ket:l.ket||'',foto:l.foto||'',ids:l.ids.filter(bank)});
const saya=()=>{const u=aku(),p=baca('profil',{});return {n:p.nama||u.displayName||u.email.split('@')[0],f:p.foto||u.photoURL||''}};
const urai=d=>({...d,...JSON.parse(d.json)});

// tiga arah: dasar = isi terakhir yang sama-sama dilihat
function gabung(dasar,lokal,awan,uid){
  const pilih=k=>s(lokal[k])!==s(dasar[k])?lokal[k]:awan[k];
  const dulu=new Set(dasar.ids), kini=new Set(lokal.ids);
  const ids=s(awan.ids)===s(dasar.ids)?lokal.ids:unik([...awan.ids,...lokal.ids.filter(i=>!dulu.has(i))]).filter(i=>!dulu.has(i)||kini.has(i));
  const oleh={};
  for(const i of ids){const o=awan.oleh?.[i]||(!dulu.has(i)?uid:null);if(o)oleh[i]=o}
  return {name:pilih('name'),ket:pilih('ket'),foto:pilih('foto'),ids,oleh};
}
async function segarkan(){await load();hias()}
async function selaras(bid){
  const u=aku(), d=jauh[bid]; if(!u||d===undefined||sibuk[bid]||document.body.classList.contains('plEdit'))return;
  sibuk[bid]=true;
  try{
    const l=(await ambil()).find(x=>x.bagi===bid); if(!l)return;
    const dikeluarkan=d&&l.peran==='anggota'&&!d.anggota?.[u.uid];
    if(!d||dikeluarkan){ // dihapus pembuatnya, atau kita dikeluarkan
      if(view===l.id)view='playlist';
      await buang(l.id); lepas(bid); await segarkan();
      return pesan(dikeluarkan?'Kamu dikeluarkan dari playlist':'Playlist sudah dihapus pembuatnya');
    }
    const peran=d.pemilik===u.uid?'pemilik':d.anggota?.[u.uid]?'anggota':'pengikut';
    const bisaTulis=peran==='pemilik'||peran==='anggota'&&d.kolab;
    let hasil=urai(d), kirim=null;
    if(bisaTulis&&l.dasarBagi&&s(isi(l))!==s(l.dasarBagi)){
      kirim=isi(l);
      hasil=await fb().fs.runTransaction(fb().db,async t=>{
        const x=urai((await t.get(ref(bid))).data()), h=gabung(l.dasarBagi,kirim,x,u.uid);
        t.update(ref(bid),{json:s(h)}); return {...x,...h};
      });
    }
    const kinian=(await ambil()).find(x=>x.bagi===bid); if(!kinian)return;
    // perubahan yang dibuat selagi menunggu tetap dipertahankan
    const akhir=bisaTulis&&kirim&&s(isi(kinian))!==s(kirim)?gabung(kirim,isi(kinian),hasil,u.uid):hasil;
    const baru={...kinian,name:akhir.name,ket:akhir.ket,foto:akhir.foto||undefined,ids:[...akhir.ids,...kinian.ids.filter(i=>!bank(i))],
      oleh:akhir.oleh||{},anggota:d.anggota||{},pemilik:d.pemilik,kolab:!!d.kolab,peran,dasarBagi:{name:hasil.name,ket:hasil.ket,foto:hasil.foto,ids:hasil.ids}};
    if(s(baru)!==s(kinian)){await taruh(baru);await segarkan()}
  }catch(e){console.warn('bareng',e)}
  finally{sibuk[bid]=false}
}
function lepas(bid){pantau[bid]?.();delete pantau[bid];delete jauh[bid]}
function ikuti(bid){
  if(pantau[bid]||!aku())return;
  pantau[bid]=fb().fs.onSnapshot(ref(bid),d=>{
    if(d.metadata?.hasPendingWrites)return;
    jauh[bid]=d.exists()?d.data():null; selaras(bid);
  },e=>{console.warn('bareng',e);delete pantau[bid]});
}
async function cek(){
  if(!aku()||document.hidden||!navigator.onLine||typeof db==='undefined'||!db)return;
  bukaTertunda();
  for(const l of lists)if(l.bagi){
    ikuti(l.bagi);
    if(l.dasarBagi&&l.peran!=='pengikut'&&s(isi(l))!==s(l.dasarBagi))selaras(l.bagi);
  }
}

// ---- membuat dan membuka link ----
async function jadikanBersama(l,kolab){
  const u=aku();
  if(l.bagi){if(kolab&&!l.kolab&&l.peran==='pemilik'){await fb().fs.updateDoc(ref(l.bagi),{kolab:true});l.kolab=true;await taruh(l);await segarkan()}return l.bagi}
  const bid=crypto.randomUUID().replace(/-/g,'').slice(0,20), x=isi(l);
  const oleh=Object.fromEntries(x.ids.map(i=>[i,u.uid])), anggota={[u.uid]:saya()};
  await fb().fs.setDoc(ref(bid),{pemilik:u.uid,kolab,anggota,json:s({...x,oleh})});
  await taruh({...l,sid:'b_'+bid,bagi:bid,peran:'pemilik',pemilik:u.uid,kolab,anggota,oleh,dasarBagi:x});
  await segarkan(); return bid;
}
async function kirimLink(l,kolab){
  if(!aku())return pesan('Masuk dulu untuk membagikan');
  if(!navigator.onLine)return pesan('Butuh internet');
  if(!l.ids.some(bank))return pesan('Tambahkan lagu Bank Musik dulu');
  try{
    const bid=await jadikanBersama(l,kolab), url=location.origin+location.pathname+(kolab?'#g=':'#p=')+bid;
    // tombol kedua: iPhone hanya mau membuka lembar bagikan langsung dari sentuhan
    const m=$('menu'), kirim=btn(navigator.share?'Bagikan link':'Salin link','Bagikan link',async()=>{
      try{if(navigator.share)await navigator.share({title:l.name,url});else{await navigator.clipboard.writeText(url);pesan('Link disalin')}m.close()}catch{}
    },'utama');
    m.replaceChildren(elemen('b','',kolab?'Undang kolaborator':'Bagikan playlist'),
      elemen('p','bareng-ket',kolab?'Yang bergabung bisa menambah dan menghapus lagu, serta mengganti nama dan foto.':'Yang membuka link bisa melihat dan memutar playlist ini.'),
      elemen('p','bareng-ket bareng-url',url),kirim,btn('Tutup','Tutup',()=>m.close()));
    m.className=''; if(!m.open)m.showModal();
  }catch(e){console.warn('bareng',e);pesan('Terjadi kesalahan. Coba lagi.')}
}
const pola=/#([pg])=([A-Za-z0-9]{10,40})/;
let sedangBuka=false;
function simpanTautan(teks){const m=pola.exec(teks||'');if(m)tulis('tautan',m[1]+'='+m[2]);return !!m}
async function bukaTertunda(){
  const t=baca('tautan',null), u=aku(); if(!t||!u||sedangBuka||!bankSongs.length)return;
  sedangBuka=true;
  const [jenis,bid]=t.split('=');
  try{
    const d=await fb().fs.getDoc(ref(bid));
    if(!d.exists()){tulis('tautan',null);return pesan('Playlist tidak ditemukan')}
    const x=d.data(), gabungkan=jenis==='g'&&x.kolab;
    if(gabungkan&&!x.anggota?.[u.uid]){await fb().fs.updateDoc(ref(bid),{['anggota.'+u.uid]:saya()});x.anggota={...x.anggota,[u.uid]:saya()}}
    let l=(await ambil()).find(y=>y.bagi===bid);
    const y=urai(x), peran=x.pemilik===u.uid?'pemilik':x.anggota?.[u.uid]?'anggota':'pengikut';
    const data={...l,sid:'b_'+bid,bagi:bid,name:y.name,ket:y.ket,foto:y.foto||undefined,ids:y.ids,oleh:y.oleh||{},anggota:x.anggota||{},pemilik:x.pemilik,kolab:!!x.kolab,peran,
      sementara:peran==='pengikut'&&(!l||!!l.sementara),dasarBagi:{name:y.name,ket:y.ket,foto:y.foto,ids:[...y.ids]}}; // salinan: larik yang sama akan ikut berubah
    const id=await taruh(data);
    tulis('tautan',null); await load(); buka(id); hias();
    if(gabungkan&&peran==='anggota')pesan('Kamu bergabung ke playlist ini');
  }catch(e){console.warn('bareng',e);tulis('tautan',null);pesan('Link tidak bisa dibuka')}
  finally{sedangBuka=false}
}

// ---- menu ⋯ di halaman playlist ----
function anggotaPanel(l){
  const m=$('menu'), u=aku();
  const baris=Object.entries(l.anggota||{}).map(([id,a])=>{
    const r=elemen('div','pilih'); r.append(bulat(a),elemen('span','',a.n+(id===l.pemilik?' · pembuat':'')));
    if(u&&l.peran==='pemilik'&&id!==u.uid)r.append(btn('Keluarkan','Keluarkan '+a.n,async()=>{
      if(!confirm('Keluarkan '+a.n+'?'))return;
      try{await fb().fs.updateDoc(ref(l.bagi),{['anggota.'+id]:fb().fs.deleteField()});delete l.anggota[id];await taruh(l);await segarkan();anggotaPanel(l)}catch{pesan('Terjadi kesalahan. Coba lagi.')}
    },'bareng-keluarkan'));
    return r;
  });
  m.replaceChildren(elemen('b','','Anggota'),...baris,btn('Tutup','Tutup',()=>m.close()));
  m.className=''; if(!m.open)m.showModal();
}
window.menuBareng=(pop,item,l)=>{
  pop.querySelector('[aria-label="Bagikan"]')?.remove();
  const ikon='M12 15V3M8 7l4-4 4 4M6 11H5v10h14V11h-1', orang='M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0zM4 21c1.500-4 4.500-6 8-6s6.500 2 8 6';
  if(l.sementara)pop.append(item('M5 12l5 5 9-10','Simpan playlist',async()=>{l.sementara=false;await saveList(l);pesan('Playlist disimpan')}));
  pop.append(item(ikon,'Bagikan playlist',()=>kirimLink(l,false)));
  if(!l.bagi||l.peran==='pemilik'||l.kolab&&l.peran==='anggota')pop.append(item(orang,'Undang kolaborator',()=>kirimLink(l,true)));
  if(l.kolab)pop.append(item(orang,'Anggota',()=>anggotaPanel(l)));
};
// hapus playlist bersama: pembuat menghapus untuk semua, anggota hanya keluar
const hapusAsli=$('hapusPl').onclick;
$('hapusPl').onclick=async()=>{
  const l=current(); if(!l?.bagi)return hapusAsli();
  const milik=l.peran==='pemilik';
  if(!confirm(milik?'Hapus playlist ini untuk semua orang?':'Hapus playlist ini dari perpustakaanmu?'))return;
  try{
    if(aku()&&milik){lepas(l.bagi);await fb().fs.deleteDoc(ref(l.bagi))}
    else if(aku()&&l.peran==='anggota'){lepas(l.bagi);await fb().fs.updateDoc(ref(l.bagi),{['anggota.'+aku().uid]:fb().fs.deleteField()})}
  }catch{return pesan('Butuh internet untuk menghapus')}
  await buang(l.id); view='playlist'; await load();
};

// ---- foto anggota di samping titik tiga ----
function bulat(a){
  const f=elemen('span','bareng-foto',(a.n||'?')[0].toUpperCase()); f.title=a.n;
  if(a.f){const i=Object.assign(new Image(),{src:a.f,alt:a.n,referrerPolicy:'no-referrer'});i.onerror=()=>i.remove();f.append(i)}
  return f;
}
function hias(){
  const l=current();
  document.body.classList.toggle('hanyalihat',!!l&&l.peran==='pengikut');
  for(const li of $('lagu').querySelectorAll('li[data-k]')){
    const a=l?.kolab&&l.anggota?.[l.oleh?.[li.dataset.k]], lama=li.querySelector(':scope>.bareng-foto');
    if(lama&&lama.title===a?.n)continue;
    lama?.remove();
    if(a)li.querySelector(':scope>.titik')?.before(bulat(a));
  }
}
new MutationObserver(hias).observe($('lagu'),{childList:true});

simpanTautan(location.hash)&&history.replaceState(null,'',location.pathname);
addEventListener('hashchange',()=>{if(simpanTautan(location.hash)){history.replaceState(null,'',location.pathname);cek()}});
// salinan lihat-saja yang tidak disimpan dibuang saat aplikasi dibuka lagi
(function siap(){
  if(typeof db==='undefined'||!db||!bankSongs.length)return setTimeout(siap,500);
  ambil().then(async ls=>{const x=ls.filter(l=>l.sementara);for(const l of x)await buang(l.id);if(x.length)await load()});
})();
setInterval(cek,2000);
window.bareng={buka:t=>simpanTautan(t)&&(cek(),true)};
})();
