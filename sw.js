const C='wavera-v159', M='laguku-musik', G='wavera-sampul', F=['./','index.html','native.js?v=158','app.js?v=159','animasi.js?v=157','tampilan.js?v=157','tampilan.css?v=157','playlist.js?v=157','playlist.css?v=157','jelajah.js?v=157','jelajah.css?v=157','cutube.js?v=158','akun.js?v=157','bareng.js?v=157','sambung.js?v=157','cutube.css?v=157','wavera.css?v=157','wavera-motion.css?v=157','native-edge.css?v=158','manifest.json','bank.json','video.json','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(C).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))))});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==C&&k!==M&&k!==G).map(k=>caches.delete(k)))).then(()=>clients.claim())));
async function musik(req){
  const c=await caches.open(M), r=await c.match(req.url,{ignoreVary:true});
  if(!r)return fetch(req); // belum tersimpan: streaming langsung, penyimpanan diurus app.js
  const m=/bytes=(\d*)-(\d*)/.exec(req.headers.get('range')||''); if(!m)return r;
  const b=await r.blob();
  const awal=m[1]?+m[1]:b.size-m[2], akhir=m[1]&&m[2]?Math.min(+m[2],b.size-1):b.size-1;
  return new Response(b.slice(awal,akhir+1),{status:206,headers:{'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Content-Length':akhir-awal+1,'Content-Range':`bytes ${awal}-${akhir}/${b.size}`}});
}
// sampul: tampil langsung dari simpanan (tetap ada setelah versi baru), diperbarui diam-diam
async function gambar(e){
  const c=await caches.open(G), r=await c.match(e.request);
  const baru=fetch(e.request).then(x=>{if(x.ok)c.put(e.request,x.clone());return x});
  if(!r)return baru;
  e.waitUntil(baru.catch(()=>{}));
  return r;
}
self.addEventListener('fetch',e=>{
  const p=new URL(e.request.url).pathname;
  if(/\.mp3$/i.test(p))return e.respondWith(musik(e.request));
  if(p.includes('/sampul/'))return e.respondWith(gambar(e));
  if(p.endsWith('bank.json')||p.endsWith('video.json')){
    const jaringan=()=>fetch(e.request,{signal:AbortSignal.timeout(4000)}).then(r=>{if(r.ok){const s=r.clone();caches.open(C).then(c=>c.put(e.request,s))}return r}).catch(()=>caches.match(e.request));
    // 'no-cache' = aplikasi sengaja minta yang terbaru; selain itu pakai simpanan dulu supaya buka cepat
    return e.respondWith(e.request.cache==='no-cache'?jaringan():caches.match(e.request).then(r=>r||jaringan()));
  }
  if(e.request.mode==='navigate')return e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).catch(()=>caches.match('index.html'))));
  e.respondWith(caches.match(e.request).then(r=>r||fetch(e.request)));
});
