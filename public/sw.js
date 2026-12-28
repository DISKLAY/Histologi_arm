const APP_CACHE='pdf-workbench-app-v3'
const WASM_CACHE='pdf-workbench-office-2025-05-13-v2'

self.addEventListener('install',event=>{
 self.skipWaiting()
 event.waitUntil((async()=>{
  const cache=await caches.open(APP_CACHE)
  await cache.addAll(['./','./manifest.webmanifest','./icon.svg'])
  const response=await fetch(new URL('./precache-manifest.json',self.registration.scope))
  if(!response.ok)throw new Error('The offline precache manifest is missing.')
  const manifestUrl=new URL('./precache-manifest.json',self.registration.scope)
  await cache.put(manifestUrl,response.clone())
  const assets=await response.json()
  await cache.addAll(assets.map(path=>new URL(path,self.registration.scope).href))
 })())
})
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(![APP_CACHE,WASM_CACHE].includes(key))await caches.delete(key)
 await self.clients.claim()
})()))

self.addEventListener('fetch',event=>{
 const request=event.request
 if(request.method!=='GET'||(request.cache==='only-if-cached'&&request.mode!=='same-origin'))return
 const url=new URL(request.url)
 if(url.origin!==self.location.origin)return
 if(url.pathname.includes('/wasm/')){
  const responsePromise=runtimeAsset(request)
  event.waitUntil(responsePromise.then(response=>{
   if(!response.ok)return
   // Clone before respondWith hands the original stream to the page.
   return storeRuntimeAsset(request,response.clone())
  }).catch(error=>console.warn('Could not cache local Office runtime.',error)))
  event.respondWith(responsePromise)
 }else event.respondWith(appAsset(request))
})

async function runtimeAsset(request){
 const cache=await caches.open(WASM_CACHE)
 const cached=await cache.match(request)
 return cached||fetch(request)
}

async function storeRuntimeAsset(request,response){
 if(!response.ok)return
 const cache=await caches.open(WASM_CACHE)
 if(await cache.match(request))return
 // Fetch exposes a decoded body even when the origin sent Content-Encoding: br.
 // Cache that decoded body without the stale wire-encoding metadata.
 const headers=new Headers(response.headers)
 headers.delete('Content-Encoding')
 headers.delete('Content-Length')
 await cache.put(request,new Response(response.body,{status:response.status,statusText:response.statusText,headers}))
}

async function appAsset(request){
 const cache=await caches.open(APP_CACHE)
 let response
 try{
  response=await fetch(request)
  if(response.ok){try{await cache.put(request,response.clone())}catch(error){console.warn('Offline app cache storage is full or unavailable.',error)}}
 }catch(error){
  response=await cache.match(request,{ignoreSearch:request.mode==='navigate'})??
   (request.mode==='navigate'?await cache.match(self.registration.scope):undefined)
  if(!response)throw error
 }
 const headers=new Headers(response.headers)
 headers.delete('Content-Encoding')
 headers.delete('Content-Length')
 headers.set('Cross-Origin-Opener-Policy','same-origin')
 headers.set('Cross-Origin-Embedder-Policy','require-corp')
 headers.set('Cross-Origin-Resource-Policy','same-origin')
 headers.set('Document-Isolation-Policy','isolate-and-require-corp')
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers})
}
