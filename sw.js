const prefix='remote:'+self.registration.scope,cache=prefix+'v4.2'
const assets=['./','./index.html','./style.css','./controls.css','./remote.css','./app.js','./controls.js','./gallery.js','./remote.js','./icons.js','./jsQR.js','./qr.js','./manifest.webmanifest','./art.png','./waves.svg','./icon.png','./apple.png','./mark.svg']
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(assets.map(path=>new Request(new URL(path+'?ata=042',self.registration.scope),{cache:'reload'})))).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return
 const path=new URL(e.request.url).pathname.slice(new URL(self.registration.scope).pathname.length)
 if(!assets.includes('./'+path))return
 e.respondWith(caches.open(cache).then(async c=>await c.match(e.request,{ignoreSearch:true})||fetch(e.request)))
})
