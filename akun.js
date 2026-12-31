// Akun dan sinkron antar perangkat (Firebase). Tanpa login, file ini tidak menyentuh jaringan.
(()=>{
const CFG={apiKey:'AIzaSyBGgZPjrSjUH2vkdzke62QQS3Y6vO8AijI',authDomain:'astrum-27.firebaseapp.com',projectId:'astrum-27',appId:'1:583967711358:web:6784950ac64d067a30f82f'};
const SDK='https://www.gstatic.com/firebasejs/13.5.1/firebase-';
let fb, janji, segar=false, sibuk=false, status='', terakhir=0;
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
  for(const l of ls){
    const dipegang=lists.find(x=>x.id===l.id); // tampilan menyimpan ulang objek ini, jadi id-nya harus ikut
    if(!l.sid){l.sid=dipegang?.sid||crypto.randomUUID();await taruh(l)}
    if(dipegang)dipegang.sid=l.sid;
  }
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
      await fb.au.signOut(fb.auth); tulis('sudahMasuk',false); status=''; bukaGerbang(); return;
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
    status=e?.code==='permission-denied'?'Akun ini belum punya akses sinkron. Hubungi pemilik aplikasi.':'Gagal sinkron, dicoba lagi nanti.';
    console.warn('sinkron',e);
    if(e?.code==='permission-denied'&&!segar){segar=true;u.getIdToken?.(true).then(sinkron,()=>{})}
  }finally{sibuk=false;gambar()}
}
async function adaPerubahan(){
  if(!sah(pengguna())||typeof db==='undefined'||!db)return false;
  const m=baca('sinkron',{});
  return !m.dasar||s(gabung(m.dasar,await potret(),m.dasar))!==s(m.dasar)||baca('putaran',[]).some(e=>bank(e[1])&&e[0]>(m.log||0));
}

// ---- tampilan ----
const PESAN={'auth/invalid-credential':'Email atau password salah. Kalau biasanya pakai Google, tekan Lanjut dengan Google.','auth/email-already-in-use':'Email ini sudah terdaftar. Silakan masuk.','auth/weak-password':'Password minimal 6 karakter.','auth/invalid-email':'Tulis email yang benar.','auth/missing-email':'Tulis email dulu.','auth/missing-password':'Tulis password dulu.','auth/popup-blocked':'Jendela Google diblokir browser.','auth/popup-closed-by-user':'Login Google belum selesai.','auth/network-request-failed':'Tidak ada koneksi.','auth/too-many-requests':'Terlalu sering mencoba. Tunggu sebentar.','auth/provider-already-linked':'Password sudah pernah dibuat.'};
const salah=e=>PESAN[e?.code]||(console.warn('akun',e),'Ada kendala. Coba lagi sebentar.'); // kode teknis hanya untuk developer
const ket=(teks,kelas)=>elemen('p',kelas||'akun-ket',teks);
const kolom=(tipe,label,isi)=>Object.assign(elemen('input'),{type:tipe,placeholder:label,autocomplete:isi,ariaLabel:label});

// halaman depan: masuk, daftar, lupa password, verifikasi email
const gerbang=Object.assign(elemen('dialog'),{id:'gerbang'});
document.body.append(gerbang);
let wajib=false, halaman='masuk', gagalMuat=false;
gerbang.addEventListener('cancel',e=>e.preventDefault());
gerbang.addEventListener('close',()=>{if(wajib&&!gerbang.open)gerbang.showModal()});
function tutupGerbang(){wajib=false;if(gerbang.open)gerbang.close()}
function bukaGerbang(){
  wajib=true; if($('menu').open)$('menu').close();
  if(!gerbang.open)gerbang.showModal();
  tampil('masuk');
  muat().then(async()=>{
    const u=pengguna();
    if(sah(u))await sesudahMasuk(); else tampil(u?'verifikasi':halaman);
  },()=>{gagalMuat=true;tampil(halaman,'Layanan login tidak bisa dimuat. Cek internet.')});
}
async function sesudahMasuk(){tulis('sudahMasuk',true);tutupGerbang();await sinkron()}
function tampil(nama,info=''){
  halaman=nama;
  const email=kolom('email','Email','email'), sandi=kolom('password','Password',nama==='daftar'?'new-password':'current-password'), ulang=kolom('password','Ulangi password','new-password');
  email.value=gerbang.querySelector('input[type=email]')?.value||'';
  const catatan=ket(info,'gb-info'); catatan.setAttribute('role','status');
  const lapor=t=>catatan.textContent=t;
  const aksi=(teks,fn,kelas)=>{const b=btn(teks,teks,async()=>{
    lapor('');
    if(!fb)return lapor(navigator.onLine?'Masih memuat, coba lagi sebentar.':'Butuh internet untuk masuk.');
    b.disabled=true; try{await fn()}catch(e){lapor(salah(e))} b.disabled=false;
  },kelas||'gb-utama');b.type='button';return b};
  const pindah=(teks,ke)=>btn(teks,teks,()=>tampil(ke),'gb-tautan');
  const logo=Object.assign(elemen('img','gb-logo'),{src:'icon-192.png',alt:''});
  const isi=[logo,elemen('h2','','WAVERA')];
  if(nama==='masuk'){
    isi.push(ket('Masuk supaya playlist dan favoritmu ikut ke mana pun.'),
      email,sandi,
      aksi('Masuk',async()=>{await fb.au.signInWithEmailAndPassword(fb.auth,email.value.trim(),sandi.value);pengguna().emailVerified?await sesudahMasuk():tampil('verifikasi')}),
      pindah('Lupa password?','lupa'),ket('atau','gb-atau'),
      aksi('Lanjut dengan Google',async()=>{const {au,auth}=fb;await au.signInWithPopup(auth,new au.GoogleAuthProvider());await sesudahMasuk()},'gb-google'),
      pindah('Belum punya akun? Daftar','daftar'));
  }else if(nama==='daftar'){
    isi.push(ket('Buat akun baru dengan email.'),email,sandi,ulang,
      aksi('Daftar',async()=>{
        if(sandi.value!==ulang.value)return lapor('Kedua password tidak sama.');
        const c=await fb.au.createUserWithEmailAndPassword(fb.auth,email.value.trim(),sandi.value);
        await fb.au.sendEmailVerification(c.user); tampil('verifikasi');
      }),
      pindah('Sudah punya akun? Masuk','masuk'));
  }else if(nama==='lupa'){
    isi.push(ket('Tulis email akunmu, nanti dikirim link untuk membuat password baru.'),email,
      aksi('Kirim link reset',async()=>{await fb.au.sendPasswordResetEmail(fb.auth,email.value.trim());lapor('Kalau email itu terdaftar, link reset sudah dikirim. Cek juga folder spam.')}),
      pindah('Kembali ke Masuk','masuk'));
  }else{
    const u=pengguna();
    isi.push(ket('Kami kirim link verifikasi ke '+u.email+'. Klik linknya (cek juga folder spam), lalu kembali ke sini.'),
      aksi('Sudah verifikasi',async()=>{await u.reload();if(!pengguna().emailVerified)return lapor('Belum terverifikasi.');await u.getIdToken(true);await sesudahMasuk()}),
      aksi('Kirim ulang email',async()=>{await fb.au.sendEmailVerification(u);lapor('Terkirim.')},'gb-tautan'),
      btn('Pakai email lain','Pakai email lain',async()=>{await fb.au.signOut(fb.auth);tampil('masuk')},'gb-tautan'));
  }
  isi.push(catatan);
  if(!navigator.onLine||gagalMuat)isi.push(btn('Pakai offline dulu','Pakai offline dulu',tutupGerbang,'gb-tautan'));
  const kotak=elemen('div','gb-isi'); kotak.append(...isi);
  gerbang.replaceChildren(kotak);
}

// panel akun (sudah masuk)
function gambar(info){
  const m=$('menu'), u=pengguna(); if(!m.open||m.className!=='akun'||!u)return;
  const st=m.querySelector('.akun-status');
  if(st&&info===undefined){st.textContent=status;return} // jangan hapus isian yang sedang diketik
  const catatan=ket(info||'','akun-ket akun-info'); catatan.setAttribute('role','status');
  const aksi=(teks,fn,kelas)=>btn(teks,teks,async()=>{try{await fn()}catch(e){catatan.textContent=salah(e)}},kelas);
  const punya=p=>u.providerData.some(x=>x.providerId===p);
  const isi=[elemen('b','','Akun'),ket(u.email),ket(status,'akun-ket akun-status'),aksi('Sinkronkan sekarang',sinkron,'akun-utama'),
    ket('Cara masuk akun ini: '+[punya('google.com')&&'Google',punya('password')&&'email dan password'].filter(Boolean).join(', '))];
  if(!punya('password')){
    const sandi=kolom('password','Password baru untuk WAVERA','new-password');
    isi.push(ket('Mau bisa masuk tanpa Google juga? Buat password di sini. Datanya tetap satu akun.'),sandi,
      aksi('Buat password',async()=>{await fb.au.linkWithCredential(u,fb.au.EmailAuthProvider.credential(u.email,sandi.value));gambar('Password dibuat. Sekarang bisa masuk dengan email ini juga.')}));
  }else if(!punya('google.com'))isi.push(aksi('Hubungkan Google',async()=>{await fb.au.linkWithPopup(u,new fb.au.GoogleAuthProvider());gambar('Google terhubung.')}));
  isi.push(catatan,aksi('Keluar',async()=>{await fb.au.signOut(fb.auth);tulis('sudahMasuk',false);status='';audio.pause();bukaGerbang()}),aksi('Tutup',()=>m.close()));
  m.replaceChildren(...isi);
}
function bukaAkun(){
  if(!sah(pengguna()))return bukaGerbang();
  const m=$('menu'); m.className='akun'; m.showModal(); gambar('');
}
const b=Object.assign(btn('','Akun dan sinkron',bukaAkun),{id:'akun'});
b.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.500 2 8 6"/></svg>';
document.querySelector('header').append(b);
if(!baca('sudahMasuk',false))bukaGerbang();

const otomatis=()=>{if(baca('sudahMasuk',false)&&navigator.onLine)muat().then(sinkron).catch(()=>{})};
(function tunggu(){if(typeof db!=='undefined'&&db&&bankSongs.length)otomatis();else setTimeout(tunggu,500)})();
addEventListener('online',otomatis);
document.addEventListener('visibilitychange',async()=>{
  if(!document.hidden&&Date.now()-terakhir>30000)otomatis(); else if(await adaPerubahan())sinkron();
});
setInterval(async()=>{
  if(document.hidden||$('menu').open)return; // jangan menimpa playlist yang sedang diubah
  if(Date.now()-terakhir>60000||await adaPerubahan())sinkron();
},15000);
window.gabungData=gabung;
})();
