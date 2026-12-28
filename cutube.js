/* CuTube — katalog dan layar tonton video. Daftarnya sendiri (video.json), terpisah dari Musik.
   Hanya video, seperti YouTube: tanpa lirik dan tanpa MP3 Musik. */
(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const root=()=> $('cutubeRoot');
  let daftarVideo=[];
  const pakaiDaftar=data=>{
    daftarVideo=(Array.isArray(data)?data:[]).filter(v=>v&&v.gdrive_id).map(v=>({...v,id:v.gdrive_id}));
  };
  const allVideos=()=>daftarVideo.slice().reverse(); // yang terbaru ditambahkan tampil dulu
  async function muatVideo(){
    try{
      const r=await fetch('video.json',{cache:'no-cache'});
      if(!r.ok)return;
      pakaiDaftar(await r.json());
      if(typeof view!=='undefined'&&view==='cutube'&&!selected)renderCuTube();
    }catch{}
  }
  const HISTORY_KEY='wavera-cutube-history-v1';
  let selected=null, search='', activeMedia=null, autoplayOnOpen=false;
  function stopCuTubeMedia(){
    const media=activeMedia;
    activeMedia=null;
    if(!media)return;
    try{media.pause();media.removeAttribute('src');media.load()}catch{}
  }
  let chip='Semua', mode='home';
  const CARI_KEY='wavera-cutube-cari-v1';
  let kembaliCari=null;
  const layarHP=()=>matchMedia('(max-width:899px)').matches;
  const bacaCari=()=>{try{const x=JSON.parse(localStorage.getItem(CARI_KEY)||'[]');return Array.isArray(x)?x.filter(v=>typeof v==='string'):[]}catch{return []}};
  const ingatCari=q=>{try{localStorage.setItem(CARI_KEY,JSON.stringify([q,...bacaCari().filter(v=>v!==q)].slice(0,10)))}catch{}};
  const isCover=s=>/\bcover\b/i.test(s.title||''), isAcoustic=s=>/akustik|acoustic/i.test(s.title||'');
  const CHIPS={
    Semua:()=>true,
    Musik:s=>!isCover(s)&&!isAcoustic(s),
    Cover:isCover, Akustik:isAcoustic
  };

  const text=(tag,cls,value)=>{
    const e=document.createElement(tag);
    if(cls)e.className=cls;
    if(value!==undefined)e.textContent=value;
    return e;
  };
  const button=(label,cls,action)=>{
    const b=text('button',cls,label);
    b.type='button'; b.addEventListener('click',action);
    return b;
  };
  const safeDuration=seconds=>{
    const n=Number(seconds);
    if(!Number.isFinite(n)||n<=0)return 'Durasi —';
    return Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0');
  };

  const toast=message=>{
    const p=$('pesan'); if(!p)return;
    p.textContent=message;p.hidden=false;
    clearTimeout(toast.timer);
    toast.timer=setTimeout(()=>p.hidden=true,2600);
  };
  const driveThumbnail=id=>'https://drive.google.com/thumbnail?id='+encodeURIComponent(id)+'&sz=w640';
  const thumbnailSources=video=>{
    const sources=[];
    if(video?.youtube_id)sources.push('https://i.ytimg.com/vi/'+encodeURIComponent(video.youtube_id)+'/hqdefault.jpg');
    if(video?.gdrive_id)sources.push(driveThumbnail(video.gdrive_id));
    return [...new Set(sources)];
  };
  const setThumbnail=(image,video,onFailure)=>{
    const sources=thumbnailSources(video);let index=0;
    const next=()=>{
      if(index<sources.length){image.src=sources[index++];return}
      image.remove();if(typeof onFailure==='function')onFailure();
    };
    image.addEventListener('error',next);
    next();
  };
  const STREAM_WORKER='https://wavera-cutube-stream.mycutubes.workers.dev';

  function renderCuTube(){
    stopCuTubeMedia();
    const host=root();
    if(!host)return;
    host.hidden=false;host.replaceChildren();
    kembaliCari=null;document.body.classList.remove('cu-cari','cu-layar');
    const videos=allVideos();
    if(selected)renderWatch(host,videos);
    else renderCatalog(host,videos);
  }

  function readVideoHistory(videos){
    try{
      const raw=JSON.parse(localStorage.getItem(HISTORY_KEY)||'[]');
      if(!Array.isArray(raw))return [];
      const byId=new Map(videos.map(song=>[String(song.id),song]));
      const seen=new Set();
      return raw.map(item=>typeof item==='string'?item:item?.id)
        .filter(id=>id!=null&&!seen.has(String(id))&&(seen.add(String(id)),true))
        .map(id=>byId.get(String(id))).filter(Boolean).slice(0,8);
    }catch{return []}
  }
  function rememberVideo(song){
    if(!song?.id)return;
    try{
      const raw=JSON.parse(localStorage.getItem(HISTORY_KEY)||'[]');
      const old=Array.isArray(raw)?raw:[];
      const next=[{id:String(song.id),watchedAt:Date.now()},
        ...old.filter(item=>String(typeof item==='string'?item:item?.id)!==String(song.id))].slice(0,20);
      localStorage.setItem(HISTORY_KEY,JSON.stringify(next));
    }catch{}
  }
  function renderCatalog(host,videos){
    const page=text('section','cu-page cu-catalog');
    const topbar=text('header','cu-topbar');
    const brand=text('div','cu-brand');
    const mark=text('span','cu-brandmark');mark.setAttribute('aria-hidden','true');
    for(let i=0;i<5;i++)mark.append(text('i'));
    const name=text('h1','cu-brandname');
    name.append(text('span','cu-brand-wavera','WAVERA / '),text('span','cu-brand-cutube','CuTube'));
    brand.append(mark,name);
    const searchBox=text('label','cu-search');
    searchBox.append(text('span','cu-search-icon','⌕'));
    const input=text('input');input.type='search';input.placeholder='Cari video…';
    input.value=search;input.setAttribute('aria-label','Telusuri video');
    input.enterKeyHint='search';input.autocomplete='off';
    searchBox.append(input);
    const back=button('','cu-cari-back',()=>{
      if(page.classList.contains('cu-mencari')){input.value=search;tutupCari()}
      else{search=input.value='';page.classList.remove('cu-hasil');draw(true)}
    });
    back.setAttribute('aria-label','Kembali');
    topbar.append(brand,back,searchBox);
    const saran=text('div','cu-saran');
    page.append(topbar,saran);

    const layout=text('div','cu-layout');
    const side=text('div','cu-side');side.setAttribute('role','group');side.setAttribute('aria-label','Menu CuTube');
    const main=text('div','cu-main');
    layout.append(side,main);page.append(layout);

    const pageHeading=text('header','cu-page-heading');
    const headingCopy=text('div','cu-page-heading-copy');
    headingCopy.append(text('h2','','Perpustakaan video'),
      text('p','','Video yang tersimpan di CuTube.'));
    const headingCount=text('span','cu-page-count',videos.length+' video');
    pageHeading.append(headingCopy,headingCount);
    main.append(pageHeading);

    const chips=text('div','cu-chips');
    Object.keys(CHIPS).forEach(label=>{
      const b=button(label,'cu-chip',()=>{chip=label;draw(true)});
      if(label!=='Semua'&&!videos.some(CHIPS[label]))b.disabled=true;
      chips.append(b);
    });
    main.append(chips);
    if(videos.length&&!navigator.onLine){
      const offline=text('div','cu-offline');
      offline.append(text('strong','','Kamu sedang offline'),
        text('p','','Video CuTube membutuhkan koneksi internet. Lagu yang sudah tersimpan tetap bisa diputar di Musik.'));
      main.append(offline);
    }

    const featuredSong=videos[0];
    const featured=text('section','cu-featured cu-feature-layout');
    const featureMedia=button('','cu-featured-media',()=>featuredSong&&openVideo(featuredSong,featureMedia));
    featureMedia.setAttribute('aria-label',featuredSong?'Tonton '+(featuredSong.title||'video pilihan'):'Belum ada video');
    featureMedia.disabled=!featuredSong;
    if(featuredSong){
      const featureImage=text('img');
      featureImage.loading='eager';featureImage.alt='Thumbnail '+(featuredSong.title||'video pilihan');
      setThumbnail(featureImage,featuredSong,()=>featureMedia.classList.add('cu-feature-no-thumb'));
      featureMedia.append(featureImage,text('span','cu-duration',safeDuration(featuredSong.video_duration)));
    }
    featureMedia.append(text('span','cu-feature-play','▶'));
    const featureInfo=text('div','cu-feature-info');
    featureInfo.append(text('span','cu-feature-kicker','VIDEO PILIHAN'));
    if(featuredSong){
      featureInfo.append(text('h2','cu-feature-title',featuredSong.title||'Tanpa judul'),
        text('p','cu-feature-artist',featuredSong.artist||'Artis tidak diketahui'));
      const featureMeta=text('div','cu-feature-meta');
      featureMeta.append(text('span','',safeDuration(featuredSong.video_duration)),
        text('i','cu-feature-dot'),text('span','','Dari koleksi kamu'));
      featureInfo.append(featureMeta);
      featureInfo.append(button('Tonton video','cu-feature-cta',()=>openVideo(featuredSong,featureMedia)));
    }
    featured.append(featureMedia,featureInfo);
    if(featuredSong)featured.prepend(cahaya(featuredSong));
    main.append(featured);

    const recentSongs=readVideoHistory(videos);
    let historySection=null;
    if(videos.length){
      historySection=text('section','cu-history');
      historySection.append(text('h2','','Lanjutkan Menonton'));
      const historyTrack=text('div','cu-history-track');
      recentSongs.forEach(song=>historyTrack.append(videoCard(song,true)));
      historySection.append(historyTrack);main.append(historySection);
    }

    const collection=text('section','cu-collection');
    const head=text('div','cu-section-head');
    const sectionTitle=text('h2','cu-section-title'),count=text('span','cu-count');
    head.append(sectionTitle,count);
    const grid=text('div','cu-grid');
    collection.append(head,grid);main.append(collection);

    const sideButton=(key,icon,label,action)=>{
      const b=button('','cu-side-item',action);b.dataset.key=key;
      const i=text('span','cu-side-icon',icon);i.setAttribute('aria-hidden','true');
      b.append(i,text('span','',label));side.append(b);
    };
    sideButton('home','⌂','Beranda',()=>{mode='home';chip='Semua';search=input.value='';draw(true);scrollToEl(null)});
    sideButton('history','◷','Riwayat',()=>{mode='history';chip='Semua';draw(true);scrollToEl(null)});
    sideButton('collection','▤','Koleksi video',()=>{mode='collection';chip='Semua';draw(true);scrollToEl(null)});
    side.append(text('hr'));
    sideButton('back','♫︎','Kembali ke WAVERA',()=>{if(typeof buka==='function')buka(window.cuTubePreviousView??'beranda')});

    function draw(animate){
      const q=search.trim().toLocaleLowerCase('id');
      const base=mode==='history'?recentSongs:videos;
      const found=base.filter(CHIPS[chip]).filter(song=>(String(song.title||'')+' '+String(song.artist||'')).toLocaleLowerCase('id').includes(q));
      const home=mode==='home'&&chip==='Semua'&&!q;
      pageHeading.hidden=!videos.length||!!q;
      chips.hidden=!videos.length;
      featured.hidden=!home||!videos.length;
      head.hidden=!videos.length||!!q;
      if(historySection)historySection.hidden=!home||!recentSongs.length;
      chips.querySelectorAll('.cu-chip').forEach(b=>{const on=b.textContent===chip;b.classList.toggle('is-active',on);b.setAttribute('aria-pressed',on)});
      side.querySelectorAll('.cu-side-item').forEach(b=>b.classList.toggle('is-active',b.dataset.key===mode));
      sectionTitle.textContent=q?'Hasil pencarian':mode==='history'?'Riwayat':mode==='collection'?'Koleksi video':'Video untukmu';
      count.textContent=found.length+' video';
      headingCount.textContent=videos.length+' video';
      grid.replaceChildren();
      if(!videos.length){
        const empty=text('div','cu-discovery-empty cu-empty-copy');
        empty.append(text('h2','','Ruang untuk video musikmu.'));
        grid.append(empty);
      }else if(!found.length){
        const empty=text('div','cu-empty');
        empty.append(text('strong','',mode==='history'&&!recentSongs.length?'Belum ada riwayat tonton':'Tidak ada video yang cocok'));
        grid.append(empty);
      }else found.forEach((song,i)=>{
        const card=videoCard(song);card.style.setProperty('--i',Math.min(i,6));grid.append(card);
      });
      if(animate){main.classList.remove('cu-masuk');void main.offsetWidth;main.classList.add('cu-masuk')}
    }
    const cocok=q=>videos.filter(v=>(String(v.title||'')+' '+String(v.artist||'')).toLocaleLowerCase('id').includes(q.toLocaleLowerCase('id')));
    function gambarSaran(){
      const q=input.value.trim(), kecil=q.toLocaleLowerCase('id');
      const rows=[];
      if(!q){
        videos.slice(0,8).forEach(video=>rows.push({label:video.title||'Tanpa judul',video,recent:false}));
      }else{
        bacaCari().filter(v=>v.toLocaleLowerCase('id').includes(kecil)).forEach(label=>{
          rows.push({label,video:cocok(label)[0]||null,recent:true});
        });
        const seen=new Set(rows.map(row=>row.label.toLocaleLowerCase('id')));
        cocok(q).forEach(video=>{
          const label=video.title||'Tanpa judul';
          const key=label.toLocaleLowerCase('id');
          if(!seen.has(key)){rows.push({label,video,recent:false});seen.add(key)}
        });
      }
      saran.replaceChildren();
      saran.append(text('p','cu-saran-heading',q?'Hasil dari koleksi kamu':'Video dalam koleksi kamu'));
      if(!rows.length){
        saran.append(text('p','cu-saran-empty','Tidak ada video yang cocok dengan pencarian ini.'));
        return;
      }
      rows.slice(0,10).forEach(({label,video,recent})=>{
        const row=text('div','cu-saran-baris');
        const pilih=button('','cu-saran-pilih',()=>jalankanCari(label));
        const ikon=text('span','cu-saran-ikon'+(recent?'':' cu-ikon-cari'),recent?'◷':'');
        ikon.setAttribute('aria-hidden','true');
        pilih.append(ikon,text('span','cu-saran-teks',label));
        if(video){
          const img=text('img');img.alt='';img.loading='lazy';
          setThumbnail(img,video);pilih.append(img);
        }
        const isi=button('↖︎','cu-saran-isi',()=>{
          input.value=label;input.focus();gambarSaran();
        });
        isi.setAttribute('aria-label','Isi kotak pencarian dengan '+label);
        row.append(pilih,isi);
        row.style.setProperty('--i',saran.childElementCount);
        row.addEventListener('pointerdown',e=>e.preventDefault());
        saran.append(row);
      });
    }
    function bukaCari(){
      if(!layarHP())return;
      page.classList.add('cu-mencari');document.body.classList.add('cu-cari');
      window.scrollTo(0,0);gambarSaran();
    }
    function tutupCari(){
      page.classList.remove('cu-mencari');document.body.classList.remove('cu-cari');input.blur();
    }
    function jalankanCari(v){
      const q=v.trim();
      search=input.value=q;
      if(q)ingatCari(q);
      page.classList.toggle('cu-hasil',!!q);
      tutupCari();draw(true);
    }
    kembaliCari=()=>{
      if(!page.isConnected||!layarHP())return false;
      if(!page.classList.contains('cu-mencari')&&!page.classList.contains('cu-hasil'))return false;
      back.click();return true;
    };
    page.classList.toggle('cu-hasil',!!search);
    input.addEventListener('focus',bukaCari);
    input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();jalankanCari(input.value)}});
    input.addEventListener('input',()=>{
      if(page.classList.contains('cu-mencari'))gambarSaran();
      else{search=input.value;draw(false)}
    });
    draw(false);host.append(page);
  }

  const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  function scrollToEl(el){
    const top=el?el.getBoundingClientRect().top+scrollY-90:0;
    window.scrollTo({top:Math.max(0,top),behavior:calm()?'auto':'smooth'});
  }

  function videoCard(song,compact=false){
    const card=text('article',compact?'cu-card cu-history-card':'cu-card');
    const cover=button('','cu-thumb',()=>openVideo(song,cover));
    const img=text('img');img.loading='lazy';img.alt='';
    setThumbnail(img,song,()=>cover.classList.add('cu-no-thumb'));
    cover.append(img,text('span','cu-duration',safeDuration(song.video_duration)),
      text('span','cu-play-overlay','▶'));
    const details=text('div','cu-card-info');
    details.append(text('strong','cu-card-title',song.title||'Tanpa judul'),
      text('span','cu-card-artist',song.artist||'Artis tidak diketahui'));
    card.append(cover,details);
    return card;
  }

  function cahaya(song){
    const g=text('div','cu-cahaya');g.setAttribute('aria-hidden','true');
    const img=text('img');img.alt='';setThumbnail(img,song);g.append(img);
    return g;
  }
  function transisi(ubah,asal){
    if(!document.startViewTransition||calm()){ubah();return}
    if(asal)asal.style.viewTransitionName='cu-video';
    const t=document.startViewTransition(()=>{
      if(asal)asal.style.viewTransitionName='';
      ubah();
      const f=root()?.querySelector('.cu-player-frame');
      if(f&&asal)f.style.viewTransitionName='cu-video';
    });
    const beres=()=>root()?.querySelector('.cu-player-frame')?.style.removeProperty('view-transition-name');
    t.finished.then(beres,beres);
  }

  function openVideo(song,asal,autoplay=true){
    if(!song||!song.gdrive_id)return;
    if(!navigator.onLine){toast('Video butuh koneksi internet.');return}
    try{if(typeof stopCuplikan==='function')stopCuplikan(false)}catch{}
    try{audio.pause()}catch{}
    rememberVideo(song);
    transisi(()=>{
      selected=song;autoplayOnOpen=!!autoplay;
      renderCuTube();window.scrollTo(0,0);
    },asal);
  }

  function renderWatch(host,videos){
    const song=selected;
    const currentIndex=videos.findIndex(v=>v.gdrive_id===song.gdrive_id);
    const following=currentIndex<0?[]:[...videos.slice(currentIndex+1),...videos.slice(0,currentIndex)]
      .filter(v=>v.gdrive_id&&v.gdrive_id!==song.gdrive_id).slice(0,10);
    const page=text('section','cu-page cu-watch-page');
    const top=text('div','cu-watch-top');
    top.append(button('‹ Semua video','cu-back',()=>{
      transisi(()=>{selected=null;renderCuTube()});
    }),text('span','cu-watch-brand','CuTube'));
    page.append(top);

    const grid=text('div','cu-watch-grid');
    const left=text('section','cu-watch-main');
    const player=text('div','cu-player-shell');
    const frame=text('div','cu-player-frame');
    frame.setAttribute('aria-busy','true');
    const shouldAutoplay=autoplayOnOpen;
    autoplayOnOpen=false;
    const video=text('video','cu-native-video');
    video.title='Video '+(song.title||'CuTube');
    video.controls=true;
    video.playsInline=true;
    video.preload='metadata';
    video.setAttribute('playsinline','');
    video.setAttribute('webkit-playsinline','');
    video.controlsList='nodownload';
    video.poster=thumbnailSources(song)[0]||'';
    const streamUrl=STREAM_WORKER+'/video?id='+encodeURIComponent(song.gdrive_id);

    const loading=text('div','cu-player-loading');
    loading.setAttribute('role','status');
    loading.setAttribute('aria-live','polite');
    const spinner=text('span','cu-player-spinner');
    spinner.setAttribute('aria-hidden','true');
    const loadingTitle=text('strong','','Menghubungkan ke penyimpanan video…');
    const loadingHint=text('small','','Menyiapkan video untuk diputar.');
    const retry=button('Coba lagi','cu-player-retry',()=>loadVideo());
    retry.hidden=true;
    loading.append(spinner,loadingTitle,loadingHint,retry);
    const poster=text('img','cu-player-poster');poster.alt='';
    poster.addEventListener('load',()=>{if(poster.src)video.poster=poster.src});
    setThumbnail(poster,song);
    loading.prepend(poster);

    const openDrive=button('↗ Buka di Drive','cu-open-drive',()=>{
      window.open('https://drive.google.com/file/d/'+encodeURIComponent(song.gdrive_id)+'/view','_blank','noopener,noreferrer');
    });

    let loadTimer=0;
    let autoNextCancelled=false;
    let autoplayAttempted=false;
    const nextSong=following[0]||null;
    const autoNextPanel=text('section','cu-autonext');
    autoNextPanel.hidden=!nextSong;
    autoNextPanel.setAttribute('aria-live','polite');
    const autoNextCopy=text('div','cu-autonext-copy');
    autoNextCopy.append(text('span','cu-autonext-kicker','PUTAR OTOMATIS BERIKUTNYA'));
    const autoNextTitle=text('strong','cu-autonext-title',nextSong?.title||'');
    const autoNextArtist=text('small','cu-autonext-artist',nextSong?.artist||'');
    autoNextCopy.append(autoNextTitle,autoNextArtist);
    const autoNextControls=text('div','cu-autonext-controls');
    const autoNextCountdown=text('span','cu-autonext-countdown',nextSong?'Setelah video selesai':'');
    const autoNextCancel=button('Batalkan','cu-autonext-cancel',()=>{
      autoNextCancelled=true;
      autoNextCountdown.textContent='Dibatalkan';
      autoNextCancel.hidden=true;
    });
    autoNextCancel.hidden=!nextSong;
    autoNextControls.append(autoNextCountdown,autoNextCancel);
    autoNextPanel.append(autoNextCopy,autoNextControls);

    function updateAutoNext(){
      if(!nextSong||autoNextCancelled)return;
      const duration=Number(video.duration);
      if(!Number.isFinite(duration)||duration<=0){
        autoNextCountdown.textContent='Setelah video selesai';
        return;
      }
      const remaining=Math.max(0,Math.ceil(duration-video.currentTime));
      autoNextCountdown.textContent='Berikutnya dalam '+Math.floor(remaining/60)+':'+String(remaining%60).padStart(2,'0');
    }

    function showLoading(title,hint,delayed=false){
      loading.hidden=false;
      loading.classList.toggle('is-delayed',delayed);
      spinner.hidden=delayed;
      loadingTitle.textContent=title;
      loadingHint.textContent=hint;
      frame.setAttribute('aria-busy','true');
    }
    function hideLoading(){
      window.clearTimeout(loadTimer);
      loadTimer=0;
      loading.hidden=true;
      loading.classList.remove('is-delayed');
      frame.setAttribute('aria-busy','false');
    }
    function armTimeout(){
      window.clearTimeout(loadTimer);
      loadTimer=window.setTimeout(()=>{
        if(video.readyState>=1||video.error)return;
        showLoading(
          'Pemutar belum merespons.',
          'Periksa koneksi atau akses Google Drive, lalu coba lagi.',
          true
        );
        retry.hidden=false;
      },22000);
    }
    function attemptAutoplay(){
      if(!shouldAutoplay||autoplayAttempted||video.readyState<2)return;
      autoplayAttempted=true;
      video.play().catch(()=>{
        toast('Video siap diputar. Tekan tombol Play untuk memulai.');
      });
    }
    function loadVideo(){
      window.clearTimeout(loadTimer);
      retry.hidden=true;
      autoNextCancelled=false;
      autoNextCountdown.textContent=nextSong?'Setelah video selesai':'';
      autoNextCancel.hidden=!nextSong;
      showLoading('Menghubungkan ke penyimpanan video…','Mengambil data video secara bertahap.');
      video.src=streamUrl;
      video.load();
      armTimeout();
    }

    video.addEventListener('loadstart',()=>{
      if(video.readyState<1)showLoading('Menghubungkan ke penyimpanan video…','Menyiapkan video untuk diputar.');
    });
    video.addEventListener('loadedmetadata',()=>{
      hideLoading();
      updateAutoNext();
    });
    video.addEventListener('loadeddata',()=>{
      hideLoading();
      attemptAutoplay();
    });
    video.addEventListener('canplay',()=>{
      hideLoading();
      attemptAutoplay();
    });
    video.addEventListener('playing',hideLoading);
    video.addEventListener('waiting',()=>{
      if(!video.paused)showLoading('Video sedang buffering…','Pemutaran akan berlanjut otomatis setelah data tersedia.');
    });
    video.addEventListener('stalled',()=>{
      if(!video.paused)showLoading('Koneksi video melambat…','Menunggu data berikutnya dari penyimpanan.');
    });
    video.addEventListener('timeupdate',updateAutoNext);
    video.addEventListener('durationchange',updateAutoNext);
    video.addEventListener('seeking',updateAutoNext);
    video.addEventListener('seeked',updateAutoNext);
    video.addEventListener('pause',updateAutoNext);
    video.addEventListener('error',()=>{
      window.clearTimeout(loadTimer);
      loadTimer=0;
      showLoading('Video tidak dapat dimuat.','Periksa koneksi atau izin berbagi file Drive, lalu coba lagi.',true);
      retry.hidden=false;
    });
    video.addEventListener('ended',()=>{
      if(!nextSong){
        autoNextCountdown.textContent='Koleksi selesai';
        autoNextCancel.hidden=true;
        return;
      }
      if(autoNextCancelled){
        autoNextCountdown.textContent='Dibatalkan';
        autoNextCancel.hidden=true;
        return;
      }
      autoNextCountdown.textContent='Membuka video berikutnya…';
      autoNextCancel.hidden=true;
      openVideo(nextSong,null,true);
    });

    activeMedia=video;
    frame.append(video,loading);
    video.src=streamUrl;
    armTimeout();

    player.append(cahaya(song),frame);
    const playerTools=text('div','cu-player-tools');
    playerTools.append(
      button('⛶ Fullscreen Landscape','cu-fullscreen',()=>fullscreenLandscape(frame)),
      openDrive
    );
    player.append(playerTools);
    const title=text('div','cu-video-heading');
    title.append(text('h1','',song.title||'Tanpa judul'),
      text('p','',song.artist||'Artis tidak diketahui'));
    left.append(player,title,autoNextPanel);

    const right=text('aside','cu-watch-side');
    const next=text('section','cu-next-panel');
    next.append(text('h2','','Video Berikutnya'));
    const nextList=text('div','cu-next-list');
    if(!following.length)nextList.append(text('p','cu-muted','Belum ada video lain.'));
    for(const item of following){
      const row=button('','cu-next-item',()=>openVideo(item,row.querySelector('img')));
      const image=text('img');image.loading='lazy';image.alt='';setThumbnail(image,item);
      const info=text('span','cu-next-info');
      info.append(text('strong','',item.title||'Tanpa judul'),
        text('small','',item.artist||'Artis tidak diketahui'));
      row.append(image,info,text('span','cu-next-arrow','›'));nextList.append(row);
    }
    next.append(nextList);right.append(next);
    grid.append(left,right);page.append(grid);host.append(page);
  }

  // Layar penuh tiruan untuk browser tanpa Fullscreen API (iPhone): pemutar diputar 90 derajat.
  function keluarPenuh(){
    const f=document.querySelector('.cu-player-frame.cu-penuh');
    document.body.classList.remove('cu-layar');
    if(!f)return false;
    f.classList.remove('cu-penuh');
    return true;
  }
  function penuhTiruan(frame){
    if(!frame.querySelector('.cu-tutup-penuh')){
      const tutup=button('✕','cu-tutup-penuh',keluarPenuh);
      tutup.setAttribute('aria-label','Keluar dari layar penuh');
      frame.append(tutup); // elemen video tetap berada di tempatnya, jadi pemutaran tidak diulang
    }
    frame.classList.add('cu-penuh');document.body.classList.add('cu-layar');
  }
  async function fullscreenLandscape(frame){
    if(!frame.requestFullscreen){penuhTiruan(frame);return}
    try{await frame.requestFullscreen()}catch{penuhTiruan(frame)}
  }

  // Kunci orientasi layar ketika pemutar video memenuhi layar.
  document.addEventListener('fullscreenchange',()=>{
    const el=document.fullscreenElement;
    try{
      if(!el)screen.orientation?.unlock?.();
      else if(el.closest('.cu-player-frame'))screen.orientation?.lock?.('landscape')?.catch(()=>{});
    }catch{}
  });

  addEventListener('online',()=>{
    if(typeof view!=='undefined'&&view==='cutube'&&!selected)renderCuTube();
  });
  addEventListener('offline',()=>{
    if(typeof view!=='undefined'&&view==='cutube'&&!selected)renderCuTube();
  });
  window.renderCuTube=renderCuTube;
  window.openCuTubeVideo=openVideo;
  window.cuTubeSetVideos=list=>{pakaiDaftar(list);renderCuTube()};
  window.cuTubeVideoActive=()=>!!selected;
  window.cuTubeKembali=()=>keluarPenuh()||!!kembaliCari?.();
  window.closeCuTube=()=>{
    stopCuTubeMedia();
    selected=null;
    kembaliCari=null;document.body.classList.remove('cu-cari','cu-layar');
    const host=root();if(host)host.replaceChildren();
  };
  muatVideo();
  addEventListener('online',muatVideo);
})();
