const CACHE='kibotos-shell-k06f-review-fix-01',FILES=['./','index.html','styles.css','src/app.mjs','src/export-docx.mjs','vendor/jszip.min.js','vendor/THIRD-PARTY-NOTICES.txt','fonts/OFL.txt','docs/FUENTES-Y-PRIVACIDAD.md','src/model.mjs','src/corpus-units.mjs','src/annotation-alignment.mjs','src/analysis-records.mjs','src/analysis-store.mjs','src/grammar-search.mjs','data/grammar-taxonomy.json','src/analysis-backup.mjs','src/analysis-archive.mjs','src/notebooks-model.mjs','src/notebooks-store.mjs','src/external-annotations.mjs','data/annotated-source-inventory.json','src/teacher-readings.mjs','src/pau-cv.mjs','src/exam-selection.mjs','src/editorial-update.mjs','src/workspace-session.mjs','src/workspace-layout.mjs','src/workspace-store.mjs','src/workspace-transition.mjs','src/workspace-editor.mjs','src/academic-backup.mjs','src/bank-partial.mjs','src/tag-exchange.mjs','src/docx-zip.mjs','src/teacher-docx.mjs','src/pau-archive.mjs','data/pau/cv-profiles.json','data/pau/cv-archive-inventory.json','src/library.mjs','src/library-source.mjs','src/collections-model.mjs','data/catalog.json','manifest.webmanifest','icon.svg','icons/apple-touch-icon.png','icons/icon-192.png','icons/icon-512.png','icons/favicon-48.png','fonts/gentium-book-plus-greek-400-normal.woff2','fonts/gentium-book-plus-greek-ext-400-normal.woff2','fonts/gentium-book-plus-latin-400-normal.woff2'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'}))))));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('kibotos-shell-')&&k!==CACHE)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener('message',e=>{
 if(e.data?.type!=='ACTIVATE_IF_SOLE_CLIENT'&&e.data!=='SKIP_WAITING')return;
 e.waitUntil((async()=>{
  const scope=new URL(self.registration.scope);
  const clients=(await self.clients.matchAll({type:'window',includeUncontrolled:true})).filter(c=>{const url=new URL(c.url);return url.origin===scope.origin&&url.pathname.startsWith(scope.pathname);});
  const reply=x=>{if(e.ports[0])e.ports[0].postMessage(x);};
  if(clients.length!==1||clients[0].id!==e.source?.id){
   reply({ok:false,reason:'Cierra las otras pestañas de Kibotos antes de activar la actualización; no se ha recargado ninguna.'});return;
  }
  reply({ok:true});await self.skipWaiting();
 })());
});
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;e.respondWith((async()=>{const cache=await caches.open(CACHE);const scope=new URL(self.registration.scope),url=new URL(e.request.url),index=new URL('index.html',scope);if(e.request.mode==='navigate'&&(url.pathname===scope.pathname||url.pathname===index.pathname)){const shell=await cache.match(index.href);if(shell)return shell;}const cached=await cache.match(e.request);if(cached)return cached;if(url.pathname.startsWith(new URL('library/',scope).pathname)){const library=await caches.open('kibotos-library-v1'),edition=await library.match(e.request);if(edition)return edition;}return await fetch(e.request);})());});
