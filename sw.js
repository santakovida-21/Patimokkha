/* Pātimokkha Study — service worker.
   Keeps every app file in one cache so the app opens and works with no internet.
   FILES maps each file to a content hash; when the site is updated, only the
   files whose hash changed are dropped and fetched again. */
const FILES={"css/app.css":"9872b5a4eeabddcd","data/ani.js":"89dbe86f42795ab1","data/as.js":"3693de38d08a4c0f","data/cv1.js":"f87a9be2508e3830","data/cv10.js":"5dcd780e3d140e25","data/cv11.js":"2b1baa8147be1452","data/cv12.js":"e427578105147d69","data/cv2.js":"b086e1ffcc4a99a5","data/cv3.js":"b3a7ac96020a9b76","data/cv4.js":"23355b7d501f3c5f","data/cv5.js":"3943643d10c0788f","data/cv6.js":"1919baeac117babf","data/cv7.js":"ce7cd55d07eb6fbc","data/cv8.js":"cf9e2ee78e99b349","data/cv9.js":"9866def2401cc77d","data/index.js":"c23b73cac16b82db","data/intro.js":"29f6c7868bd8ecdb","data/mv1.js":"c9ddb5152248328d","data/mv10.js":"619f2444338bbf16","data/mv2.js":"b11eaf406872249c","data/mv3.js":"a0ff99e3fda9604f","data/mv4.js":"f3e23b9fcabe7595","data/mv5.js":"f852cef92390126b","data/mv6.js":"235ed6f577be12ee","data/mv7.js":"fc762bdc7c28c602","data/mv8.js":"3d8354576b04aa0a","data/mv9.js":"3d62ed846aff583f","data/np.js":"88f7f094758a6df2","data/pac.js":"8b7f1782d73d91f7","data/par.js":"21355bee9f9ad41f","data/pd.js":"0affa94dd15b90c5","data/sd.js":"2a3686945e6fd57e","data/sk.js":"1b231c7686677a46","data/sx-en.js":"6ed013798a7f6ddb","data/sx-pi-ro.js":"43ed13aeb1152664","data/sx-pi-si.js":"de7556c53f123f68","data/sx-si.js":"39abf03496310354","data/sx-zh.js":"4aa3f381ee390087","icons/apple-touch-icon.png":"f8786e6b7103ae52","icons/favicon-32.png":"5b4f8e98b1347757","icons/icon-192.png":"f19fad6ee7521cb0","icons/icon-512.png":"9e58b1bc40fbc202","icons/maskable-512.png":"f13f63519f3f3a16","index.html":"848cbf97975707e9","js/app.js":"2df9eb5dad4e0350","js/diagrams.js":"6a5e981275ccfe8a","js/edit.js":"4a6e8e9713f9b438","js/pwa.js":"3cc62749aa2cda8f","js/search.js":"6109529d8c5118e9","js/three.min.js":"a9d81ea63fdcb8ad","manifest.webmanifest":"4042a259afb78abe"};
const SHELL=["css/app.css", "data/index.js", "icons/apple-touch-icon.png", "icons/favicon-32.png", "icons/icon-192.png", "icons/icon-512.png", "icons/maskable-512.png", "index.html", "js/app.js", "js/edit.js", "js/pwa.js", "js/search.js", "manifest.webmanifest"];
const CACHE='pm-app', FONTS='pm-fonts';
const BASE=new URL('./',self.location).href;

function rel(u){
  if(!u.startsWith(BASE))return null;
  let p=u.slice(BASE.length).split('#')[0].split('?')[0];
  if(p===''||p.endsWith('/'))p+='index.html';
  return p;
}
async function store(c,p,res){
  const h=new Headers(res.headers);h.set('x-pm-hash',FILES[p]||'');
  const body=await res.blob();
  await c.put(BASE+p,new Response(body,{status:200,statusText:'OK',headers:h}));
  return new Response(body,{status:200,statusText:'OK',headers:h});
}
async function fetchStore(c,p){
  const r=await fetch(BASE+p,{cache:'no-cache'});
  if(!r.ok)throw new Error('HTTP '+r.status);
  return store(c,p,r);
}

self.addEventListener('install',e=>{e.waitUntil((async()=>{
  const c=await caches.open(CACHE);
  await Promise.all(SHELL.map(async p=>{
    const old=await c.match(BASE+p);
    if(old&&old.headers.get('x-pm-hash')===FILES[p])return;
    await fetchStore(c,p);
  }));
  await self.skipWaiting();
})())});

self.addEventListener('activate',e=>{e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k!==CACHE&&k!==FONTS)await caches.delete(k);
  const c=await caches.open(CACHE);
  for(const req of await c.keys()){
    const p=rel(req.url);
    if(p==='offline.json')continue;
    const r=await c.match(req);
    if(!p||!(p in FILES)||!r||r.headers.get('x-pm-hash')!==FILES[p])await c.delete(req);
  }
  await self.clients.claim();
})())});

self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=req.url;
  if(/^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url)){
    e.respondWith((async()=>{
      const c=await caches.open(FONTS);const hit=await c.match(req);
      const net=fetch(req).then(r=>{if(r&&(r.ok||r.type==='opaque'))c.put(req,r.clone());return r}).catch(()=>null);
      return hit||(await net)||new Response('',{status:504});
    })());
    return;
  }
  let p=rel(url);if(p===null)return;
  if(req.mode==='navigate')p='index.html';
  if(p==='offline.json'){
    e.respondWith((async()=>{
      const c=await caches.open(CACHE);
      try{const r=await fetch(req,{cache:'no-store'});if(r.ok)c.put(BASE+p,r.clone());return r}
      catch(err){return (await c.match(BASE+p))||new Response('{}',{headers:{'content-type':'application/json'}})}
    })());
    return;
  }
  if(!(p in FILES))return;
  e.respondWith((async()=>{
    const c=await caches.open(CACHE);
    const hit=await c.match(BASE+p);if(hit)return hit;
    try{return await fetchStore(c,p)}
    catch(err){
      if(req.mode==='navigate')return new Response('<meta charset="utf-8"><p style="font:1.1rem sans-serif;padding:2rem">Offline — මෙම පිටුව තවම බාගත කර නැත. Internet සම්බන්ධ කර නැවත විවෘත කරන්න.</p>',{headers:{'content-type':'text/html; charset=utf-8'}});
      return new Response('',{status:504,statusText:'Offline'});
    }
  })());
});
