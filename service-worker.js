const CACHE_NAME='qawaem-v21.02';
const APP_SHELL=['./ui-sounds.js?v=21.02','./sounds/positive.mp3','./sounds/negative.mp3','./sounds/complete.mp3','./sounds/level.mp3','./','./index.html','./styles.css?v=21.02','./app.js?v=21.02','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/settings.png','./upload/image(43).png','./upload/image(44).png','./fonts/fredoka-hebrew-400-normal.woff2','./fonts/fredoka-hebrew-500-normal.woff2','./fonts/fredoka-hebrew-600-normal.woff2','./fonts/fredoka-latin-400-normal.woff2','./fonts/fredoka-latin-500-normal.woff2','./fonts/fredoka-latin-600-normal.woff2','./fonts/google-sans-400-arabic.woff2','./fonts/google-sans-600-arabic.woff2','./fonts/google-sans-700-arabic.woff2'];

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE_NAME).map(key=>caches.delete(key)))));
  self.clients.claim();
});

self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||new URL(event.request.url).origin!==self.location.origin)return;
  const acceptsHtml=event.request.mode==='navigate'||event.request.headers.get('accept')?.includes('text/html');
  if(acceptsHtml){
    event.respondWith(fetch(event.request).then(response=>{
      const copy=response.clone();
      caches.open(CACHE_NAME).then(cache=>cache.put('./index.html',copy));
      return response;
    }).catch(()=>caches.match('./index.html')));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request).then(response=>{
    if(response.ok){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(event.request,copy))}
    return response;
  })));
});
