import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright';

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
const yellow=all.filter(x=>x.video==='Yellow'&&x.browser==='WebKit iPhone');
if(!yellow.some(x=>x.result.ready&&x.result.canPlay)){
  console.log('DIAGNOSIS: Yellow did not reach canplay in WebKit. Inspect HTTP range/CORS/network diagnostics above.');
} else {
  console.log('WebKit was able to load Yellow through the Cloudflare streaming Worker.');
}
