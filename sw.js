// Al cambiar cualquier archivo, sube este número para que los celulares reciban la versión nueva.
const V='ventas-4';
const FILES=['./','index.html','style.css','app.js','mascota.js','manifest.webmanifest','figtree.woff2','gabarito.woff2','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('ventas-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;
  e.respondWith(caches.open(V).then(async c=>(await c.match(e.request.mode==='navigate'?'index.html':e.request,{ignoreSearch:true}))||fetch(e.request)));
});
