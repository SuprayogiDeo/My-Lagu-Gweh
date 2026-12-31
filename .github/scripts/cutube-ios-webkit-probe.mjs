import assert from 'node:assert/strict';
import { chromium, webkit, devices } from 'playwright';

const WORKER='https://wavera-cutube-stream.mycutubes.workers.dev';
const APP='https://suprayogideo.github.io';
const videos=[
  {title:'Yellow',artist:'Coldplay',id:'1x-swdokHqm5aGU1bktfvWkaJqT6itv1S'},
  {title:'505',artist:'Arctic Monkeys',id:'1o4BIeSGPwQIhA_nOEHZUqqWPPQu9Qts4'}
];

async function run(engine,name,video,crossOrigin){
  const browser=await engine.launch({headless:true});
  try{
    const context=await browser.newContext({
      viewport:{width:390,height:844},
      isMobile:true,
      hasTouch:true,
      deviceScaleFactor:3,
      ...(name==='WebKit iPhone'?{defaultBrowserType:'webkit'}:{})
    });
    const page=await context.newPage();
    // Media requests must originate from the real WAVERA origin, not about:blank
    // (which has Origin: null and correctly fails the Worker allowlist).
    await page.goto(APP+'/My-Lagu-Gweh/',{waitUntil:'domcontentloaded',timeout:60000});
    const network=[];
    const consoleErrors=[];
    page.on('request',async req=>{
      if(req.url().includes('/video?id=')){
        const headers=await req.allHeaders();
        network.push({type:'request',range:headers.range||null,origin:headers.origin||null,accept:headers.accept||null});
      }
    });
    page.on('response',res=>{
      if(res.url().includes('/video?id=')){
        const h=res.headers();
        network.push({type:'response',status:res.status(),headers:{
          contentType:h['content-type'],contentLength:h['content-length'],contentRange:h['content-range'],
          acceptRanges:h['accept-ranges'],disposition:h['content-disposition'],accessControl:h['access-control-allow-origin']
        }});
      }
    });
    page.on('requestfailed',req=>{
      if(req.url().includes('/video?id='))network.push({type:'failed',failure:req.failure()?.errorText});
    });
    page.on('console',msg=>{if(msg.type()==='error')consoleErrors.push(msg.text())});
    const result=await page.evaluate(async ({src,crossOrigin})=>{
      const v=document.createElement('video');
      v.controls=true;v.playsInline=true;v.preload='metadata';
      if(crossOrigin!==null)v.crossOrigin=crossOrigin;
      document.body.append(v);
      const events=[];
      for(const e of ['loadstart','loadedmetadata','loadeddata','canplay','playing','waiting','stalled','suspend','error','abort','emptied'])v.addEventListener(e,()=>events.push(e));
      v.src=src;v.load();
      const started=Date.now();
      while(Date.now()-started<50000&&v.readyState<1&&!v.error)await new Promise(r=>setTimeout(r,100));
      const meta={
        ready: v.readyState>=1,
        readyState:v.readyState,
        networkState:v.networkState,
        duration:Number.isFinite(v.duration)?v.duration:null,
        width:v.videoWidth,height:v.videoHeight,
        error:v.error?{code:v.error.code,message:v.error.message}:null,
        currentSrc:v.currentSrc,events
      };
      if(meta.ready&&!v.error){
        const canStart=Date.now();
        while(Date.now()-canStart<15000&&v.readyState<3&&!v.error)await new Promise(r=>setTimeout(r,100));
        meta.canPlay=v.readyState>=3;
        meta.readyStateAfterCanPlay=v.readyState;
        if(meta.canPlay&&!v.error){
          try{
            await v.play();meta.playPromise='resolved';
            await new Promise(r=>setTimeout(r,1800));
            meta.playing=!v.paused;
            v.pause();
          }catch(e){meta.playPromise=String(e);meta.playing=false}
        }
      }
      meta.events=[...events];
      return meta;
    },{src:WORKER+'/video?id='+encodeURIComponent(video.id),crossOrigin});
    const hydrated=[];
    for(const entry of network)hydrated.push(entry);
    const report={browser:name,video:video.title,crossOrigin,result,network:hydrated,consoleErrors};
    console.log(JSON.stringify(report));
    return report;
  }finally{await browser.close()}
}

const rangeDiagnostics=[];
for(const range of ['bytes=0-1','bytes=0-1023','bytes=-512']){
  const response=await fetch(WORKER+'/video?id='+encodeURIComponent(videos[0].id),{
    headers:{Range:range,Origin:APP}
  });
  const item={
    range,status:response.status,
    contentType:response.headers.get('content-type'),
    contentLength:response.headers.get('content-length'),
    contentRange:response.headers.get('content-range'),
    acceptRanges:response.headers.get('accept-ranges')
  };
  if(range==='bytes=0-1'&&response.ok){
    const bytes=await response.arrayBuffer();item.receivedBytes=bytes.byteLength;
  }else if(response.body){
    const reader=response.body.getReader();
    try{const part=await reader.read();item.firstChunkBytes=part.value?.byteLength||0;}
    finally{await reader.cancel().catch(()=>{});}
  }
  rangeDiagnostics.push(item);
}
console.log('RANGE_DIAGNOSTICS '+JSON.stringify(rangeDiagnostics));

const headResponse=await fetch(WORKER+'/video?id='+encodeURIComponent(videos[0].id),{
  method:'HEAD',headers:{Origin:APP}
});
console.log('HEAD_DIAGNOSTIC '+JSON.stringify({
  status:headResponse.status,
  contentType:headResponse.headers.get('content-type'),
  contentLength:headResponse.headers.get('content-length'),
  acceptRanges:headResponse.headers.get('accept-ranges'),
  contentRange:headResponse.headers.get('content-range')
}));

const all=[];
for(const video of videos){
  all.push(await run(chromium,'Chromium',video,null));
  all.push(await run(webkit,'WebKit iPhone',video,null));
  all.push(await run(webkit,'WebKit iPhone',video,'anonymous'));
}

const appBrowser=await webkit.launch({headless:true});
const appContext=await appBrowser.newContext({
  ...devices['iPhone 13'],
  serviceWorkers:'block'
});
const appPage=await appContext.newPage();
// lewati halaman login
await appContext.addInitScript(()=>localStorage.setItem('sudahMasuk','true'));
const appNetwork=[];
appPage.on('request',async req=>{
  if(req.url().includes('/video?id=')){
    const h=await req.allHeaders();
    appNetwork.push({type:'request',range:h.range||null,origin:h.origin||null,accept:h.accept||null});
  }
});
appPage.on('response',res=>{
  if(res.url().includes('/video?id=')){
    const h=res.headers();
    appNetwork.push({type:'response',status:res.status(),contentType:h['content-type'],contentLength:h['content-length'],contentRange:h['content-range']});
  }
});
appPage.on('requestfailed',req=>{
  if(req.url().includes('/video?id='))appNetwork.push({type:'failed',failure:req.failure()?.errorText});
});
const appUrl='https://suprayogideo.github.io/My-Lagu-Gweh/';
let appReady=false;
for(let attempt=0;attempt<24;attempt++){
  await appPage.goto(appUrl+'?webkit-ios-probe='+Date.now(),{waitUntil:'domcontentloaded',timeout:60000});
  appReady=await appPage.evaluate(async()=>{
    try{
      const html=await (await fetch('index.html?probe='+Date.now(),{cache:'no-store'})).text();
      const js=await (await fetch('cutube.js?probe='+Date.now(),{cache:'no-store'})).text();
      const appVersion=html.match(/<script[^>]*src=["']app[.]js[?]v=(\d+)["']/i)?.[1]||'';
      const cutubeVersion=html.match(/<script[^>]*src=["']cutube[.]js[?]v=(\d+)["']/i)?.[1]||'';
      const cacheVersion=html.match(/<script[^>]*src=["']cutube[.]js[?]v=(\d+)["']/i)?.[1]||'';
      const sw=await (await fetch('sw.js?probe='+Date.now(),{cache:'no-store'})).text();
      return Boolean(appVersion&&cutubeVersion&&appVersion===cutubeVersion&&cacheVersion
        && sw.includes('wavera-v'+cacheVersion)
        && html.includes('cutube.js?v='+cutubeVersion)
        && js.includes('Safari/iOS needs the media element attached')
        && typeof window.cuTubeSetVideos==='function'
        && typeof window.openCuTubeVideo==='function');
    }catch{return false}
  });
  if(appReady)break;
  await appPage.waitForTimeout(10000);
}
assert(appReady,'The updated iOS-compatible CuTube frontend has not been published yet.');
await appPage.locator('nav button[data-tab="cutube"]').click();
await appPage.waitForFunction(()=>document.body.classList.contains('cu-active'));
const appSongs=[
  {id:'yellow-ios-probe',title:'Yellow',artist:'Coldplay',album:'Parachutes',pop:100,gdrive_id:'1x-swdokHqm5aGU1bktfvWkaJqT6itv1S',youtube_id:'ejgHw50M_Ck',video_duration:267,url:'https://example.test/yellow.mp3',isBank:true},
  {id:'505-ios-probe',title:'505',artist:'Arctic Monkeys',album:'Favourite Worst Nightmare',pop:90,gdrive_id:'1o4BIeSGPwQIhA_nOEHZUqqWPPQu9Qts4',youtube_id:'CKI8iQTgZKU',video_duration:252,url:'https://example.test/505.mp3',isBank:true}
];
const appResults=[];
for(const song of appSongs){
  await appPage.evaluate(({songs,selected})=>{
    window.cuTubeSetVideos(songs);
    window.openCuTubeVideo(selected);
  },{songs:appSongs,selected:song});
  await appPage.locator('#cutubeRoot .cu-player-frame video').waitFor({state:'attached',timeout:15000});
  await appPage.waitForFunction(()=>{
    const video=document.querySelector('#cutubeRoot .cu-player-frame video');
    return video&&(video.readyState>=1||video.error);
  },null,{timeout:60000});
  const result=await appPage.locator('#cutubeRoot .cu-player-frame video').evaluate(video=>({
    readyState:video.readyState,
    duration:Number.isFinite(video.duration)?video.duration:null,
    width:video.videoWidth,height:video.videoHeight,
    error:video.error?{code:video.error.code,message:video.error.message}:null,
    source:video.currentSrc,
    attached:video.isConnected,
    events:video.__probeEvents||[]
  }));
  appResults.push({title:song.title,result});
  if(result.error||result.readyState<1){
    console.log('APP_WEBKIT_FAILED '+JSON.stringify({title:song.title,result,network:appNetwork}));
    break;
  }
}
console.log('APP_WEBKIT_RESULTS '+JSON.stringify({userAgent:await appPage.evaluate(()=>navigator.userAgent),results:appResults,network:appNetwork}));
assert(appResults.length===2&&appResults.every(x=>x.result.readyState>=1&&!x.result.error),
  'The published CuTube Watch View did not load Yellow and 505 in an iPhone WebKit context.');
await appContext.close();
await appBrowser.close();

const corsResults=all.filter(x=>x.crossOrigin==='anonymous');
assert(corsResults.length===2&&corsResults.every(x=>x.result.ready&&x.result.canPlay&&!x.result.error),
  'CORS-enabled media requests must load when initiated from the published WAVERA origin.');
const yellow=all.filter(x=>x.video==='Yellow'&&x.browser==='WebKit iPhone');
assert(yellow.some(x=>x.result.ready&&x.result.canPlay&&!x.result.error),
  'Yellow must reach canplay in WebKit.');
console.log('Chromium, WebKit and same-origin CORS media probes passed.');
