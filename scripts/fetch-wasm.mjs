import {createHash} from 'node:crypto'
import {mkdirSync,existsSync,statSync,readFileSync,writeFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {fileURLToPath} from 'node:url'
import {get as httpsGet} from 'node:https'
function download(url,redirects=0){return new Promise((resolve,reject)=>{const req=httpsGet(url,{headers:{'Accept-Encoding':'identity','User-Agent':'pdf-workbench-build'}},res=>{if(res.statusCode>=300&&res.statusCode<400&&res.headers.location){res.resume();if(redirects>5)return reject(new Error('Too many redirects'));return resolve(download(new URL(res.headers.location,url).toString(),redirects+1))}if(res.statusCode!==200){res.resume();return reject(new Error(`HTTP ${res.statusCode}`))}const chunks=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve(Buffer.concat(chunks)));res.on('error',reject)});req.on('error',reject)})}
const root=join(dirname(fileURLToPath(import.meta.url)),'..'),manifest=JSON.parse(readFileSync(join(root,'scripts/wasm-pin.json'),'utf8'))
const dest=join(root,manifest.dir,manifest.pin);mkdirSync(dest,{recursive:true})
const sha=b=>createHash('sha256').update(b).digest('hex')
for(const file of manifest.files){
 const path=join(dest,file.name)
 if(existsSync(path)&&statSync(path).size===file.bytes&&sha(readFileSync(path))===file.sha256){console.log('verified',file.name);continue}
 const bytes=await download(manifest.source+file.name)
 if(bytes.length!==file.bytes||sha(bytes)!==file.sha256)throw new Error(`Pinned asset verification failed: ${file.name}`)
 writeFileSync(path,bytes);console.log('downloaded and verified',file.name)
}
