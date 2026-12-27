/* CuTube — katalog video, watch view, lirik LRC dan pemutaran audio fallback.
   Modul ini menumpang pada state serta audio player Laguku yang sudah ada. */
(()=>{
  'use strict';
  const $=id=>document.getElementById(id);
  const root=()=> $('cutubeRoot');
  const cacheAudioAvailable=s=>{try{return typeof bisa==='function'&&bisa(s)}catch{return false}};
  const allVideos=()=> (typeof bankSongs!=='undefined'?bankSongs:[])
    .filter(s=>s.gdrive_id)
    .sort((a,b)=>(Number(b.pop)||0)-(Number(a.pop)||0));
  const HISTORY_KEY='wavera-cutube-history-v1';
  let selected=null, search='', lyricRows=[], lyricIndex=-1;
  let clock=0, clockRunning=false, clockStartedAt=0, clockTick=null;
  let lyricData=null;
  let chip='Semua', mode='home';
  const isLive=s=>/\blive\b/i.test(s.title||''), isCover=s=>/\bcover\b/i.test(s.title||''), isAcoustic=s=>/akustik|acoustic/i.test(s.title||'');
  const CHIPS={
    Semua:()=>true,
    Musik:s=>!isLive(s)&&!isCover(s)&&!isAcoustic(s),
    Live:isLive, Cover:isCover, Akustik:isAcoustic,
    Favorit:s=>typeof favorit!=='undefined'&&favorit.has(s.id)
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
  const drivePreview=id=>'https://drive.google.com/file/d/'+encodeURIComponent(id)+'/preview';

  function stopClock(){
    clockRunning=false;clockStartedAt=0;
    if(clockTick){clearInterval(clockTick);clockTick=null}
  }
  function resetClock(value=0){
    clock=Number.isFinite(value)?Math.max(0,value):0;
    if(clockRunning)clockStartedAt=Date.now();
    updateLyricHighlight();updateClockUI();
  }
  function currentClock(){return clockRunning?clock+(Date.now()-clockStartedAt)/1000:clock}
  function startClock(){
    if(clockRunning)return;
    clock=currentClock();clockStartedAt=Date.now();clockRunning=true;
    clockTick=setInterval(()=>{updateLyricHighlight();updateClockUI()},100);
    updateClockUI();
  }
  function pauseClock(){
    if(clockRunning)clock=currentClock();
    stopClock();updateClockUI();
  }
  function updateClockUI(){
    const time=$('cuClock'),toggle=$('cuClockToggle'),seek=$('cuLyricSeek');
    if(time)time.textContent=safeDuration(clock);
    if(toggle)toggle.textContent=clockRunning?'Jeda sinkronisasi':'Mulai sinkronisasi';
    if(seek&&!seek.matches(':active'))seek.value=String(Math.round(clock));
  }

  function renderCuTube(){
    const host=root();
    if(!host)return;
    host.hidden=false;host.replaceChildren();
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
    searchBox.append(input);topbar.append(brand,searchBox);
    page.append(topbar);

    const layout=text('div','cu-layout');
    const side=text('div','cu-side');side.setAttribute('role','group');side.setAttribute('aria-label','Menu CuTube');
    const main=text('div','cu-main');
    layout.append(side,main);page.append(layout);

    const chips=text('div','cu-chips');
    Object.keys(CHIPS).forEach(label=>chips.append(button(label,'cu-chip',()=>{chip=label;draw(true)})));
    main.append(chips);
    if(videos.length&&!navigator.onLine){
      const offline=text('div','cu-offline');
      offline.append(text('strong','','Kamu sedang offline'),
        text('p','','Video CuTube membutuhkan koneksi internet. MP3 yang sudah tersimpan tetap bisa diputar dari Perpustakaan.'));
      main.append(offline);
    }

    const featuredSong=videos[0];
    const featured=text('section','cu-featured cu-feature-layout');
    const featureMedia=button('','cu-featured-media',()=>featuredSong&&openVideo(featuredSong));
    featureMedia.setAttribute('aria-label',featuredSong?'Tonton '+(featuredSong.title||'video pilihan'):'Belum ada video');
    featureMedia.disabled=!featuredSong;
    if(featuredSong){
      const featureImage=text('img');
      featureImage.loading='eager';featureImage.alt='Thumbnail '+(featuredSong.title||'video pilihan');
      featureImage.src=driveThumbnail(featuredSong.gdrive_id);
      featureImage.onerror=()=>{
        if(featuredSong.cover){featureImage.onerror=null;featureImage.src=featuredSong.cover}
        else featureImage.remove();
      };
      featureMedia.append(featureImage,text('span','cu-duration',safeDuration(featuredSong.video_duration)));
    }
    featureMedia.append(text('span','cu-feature-play','▶'));
    const featureInfo=text('div','cu-feature-info');
    const explore=button('Jelajahi video','cu-feature-cta',()=>scrollToEl(collection));
    featureInfo.append(text('span','cu-feature-kicker','PILIHAN UNTUKMU'),
      text('h2','','Temukan video musikmu.'),
      text('p','','Jelajahi koleksi video dan nikmati pengalaman menonton di CuTube.'),explore);
    featured.append(featureMedia,featureInfo);main.append(featured);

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
      const found=base.filter(CHIPS[chip]).filter(song=>(String(song.title||'')+' '+String(song.artist||'')+' '+String(song.album||'')).toLocaleLowerCase('id').includes(q));
      const home=mode==='home'&&chip==='Semua'&&!q;
      featured.hidden=!home;
      if(historySection)historySection.hidden=!home||!recentSongs.length;
      chips.querySelectorAll('.cu-chip').forEach(b=>{const on=b.textContent===chip;b.classList.toggle('is-active',on);b.setAttribute('aria-pressed',on)});
      side.querySelectorAll('.cu-side-item').forEach(b=>b.classList.toggle('is-active',b.dataset.key===mode));
      sectionTitle.textContent=q?'Hasil pencarian':mode==='history'?'Riwayat':mode==='collection'?'Koleksi video':'Video untukmu';
      count.textContent=found.length+' video';
      grid.replaceChildren();
      if(!videos.length){
        const empty=text('div','cu-discovery-empty cu-empty-copy');
        empty.append(text('h2','','Ruang untuk video musikmu.'));
        grid.append(empty);
      }else if(!found.length){
        const empty=text('div','cu-empty');
        empty.append(text('strong','',mode==='history'&&!recentSongs.length?'Belum ada riwayat tonton':'Tidak ada video yang cocok'));
        grid.append(empty);
      }else found.forEach(song=>grid.append(videoCard(song)));
      if(animate){main.classList.remove('cu-masuk');void main.offsetWidth;main.classList.add('cu-masuk')}
    }
    input.addEventListener('input',()=>{search=input.value;draw(false)});
    draw(false);host.append(page);
  }

  const calm=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
  function scrollToEl(el){
    const top=el?el.getBoundingClientRect().top+scrollY-90:0;
    window.scrollTo({top:Math.max(0,top),behavior:calm()?'auto':'smooth'});
  }

  function videoCard(song,compact=false){
    const card=text('article',compact?'cu-card cu-history-card':'cu-card');
    const cover=button('','cu-thumb',()=>openVideo(song));
    const img=text('img');img.loading='lazy';img.alt='';img.src=driveThumbnail(song.gdrive_id);
    img.onerror=()=>{
      if(song.cover){img.onerror=null;img.src=song.cover}
      else{img.remove();cover.classList.add('cu-no-thumb')}
    };
    cover.append(img,text('span','cu-duration',safeDuration(song.video_duration)),
      text('span','cu-play-overlay','▶'));
    const details=text('div','cu-card-info');
    details.append(text('strong','cu-card-title',song.title||'Tanpa judul'),
      text('span','cu-card-artist',song.artist||'Artis tidak diketahui'));
    card.append(cover,details);
    if(!navigator.onLine&&cacheAudioAvailable(song)){
      card.append(button('Putar MP3 offline','cu-offline-play',()=>playAudio(song)));
    }
    return card;
  }

  function openVideo(song){
    if(!song||!song.gdrive_id)return;
    if(!navigator.onLine){
      if(cacheAudioAvailable(song))return playAudio(song);
      toast('Video tidak tersedia offline dan MP3 lagu ini belum tersimpan.');
      return;
    }
    try{if(typeof stopCuplikan==='function')stopCuplikan(false)}catch{}
    try{audio.pause()}catch{}
    rememberVideo(song);
    selected=song;stopClock();resetClock(0);
    lyricRows=[];lyricIndex=-1;lyricData=null;
    renderCuTube();
    window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  }

  async function renderWatch(host,videos){
    const song=selected;
    const page=text('section','cu-page cu-watch-page');
    const top=text('div','cu-watch-top');
    top.append(button('‹ Semua video','cu-back',()=>{
      selected=null;stopClock();renderCuTube();
    }),text('span','cu-watch-brand','CuTube'));
    page.append(top);

    const grid=text('div','cu-watch-grid');
    const left=text('section','cu-watch-main');
    const player=text('div','cu-player-shell');
    const frame=text('div','cu-player-frame');
    const iframe=text('iframe');
    iframe.src=drivePreview(song.gdrive_id);
    iframe.title='Video '+(song.title||'CuTube');
    iframe.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen=true;
    iframe.referrerPolicy='strict-origin-when-cross-origin';
    iframe.loading='eager';frame.append(iframe);player.append(frame);

    const playerTools=text('div','cu-player-tools');
    playerTools.append(
      button('⛶ Fullscreen Landscape','cu-fullscreen',()=>fullscreenLandscape(frame)),
      button('♫ Pindah ke Mode Audio','cu-audio-mode',()=>playAudio(song))
    );
    player.append(playerTools);
    const title=text('div','cu-video-heading');
    title.append(text('h1','',song.title||'Tanpa judul'),
      text('p','',song.artist||'Artis tidak diketahui'));
    left.append(player,title);

    const sync=text('div','cu-sync-box');
    sync.append(text('div','cu-sync-heading','Sinkronisasi lirik manual · timer tidak membaca waktu iframe Google Drive'));
    const controls=text('div','cu-sync-controls');
    const clockToggle=button('Mulai sinkronisasi','cu-clock-toggle',()=>{
      if(clockRunning)pauseClock();else startClock();
    });
    clockToggle.id='cuClockToggle';
    controls.append(clockToggle);
    const clockText=text('span','cu-clock','0:00');clockText.id='cuClock';
    controls.append(clockText,button('Atur 0:00','cu-reset',()=>{pauseClock();resetClock(0)}));
    sync.append(controls);
    const range=document.createElement('input');
    range.type='range';range.min='0';range.max=String(Math.max(60,Number(song.video_duration)||600));
    range.step='1';range.value='0';range.id='cuLyricSeek';
    range.setAttribute('aria-label','Posisi timer sinkronisasi lirik');
    range.addEventListener('input',()=>resetClock(Number(range.value)));
    sync.append(range,text('small','cu-sync-note',
      'Mulai atau jedakan timer ini mengikuti pemutaran video. Ketuk baris lirik untuk mengatur posisi referensi timer; video di iframe tidak dapat di-seek oleh halaman ini.'));
    left.append(sync);

    const right=text('aside','cu-watch-side');
    const lyrics=text('section','cu-lyrics-panel');
    lyrics.append(text('h2','','Lirik sinkron'));
    const lyricStatus=text('p','cu-muted','Memuat lirik…');lyricStatus.id='cuLyricStatus';
    const lyricList=text('div','cu-lyrics-list');lyricList.id='cuLyrics';
    lyrics.append(lyricStatus,lyricList);right.append(lyrics);

    const next=text('section','cu-next-panel');
    next.append(text('h2','','Video Berikutnya'));
    const nextList=text('div','cu-next-list');
    const following=videos.filter(v=>v.gdrive_id&&v.gdrive_id!==song.gdrive_id).slice(0,10);
    if(!following.length)nextList.append(text('p','cu-muted','Belum ada video lain.'));
    for(const item of following){
      const row=button('','cu-next-item',()=>openVideo(item));
      const image=text('img');image.loading='lazy';image.alt='';image.src=driveThumbnail(item.gdrive_id);
      image.onerror=()=>{image.remove()};
      const info=text('span','cu-next-info');
      info.append(text('strong','',item.title||'Tanpa judul'),
        text('small','',item.artist||'Artis tidak diketahui'));
      row.append(image,info,text('span','cu-next-arrow','›'));nextList.append(row);
    }
    next.append(nextList);right.append(next);
    grid.append(left,right);page.append(grid);host.append(page);
    updateClockUI();
    await loadLyrics(song);
  }

  async function loadLyrics(song){
    const status=$('cuLyricStatus'),list=$('cuLyrics');
    if(!status||!list)return;
    let value=null;
    try{value=typeof ambilLirik==='function'?await ambilLirik(song):null}catch{}
    if(selected?.id!==song.id)return;
    lyricData=value;
    lyricRows=value&&value.t&&typeof urai==='function'?urai(value.t):[];
    list.replaceChildren();
    if(!lyricRows.length){
      status.textContent=value?.t?'Lirik tersedia, tetapi tidak memiliki timestamp.':
        (navigator.onLine?'Lirik belum ditemukan untuk lagu ini.':'Lirik belum tersimpan offline.');
      return;
    }
    status.textContent='Lirik mengikuti timer sinkronisasi manual.';
    lyricRows.forEach((line,index)=>{
      const row=button(line.isi,'cu-lyric-line',()=>{
        resetClock(line.w);
        if(!clockRunning)startClock();
      });
      row.dataset.index=String(index);list.append(row);
    });
    updateLyricHighlight();
  }

  function updateLyricHighlight(){
    if(!lyricRows.length)return;
    const now=currentClock();let index=-1;
    for(let i=0;i<lyricRows.length;i++){if(lyricRows[i].w<=now)index=i;else break}
    if(index===lyricIndex)return;
    lyricIndex=index;
    const list=$('cuLyrics');if(!list)return;
    const rows=list.querySelectorAll('.cu-lyric-line');
    rows.forEach((row,i)=>row.classList.toggle('is-current',i===index));
    const active=rows[index];
    if(active&&clockRunning)active.scrollIntoView({block:'center',behavior:'smooth'});
  }

  async function fullscreenLandscape(frame){
    if(!frame.requestFullscreen){
      toast('Fullscreen tidak didukung browser ini. Coba buka CuTube dari PWA atau browser yang mendukung fullscreen.');
      return;
    }
    try{
      await frame.requestFullscreen();
    }catch{
      toast('Browser menolak permintaan fullscreen. Coba browser atau mode PWA yang mendukung fullscreen.');
      return;
    }
    if(screen.orientation?.lock){
      try{
        await screen.orientation.lock('landscape');
      }catch{
        toast('Fullscreen aktif, tetapi browser menolak penguncian landscape.');
      }
    }else{
      toast('Fullscreen aktif. Penguncian landscape tidak tersedia pada browser ini.');
    }
  }

  document.addEventListener('fullscreenchange',()=>{
    if(!document.fullscreenElement){try{screen.orientation?.unlock?.()}catch{}}
  });

  function playAudio(song){
    if(!song)return;
    stopClock();selected=null;lyricRows=[];lyricData=null;
    const previous=window.cuTubePreviousView||'beranda';
    if(typeof buka==='function')buka(previous);
    if(typeof putar==='function')putar([song.id],song.id,'CuTube · Audio');
    else if(typeof play==='function')play(song.id);
    toast('Mode Audio MP3 aktif.');
  }

  addEventListener('online',()=>{
    if(typeof view!=='undefined'&&view==='cutube'&&!selected)renderCuTube();
  });
  addEventListener('offline',()=>{
    if(typeof view!=='undefined'&&view==='cutube'&&!selected)renderCuTube();
  });
  window.renderCuTube=renderCuTube;
  window.openCuTubeVideo=openVideo;
  window.cuTubeVideoActive=()=>!!selected;
  window.closeCuTube=()=>{
    stopClock();
    selected=null;lyricRows=[];lyricIndex=-1;lyricData=null;
    const host=root();if(host)host.replaceChildren();
  };
  window.stopCuTubeClock=stopClock;
})();
