// Akun dan sinkron antar perangkat (Firebase). Tanpa login, file ini tidak menyentuh jaringan.
(()=>{
const CFG={apiKey:'AIzaSyBGgZPjrSjUH2vkdzke62QQS3Y6vO8AijI',authDomain:'astrum-27.firebaseapp.com',projectId:'astrum-27',appId:'1:583967711358:web:6784950ac64d067a30f82f'};
const SDK='https://www.gstatic.com/firebasejs/13.5.1/firebase-';
let fb, janji, segar=false, sibuk=false, status='', terakhir=0;
const pengguna=()=>fb?.auth.currentUser, sah=u=>!!u&&u.emailVerified;
function muat(){
  return janji??=Promise.all(['app','auth','firestore'].map(n=>import(SDK+n+'.js'))).then(async([a,au,fs])=>{
    const app=a.initializeApp(CFG), auth=au.getAuth(app);
    auth.languageCode='en'; // email verifikasi dan reset berbahasa Indonesia
    fb={au,fs,auth,db:fs.getFirestore(app)};
    au.onAuthStateChanged?.(auth,dengarkan);
    await auth.authStateReady();
    return fb;
  }).catch(e=>{janji=null;throw e});
}

// kabar langsung saat perangkat lain menyimpan perubahan
let lepas, adaKabar=false, tundaSampai=0;
function dengarkan(u){
  lepas?.(); lepas=null;
  if(!sah(u))return;
  lepas=fb.fs.onSnapshot(fb.fs.doc(fb.db,'users',u.uid,'data','utama'),d=>{
    if(d.metadata?.hasPendingWrites||!d.exists()||d.data().json===JSON.stringify(baca('sinkron',{}).dasar))return;
    adaKabar=true; cek();
  },e=>console.warn('pantau',e));
}
// jangan menimpa playlist yang sedang diubah
const sibukMengubah=()=>document.body.classList.contains('plEdit')||$('menu').open||!!document.querySelector('#profil .pf-form')&&$('profil').open;
async function cek(){
  if(document.hidden||sibuk||sibukMengubah()||Date.now()<tundaSampai)return;
  if(adaKabar||await adaPerubahan()){adaKabar=false;sinkron()}
}

// ---- penggabungan tiga arah: dasar = keadaan saat terakhir sinkron ----
const kosong=()=>({favorit:[],hitung:{},riwayat:[],lists:{},tonton:{},nanti:[],profil:{}});
const RIWAYAT_VIDEO='wavera-cutube-history-v1', TONTON_NANTI='wavera-cutube-watch-later-v1';
const waktu=r=>r?.updatedAt||r?.watchedAt||0;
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
  const nantiDulu=new Set(dasar.nanti||[]), nantiKini=new Set(lokal.nanti||[]);
  const nanti=unik([...(awan.nanti||[]),...(lokal.nanti||[]).filter(x=>!nantiDulu.has(x))]).filter(x=>!nantiDulu.has(x)||nantiKini.has(x));
  const tonton={...awan.tonton}; // riwayat video: yang paling baru ditonton menang
  for(const [k,r] of Object.entries(lokal.tonton||{}))if(!tonton[k]||waktu(r)>waktu(tonton[k]))tonton[k]=r;
  const terbaru=Object.fromEntries(Object.entries(tonton).sort((x,y)=>waktu(y[1])-waktu(x[1])).slice(0,30));
  return {favorit:fav,hitung:jumlah,riwayat:riw,lists:ls,tonton:terbaru,nanti,
    profil:s(lokal.profil||{})!==s(dasar.profil||{})?lokal.profil:awan.profil||{}};
}

// ---- data di perangkat ini (lagu dari file HP tidak ikut, filenya hanya ada di sini) ----
// isi playlist bersama diurus bareng.js; di sini cukup tandanya
const isiList=l=>l.bagi?{name:'',ket:'',foto:'',fav:!!l.fav,pin:!!l.pin,ids:[],bagi:l.bagi}:{name:l.name,ket:l.ket||'',foto:l.foto||'',fav:!!l.fav,pin:!!l.pin,ids:l.ids.filter(bank)};
const daftarLokal=()=>req(store('lists').getAll());
const taruh=l=>req(store('lists','readwrite').put(l));
async function potret(){
  const ls=(await daftarLokal()).filter(l=>!l.sementara);
  for(const l of ls){
    const dipegang=lists.find(x=>x.id===l.id); // tampilan menyimpan ulang objek ini, jadi id-nya harus ikut
    if(!l.sid){l.sid=dipegang?.sid||crypto.randomUUID();await taruh(l)}
    if(dipegang)dipegang.sid=l.sid;
  }
  return {favorit:[...favorit].filter(bank),
    hitung:Object.fromEntries(Object.entries(hitung).filter(([k])=>k.startsWith('bank:'))),
    riwayat:riwayat.filter(bank), lists:Object.fromEntries(ls.map(l=>[l.sid,isiList(l)])),
    tonton:Object.fromEntries(baca(RIWAYAT_VIDEO,[]).filter(r=>r?.id!=null).map(r=>[r.id,r])), nanti:baca(TONTON_NANTI,[]).map(String), profil:baca('profil',{})};
}
async function terapkan(d){
  const sebelum=s(await potret());
  if(sebelum===s(d))return;
  const lainFav=[...favorit].filter(i=>!bank(i)), lainRiw=riwayat.filter(i=>!bank(i));
  favorit.clear(); [...d.favorit,...lainFav].forEach(i=>favorit.add(i)); tulis('favorit',[...favorit]);
  Object.assign(hitung,d.hitung); tulis('hitung',hitung);
  riwayat.splice(0,riwayat.length,...d.riwayat,...lainRiw); tulis('riwayat',riwayat);
  tulis(RIWAYAT_VIDEO,Object.values(d.tonton).sort((x,y)=>waktu(y)-waktu(x))); tulis(TONTON_NANTI,d.nanti); tulis('profil',d.profil);
  const ada=new Map((await daftarLokal()).filter(l=>!l.sementara).map(l=>[l.sid,l]));
  for(const [sid,l] of ada){
    if(d.lists[sid]||l.ids.some(i=>!bank(i)))continue; // playlist berisi lagu dari HP tidak dihapus dari jauh
    if(view===l.id)view='playlist';
    await req(store('lists','readwrite').delete(l.id));
  }
  for(const [sid,x] of Object.entries(d.lists)){
    const lama=ada.get(sid);
    if(lama&&s(isiList(lama))===s(x))continue;
    if(x.bagi){await taruh({name:'Playlist',ids:[],...lama,sid,bagi:x.bagi,fav:x.fav,pin:x.pin});continue}
    await taruh({...lama,...x,sid,foto:x.foto||undefined,ids:[...x.ids,...(lama?.ids.filter(i=>!bank(i))||[])]});
  }
  await load();
}
// sinkron pertama: playlist bernama sama di dua perangkat dianggap satu
async function samakanNama(awan,dasar){
  await potret();
  const ls=(await daftarLokal()).filter(l=>!l.bagi&&!l.sementara), punya=new Set(ls.map(l=>l.sid));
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
  sibuk=true;
  try{
    const meta=baca('sinkron',{});
    if(meta.uid&&meta.uid!==u.uid&&!confirm('This device used another account before. Merge its data into '+u.email+'?')){
      await fb.au.signOut(fb.auth); tulis('sudahMasuk',false); status=''; bukaGerbang(); return;
    }
    const sama=meta.uid===u.uid, dasar={...kosong(),...(sama?meta.dasar:null)};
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
    status=''; // berhasil: tidak perlu tulisan
  }catch(e){
    status='Not synced';
    console.warn('sinkron',e); tundaSampai=Date.now()+30000; // gagal: jangan dicoba terus-menerus
    if(e?.code==='permission-denied'&&!segar){segar=true;u.getIdToken?.(true).then(sinkron,()=>{})}
  }finally{sibuk=false;gambar()}
}
async function adaPerubahan(){
  if(!sah(pengguna())||typeof db==='undefined'||!db)return false;
  const m=baca('sinkron',{});
  if(!m.dasar)return true;
  const dasar={...kosong(),...m.dasar};
  return s(gabung(dasar,await potret(),dasar))!==s(dasar);
}

// ---- tampilan ----
const PESAN={'auth/invalid-credential':'Wrong email or password. If you usually use Google, tap Continue with Google.','auth/email-already-in-use':'This email is already registered. Please sign in.','auth/weak-password':'Password minimal 6 karakter.','auth/invalid-email':'Enter a valid email.','auth/missing-email':'Enter your email first.','auth/missing-password':'Enter your password first.','auth/popup-blocked':'Jendela Google diblokir browser.','auth/popup-closed-by-user':'Google sign-in wasn\'t completed.','auth/network-request-failed':'No connection.','auth/too-many-requests':'Terlalu sering mencoba. Tunggu sebentar.','auth/provider-already-linked':'A password already exists.'};
const salah=e=>PESAN[e?.code]||(console.warn('akun',e),'Something went wrong. Try again.'); // kode teknis hanya untuk developer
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
  wajib=true; if($('menu').open)$('menu').close(); if($('profil')?.open)$('profil').close();
  if(!gerbang.open)gerbang.showModal();
  tampil('masuk');
  muat().then(async()=>{
    const u=pengguna();
    if(sah(u))await sesudahMasuk(); else tampil(u?'verifikasi':halaman);
  },()=>{gagalMuat=true;tampil(halaman,'Couldn\'t load sign-in. Check your internet.')});
}
async function sesudahMasuk(){tulis('sudahMasuk',true);tutupGerbang();await sinkron()}
function tampil(nama,info=''){
  halaman=nama;
  const email=kolom('email','Email','email'), sandi=kolom('password','Password',nama==='daftar'?'new-password':'current-password'), ulang=kolom('password','Repeat password','new-password');
  email.value=gerbang.querySelector('input[type=email]')?.value||'';
  const catatan=ket(info,'gb-info'); catatan.setAttribute('role','status');
  const lapor=t=>catatan.textContent=t;
  const aksi=(teks,fn,kelas)=>{const b=btn(teks,teks,async()=>{
    lapor('');
    if(!fb)return lapor(navigator.onLine?'Still loading, try again in a moment.':'You need internet to sign in.');
    b.disabled=true; try{await fn()}catch(e){lapor(salah(e))} b.disabled=false;
  },kelas||'gb-utama');b.type='button';return b};
  const pindah=(teks,ke)=>btn(teks,teks,()=>tampil(ke),'gb-tautan');
  const logo=Object.assign(elemen('img','gb-logo'),{src:'icon-192.png',alt:''});
  const isi=[logo,elemen('h2','','WAVERA')];
  if(nama==='masuk'){
    isi.push(ket('Sign in to take your playlists and favorites anywhere.'),
      email,sandi,
      aksi('Sign in',async()=>{await fb.au.signInWithEmailAndPassword(fb.auth,email.value.trim(),sandi.value);pengguna().emailVerified?await sesudahMasuk():tampil('verifikasi')}),
      pindah('Forgot password?','lupa'),ket('atau','gb-atau'),
      aksi('Continue with Google',async()=>{const {au,auth}=fb;await au.signInWithPopup(auth,new au.GoogleAuthProvider());await sesudahMasuk()},'gb-google'),
      pindah('No account? Sign up','daftar'));
  }else if(nama==='daftar'){
    isi.push(ket('Create an account with email.'),email,sandi,ulang,
      aksi('Sign up',async()=>{
        if(sandi.value!==ulang.value)return lapor('Passwords don\'t match.');
        const c=await fb.au.createUserWithEmailAndPassword(fb.auth,email.value.trim(),sandi.value);
        await fb.au.sendEmailVerification(c.user); tampil('verifikasi');
      }),
      pindah('Have an account? Sign in','masuk'));
  }else if(nama==='lupa'){
    isi.push(ket('Enter your email and we\'ll send a link to set a new password.'),email,
      aksi('Send reset link',async()=>{await fb.au.sendPasswordResetEmail(fb.auth,email.value.trim());lapor('If that email is registered, a reset link was sent. Check spam too.')}),
      pindah('Back to sign in','masuk'));
  }else{
    const u=pengguna();
    isi.push(ket('We sent a verification link to '+u.email+'. Tap the link (check spam too), then come back here.'),
      aksi('I\'ve verified',async()=>{await u.reload();if(!pengguna().emailVerified)return lapor('Not verified yet.');await u.getIdToken(true);await sesudahMasuk()}),
      aksi('Resend email',async()=>{await fb.au.sendEmailVerification(u);lapor('Terkirim.')},'gb-tautan'),
      btn('Use another email','Use another email',async()=>{await fb.au.signOut(fb.auth);tampil('masuk')},'gb-tautan'));
  }
  isi.push(catatan);
  if(!navigator.onLine||gagalMuat)isi.push(btn('Use offline for now','Use offline for now',tutupGerbang,'gb-tautan'));
  const kotak=elemen('div','gb-isi'); kotak.append(...isi);
  gerbang.replaceChildren(kotak);
}

// halaman profil (sudah masuk)
window.akun={fb:()=>fb};
const lembar=Object.assign(elemen('dialog'),{id:'profil'});
document.body.append(lembar);
const namaBawaan=u=>u.displayName||u.email.split('@')[0];
function fotoBulat(u,p){
  const f=elemen('div','pf-foto',(p.nama||namaBawaan(u))[0].toUpperCase()), src=p.foto||u.photoURL;
  if(src){const i=Object.assign(new Image(),{src,alt:'',referrerPolicy:'no-referrer'});i.onerror=()=>i.remove();f.append(i)}
  return f;
}
const lagunya=p=>cariLagu(p.lagu||[]).slice(0,3); // pilihan sendiri, boleh kosong
function gambar(){
  const u=pengguna(); if(!u||!lembar.open)return;
  const st=lembar.querySelector('.pf-status'); if(st)st.textContent=status;
}
// warna halaman diambil dari foto profil, atau sampul lagu favorit bila foto tidak bisa dibaca
function warnaProfil(sumber){
  const coba=i=>{
    if(i>=sumber.length)return;
    const g=new Image(); g.crossOrigin='anonymous';
    g.onload=()=>{try{palet(g).forEach((w,n)=>lembar.style.setProperty('--p'+(n+1),w))}catch{coba(i+1)}};
    g.onerror=()=>coba(i+1); g.src=sumber[i];
  };
  ['--p1','--p2','--p3'].forEach(k=>lembar.style.removeProperty(k)); coba(0);
}
function lihat(){
  const u=pengguna(), p=baca('profil',{}), lagu=lagunya(p), punyaku=lists.filter(l=>!l.sementara);
  warnaProfil([p.foto||u.photoURL,...lagu.map(x=>x.cover),...punyaku.flatMap(l=>cariLagu(l.ids).map(x=>x.cover))].filter(Boolean));
  const kepala=elemen('div','pf-kepala'), angka=elemen('div','pf-angka');
  angka.append(...[[punyaku.length,'Playlist'],[favorit.size,'Liked']].map(([n,nama])=>{const s=elemen('span');s.append(elemen('b','',String(n)),elemen('small','',nama));return s}));
  kepala.append(fotoBulat(u,p),elemen('h2','',p.nama||namaBawaan(u)));
  if(p.ket)kepala.append(elemen('p','',p.ket));
  kepala.append(angka,btn('Edit profile','Edit profile',ubah,'pf-edit'));
  const isi=[btn('✕','Close',()=>lembar.close(),'pf-tutup'),kepala];
  if(lagu.length){
    isi.push(elemen('h3','','Favorite songs'));
    const rak=elemen('div','pf-lagu n'+lagu.length);
    rak.append(...lagu.map(x=>{const k=btn('',x.title,()=>{lembar.close();putar(lagu.map(y=>y.id),x.id,'Favorites')}),t=elemen('span','pf-teks');t.append(elemen('b','',x.title),elemen('small','',x.artist||''));k.append(sampul(x),t);return k}));
    isi.push(rak);
  }
  isi.push(elemen('h3','','Playlist'));
  if(punyaku.length){
    const rak=elemen('div','pf-rak');
    rak.append(...punyaku.map(l=>{const k=btn('',l.name,()=>{lembar.close();buka(l.id)},'pf-pl');k.append(kolase(cariLagu(l.ids),l.foto),elemen('b','',l.name),elemen('small','',plural(l.ids.length,'song')));return k}));
    isi.push(rak);
  }else isi.push(elemen('p','pf-kosong','No playlists yet.'));
  const teman=p.teman||[];
  if(teman.length){
    const daftarTeman=elemen('div','pf-menu pf-teman');
    daftarTeman.append(...teman.map(t=>btn(t.n,'Profile of '+t.n,()=>lihatTeman(t.u),'pf-tautan')));
    isi.push(elemen('h3','','Friends'),daftarTeman);
  }
  const menu=elemen('div','pf-menu');
  menu.append(btn('Share profile','Share profile',bagikanProfil,'pf-tautan'),btn('Open link','Open link',bukaLink,'pf-tautan'));
  if(baca('profilTerbit',false))terbitkan().catch(e=>console.warn('profil',e)); // yang sudah dibagikan ikut diperbarui
  if(!u.providerData.some(x=>x.providerId==='password'))menu.append(btn('Create password','Create password',buatSandi,'pf-tautan'));
  menu.append(btn('Sign out','Sign out',async()=>{await fb.au.signOut(fb.auth);tulis('sudahMasuk',false);status='';audio.pause();lembar.close();bukaGerbang()},'pf-tautan pf-keluar'));
  isi.push(menu,elemen('p','pf-status',status),elemen('p','pf-kosong',u.email));
  const kotak=elemen('div','pf-isi'); kotak.append(...isi); lembar.replaceChildren(kotak);
}
function formulir(judul,isian,simpan){
  const info=elemen('p','pf-status'), kotak=elemen('div','pf-isi pf-form');
  kotak.append(elemen('h2','',judul),...isian,info,
    btn('Save','Save',async()=>{try{await simpan();lihat()}catch(e){info.textContent=salah(e)}},'pf-utama'),
    btn('Cancel','Cancel',lihat,'pf-tautan'));
  lembar.replaceChildren(kotak); lembar.scrollTop=0;
}
function ubah(){
  const u=pengguna(), p=baca('profil',{});
  let foto=p.foto;
  const file=Object.assign(elemen('input'),{type:'file',accept:'image/*',hidden:true});
  const pratinjau=btn('','Change photo',()=>file.click(),'pf-ganti'); pratinjau.append(fotoBulat(u,p),elemen('small','','Change photo'));
  file.onchange=async()=>{try{foto=await kecilkan(file.files[0]);pratinjau.replaceChildren(fotoBulat(u,{...p,foto}),elemen('small','','Change photo'))}catch{pesan('Couldn\'t read that photo')}};
  const nama=Object.assign(kolom('text','Name','nickname'),{value:p.nama||namaBawaan(u),maxLength:30});
  const ketIsi=Object.assign(elemen('textarea'),{placeholder:'Short bio',value:p.ket||'',maxLength:120,rows:2});
  const pilihan=new Set(lagunya(p).map(x=>x.id));
  const terpilih=elemen('div','pf-terpilih'), daftar=elemen('div','pf-pilih');
  const cari=Object.assign(kolom('search','Search title or artist','off'),{className:'pf-cari'});
  function susunPilih(){
    terpilih.replaceChildren(...cariLagu([...pilihan]).map(x=>{const k=btn('','Remove '+x.title,()=>{pilihan.delete(x.id);susunPilih()});k.append(sampul(x),elemen('b','',x.title),elemen('i','','✕'));return k}));
    const q=cari.value.trim().toLowerCase();
    // tanpa kata cari: saran dari lagu yang disukai dan baru diputar
    const hasil=q?allSongs().filter(x=>(x.title+' '+(x.artist||'')).toLowerCase().includes(q)):cariLagu([...new Set([...favorit,...riwayat])]);
    daftar.replaceChildren(...hasil.slice(0,20).map(x=>{
      const k=btn('',x.title,()=>{if(pilihan.has(x.id))pilihan.delete(x.id);else if(pilihan.size<3)pilihan.add(x.id);else return pesan('Up to 3 songs');susunPilih()},pilihan.has(x.id)?'on':''), t=elemen('span','pf-teks');
      t.append(elemen('b','',x.title),elemen('small','',x.artist||'')); k.append(sampul(x,true),t); return k;
    }));
    if(q&&!hasil.length)daftar.append(elemen('p','pf-kosong','No songs found.'));
  }
  cari.oninput=susunPilih; susunPilih();
  formulir('Edit profile',[pratinjau,file,nama,ketIsi,elemen('h3','','Favorite songs (optional, up to 3)'),terpilih,cari,daftar],async()=>{
    tulis('profil',{...p,nama:nama.value.trim(),ket:ketIsi.value.trim(),foto:foto||'',lagu:[...pilihan]});
  });
}
// profil teman: hanya yang sengaja dibagikan; playlistnya hanya yang sudah pernah dibagikan pemiliknya
const POLA_PROFIL=/#u=([A-Za-z0-9]{10,60})/;
const dokProfil=uid=>fb.fs.doc(fb.db,'profil',uid);
async function terbitkan(){
  const u=pengguna(), p=baca('profil',{});
  await fb.fs.setDoc(dokProfil(u.uid),{n:p.nama||namaBawaan(u),f:p.foto||u.photoURL||'',ket:p.ket||'',lagu:lagunya(p).map(x=>x.id),
    pl:lists.filter(l=>l.bagi&&l.peran==='pemilik'&&!l.kolab).map(l=>({b:l.bagi,n:l.name,j:l.ids.length}))});
}
async function bagikanProfil(){
  try{
    await terbitkan(); tulis('profilTerbit',true);
    const url=location.origin+location.pathname+'#u='+pengguna().uid;
    const isian=Object.assign(kolom('text','Profile link','off'),{value:url,readOnly:true});
    const salin=btn('Copy link','Copy link',async()=>{try{if(navigator.share)await navigator.share({url});else{await navigator.clipboard.writeText(url);pesan('Link copied')}}catch{isian.select()}},'pf-edit');
    const kotak=elemen('div','pf-isi pf-form');
    kotak.append(elemen('h2','','Share profile'),elemen('p','pf-kosong','Friends can see your photo, bio, favorite songs, and playlists you have shared.'),isian,salin,btn('Back','Back',lihat,'pf-tautan'));
    lembar.replaceChildren(kotak);
  }catch(e){console.warn('profil',e);pesan('Something went wrong. Try again.')}
}
async function lihatTeman(uid){
  try{
    const d=await fb.fs.getDoc(dokProfil(uid));
    if(!d.exists())return pesan('Profile not found');
    const x=d.data(), lagu=cariLagu(x.lagu||[]).slice(0,3), p=baca('profil',{}), teman=p.teman||[];
    warnaProfil([x.f,...lagu.map(y=>y.cover)].filter(Boolean));
    const kepala=elemen('div','pf-kepala');
    kepala.append(fotoBulat({email:x.n+'@',displayName:x.n},{foto:x.f}),elemen('h2','',x.n));
    if(x.ket)kepala.append(elemen('p','',x.ket));
    if(uid!==pengguna().uid){
      const ada=teman.some(t=>t.u===uid);
      kepala.append(btn(ada?'Remove friend':'Add friend','Friends',()=>{tulis('profil',{...p,teman:ada?teman.filter(t=>t.u!==uid):[...teman,{u:uid,n:x.n}]});lihatTeman(uid)},'pf-edit'));
    }
    const isi=[btn('✕','Back',lihat,'pf-tutup'),kepala];
    if(lagu.length){
      const rak=elemen('div','pf-lagu n'+lagu.length);
      rak.append(...lagu.map(y=>{const k=btn('',y.title,()=>{lembar.close();putar(lagu.map(z=>z.id),y.id,'Favorites of '+x.n)}),t=elemen('span','pf-teks');t.append(elemen('b','',y.title),elemen('small','',y.artist||''));k.append(sampul(y),t);return k}));
      isi.push(elemen('h3','','Favorite songs'),rak);
    }
    if(x.pl?.length){
      const daftarPl=elemen('div','pf-menu');
      daftarPl.append(...x.pl.map(l=>btn(l.n+' · '+plural(l.j,'song'),l.n,()=>{if(window.bareng?.buka('#p='+l.b))lembar.close()},'pf-tautan')));
      isi.push(elemen('h3','','Playlist'),daftarPl);
    }
    const kotak=elemen('div','pf-isi'); kotak.append(...isi); lembar.replaceChildren(kotak); lembar.scrollTop=0;
  }catch(e){console.warn('profil',e);pesan('Something went wrong. Try again.')}
}
function bukaTeman(uid){if(!lembar.open)lembar.showModal();lihatTeman(uid)}
function bukaLink(){
  const tautan=kolom('text','Paste a playlist or profile link','off');
  formulir('Open link',[tautan],async()=>{
    const m=POLA_PROFIL.exec(tautan.value); if(m)return void setTimeout(()=>lihatTeman(m[1]),0);
    if(!window.bareng?.buka(tautan.value))return pesan('Invalid link');setTimeout(()=>lembar.close(),0)});
}
// link profil yang dibuka langsung: disimpan dulu, ditampilkan setelah masuk
function tangkapProfil(){const m=POLA_PROFIL.exec(location.hash);if(m){tulis('tautanProfil',m[1]);history.replaceState(null,'',location.pathname+location.search)}}
tangkapProfil(); addEventListener('hashchange',()=>{tangkapProfil();otomatis()});
function buatSandi(){
  const sandi=kolom('password','New password','new-password');
  formulir('Create password',[sandi],async()=>{const u=pengguna();await fb.au.linkWithCredential(u,fb.au.EmailAuthProvider.credential(u.email,sandi.value))});
}
function bukaAkun(){
  if(!sah(pengguna()))return bukaGerbang();
  lihat(); lembar.showModal(); lembar.scrollTop=0;
}
const b=Object.assign(btn('','Account',bukaAkun),{id:'akun'});
b.innerHTML='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.500 2 8 6"/></svg>';
document.querySelector('header').append(b);
if(!baca('sudahMasuk',false))bukaGerbang();

function otomatis(){
  if(baca('sudahMasuk',false)&&navigator.onLine)muat().then(sinkron).then(()=>{
    const uid=baca('tautanProfil',null);
    if(uid&&sah(pengguna())){tulis('tautanProfil',null);bukaTeman(uid)}
  }).catch(()=>{});
}
(function tunggu(){if(typeof db!=='undefined'&&db&&bankSongs.length)otomatis();else setTimeout(tunggu,500)})();
addEventListener('online',otomatis);
document.addEventListener('visibilitychange',async()=>{
  if(!document.hidden&&Date.now()-terakhir>30000)otomatis(); else if(await adaPerubahan())sinkron();
});
setInterval(cek,2000);
// keyboard HP menutupi halaman depan: tinggi mengikuti layar yang terlihat, isian digulir ke tengah
const vv=window.visualViewport;
vv?.addEventListener('resize',()=>{
  const naik=window.innerHeight-vv.height>120;
  gerbang.classList.toggle('mengetik',naik); gerbang.style.height=naik?vv.height+'px':'';
  if(naik&&gerbang.open)document.activeElement?.scrollIntoView({block:'center'});
});
gerbang.addEventListener('focusin',e=>{if(e.target.tagName==='INPUT')setTimeout(()=>e.target.scrollIntoView({block:'center',behavior:'smooth'}),350)});
window.gabungData=gabung;
})();
