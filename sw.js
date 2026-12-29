const C='wavera-v133', M='laguku-musik', F=['./','index.html','app.js?v=133','animasi.js','tampilan.js','tampilan.css','playlist.js','playlist.css','jelajah.js','jelajah.css','cutube.js?v=133','cutube.css','wavera.css','wavera-motion.css','manifest.json','bank.json','video.json','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C&&k!==M).map(k=>caches.delete(k)))).then(()=>clients.claim())));
async function musik(req){
  const c=await caches.open(M), r=await c.match(req.url,{ignoreVary:true});
  if(!r)return fetch(req); // belum tersimpan: streaming langsung, penyimpanan diurus app.js
  const m=/bytes=(\d*)-(\d*)/.exec(req.headers.get('range')||''); if(!m)return r;
  const b=await r.blob();
  const awal=m[1]?+m[1]:b.size-m[2], akhir=m[1]&&m[2]?Math.min(+m[2],b.size-1):b.size-1;
  return new Response(b.slice(awal,akhir+1),{status:206,headers:{'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Content-Length':akhir-awal+1,'Content-Range':`bytes ${awal}-${akhir}/${b.size}`}});
}
self.addEventListener('fetch',e=>{
  const p=new URL(e.request.url).pathname;
  if(/\.mp3$/i.test(p))return e.respondWith(musik(e.request));
  if(p.endsWith('bank.json')||p.endsWith('video.json'))return e.respondWith(fetch(e.request,{signal:AbortSignal.timeout(4000)}).then(r=>{if(r.ok){const s=r.clone();caches.open(C).then(c=>c.put(e.request,s))}return r}).catch(()=>caches.match(e.request)));
  if(e.request.mode==='navigate')return e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).catch(()=>caches.match('index.html'))));
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
});
