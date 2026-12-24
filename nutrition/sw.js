// Offline start: own files network first, cache as the fallback. Open Food Facts and Google are never touched here.
const VERSION='kogsnutrition-2026-12-24-5';
const FILES=['./','index.html','style.css','generic-foods.js','departments.js','samples.js','core.js','receipt.js','off.js','sync.js','store.js','scan.js','app.js','boot.js',
  'views/parts.js','views/food.js','views/today.js','views/scanner.js','views/pantry.js','views/receipt.js','views/cook.js','views/cooking.js','views/shopping.js','views/week.js','views/setup.js','views/syncing.js','views/more.js',
  'fonts/poppins-latin-400.woff2','fonts/poppins-latin-500.woff2','fonts/poppins-latin-600.woff2','fonts/poppins-latin-700.woff2','fonts/poppins-latin-ext-400.woff2','fonts/poppins-latin-ext-500.woff2','fonts/poppins-latin-ext-600.woff2','fonts/poppins-latin-ext-700.woff2','manifest.webmanifest','icon-180.png','icon-192.png'];
const READER=['../zxing-wasm-data.js','../zxing-reader.js','../pdfjs/pdf.min.mjs','../pdfjs/pdf.worker.min.mjs']; // cached when the scanner or a PDF receipt is first used
const own=new Set([...FILES,...READER].map(f=>new URL(f,self.registration.scope).href));

self.addEventListener('install',e=>e.waitUntil(caches.open(VERSION).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('kogsnutrition-')&&k!==VERSION).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const r=e.request,url=new URL(r.url);url.hash='';url.search='';
  if(r.method!=='GET'||!own.has(url.href))return;
  e.respondWith((async()=>{
    const c=await caches.open(VERSION);
    const net=fetch(r).then(res=>{if(res.ok)c.put(url.href,res.clone());return res});net.catch(()=>{});
    try{
      // a dead connection must not hold up the start for long
      const res=await Promise.race([net,new Promise((_,no)=>setTimeout(()=>no(new Error('slow')),4000))]);
      if(res.ok)return res;
      return await c.match(url.href)||res;
    }catch{return await c.match(url.href)||net}
  })());
});
