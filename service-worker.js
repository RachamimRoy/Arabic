const CACHE_NAME='qawaem-v20.51';
const APP_SHELL=['./','./index.html','./styles.css?v=20.51','./app.js?v=20.51','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./icons/icon-maskable-512.png','./icons/settings.png','./upload/image(43).png','./upload/image(44).png','./fonts/fredoka-hebrew-400-normal.woff2','./fonts/fredoka-hebrew-500-normal.woff2','./fonts/fredoka-hebrew-600-normal.woff2','./fonts/fredoka-latin-400-normal.woff2','./fonts/fredoka-latin-500-normal.woff2','./fonts/fredoka-latin-600-normal.woff2','./fonts/rubik-arabic-400-normal.woff2','./fonts/rubik-arabic-600-normal.woff2'];

self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE_NAME).then(cache=>cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE_NAME).map(key=>caches.delete(key)))));
  self.clients.claim();
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  const url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin)return;
  const scope=new URL(self.registration.scope);
  const isAudio=url.pathname.startsWith(scope.pathname+'audio/');
  const acceptsHtml=request.mode==='navigate'||request.headers.get('accept')?.includes('text/html');
  if(isAudio||acceptsHtml){
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE_NAME);
      try{
        const response=await fetch(new Request(request,{cache:'no-cache'}));
        if(response.ok&&response.status===200)await cache.put(request,response.clone());
        return response;
      }catch(error){
        const cached=await cache.match(request);
        if(cached)return cached;
        if(acceptsHtml&&(url.pathname===scope.pathname||url.pathname===scope.pathname+'index.html')){
          const shell=await cache.match('./index.html');
          if(shell)return shell;
        }
        throw error;
      }
    })());
    return;
  }
  event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{
    if(response.ok&&response.status===200){const copy=response.clone();caches.open(CACHE_NAME).then(cache=>cache.put(request,copy))}
    return response;
  })));
});
