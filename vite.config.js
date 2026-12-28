import {defineConfig} from 'vite'

function offlinePrecacheManifest(){
 return {
  name:'offline-precache-manifest',
  generateBundle(_options,bundle){
   const bundledFiles=Object.values(bundle)
    .filter(item=>item.type==='chunk'||item.type==='asset')
    .map(item=>item.fileName)
    .filter(name=>!name.endsWith('.map')&&name!=='precache-manifest.json'&&!name.startsWith('wasm/'))
   // Public files are copied after Rollup and are not present in the bundle object.
   // ZetaJS is dynamically imported at runtime, so it must be precached explicitly.
   const publicFiles=['vendor/zetajs/1.2.0/zeta.js','vendor/zetajs/1.2.0/zetaHelper.js']
   const files=[...bundledFiles,...publicFiles]
   this.emitFile({type:'asset',fileName:'precache-manifest.json',source:JSON.stringify(files)})
  }
 }
}

function brotliWasmHeaders(){
 const middleware=(req,res,next)=>{
  const path=(req.url||'').split('?')[0]
  if(path.endsWith('.wasm')){res.setHeader('Content-Type','application/wasm');res.setHeader('Content-Encoding','br')}
  else if(path.endsWith('.data'))res.setHeader('Content-Encoding','br')
  next()
 }
 return {
  name:'brotli-wasm-headers',
  configureServer(server){server.middlewares.use(middleware)},
  configurePreviewServer(server){server.middlewares.use(middleware)}
 }
}

export default defineConfig({
 base:'./',
 plugins:[offlinePrecacheManifest(),brotliWasmHeaders()],
 server:{headers:{'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp'}},
 build:{target:'es2022',assetsInlineLimit:0}
})
