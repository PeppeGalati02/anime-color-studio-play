const CACHE='anime-color-v4-public-kanji';
const SHELL=['./','./index.html','./style.css','./app.js','./wheel.js','./cloud-config.js','./cloud-sync.mjs','./manifest.webmanifest','./artworks.json','./assets/icon-kanji-180.png','./assets/icon-kanji-192.png','./assets/icon-kanji-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(async c=>{for(const path of SHELL)try{await c.add(new Request(path,{cache:'reload'}))}catch{};await self.skipWaiting()})));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE&&k.startsWith('anime-color-')).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url),scope=new URL(self.registration.scope);
 if(e.request.method!=='GET'||u.origin!==scope.origin||!u.pathname.startsWith(scope.pathname)||u.pathname.includes('/api/'))return;
 const path=u.pathname.slice(scope.pathname.length),staticAsset=path.startsWith('assets/')&&/\.png$/.test(path),shell=SHELL.includes('./'+path)||e.request.mode==='navigate';
 if(!shell&&!staticAsset)return;
 e.respondWith((async()=>{const cache=await caches.open(CACHE);if(staticAsset){const cached=await cache.match(e.request);if(cached)return cached}
  try{const response=await fetch(e.request,{cache:shell?'no-cache':'default'});if(response.ok&&!response.redirected)await cache.put(e.request,response.clone());return response}catch{const cached=await cache.match(e.request);return cached||Response.error()}
 })());
});
