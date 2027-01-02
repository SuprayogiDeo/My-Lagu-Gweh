// Hanya berjalan di aplikasi Android; di web biasa berkas ini tidak melakukan apa-apa.
(()=>{
  const C=window.Capacitor;
  if(!C?.isNativePlatform?.())return;
  document.documentElement.classList.add('app-android');
  const MS=C.Plugins?.MediaSession;
  if(!MS)return;
  const aman=p=>{try{p?.catch?.(()=>{})}catch{}};
  // WebView Android tidak punya Media Session: diteruskan ke notifikasi sistem
  let meta=null, keadaan='none';
  const sesi={
    get metadata(){return meta},
    set metadata(m){meta=m;if(m)aman(MS.setMetadata({title:m.title||'',artist:m.artist||'',album:m.album||'',artwork:[...(m.artwork||[])].map(a=>({...a,src:new URL(a.src,location.href).href}))}))},
    get playbackState(){return keadaan},
    set playbackState(v){keadaan=v;aman(MS.setPlaybackState({playbackState:v}))},
    setActionHandler(action,handler){aman(MS.setActionHandler({action},handler?d=>handler(d):null))},
    setPositionState(s){if(s)aman(MS.setPositionState(s))}
  };
  Object.defineProperty(navigator,'mediaSession',{configurable:true,get:()=>sesi});
  window.MediaMetadata=class{constructor(x){Object.assign(this,x)}};
  addEventListener('DOMContentLoaded',()=>{
    audio.addEventListener('playing',()=>{sesi.playbackState='playing'});
    audio.addEventListener('pause',()=>{sesi.playbackState='paused'});
    // login Google belum tersedia di aplikasi (Google menolaknya di dalam WebView)
    const sembunyikan=()=>document.querySelectorAll('#gerbang button').forEach(b=>{if(b.textContent==='Continue with Google'){b.hidden=true;if(b.previousElementSibling?.textContent==='or')b.previousElementSibling.hidden=true}});
    new MutationObserver(sembunyikan).observe(document.body,{childList:true,subtree:true});
  });
})();
