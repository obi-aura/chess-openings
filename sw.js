const C='co-VERSION', DATA='co-data';
const PAGE=['./','index.html','app.js','chess.js','manifest.json'], BIG=['stockfish.js','stockfish.wasm','book.bin'];
self.addEventListener('install',e=>e.waitUntil((async()=>{
  await (await caches.open(C)).addAll(PAGE.map(u=>new Request(u,{cache:'reload'})));
  const data=await caches.open(DATA);
  for(const f of BIG){ if(await data.match(f))continue;
    const old=await caches.match(f); if(old)await data.put(f,old); else await data.add(f); }
  await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(caches.keys()
  .then(k=>Promise.all(k.filter(n=>n.startsWith('co-')&&n!=C&&n!=DATA).map(n=>caches.delete(n))))
  .then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const big=BIG.some(f=>new URL(e.request.url).pathname.endsWith('/'+f));
  const saved=()=>caches.match(e.request,{ignoreSearch:true});
  // large files: saved copy first. Page files: newest from the network, saved copy when offline
  e.respondWith(big?saved().then(r=>r||fetch(e.request)):fetch(e.request,{cache:'no-cache'}).then(r=>r.ok?r:saved()).catch(saved));
});
