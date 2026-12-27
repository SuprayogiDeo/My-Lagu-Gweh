/* CuTube — katalog dan layar tonton video. Daftarnya sendiri (video.json), terpisah dari Musik.
   Suara berasal dari video; MP3 dan lirik Musik tidak dipakai. */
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
  let selected=null, search='';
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

  let bankSongsPromise=null, manualTimerCleanup=null;
  const normSong=value=>String(value||'').normalize('NFKD')
    .replace(/[\\u0300-\\u036f]/g,'').toLocaleLowerCase('id')
    .replace(/&/g,' and ').replace(/[^a-z0-9]+/g,' ').trim().replace(/\\s+/g,' ');
  async function cariLaguAudio(song){
    if(!bankSongsPromise){
      bankSongsPromise=fetch('bank.json',{cache:'no-cache'}).then(r=>{
        if(!r.ok)throw new Error('bank.json tidak dapat dimuat');
        return r.json();
      }).catch(error=>{bankSongsPromise=null;throw error});
    }
    const bank=await bankSongsPromise;
    if(!Array.isArray(bank))return null;
    const artist=normSong(song.artist),title=normSong(song.title);
    const cleanTitle=normSong(String(song.title||'').replace(/\\s*\\(cover\\)\\s*$/i,''));
    return bank.find(x=>normSong(x.artist)===artist&&normSong(x.title)===title)
      ||bank.find(x=>normSong(x.artist)===artist&&normSong(x.title)===cleanTitle)
      ||null;
  }
  async function ambilLirikVideo(song){
    const track=await cariLaguAudio(song);
    if(!track?.url)return null;
    const audioName=String(track.url).split('/').pop();
    const aliases={'Tom Rosenthal - Home.mp3':'Tom Rosenthal - Home (Cover).txt'};
    const file=aliases[audioName]||audioName.replace(/\\.mp3$/i,'')+'.txt';
    const response=await fetch('lirik/'+encodeURIComponent(file),{cache:'no-store'});
    if(!response.ok)return null;
    const content=(await response.text()).replace(/^\\uFEFF/,'').trim();
    return content?{content,file}:null;
  }
  function parseLirikVideo(content){
    const rows=[];
    for(const line of String(content||'').replace(/\\r/g,'').split('\\n')){
      const stamps=[...line.matchAll(/\\[(\\d+):(\\d+(?:\\.\\d+)?)\\]/g)];
      const textLine=line.replace(/\\[[^\\]]*\\]/g,'').trim();
      if(stamps.length){
        for(const stamp of stamps)rows.push({time:+stamp[1]*60+ +stamp[2],text:textLine});
      }else if(textLine)rows.push({time:null,text:textLine});
      else if(rows.length)rows.push({time:null,text:'',blank:true});
    }
    return rows.sort((a,b)=>a.time==null||b.time==null?0:a.time-b.time);
  }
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
  const drivePreview=id=>'https://drive.google.com/file/d/'+encodeURIComponent(id)+'/preview';

  function renderCuTube(){
    const host=root();
    if(!host)return;
    if(manualTimerCleanup)manualTimerCleanup();
    host.hidden=false;host.replaceChildren();
    kembaliCari=null;document.body.classList.remove('cu-cari');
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
    const featureMedia=button('','cu-featured-media',()=>featuredSong&&openVideo(featuredSong));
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
      featureInfo.append(button('Tonton video','cu-feature-cta',()=>openVideo(featuredSong)));
    }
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
      const found=base.filter(CHIPS[chip]).filter(song=>(String(song.title||'')+' '+String(song.artist||'')).toLocaleLowerCase('id').includes(q));
      const home=mode==='home'&&chip==='Semua'&&!q;
      pageHeading.hidden=!videos.length;
      chips.hidden=!videos.length;
      featured.hidden=!home||!videos.length;
      head.hidden=!videos.length;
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
      }else found.forEach(song=>grid.append(videoCard(song)));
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
        const ikon=text('span','cu-saran-ikon'+(recent?'':' cu-ikon-cari'),recent?'◷':video?'▶':'');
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
    const cover=button('','cu-thumb',()=>openVideo(song));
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

  function openVideo(song){
    if(!song||!song.gdrive_id)return;
    if(manualTimerCleanup)manualTimerCleanup();
    if(!navigator.onLine){toast('Video butuh koneksi internet.');return}
    try{if(typeof stopCuplikan==='function')stopCuplikan(false)}catch{}
    try{audio.pause()}catch{}
    rememberVideo(song);
    selected=song;
    renderCuTube();
    window.scrollTo({top:0,behavior:calm()?'auto':'smooth'});
  }

  function renderWatch(host,videos){
    const song=selected;
    const page=text('section','cu-page cu-watch-page');
    const top=text('div','cu-watch-top');
    top.append(button('‹ Semua video','cu-back',()=>{
      if(manualTimerCleanup)manualTimerCleanup();
      selected=null;renderCuTube();
    }),text('span','cu-watch-brand','CuTube'));
    page.append(top);

    const grid=text('div','cu-watch-grid');
    const left=text('section','cu-watch-main');
    const player=text('div','cu-player-shell');
    const frame=text('div','cu-player-frame');
    frame.setAttribute('aria-busy','true');
    const iframe=text('iframe');
    const previewUrl=drivePreview(song.gdrive_id);
    iframe.title='Video '+(song.title||'CuTube');
    iframe.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.allowFullscreen=true;
    iframe.referrerPolicy='strict-origin-when-cross-origin';
    iframe.loading='eager';

    const loading=text('div','cu-player-loading');
    loading.setAttribute('role','status');
    loading.setAttribute('aria-live','polite');
    const spinner=text('span','cu-player-spinner');
    spinner.setAttribute('aria-hidden','true');
    const loadingTitle=text('strong','','Membuka video dari Google Drive…');
    const loadingHint=text('small','','Sebagian video memerlukan waktu untuk dimuat.');
    const retry=button('Coba lagi','cu-player-retry',()=>loadPreview());
    retry.hidden=true;
    loading.append(spinner,loadingTitle,loadingHint,retry);

    const status=text('p','cu-player-note','Pemutar dimuat dari Google Drive. Jika video belum terlihat, buka langsung di Drive.');
    const openDrive=button('↗ Buka di Drive','cu-open-drive',()=>{
      window.open('https://drive.google.com/file/d/'+encodeURIComponent(song.gdrive_id)+'/view','_blank','noopener,noreferrer');
    });

    let loadTimer=0;
    const armTimeout=()=>{
      window.clearTimeout(loadTimer);
      loadTimer=window.setTimeout(()=>{
        frame.setAttribute('aria-busy','false');
        iframe.style.pointerEvents='none';
        loading.classList.add('is-delayed');
        spinner.hidden=true;
        loadingTitle.textContent='Pemutar belum merespons.';
        loadingHint.textContent='Periksa koneksi, coba lagi, atau buka video langsung di Google Drive.';
        retry.hidden=false;
      },18000);
    };
    function loadPreview(){
      window.clearTimeout(loadTimer);
      loading.hidden=false;loading.classList.remove('is-delayed');
      spinner.hidden=false;retry.hidden=true;
      loadingTitle.textContent='Membuka video dari Google Drive…';
      loadingHint.textContent='Sebagian video memerlukan waktu untuk dimuat.';
      frame.setAttribute('aria-busy','true');
      iframe.style.pointerEvents='none';
      iframe.src='about:blank';
      window.setTimeout(()=>{
        iframe.src=previewUrl;
        armTimeout();
      },80);
    }
    iframe.addEventListener('load',()=>{
      // Ignore the temporary about:blank navigation used before retrying Drive.
      try{
        if(iframe.contentWindow.location.href==='about:blank')return;
      }catch{}
      window.clearTimeout(loadTimer);
      frame.setAttribute('aria-busy','false');
      iframe.style.pointerEvents='auto';
      loading.hidden=true;
    });
    iframe.addEventListener('error',()=>{
      window.clearTimeout(loadTimer);
      frame.setAttribute('aria-busy','false');
      iframe.style.pointerEvents='none';
      loading.classList.add('is-delayed');
      spinner.hidden=true;
      loadingTitle.textContent='Video tidak dapat dimuat.';
      loadingHint.textContent='Coba lagi atau buka video langsung di Google Drive.';
      retry.hidden=false;
      loading.hidden=false;
    });

    frame.append(iframe,loading);
    player.append(frame,status);
    const playerTools=text('div','cu-player-tools');
    playerTools.append(
      button('⛶ Fullscreen Landscape','cu-fullscreen',()=>fullscreenLandscape(frame)),
      openDrive
    );
    player.append(playerTools);
    const title=text('div','cu-video-heading');
    title.append(text('h1','',song.title||'Tanpa judul'),
      text('p','',song.artist||'Artis tidak diketahui'));
    left.append(player,title);

    const sync=text('section','cu-sync-box');
    sync.append(text('h2','cu-sync-heading','Timer lirik manual'));
    const controls=text('div','cu-sync-controls');
    const timerButton=button('▶ Mulai timer','cu-clock-toggle',()=>toggleTimer());
    const clock=text('span','cu-clock','0:00.0');
    const resetButton=button('Atur ulang','cu-reset',()=>setElapsed(0));
    controls.append(timerButton,clock,resetButton);
    const range=text('input');range.type='range';range.min='0';
    range.max=String(Math.max(60,Number(song.video_duration)||600));range.step='0.1';range.value='0';
    range.setAttribute('aria-label','Posisi timer lirik');
    const syncNote=text('small','cu-sync-note','Mulai timer bersamaan dengan video. Google Drive tidak memberikan posisi pemutaran kepada CuTube.');
    sync.append(controls,range,syncNote);
    left.append(sync);

    const lyrics=text('section','cu-lyrics-panel');
    lyrics.append(text('h2','','Lirik'));
    const lyricsList=text('div','cu-lyrics-list');
    lyricsList.setAttribute('aria-live','polite');
    lyricsList.append(text('p','cu-muted','Mencari lirik di perpustakaan WAVERA…'));
    lyrics.append(lyricsList);left.append(lyrics);

    let elapsed=0, running=false, tickStart=0, elapsedAtStart=0, timerId=0, lyricRows=[];
    let activeLyric=-2;
    const formatClock=value=>{
      const safe=Math.max(0,Number(value)||0),minutes=Math.floor(safe/60);
      return minutes+':'+String(Math.floor(safe%60)).padStart(2,'0')+'.'+String(Math.floor((safe%1)*10));
    };
    const updateLyricHighlight=()=>{
      const index=lyricRows.reduce((found,row,i)=>row.time!=null&&row.time<=elapsed+.35?i:found,-1);
      if(index===activeLyric)return;
      activeLyric=index;
      lyricRows.forEach((row,i)=>row.element?.classList.toggle('is-current',i===index));
      if(index>=0)lyricRows[index].element?.scrollIntoView({block:'nearest',behavior:calm()?'auto':'smooth'});
    };
    const updateTimer=()=>{
      clock.textContent=formatClock(elapsed);
      range.value=String(Math.min(elapsed,Number(range.max)||elapsed));
      updateLyricHighlight();
    };
    function pauseTimer(){
      if(timerId)clearInterval(timerId);
      timerId=0;running=false;
      timerButton.textContent='▶ Mulai timer';
    }
    function setElapsed(value){
      elapsed=Math.min(Math.max(0,Number(value)||0),Number(range.max)||Number(song.video_duration)||3600);
      if(running){elapsedAtStart=elapsed;tickStart=performance.now()}
      updateTimer();
    }
    function toggleTimer(){
      if(running){pauseTimer();return}
      running=true;elapsedAtStart=elapsed;tickStart=performance.now();
      timerButton.textContent='Ⅱ Jeda timer';
      timerId=window.setInterval(()=>{
        elapsed=elapsedAtStart+(performance.now()-tickStart)/1000;
        if(elapsed>=Number(range.max)){elapsed=Number(range.max);pauseTimer()}
        updateTimer();
      },100);
    }
    range.addEventListener('input',()=>setElapsed(range.value));
    resetButton.addEventListener('click',()=>setElapsed(0));
    const cleanupTimer=()=>{
      pauseTimer();
      if(manualTimerCleanup===cleanupTimer)manualTimerCleanup=null;
    };
    if(manualTimerCleanup)manualTimerCleanup();
    manualTimerCleanup=cleanupTimer;
    async function loadLyrics(){
      try{
        const result=await ambilLirikVideo(song);
        if(!page.isConnected)return;
        lyricsList.replaceChildren();
        if(!result){
          lyricsList.append(text('p','cu-muted','Lirik belum tersedia untuk video ini.'));
          return;
        }
        lyricRows=parseLirikVideo(result.content);
        if(!lyricRows.length){
          lyricsList.append(text('p','cu-muted','File lirik belum berisi baris yang dapat ditampilkan.'));
          return;
        }
        lyricRows.forEach(row=>{
          const line=button(row.text||' ','cu-lyric-line',()=>{
            if(row.time!=null)setElapsed(row.time);
          });
          if(row.blank)line.classList.add('is-gap');
          if(row.time==null)line.disabled=true;
          row.element=line;lyricsList.append(line);
        });
        if(!lyricRows.some(row=>row.time!=null)){
          syncNote.textContent='Lirik ini belum memiliki timestamp. Timer tetap dapat digunakan, tetapi penyorotan baris memerlukan timestamp.';
        }
        updateTimer();
      }catch{
        if(page.isConnected){
          lyricsList.replaceChildren(text('p','cu-muted','Lirik tidak dapat dimuat. Periksa koneksi lalu buka kembali video ini.'));
        }
      }
    }
    void loadLyrics();

    const right=text('aside','cu-watch-side');
    const next=text('section','cu-next-panel');
    next.append(text('h2','','Video Berikutnya'));
    const nextList=text('div','cu-next-list');
    const currentIndex=videos.findIndex(v=>v.gdrive_id===song.gdrive_id);
    const following=currentIndex<0?[]:[...videos.slice(currentIndex+1),...videos.slice(0,currentIndex)]
      .filter(v=>v.gdrive_id&&v.gdrive_id!==song.gdrive_id).slice(0,10);
    if(!following.length)nextList.append(text('p','cu-muted','Belum ada video lain.'));
    for(const item of following){
      const row=button('','cu-next-item',()=>openVideo(item));
      const image=text('img');image.loading='lazy';image.alt='';setThumbnail(image,item);
      const info=text('span','cu-next-info');
      info.append(text('strong','',item.title||'Tanpa judul'),
        text('small','',item.artist||'Artis tidak diketahui'));
      row.append(image,info,text('span','cu-next-arrow','›'));nextList.append(row);
    }
    next.append(nextList);right.append(next);
    grid.append(left,right);page.append(grid);host.append(page);
    loadPreview();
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
  window.cuTubeKembali=()=>!!kembaliCari?.();
  window.closeCuTube=()=>{
    selected=null;
    kembaliCari=null;document.body.classList.remove('cu-cari');
    const host=root();if(host)host.replaceChildren();
  };
  document.addEventListener('click',event=>{
    const tab=event.target.closest?.('nav button[data-tab]');
    if(tab&&tab.dataset.tab!=='cutube'&&manualTimerCleanup)manualTimerCleanup();
  },true);
  muatVideo();
  addEventListener('online',muatVideo);
})();
