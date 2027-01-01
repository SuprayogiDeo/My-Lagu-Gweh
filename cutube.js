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
      gabungFavorit();
      if(typeof view!=='undefined'&&view==='cutube'&&!selected)renderCuTube();
    }catch{}
  }
  const HISTORY_KEY='wavera-cutube-history-v1';
  const FAVORITES_KEY='wavera-cutube-favorites-v1';
  const LATER_KEY='wavera-cutube-watch-later-v1';
  const QUEUE_KEY='wavera-cutube-queue-v1';
  let selected=null, search='', activeMedia=null, autoplayOnOpen=false, pendingResume=null;
  let lastProgressWrite=0;
  function stopCuTubeMedia(){
    const media=activeMedia;
    activeMedia=null;
    if(!media)return;
    try{media.pause();media.removeAttribute('src');media.load()}catch{}
  }
  let chip='Semua', mode='home';
  let plAktif=null, konteksPl=null; // playlist Musik yang dibuka / sedang diputar di CuTube
  const ikonSvg=d=>'<svg class="cu-ikon" viewBox="0 0 24 24" aria-hidden="true">'+d+'</svg>';
  const IKON={
    favorite:ikonSvg('<path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.500 15.400 12 20 12 20z"/>'),
    later:ikonSvg('<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>'),
    queue:ikonSvg('<path d="M4 7h11M4 12h11M4 17h7M18 14v6M15 17h6"/>'),
    playlist:ikonSvg('<path d="M4 6h16M4 11h16M4 16h8M16 14l5 3.500-5 3.500z"/>')
  };
  // playlist Musik -> daftar video (lagu tanpa video dilewati)
  function videoPlaylist(l,videos){
    if(!l||typeof bankSongs==='undefined')return [];
    const lagu=new Map(bankSongs.map(s=>[s.id,s])),peta=new Map(videos.map(v=>[kunci(v),v]));
    return l.ids.map(id=>lagu.has(id)&&peta.get(kunci(lagu.get(id)))).filter(Boolean);
  }
  const semuaPlaylist=()=>typeof lists==='undefined'?[]:lists;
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
    kembaliCari=null;document.body.classList.remove('cu-cari');
    const videos=typeof kocok==='function'?kocok(allVideos()):allVideos(); // urutan beranda diacak tiap aplikasi dibuka
    if(selected)renderWatch(host,videos);
    else renderCatalog(host,videos);
  }

  function readHistoryRecords(){
    try{
      const raw=JSON.parse(localStorage.getItem(HISTORY_KEY)||'[]');
      if(!Array.isArray(raw))return [];
      const seen=new Set();
      return raw.map(item=>{
        if(typeof item==='string')return {id:item,watchedAt:0,currentTime:0,duration:0,progress:0};
        if(!item||item.id==null)return null;
        return {
          ...item,id:String(item.id),
          watchedAt:Number(item.watchedAt)||0,
          currentTime:Math.max(0,Number(item.currentTime)||0),
          duration:Math.max(0,Number(item.duration)||0),
          progress:Math.max(0,Math.min(1,Number(item.progress)||0))
        };
      }).filter(item=>item&&!seen.has(item.id)&&(seen.add(item.id),true));
    }catch{return []}
  }
  function readStoredIds(key){
    try{
      const raw=JSON.parse(localStorage.getItem(key)||'[]');
      if(!Array.isArray(raw))return [];
      const seen=new Set();
      return raw.map(String).filter(id=>id&& !seen.has(id)&&(seen.add(id),true));
    }catch{return []}
  }
  const writeStoredIds=(key,ids)=>{
    try{localStorage.setItem(key,JSON.stringify([...new Set(ids.map(String))]))}catch{}
  };
  const songKey=song=>String(song?.id??song?.gdrive_id??'');
  // Favorit bersama: video yang punya pasangan lagu memakai daftar favorit Musik ('favorit').
  // Video tanpa pasangan tetap memakai daftar CuTube. Daftar lama tidak dihapus (cadangan).
  const kunci=x=>[x?.artist,x?.title].map(t=>String(t||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'')).join('|');
  let petaLagu=null,ukuranPeta=0;
  function idLagu(video){
    if(typeof bankSongs==='undefined'||!bankSongs.length)return null;
    if(!petaLagu||ukuranPeta!==bankSongs.length){
      petaLagu=new Map();ukuranPeta=bankSongs.length;
      for(const s of bankSongs){const k=kunci(s);petaLagu.set(k,petaLagu.has(k)?null:s.id)} // kembar = jangan digabung
    }
    return petaLagu.get(kunci(video))||null;
  }
  const GABUNG_KEY='wavera-fav-gabung-v1';
  function gabungFavorit(){
    try{
      if(localStorage.getItem(GABUNG_KEY)||!daftarVideo.length||typeof bankSongs==='undefined'||!bankSongs.length)return;
      const lama=new Set(readStoredIds(FAVORITES_KEY));
      for(const v of daftarVideo){const id=lama.has(songKey(v))&&idLagu(v);if(id)favorit.add(id)}
      localStorage.setItem('favorit',JSON.stringify([...favorit]));
      localStorage.setItem(GABUNG_KEY,'1');
    }catch{}
  }
  window.gabungFavorit=gabungFavorit;
  const isFavorite=song=>{const id=idLagu(song);return id?favorit.has(id):readStoredIds(FAVORITES_KEY).includes(songKey(song))};
  const isWatchLater=song=>readStoredIds(LATER_KEY).includes(songKey(song));
  const queueIds=()=>readStoredIds(QUEUE_KEY);
  function toggleStoredSong(key,song){
    const id=songKey(song);if(!id)return false;
    const lagu=key===FAVORITES_KEY&&idLagu(song);
    if(lagu){
      const ada=favorit.has(lagu);
      ada?favorit.delete(lagu):favorit.add(lagu);
      try{localStorage.setItem('favorit',JSON.stringify([...favorit]))}catch{}
      return !ada;
    }
    const ids=readStoredIds(key);
    const exists=ids.includes(id);
    writeStoredIds(key,exists?ids.filter(value=>value!==id):[id,...ids]);
    return !exists;
  }
  function addToQueue(song){
    const id=songKey(song);if(!id||selected&&songKey(selected)===id)return false;
    const ids=queueIds();if(ids.includes(id))return false;
    writeStoredIds(QUEUE_KEY,[...ids,id]);return true;
  }
  function removeFromQueue(songOrId){
    const id=typeof songOrId==='object'?songKey(songOrId):String(songOrId);
    writeStoredIds(QUEUE_KEY,queueIds().filter(value=>value!==id));
  }
  function moveQueue(songOrId,delta){
    const id=typeof songOrId==='object'?songKey(songOrId):String(songOrId);
    const ids=queueIds(),index=ids.indexOf(id),target=index+delta;
    if(index<0||target<0||target>=ids.length)return;
    [ids[index],ids[target]]=[ids[target],ids[index]];
    writeStoredIds(QUEUE_KEY,ids);
  }
  function readQueue(videos){
    const byId=new Map(videos.map(song=>[songKey(song),song]));
    const ids=queueIds(),valid=ids.filter(id=>byId.has(id));
    if(valid.length!==ids.length)writeStoredIds(QUEUE_KEY,valid);
    return valid.map(id=>byId.get(id));
  }
  function readVideoHistory(videos){
    const byId=new Map(videos.map(song=>[songKey(song),song]));
    return readHistoryRecords().map(item=>byId.get(item.id)).filter(Boolean).slice(0,20);
  }
  function readContinueWatching(videos){
    const byId=new Map(videos.map(song=>[songKey(song),song]));
    return readHistoryRecords().filter(item=>item.currentTime>=5&&item.duration>0&&item.progress>=.02&&item.progress<.95)
      .map(item=>byId.has(item.id)?{song:byId.get(item.id),record:item}:null)
      .filter(Boolean).slice(0,10);
  }
  function progressFor(song){
    return readHistoryRecords().find(item=>item.id===songKey(song))||null;
  }
  function rememberVideo(song,resume=false){
    const id=songKey(song);if(!id)return;
    try{
      const old=readHistoryRecords();
      const previous=old.find(item=>item.id===id);
      const record=resume&&previous?{...previous,watchedAt:Date.now()}:{
        id,watchedAt:Date.now(),currentTime:0,duration:Number(song.video_duration)||0,progress:0
      };
      localStorage.setItem(HISTORY_KEY,JSON.stringify([record,...old.filter(item=>item.id!==id)].slice(0,30)));
    }catch{}
  }
  function saveVideoProgress(song,media,complete=false,force=false){
    const id=songKey(song);if(!id||!media)return;
    const now=Date.now();
    if(!force&&!complete&&now-lastProgressWrite<2500)return;
    lastProgressWrite=now;
    const duration=Number(media.duration)||0;
    const currentTime=complete&&duration?duration:Math.max(0,Number(media.currentTime)||0);
    if(!complete&&currentTime<1)return;
    const progress=duration>0?Math.max(0,Math.min(1,currentTime/duration)):0;
    const old=readHistoryRecords();
    const previous=old.find(item=>item.id===id);
    const record={
      id,watchedAt:previous?.watchedAt||now,updatedAt:now,
      currentTime,duration,progress
    };
    if(complete||progress>=.95)record.completedAt=now;
    const next=[record,...old.filter(item=>item.id!==id)].slice(0,30);
    try{localStorage.setItem(HISTORY_KEY,JSON.stringify(next))}catch{}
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
    page.addEventListener('click',()=>{konteksPl=mode==='playlist'&&!search?plAktif:null},true);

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
    const continueSongs=readContinueWatching(videos);
    const favoriteSongs=videos.filter(isFavorite);
    const laterSongs=videos.filter(isWatchLater);
    const queuedSongs=readQueue(videos);
    const shortcutBar=text('div','cu-library-shortcuts');
    const shortcut=(key,label,icon,countValue)=>{
      const b=button('', 'cu-library-shortcut',()=>{
        mode=key;plAktif=null;chip='Semua';search=input.value='';draw(true);scrollToEl(null);
      });
      b.dataset.mode=key;
      b.append(text('span','cu-shortcut-icon',icon),text('span','cu-shortcut-label',label),text('span','cu-shortcut-count',String(countValue)));
      shortcutBar.append(b);
    };
    shortcut('home','Semua video','▤',videos.length);
    shortcut('history','Riwayat','◷',recentSongs.length);
    shortcut('favorites','Favorit','♥',favoriteSongs.length);
    shortcut('later','Tonton nanti','',laterSongs.length);
    shortcutBar.lastChild.querySelector('.cu-shortcut-icon').innerHTML=IKON.later;
    shortcut('playlist','Playlist','',semuaPlaylist().length);
    shortcutBar.lastChild.querySelector('.cu-shortcut-icon').innerHTML=IKON.playlist;
    shortcut('queue','Antrean','☷',queuedSongs.length);
    main.append(shortcutBar);

    let historySection=null;
    if(videos.length){
      historySection=text('section','cu-history');
      const historyHead=text('div','cu-history-head');
      historyHead.append(text('h2','','Lanjutkan Menonton'));
      historyHead.append(text('span','cu-history-note',continueSongs.length?continueSongs.length+' sedang berjalan':''));
      const historyTrack=text('div','cu-history-track');
      continueSongs.forEach(({song})=>historyTrack.append(videoCard(song,true,{resume:true})));
      historySection.append(historyHead,historyTrack);main.append(historySection);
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
    sideButton('favorites','♥','Favorit',()=>{mode='favorites';chip='Semua';draw(true);scrollToEl(null)});
    sideButton('later','','Tonton nanti',()=>{mode='later';chip='Semua';draw(true);scrollToEl(null)});
    side.lastChild.firstChild.innerHTML=IKON.later;
    sideButton('playlist','','Playlist',()=>{mode='playlist';plAktif=null;chip='Semua';draw(true);scrollToEl(null)});
    side.lastChild.firstChild.innerHTML=IKON.playlist;
    sideButton('queue','☷','Antrean',()=>{mode='queue';chip='Semua';draw(true);scrollToEl(null)});
    sideButton('collection','▤','Koleksi video',()=>{mode='collection';chip='Semua';draw(true);scrollToEl(null)});
    side.append(text('hr'));
    sideButton('back','♫︎','Kembali ke WAVERA',()=>{if(typeof buka==='function')buka(window.cuTubePreviousView??'beranda')});

    function draw(animate){
      const q=search.trim().toLocaleLowerCase('id');
      const queueNow=readQueue(videos);
      const favoritesNow=videos.filter(isFavorite);
      const laterNow=videos.filter(isWatchLater);
      const plDipilih=mode==='playlist'?semuaPlaylist().find(l=>l.id===plAktif):null;
      const base=plDipilih?videoPlaylist(plDipilih,videos):mode==='history'?recentSongs:mode==='favorites'?favoritesNow:mode==='later'?laterNow:mode==='queue'?queueNow:videos;
      const found=base.filter(CHIPS[chip]).filter(song=>(String(song.title||'')+' '+String(song.artist||'')).toLocaleLowerCase('id').includes(q));
      const home=mode==='home'&&chip==='Semua'&&!q;
      pageHeading.hidden=!videos.length||!!q;
      chips.hidden=!videos.length;
      shortcutBar.hidden=!videos.length||!!q;
      featured.hidden=!home||!videos.length;
      head.hidden=!videos.length||!!q;
      if(historySection)historySection.hidden=!home||!continueSongs.length;
      shortcutBar.querySelectorAll('.cu-library-shortcut').forEach(b=>{
        const key=b.dataset.mode;
        const countValue=key==='home'?videos.length:key==='history'?recentSongs.length:key==='favorites'?favoritesNow.length:key==='later'?laterNow.length:key==='playlist'?semuaPlaylist().length:queueNow.length;
        b.querySelector('.cu-shortcut-count').textContent=String(countValue);
        b.classList.toggle('is-active',key===mode);
      });
      chips.querySelectorAll('.cu-chip').forEach(b=>{const on=b.textContent===chip;b.classList.toggle('is-active',on);b.setAttribute('aria-pressed',on)});
      side.querySelectorAll('.cu-side-item').forEach(b=>b.classList.toggle('is-active',b.dataset.key===mode));
      const titles={home:'Video untukmu',history:'Riwayat tontonan',favorites:'Favorit',later:'Tonton nanti',queue:'Antrean video',collection:'Koleksi video'};
      sectionTitle.textContent=q?'Hasil pencarian':titles[mode]||'Video untukmu';
      count.textContent=found.length+' video';
      headingCount.textContent=videos.length+' video';
      grid.replaceChildren();
      if(mode==='playlist'&&!q){
        const semua=semuaPlaylist();
        sectionTitle.textContent=plDipilih?plDipilih.name:'Playlist';
        count.textContent=plDipilih?found.length+' video':semua.length+' playlist';
        chips.hidden=true;
        if(!plDipilih){
          if(!semua.length){
            const empty=text('div','cu-empty');
            empty.append(text('strong','','Belum ada playlist'),text('p','','Buat playlist di Musik, nanti muncul di sini.'));
            grid.append(empty);
          }
          semua.forEach(l=>{
            const isi=videoPlaylist(l,videos),lewat=l.ids.length-isi.length;
            const kartu=button('','cu-pl-kartu',()=>{plAktif=l.id;draw(true);scrollToEl(null)});
            const gambar=text('span','cu-pl-gambar');
            if(isi[0]){const img=text('img');img.alt='';img.loading='lazy';setThumbnail(img,isi[0]);gambar.append(img)}
            gambar.append(text('span','cu-duration',isi.length+' video'));
            kartu.append(gambar,text('strong','',l.name),text('small','',lewat>0?lewat+' lagu tanpa video':'Playlist Musik'));
            grid.append(kartu);
          });
        }else{
          const bar=text('div','cu-pl-bar');
          bar.append(button('‹ Semua playlist','cu-pl-tombol',()=>{plAktif=null;draw(true)}));
          if(found.length)bar.append(button('▶ Putar semua','cu-pl-tombol utama',()=>{konteksPl=plDipilih.id;openVideo(found[0])}));
          grid.append(bar);
          if(!found.length){const empty=text('div','cu-empty');empty.append(text('strong','','Playlist ini belum punya video'));grid.append(empty)}
          found.forEach(song=>grid.append(videoCard(song)));
        }
      }else if(!videos.length){
        const empty=text('div','cu-discovery-empty cu-empty-copy');
        empty.append(text('h2','','Ruang untuk video musikmu.'));
        grid.append(empty);
      }else if(!found.length){
        const empty=text('div','cu-empty');
        const emptyCopy=mode==='history'?'Belum ada riwayat tonton':mode==='favorites'?'Belum ada video favorit':mode==='later'?'Daftar Tonton Nanti masih kosong':mode==='queue'?'Antrean video masih kosong':'Tidak ada video yang cocok';
        empty.append(text('strong','',emptyCopy));
        if(mode==='favorites'||mode==='later'||mode==='queue')empty.append(text('p','','Tambahkan video dari kartu koleksi atau saat menonton.'));
        grid.append(empty);
      }else found.forEach((song,i)=>{
        const card=videoCard(song, false, {fromQueue:mode==='queue'});
        if(mode==='queue'){
          const ids=queueIds(),position=ids.indexOf(songKey(song));
          const controls=text('div','cu-queue-card-controls');
          const up=button('↑','cu-queue-move',()=>{moveQueue(song,-1);draw(true)});
          up.disabled=position<=0;up.setAttribute('aria-label','Pindahkan ke atas');
          const down=button('↓','cu-queue-move',()=>{moveQueue(song,1);draw(true)});
          down.disabled=position<0||position===ids.length-1;down.setAttribute('aria-label','Pindahkan ke bawah');
          const remove=button('Hapus','cu-queue-remove',()=>{removeFromQueue(song);draw(true);toast('Dihapus dari antrean')});
          controls.append(up,down,remove);card.append(controls);
        }
        card.style.setProperty('--i',Math.min(i,6));grid.append(card);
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

  function libraryAction(song,kind){
    const actions={
      favorite:{key:FAVORITES_KEY,on:IKON.favorite,off:IKON.favorite,labelOn:'Hapus dari Favorit',labelOff:'Simpan ke Favorit'},
      later:{key:LATER_KEY,on:IKON.later,off:IKON.later,labelOn:'Hapus dari Tonton Nanti',labelOff:'Simpan ke Tonton Nanti'},
      queue:{key:QUEUE_KEY,on:'✓',off:IKON.queue,labelOn:'Sudah di antrean',labelOff:'Tambahkan ke antrean'}
    };
    const config=actions[kind];
    const isOn=kind==='favorite'?isFavorite(song):kind==='later'?isWatchLater(song):queueIds().includes(songKey(song));
    const b=button('','cu-card-action cu-action-'+kind,()=>{
      if(kind==='queue'){
        if(addToQueue(song))toast('Ditambahkan ke antrean');
        else toast('Video sudah ada di antrean atau sedang diputar');
      }else{
        const on=toggleStoredSong(config.key,song);
        toast(on?(kind==='favorite'?'Ditambahkan ke Favorit':'Ditambahkan ke Tonton Nanti'):(kind==='favorite'?'Dihapus dari Favorit':'Dihapus dari Tonton Nanti'));
      }
      const current=kind==='favorite'?isFavorite(song):kind==='later'?isWatchLater(song):queueIds().includes(songKey(song));
      b.innerHTML=current?config.on:config.off;
      b.setAttribute('aria-pressed',String(current));
      b.setAttribute('aria-label',current?config.labelOn:config.labelOff);
      b.classList.toggle('is-active',current);
      if(!selected){
        const y=window.scrollY;
        renderCuTube();
        requestAnimationFrame(()=>window.scrollTo(0,y));
      }
    });
    b.innerHTML=isOn?config.on:config.off;
    b.setAttribute('aria-label',isOn?config.labelOn:config.labelOff);
    b.setAttribute('aria-pressed',String(isOn));
    b.title=isOn?config.labelOn:config.labelOff;
    if(isOn)b.classList.add('is-active');
    return b;
  }
  function videoCard(song,compact=false,options={}){
    const card=text('article',compact?'cu-card cu-history-card':'cu-card');
    const cover=button('','cu-thumb',()=>openVideo(song,cover,true,options.resume?{resume:true}:{}));
    const img=text('img');img.loading='lazy';img.alt='';
    setThumbnail(img,song,()=>cover.classList.add('cu-no-thumb'));
    cover.append(img,text('span','cu-duration',safeDuration(song.video_duration)),
      text('span','cu-play-overlay',options.resume?'↻':'▶'));
    const record=progressFor(song);
    if(record&&record.progress>0&&record.progress<.95){
      const progress=text('span','cu-thumb-progress');
      const fill=text('span','cu-thumb-progress-fill');
      fill.style.width=(record.progress*100)+'%';progress.append(fill);cover.append(progress);
    }
    const details=text('div','cu-card-info');
    details.append(text('strong','cu-card-title',song.title||'Tanpa judul'),
      text('span','cu-card-artist',song.artist||'Artis tidak diketahui'));
    const actions=text('div','cu-card-actions');
    actions.append(libraryAction(song,'favorite'),libraryAction(song,'later'),libraryAction(song,'queue'));
    card.append(cover,details,actions);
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

  function openVideo(song,asal,autoplay=true,options={}){
    if(!song||!song.gdrive_id)return;
    if(!navigator.onLine){toast('Video butuh koneksi internet.');return}
    const resume=options===true||!!options?.resume;
    const previous=resume?progressFor(song):null;
    pendingResume=resume&&previous?.currentTime>5?{id:songKey(song),time:previous.currentTime}:null;
    try{if(typeof stopCuplikan==='function')stopCuplikan(false)}catch{}
    try{audio.pause()}catch{}
    stopCuTubeMedia();
    rememberVideo(song,resume);
    removeFromQueue(song);
    transisi(()=>{
      selected=song;autoplayOnOpen=!!autoplay;
      renderCuTube();window.scrollTo(0,0);
    },asal);
  }

  function renderWatch(host,videos){
    // let: saat fullscreen lagu diganti di elemen video yang sama, jadi nilai-nilai ini ikut berubah
    let song,queuedIds,posisiPl,following,nextSong;
    function hitung(){
    song=selected;
    const currentIndex=videos.findIndex(v=>v.gdrive_id===song.gdrive_id);
    const queueAhead=readQueue(videos).filter(v=>songKey(v)!==songKey(song));
    const defaultFollowing=currentIndex<0?[]:[...videos.slice(currentIndex+1),...videos.slice(0,currentIndex)]
      .filter(v=>v.gdrive_id&&songKey(v)!==songKey(song));
    queuedIds=new Set(queueAhead.map(songKey));
    const daftarPl=videoPlaylist(semuaPlaylist().find(l=>l.id===konteksPl),videos);
    posisiPl=daftarPl.findIndex(v=>songKey(v)===songKey(song));
    following=posisiPl>=0?daftarPl.slice(posisiPl+1)
      :[...queueAhead,...defaultFollowing.filter(v=>!queuedIds.has(songKey(v)))].slice(0,10);
    nextSong=following[0]||null;
    }
    hitung();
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
    let shouldAutoplay=autoplayOnOpen;
    autoplayOnOpen=false;
    let resumeState=pendingResume&&pendingResume.id===songKey(song)?pendingResume:null;
    pendingResume=null;
    let resumeSeeking=false;
    const video=text('video','cu-native-video');
    video.setAttribute('aria-label','Video '+(song.title||'CuTube')); // bukan title: supaya tidak muncul gelembung teks saat kursor diam
    video.controls=true;
    video.playsInline=true;
    video.preload='metadata';
    video.setAttribute('playsinline','');
    video.setAttribute('webkit-playsinline','');
    video.controlsList='nodownload';
    video.poster=thumbnailSources(song)[0]||'';
    let streamUrl=STREAM_WORKER+'/video?id='+encodeURIComponent(song.gdrive_id);

    const seekFeedback=text('div','cu-seek-feedback');
    seekFeedback.setAttribute('aria-hidden','true');
    const seekBack=text('span','cu-seek-flash cu-seek-flash-left','−10');
    const seekForward=text('span','cu-seek-flash cu-seek-flash-right','+10');
    seekFeedback.append(seekBack,seekForward);
    let lastTouchTap=null;
    let seekBackTimer=0,seekForwardTimer=0;

    function tampilkanSeek(delta){
      const flash=delta<0?seekBack:seekForward;
      const oldTimer=delta<0?seekBackTimer:seekForwardTimer;
      window.clearTimeout(oldTimer);
      flash.classList.remove('is-visible');
      void flash.offsetWidth;
      flash.classList.add('is-visible');
      const timer=window.setTimeout(()=>flash.classList.remove('is-visible'),620);
      if(delta<0)seekBackTimer=timer;else seekForwardTimer=timer;
    }
    function seekByGesture(delta){
      if(video.readyState<1||!Number.isFinite(video.duration)||video.duration<=0)return;
      const nextTime=Math.max(0,Math.min(video.duration,video.currentTime+delta));
      try{
        video.currentTime=nextTime;
        tampilkanSeek(delta);
      }catch{}
    }
    function arahKetukVideo(event){
      const rect=video.getBoundingClientRect();
      if(!rect.width||!rect.height)return 0;
      const x=event.clientX-rect.left;
      const y=event.clientY-rect.top;
      // Keep the native seek bar and transport controls fully interactive.
      if(y>=rect.height-Math.max(52,rect.height*.16))return 0;
      return x<rect.width/2?-10:10;
    }
    video.addEventListener('dblclick',event=>{
      // Touch devices use pointerup double-tap only; avoid synthetic dblclick double-seeking.
      if(navigator.maxTouchPoints>0)return;
      const delta=arahKetukVideo(event);
      if(!delta)return;
      event.preventDefault();
      event.stopPropagation();
      seekByGesture(delta);
    });
    video.addEventListener('pointerup',event=>{
      if(event.pointerType!=='touch'||!event.isPrimary)return;
      const delta=arahKetukVideo(event);
      if(!delta){lastTouchTap=null;return}
      const now=performance.now();
      if(lastTouchTap&&lastTouchTap.delta===delta&&now-lastTouchTap.at<=330){
        lastTouchTap=null;
        event.preventDefault();
        seekByGesture(delta);
      }else{
        lastTouchTap={delta,at:now};
      }
    },{passive:false});

    const loading=text('div','cu-player-loading');
    loading.setAttribute('role','status');
    loading.setAttribute('aria-label','Video sedang memuat');
    const spinner=text('span','cu-player-spinner');
    spinner.setAttribute('aria-hidden','true');
    const retry=button('Coba lagi','cu-player-retry',()=>loadVideo());
    retry.hidden=true;
    loading.append(spinner,retry);

    let loadTimer=0;
    let autoplayAttempted=false;

    function showLoading(delayed=false){
      loading.hidden=false;
      loading.classList.toggle('is-delayed',delayed);
      spinner.hidden=delayed;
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
        showLoading(true);
        retry.hidden=false;
      },22000);
    }
    function attemptAutoplay(){
      if(!shouldAutoplay||autoplayAttempted||resumeSeeking||video.readyState<2)return;
      autoplayAttempted=true;
      video.play().catch(()=>{
        toast('Video siap diputar. Tekan tombol Play untuk memulai.');
      });
    }
    function applyResume(){
      if(!resumeState||resumeSeeking||video.readyState<1)return;
      const target=Math.min(resumeState.time,Math.max(0,(video.duration||resumeState.time)-2));
      if(target<5)return;
      resumeSeeking=true;
      try{
        video.currentTime=target;
        video.addEventListener('seeked',()=>{
          resumeSeeking=false;
          toast('Dilanjutkan dari '+safeDuration(target));
          attemptAutoplay();
        },{once:true});
      }catch{resumeSeeking=false}
    }
    function loadVideo(){
      window.clearTimeout(loadTimer);
      retry.hidden=true;
      showLoading(false);
      video.src=streamUrl;
      video.load();
      armTimeout();
    }
    const layarPenuh=()=>!!(video.webkitDisplayingFullscreen||document.fullscreenElement||document.webkitFullscreenElement);
    // Ganti lagu tanpa membongkar pemutar, supaya fullscreen tidak tertutup.
    function gantiDiTempat(baru){
      rememberVideo(baru,false);
      removeFromQueue(baru);
      selected=baru;resumeState=null;resumeSeeking=false;lastTouchTap=null;
      hitung();
      shouldAutoplay=true;autoplayAttempted=false;
      video.setAttribute('aria-label','Video '+(song.title||'CuTube')); // bukan title: supaya tidak muncul gelembung teks saat kursor diam
      streamUrl=STREAM_WORKER+'/video?id='+encodeURIComponent(song.gdrive_id);
      video.poster=thumbnailSources(song)[0]||'';
      loadVideo();
      video.play().catch(()=>{});
      player.firstChild.replaceWith(cahaya(song));
      isiInfo();
    }

    video.addEventListener('loadstart',()=>{
      if(video.readyState<1)showLoading(false);
    });
    video.addEventListener('loadedmetadata',()=>{
      applyResume();
      if(!resumeSeeking)hideLoading();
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
    video.addEventListener('timeupdate',()=>saveVideoProgress(song,video));
    video.addEventListener('pause',()=>saveVideoProgress(song,video,false,true));
    video.addEventListener('seeked',()=>saveVideoProgress(song,video,false,true));
    video.addEventListener('waiting',()=>{
      if(!video.paused)showLoading(false);
    });
    video.addEventListener('stalled',()=>{
      if(!video.paused)showLoading(false);
    });
    video.addEventListener('error',()=>{
      window.clearTimeout(loadTimer);
      loadTimer=0;
      showLoading(true);
      retry.hidden=false;
    });
    video.addEventListener('ended',()=>{
      saveVideoProgress(song,video,true,true);
      if(!nextSong)return;
      if(layarPenuh()&&navigator.onLine)gantiDiTempat(nextSong);
      else openVideo(nextSong,null,true);
    });

    activeMedia=video;
    frame.append(video,seekFeedback,loading);

    player.append(cahaya(song),frame);
    const title=text('div','cu-video-heading');
    const watchActions=text('div','cu-watch-actions');
    left.append(player,title,watchActions);

    const right=text('aside','cu-watch-side');
    const next=text('section','cu-next-panel');
    const nextHead=text('h2','');
    next.append(nextHead);
    const nextList=text('div','cu-next-list');
    function isiInfo(){
    title.replaceChildren(text('h1','',song.title||'Tanpa judul'),
      text('p','',song.artist||'Artis tidak diketahui'));
    watchActions.replaceChildren(libraryAction(song,'favorite'),libraryAction(song,'later'));
    nextHead.textContent=posisiPl>=0?'Berikutnya di '+semuaPlaylist().find(l=>l.id===konteksPl).name:'Video Berikutnya';
    nextList.replaceChildren();
    if(!following.length)nextList.append(text('p','cu-muted','Belum ada video lain.'));
    for(const item of following){
      const row=button('','cu-next-item',()=>openVideo(item,row.querySelector('img')));
      const image=text('img');image.loading='lazy';image.alt='';setThumbnail(image,item);
      const info=text('span','cu-next-info');
      info.append(text('strong','',item.title||'Tanpa judul'),
        text('small','',item.artist||'Artis tidak diketahui'));
      if(queuedIds.has(songKey(item)))info.append(text('em','cu-queue-label','Antrean'));
      row.append(image,info,text('span','cu-next-arrow','›'));nextList.append(row);
    }
    }
    isiInfo();
    next.append(nextList);right.append(next);
    grid.append(left,right);page.append(grid);host.append(page);
    // HP: video menempel di atas saat daftar digulir; saat menempel cahayanya diredupkan
    new IntersectionObserver(([e])=>player.classList.toggle('menempel',!e.isIntersecting)).observe(top);

    // Safari/iOS needs the media element attached before its source is assigned.
    video.src=streamUrl;
    video.load();
    armTimeout();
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
  addEventListener('pagehide',()=>{
    if(activeMedia&&selected)saveVideoProgress(selected,activeMedia,false,true);
  });
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='hidden'&&activeMedia&&selected)saveVideoProgress(selected,activeMedia,false,true);
  });

  window.renderCuTube=renderCuTube;
  window.openCuTubeVideo=openVideo;
  window.cuTubeSetVideos=list=>{pakaiDaftar(list);renderCuTube()};
  window.cuTubeVideoActive=()=>!!selected;
  window.cuTubeKembali=()=>!!kembaliCari?.();
  // Daftar video disusun saat senggang supaya tab CuTube terbuka tanpa jeda.
  let jadwal=0;
  function siapkan(){
    clearTimeout(jadwal);
    jadwal=setTimeout(()=>{
      const host=root();
      if(!host||host.firstChild||!daftarVideo.length||(typeof view!=='undefined'&&view==='cutube'))return;
      renderCuTube();host.hidden=true;
      [...host.querySelectorAll('img')].slice(0,6).forEach(i=>{new Image().src=i.src});
    },600);
  }
  window.closeCuTube=()=>{
    stopCuTubeMedia();
    const host=root();
    if(selected||kembaliCari){
      selected=null;kembaliCari=null;document.body.classList.remove('cu-cari');
      host?.replaceChildren();
    }
    siapkan();
  };
  muatVideo().then(siapkan);
  addEventListener('online',muatVideo);
})();
