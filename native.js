// Android-native adapters for WAVERA. Web/PWA keeps its existing behavior.
(()=>{
  const C=window.Capacitor;
  if(!C?.isNativePlatform?.())return;

  const root=document.documentElement;
  root.classList.add('app-android');

  // Android draws the WebView behind transparent system bars. Read actual
  // window insets from the small native bridge, then expose them as CSS vars.
  const applyInsets=value=>{
    if(!value||typeof value!=='object')return;
    for(const side of ['top','right','bottom','left']){
      const n=Number(value[side]);
      if(Number.isFinite(n)&&n>=0)root.style.setProperty('--wv-safe-'+side,n+'px');
    }
  };
  window.WAVERAInsetsUpdated=applyInsets;
  const syncInsets=()=>{
    try{
      const raw=window.WAVERAAndroid?.getInsets?.();
      if(raw)applyInsets(JSON.parse(raw));
    }catch{}
  };
  syncInsets();
  addEventListener('resize',syncInsets,{passive:true});
  addEventListener('orientationchange',()=>setTimeout(syncInsets,100),{passive:true});
  document.addEventListener('DOMContentLoaded',syncInsets,{once:true});

  const MS=C.Plugins?.MediaSession;
  if(!MS)return;
  const aman=p=>{try{p?.catch?.(()=>{})}catch{}};
  // The HTML audio element remains the single playback source. Mirror its
  // metadata, state, and actions to Android's media notification / lock screen.
  let meta=null, keadaan='none';
  const sesi={
    get metadata(){return meta},
    set metadata(m){
      meta=m;
      if(m)aman(MS.setMetadata({
        title:m.title||'',artist:m.artist||'',album:m.album||'',
        artwork:[...(m.artwork||[])].map(a=>({...a,src:new URL(a.src,location.href).href}))
      }));
    },
    get playbackState(){return keadaan},
    set playbackState(v){keadaan=v;aman(MS.setPlaybackState({playbackState:v}))},
    setActionHandler(action,handler){aman(MS.setActionHandler({action},handler?d=>handler(d):null))},
    setPositionState(s){if(s)aman(MS.setPositionState(s))}
  };
  try{
    Object.defineProperty(navigator,'mediaSession',{configurable:true,get:()=>sesi});
    window.MediaMetadata=class{constructor(x){Object.assign(this,x)}};
  }catch{}

  addEventListener('DOMContentLoaded',()=>{
    if(typeof audio!=='undefined'){
      audio.addEventListener('playing',()=>{sesi.playbackState='playing'});
      audio.addEventListener('pause',()=>{sesi.playbackState='paused'});
    }
    // Google OAuth rejects embedded WebViews; keep the unavailable sign-in
    // option hidden only inside the native Android shell.
    const sembunyikan=()=>document.querySelectorAll('#gerbang button').forEach(b=>{
      if(b.textContent==='Continue with Google'){
        b.hidden=true;
        if(b.previousElementSibling?.textContent==='or')b.previousElementSibling.hidden=true;
      }
    });
    new MutationObserver(sembunyikan).observe(document.body,{childList:true,subtree:true});
  });
})();
