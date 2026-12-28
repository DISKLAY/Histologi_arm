import officeWorkerUrl from './office.worker.ts?worker&url'
import { extension, type Kind, type Layout, type OfficeKind } from './formats'
import { imageToPdf } from './pdf'
import { validateDocxArchive } from './validate-docx'

export type OfficeJob={id:number;from:string;to:string;kind:OfficeKind;layout:Layout}
export type OfficeReply={ready:true}|{id:number;error?:string}
type Helper={thrPort:MessagePort;FS:{writeFile(path:string,data:Uint8Array):void;readFile(path:string):Uint8Array;unlink(path:string):void};Module:{onAbort?:()=>void};start(onThreadStarted:()=>void):void}
type HelperModule={ZetaHelperMain:new(threadJs:string,options:{threadJsType:'module';blockPageScroll:boolean;wasmPkg?:string})=>Helper}
const BASE=import.meta.env.BASE_URL
const ZETA_HELPER_URL=new URL(`${BASE}vendor/zetajs/1.2.0/zetaHelper.js`,document.baseURI).href
let office:Promise<Helper>|undefined
let officeReady=false
let nextJobId=0
const pending=new Map<number,{resolve:()=>void;reject:(error:Error)=>void}>()

export async function convertFile(file:File,kind:Kind,layout:Layout,onNote:(note:string|undefined)=>void):Promise<Blob>{
  if(kind==='image')return imageToPdf(file,layout)
  if(kind==='writer')validateDocxArchive(await file.arrayBuffer())
  if(!officeReady)onNote((await runtimeAssetsCached()).ready?'Запускаем LibreOffice…':'Загружаем локальный движок LibreOffice (~50 МБ)…')
  const helper=await startOffice()
  onNote('Конвертируем документ…')
  const output=await runOfficeJob(helper,file,kind,layout)
  onNote(undefined)
  return new Blob([output],{type:'application/pdf'})
}
export async function preloadOffice(onNote:(note:string)=>void=()=>{}):Promise<boolean>{
  try{
    onNote('Загружаем Office-движок (~50 МБ) и сохраняем для работы без сети…')
    await preloadRuntimeAssets(onNote)
    await startOffice()
    const cacheStatus=await runtimeAssetsCached()
    if(!cacheStatus.ready){
      onNote(`LibreOffice запустился, но не удалось подтвердить офлайн-кэш: ${cacheStatus.missing.join(', ')}. Проверь свободное место браузера.`)
      return false
    }
    onNote('Office-движок готов. Приложение подготовлено для офлайн-работы.')
    return true
  }catch(error){onNote(error instanceof Error?error.message:'Не удалось подготовить Office-движок.');return false}
}
function startOffice():Promise<Helper>{office??=bootOffice().catch(error=>{office=undefined;throw error});return office}
async function bootOffice():Promise<Helper>{
  if(!crossOriginIsolated)throw new Error('Браузер не включил cross-origin isolation. Перезагрузи приложение и проверь поддержку Service Worker.')
  if(typeof SharedArrayBuffer==='undefined')throw new Error('Этот браузер не предоставляет SharedArrayBuffer; DOCX-конвертация недоступна.')
  const {ZetaHelperMain}=await import(/* @vite-ignore */ ZETA_HELPER_URL) as HelperModule
  return new Promise<Helper>((resolve,reject)=>{
    const fail=(reason:string)=>{const error=new Error(reason);window.removeEventListener('error',onLoadError,true);reject(error);for(const job of pending.values())job.reject(error);pending.clear();office=undefined}
    const onLoadError=()=>fail('Не удалось загрузить локальный движок LibreOffice. Подключись к сети, чтобы завершить первоначальную загрузку.')
    window.addEventListener('error',onLoadError,true)
    const helper=new ZetaHelperMain(new URL(officeWorkerUrl,document.baseURI).href,{threadJsType:'module',blockPageScroll:false,wasmPkg:`url:${new URL(`${BASE}wasm/2025-05-13/`,location.href).href}`})
    helper.Module.onAbort=()=>fail('LibreOffice аварийно завершил работу.')
    helper.start(()=>{helper.thrPort.onmessage=({data}:MessageEvent<OfficeReply>)=>{
      if('ready'in data){window.removeEventListener('error',onLoadError,true);officeReady=true;resolve(helper);return}
      const job=pending.get(data.id);pending.delete(data.id);if(data.error)job?.reject(new Error(data.error));else job?.resolve()
    }})
  })
}
async function runOfficeJob(helper:Helper,file:File,kind:OfficeKind,layout:Layout){
  const id=nextJobId++,ext=extension(file.name)||'.docx',from=`/tmp/in-${id}${ext}`,to=`/tmp/out-${id}.pdf`
  helper.FS.writeFile(from,new Uint8Array(await file.arrayBuffer()))
  try{
    await new Promise<void>((resolve,reject)=>{pending.set(id,{resolve,reject});helper.thrPort.postMessage({id,from,to,kind,layout} satisfies OfficeJob)})
    return new Uint8Array(helper.FS.readFile(to))
  }finally{for(const path of [from,to])try{helper.FS.unlink(path)}catch{}}
}
const runtimeFiles=['soffice.js','soffice.wasm','soffice.data','soffice.data.js.metadata','qtloader.js','qtlogo.svg']
function runtimeUrl(file:string){return new URL(file,new URL(`${BASE}wasm/2025-05-13/`,document.baseURI)).href}
async function preloadRuntimeAssets(onNote:(note:string)=>void){
  for(const file of runtimeFiles){
    const url=runtimeUrl(file)
    onNote(`Загружаем и сохраняем ${file}…`)
    const response=await fetch(url)
    if(!response.ok)throw new Error(`Не удалось загрузить локальный файл Office-движка: ${file} (HTTP ${response.status})`)
    const deadline=Date.now()+45_000
    while(!await caches.match(url,{ignoreVary:true})){
      if(Date.now()>deadline)throw new Error(`Файл ${file} загружен, но не сохранился в офлайн-кэше. Проверь место в хранилище браузера.`)
      await new Promise(resolve=>setTimeout(resolve,250))
    }
  }
}
async function runtimeAssetsCached():Promise<{ready:boolean;missing:string[]}>{
  if(!('caches'in window))return {ready:false,missing:['Cache Storage API']}
  const required=[...runtimeFiles.map(runtimeUrl),new URL(`${BASE}vendor/zetajs/1.2.0/zeta.js`,document.baseURI).href,ZETA_HELPER_URL,new URL(`${BASE}precache-manifest.json`,document.baseURI).href]
  const missing:string[]=[]
  for(const url of required)if(!await caches.match(url,{ignoreVary:true}))missing.push(new URL(url).pathname.split('/').pop()||url)
  return {ready:missing.length===0,missing}
}
