const APP_CACHE='pdf-workbench-app-v2'
const WASM_CACHE='pdf-workbench-office-2025-05-13'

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
 if(url.pathname.includes('/wasm/'))event.respondWith(runtimeAsset(request))
 else event.respondWith(appAsset(request))
})

async function runtimeAsset(request){
 const cache=await caches.open(WASM_CACHE)
 const cached=await cache.match(request)
 if(cached)return cached
 const response=await fetch(request)
 if(response.ok){try{await cache.put(request,response.clone())}catch(error){console.warn('Could not cache local Office runtime.',error)}}
 // Return the original response: the static host's Content-Encoding: br header
 // is required for the browser to transparently decompress the pinned payload.
 return response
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
 // Fetch responses have decoded bodies; do not carry a stale encoding/length header
 // into a synthetic response when adding cross-origin isolation headers.
 headers.delete('Content-Encoding')
 headers.delete('Content-Length')
 headers.set('Cross-Origin-Opener-Policy','same-origin')
 headers.set('Cross-Origin-Embedder-Policy','require-corp')
 headers.set('Cross-Origin-Resource-Policy','same-origin')
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers})
}
