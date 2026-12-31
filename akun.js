// Akun dan sinkron antar perangkat (Firebase). Tanpa login, file ini tidak menyentuh jaringan.
(()=>{
const CFG={apiKey:'AIzaSyBGgZPjrSjUH2vkdzke62QQS3Y6vO8AijI',authDomain:'astrum-27.firebaseapp.com',projectId:'astrum-27',appId:'1:583967711358:web:6784950ac64d067a30f82f'};
const SDK='https://www.gstatic.com/firebasejs/13.5.1/firebase-';
let fb, janji, sibuk=false, status='', terakhir=0;
const pengguna=()=>fb?.auth.currentUser, sah=u=>!!u&&u.emailVerified;
function muat(){
  return janji??=Promise.all(['app','auth','firestore-lite'].map(n=>import(SDK+n+'.js'))).then(async([a,au,fs])=>{
    const app=a.initializeApp(CFG), auth=au.getAuth(app);
    fb={au,fs,auth,db:fs.getFirestore(app)};
    await auth.authStateReady();
    return fb;
  }).catch(e=>{janji=null;throw e});
}

// ---- penggabungan tiga arah: dasar = keadaan saat terakhir sinkron ----
const kosong=()=>({favorit:[],hitung:{},riwayat:[],lists:{}});
const s=x=>x===undefined?'':JSON.stringify(x), unik=a=>[...new Set(a)], bank=i=>typeof i==='string';
function gabung(dasar,lokal,awan){
  const dulu=new Set(dasar.favorit), kini=new Set(lokal.favorit);
  const fav=unik([...awan.favorit,...lokal.favorit.filter(x=>!dulu.has(x))]).filter(x=>!dulu.has(x)||kini.has(x));
  const jumlah={...awan.hitung};
  for(const [k,v] of Object.entries(lokal.hitung))jumlah[k]=(jumlah[k]||0)+Math.max(0,v-(dasar.hitung[k]||0));
  const riw=unik(s(lokal.riwayat)!==s(dasar.riwayat)?[...lokal.riwayat,...awan.riwayat]:[...awan.riwayat,...lokal.riwayat]).slice(0,20);
  const ls={};
  for(const k of unik([...Object.keys(awan.lists),...Object.keys(lokal.lists)])){
    const l=lokal.lists[k], a=awan.lists[k], d=dasar.lists[k];
    const r=s(l)===s(d)?a:s(a)===s(d)?l:!l?a:!a?l:{...l,ids:unik([...l.ids,...a.ids])}; // dua-duanya berubah: ubahan tidak hilang
    if(r)ls[k]=r;
  }
  return {favorit:fav,hitung:jumlah,riwayat:riw,lists:ls};
}

// ---- data di perangkat ini (lagu dari file HP tidak ikut, filenya hanya ada di sini) ----
const isiList=l=>({name:l.name,ket:l.ket||'',foto:l.foto||'',fav:!!l.fav,pin:!!l.pin,ids:l.ids.filter(bank)});
const daftarLokal=()=>req(store('lists').getAll());
const taruh=l=>req(store('lists','readwrite').put(l));
async function potret(){
  const ls=await daftarLokal();
  for(const l of ls)if(!l.sid){l.sid=crypto.randomUUID();await taruh(l)}
  return {favorit:[...favorit].filter(bank),
    hitung:Object.fromEntries(Object.entries(hitung).filter(([k])=>k.startsWith('bank:'))),
    riwayat:riwayat.filter(bank), lists:Object.fromEntries(ls.map(l=>[l.sid,isiList(l)]))};
}
async function terapkan(d){
  const sebelum=s(await potret());
  if(sebelum===s(d))return;
  const lainFav=[...favorit].filter(i=>!bank(i)), lainRiw=riwayat.filter(i=>!bank(i));
  favorit.clear(); [...d.favorit,...lainFav].forEach(i=>favorit.add(i)); tulis('favorit',[...favorit]);
  Object.assign(hitung,d.hitung); tulis('hitung',hitung);
  riwayat.splice(0,riwayat.length,...d.riwayat,...lainRiw); tulis('riwayat',riwayat);
  const ada=new Map((await daftarLokal()).map(l=>[l.sid,l]));
  for(const [sid,l] of ada){
    if(d.lists[sid]||l.ids.some(i=>!bank(i)))continue; // playlist berisi lagu dari HP tidak dihapus dari jauh
    if(view===l.id)view='playlist';
    await req(store('lists','readwrite').delete(l.id));
  }
  for(const [sid,x] of Object.entries(d.lists)){
    const lama=ada.get(sid);
    if(lama&&s(isiList(lama))===s(x))continue;
    await taruh({...lama,...x,sid,foto:x.foto||undefined,ids:[...x.ids,...(lama?.ids.filter(i=>!bank(i))||[])]});
  }
  await load();
}
// sinkron pertama: playlist bernama sama di dua perangkat dianggap satu
async function samakanNama(awan,dasar){
  await potret();
  const ls=await daftarLokal(), punya=new Set(ls.map(l=>l.sid));
  for(const l of ls){
    if(awan.lists[l.sid]||dasar.lists[l.sid])continue;
    const cocok=Object.entries(awan.lists).find(([k,x])=>x.name===l.name&&!punya.has(k)&&!dasar.lists[k]);
    if(cocok){l.sid=cocok[0];punya.add(l.sid);await taruh(l)}
  }
}
// catatan putar untuk Wrapped: satu dokumen per perangkat per bulan, jadi tidak saling menimpa
async function kirimCatatan(uid,dari){
  const {fs,db:awan}=fb;
  let id=baca('perangkat',null); if(!id){id=crypto.randomUUID().slice(0,8);tulis('perangkat',id)}
  const catatan=baca('putaran',[]).filter(e=>bank(e[1]));
  const bulan=t=>new Date(t*1000).toISOString().slice(0,7);
  for(const b of unik(catatan.filter(e=>e[0]>dari).map(e=>bulan(e[0]))))
    await fs.setDoc(fs.doc(awan,'users',uid,'putaran',id+'_'+b),{json:s(catatan.filter(e=>bulan(e[0])===b))});
  return catatan.reduce((n,e)=>Math.max(n,e[0]),dari);
}

async function sinkron(){
  const u=pengguna();
  if(sibuk||!sah(u)||!navigator.onLine||typeof db==='undefined'||!db)return;
  sibuk=true; status='Menyinkronkan…'; gambar();
  try{
    const meta=baca('sinkron',{});
    if(meta.uid&&meta.uid!==u.uid&&!confirm('Perangkat ini sebelumnya memakai akun lain. Gabungkan datanya ke '+u.email+'?')){
      await fb.au.signOut(fb.auth); tulis('sudahMasuk',false); status=''; return;
    }
    const sama=meta.uid===u.uid, dasar=sama?meta.dasar:kosong();
    const {fs,db:awan}=fb, ref=fs.doc(awan,'users',u.uid,'data','utama');
    const urai=d=>d.exists()?{...kosong(),...JSON.parse(d.data().json)}:kosong();
    await samakanNama(urai(await fs.getDoc(ref)),dasar);
    const kirim=await potret();
    // penyimpanan playlist kosong padahal tadinya ada beberapa: ambil dari awan, jangan hapus di awan
    if(!Object.keys(kirim.lists).length&&Object.keys(dasar.lists).length>1)dasar.lists={};
    const hasil=await fs.runTransaction(awan,async t=>{
      const a=urai(await t.get(ref)), h=gabung(dasar,kirim,a);
      if(s(h)!==s(a))t.set(ref,{json:s(h),waktu:Date.now()});
      return h;
    });
    await terapkan(gabung(kirim,await potret(),hasil)); // perubahan selama menunggu tetap dipertahankan
    tulis('sinkron',{uid:u.uid,dasar:hasil,log:sama?meta.log||0:0});
    tulis('sinkron',{uid:u.uid,dasar:hasil,log:await kirimCatatan(u.uid,sama?meta.log||0:0)});
    terakhir=Date.now();
    status='Tersinkron '+new Date().toLocaleTimeString('id-ID',{hour:'2-digit',minute:'2-digit'});
  }catch(e){
    status=e?.code==='permission-denied'?'Email ini belum diizinkan di rules database.':'Gagal sinkron, dicoba lagi nanti.';
    console.warn('sinkron',e);
  }finally{sibuk=false;gambar()}
}
async function adaPerubahan(){
  if(!sah(pengguna())||typeof db==='undefined'||!db)return false;
  const m=baca('sinkron',{});
  return !m.dasar||s(gabung(m.dasar,await potret(),m.dasar))!==s(m.dasar)||baca('putaran',[]).some(e=>bank(e[1])&&e[0]>(m.log||0));
}

// ---- tampilan ----
const PESAN={'auth/invalid-credential':'Email atau password salah.','auth/email-already-in-use':'Email ini sudah terdaftar. Tekan Masuk.','auth/weak-password':'Password minimal 6 karakter.','auth/invalid-email':'Email tidak valid.','auth/popup-blocked':'Jendela Google diblokir browser.','auth/popup-closed-by-user':'Login Google dibatalkan.','auth/network-request-failed':'Tidak ada koneksi.','auth/too-many-requests':'Terlalu sering mencoba. Tunggu sebentar.'};
let layar='';
const tombol=(teks,fn,kelas)=>btn(teks,teks,async()=>{try{await fn()}catch(e){pesan(PESAN[e?.code]||'Gagal: '+(e?.code||e?.message))}},kelas);
const ket=teks=>elemen('p','akun-ket',teks);
const kolom=(tipe,label,isi)=>Object.assign(elemen('input'),{type:tipe,placeholder:label,autocomplete:isi,ariaLabel:label});
async function sesudahMasuk(){tulis('sudahMasuk',true);gambar(true);await sinkron()}
function gambar(paksa){
  const m=$('menu'); if(!m.open||m.className!=='akun')return;
  const u=pengguna(), kini=!fb?'muat':!u?'keluar':!u.emailVerified?'verifikasi':'masuk';
  if(kini===layar&&!paksa){const st=m.querySelector('.akun-status');if(st)st.textContent=status;return} // jangan hapus isian yang sedang diketik
  layar=kini;
  const isi=[elemen('b','','Akun')];
  if(kini==='muat')isi.push(ket(navigator.onLine?'Memuat…':'Butuh internet untuk masuk.'));
  else if(kini==='keluar'){
    const {au,auth}=fb, email=kolom('email','Email','email'), sandi=kolom('password','Password','current-password');
    isi.push(ket('Masuk supaya playlist dan favorit sama di HP dan PC.'),
      tombol('Lanjut dengan Google',async()=>{await au.signInWithPopup(auth,new au.GoogleAuthProvider());await sesudahMasuk()},'akun-utama'),
      email,sandi,
      tombol('Masuk',async()=>{await au.signInWithEmailAndPassword(auth,email.value.trim(),sandi.value);await sesudahMasuk()}),
      tombol('Daftar akun baru',async()=>{const c=await au.createUserWithEmailAndPassword(auth,email.value.trim(),sandi.value);await au.sendEmailVerification(c.user);gambar(true)}),
      tombol('Lupa password',async()=>{await au.sendPasswordResetEmail(auth,email.value.trim());pesan('Cek email Anda')}));
  }else if(kini==='verifikasi'){
    isi.push(ket('Buka email '+u.email+', klik link verifikasi (cek juga folder spam), lalu kembali ke sini.'),
      tombol('Sudah verifikasi',async()=>{await u.reload();if(!pengguna().emailVerified)return pesan('Belum terverifikasi');await u.getIdToken(true);await sesudahMasuk()},'akun-utama'),
      tombol('Kirim ulang email',async()=>{await fb.au.sendEmailVerification(u);pesan('Terkirim')}));
  }else{
    isi.push(ket(u.email),elemen('p','akun-ket akun-status',status),tombol('Sinkronkan sekarang',sinkron,'akun-utama'));
    if(!u.providerData.some(p=>p.providerId==='password')){
      const sandi=kolom('password','Password baru untuk WAVERA','new-password');
      isi.push(ket('Opsional: buat password agar bisa masuk tanpa Google.'),sandi,
        tombol('Buat password',async()=>{await fb.au.linkWithCredential(u,fb.au.EmailAuthProvider.credential(u.email,sandi.value));pesan('Password dibuat');gambar(true)}));
    }
  }
  if(u)isi.push(tombol('Keluar',async()=>{await fb.au.signOut(fb.auth);tulis('sudahMasuk',false);status='';gambar(true)}));
  isi.push(tombol('Tutup',()=>m.close()));
  m.replaceChildren(...isi);
}
function bukaAkun(){
  const m=$('menu'); m.className='akun'; m.showModal(); layar=''; gambar(true);
  muat().then(()=>gambar(true),()=>{const k=m.querySelector('.akun-ket');if(k)k.textContent='Butuh internet untuk masuk.'});
}
const b=Object.assign(btn('','Akun dan sinkron',bukaAkun),{id:'akun'});
b.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.500 2 8 6"/></svg>';
document.querySelector('header').append(b);

const otomatis=()=>{if(baca('sudahMasuk',false)&&navigator.onLine)muat().then(sinkron).catch(()=>{})};
(function tunggu(){if(typeof db!=='undefined'&&db&&bankSongs.length)otomatis();else setTimeout(tunggu,500)})();
addEventListener('online',otomatis);
document.addEventListener('visibilitychange',async()=>{
  if(!document.hidden&&Date.now()-terakhir>30000)otomatis(); else if(await adaPerubahan())sinkron();
});
setInterval(async()=>{if(!document.hidden&&await adaPerubahan())sinkron()},20000);
window.gabungData=gabung;
})();
