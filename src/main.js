import './styles.css'
import {merge,split,compress,pdfToImages,imagesToPdf,warmPdfEngine} from './pdf/operations.js'
import {convertFile,preloadOffice} from './conversion/convert'
const DOCX_MIME_TYPE='application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const pdfDocxWorker=new Worker(new URL('./conversion/pdf-to-docx.worker.js',import.meta.url),{type:'module'})
const pdfDocxJobs=new Map()
pdfDocxWorker.addEventListener('message',({data})=>{const job=pdfDocxJobs.get(data.id);if(!job)return;if(data.progress){job.onProgress?.(data.progress.done,data.progress.total);return}pdfDocxJobs.delete(data.id);if(data.error)job.reject(Object.assign(new Error(data.error),{code:data.code,report:data.report}));else job.resolve(data)})
pdfDocxWorker.addEventListener('error',event=>{for(const job of pdfDocxJobs.values())job.reject(new Error(event.message||'Ошибка PDF → DOCX worker.'));pdfDocxJobs.clear()})
let nextPdfDocxJob=0
async function convertPdfToDocx(file,onProgress){const buffer=await file.arrayBuffer(),id=nextPdfDocxJob++;return new Promise((resolve,reject)=>{pdfDocxJobs.set(id,{resolve,reject,onProgress});pdfDocxWorker.postMessage({id,buffer},[buffer])})}

const $=(s,root=document)=>root.querySelector(s)
const $$=(s,root=document)=>[...root.querySelectorAll(s)]
const toast=$('#toast'),engineState=$('#engine-state'),offlineState=$('#offline-state')
let toastTimer,installPrompt
offlineState.textContent=navigator.onLine?'Локальная обработка · сеть доступна':'Офлайн · локальная обработка'
function notify(message,error=false){toast.textContent=message;toast.classList.toggle('error',error);toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('show'),5000)}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)}
function outputName(file,suffix,ext){return (file?.name?.replace(/\.[^.]+$/,'')||'document')+suffix+ext}
function status(card,message){$('.tool-status',card).textContent=message||''}
function setProgress(card,done,total){status(card,total?`Обработка: ${done}/${total}`:'Обработка…')}
async function run(card){
 const tool=card.dataset.tool,files=$$('[data-files]',card).flatMap(input=>[...input.files]),file=files[0],button=$('[data-run]',card)
 if(!files.length)throw new Error('Сначала выбери файл.')
 for(const f of files){if(f.size>50*1024*1024)throw new Error(`${f.name}: файл больше 50 МБ.`)}
 button.disabled=true;card.classList.add('busy');status(card,'Подготавливаем…')
 try{
  let blob,name
  if(tool==='merge'){blob=await merge(files);name='merged.pdf'}
  if(tool==='split'){blob=await split(file,$('[data-ranges]',card).value);name=outputName(file,'-parts','.zip')}
  if(tool==='compress'){const mode=$('[data-mode]',card).value;if(mode==='lossy'&&!confirm('Сжатие с потерей качества превратит страницы в изображения. Текст перестанет выделяться, а векторная графика будет растрирована. Продолжить?')){status(card,'Отменено.');return}blob=await compress(file,mode,Math.min(180,Math.max(60,Number($('[data-dpi]',card).value)||110)),(n,total)=>setProgress(card,n,total));name=outputName(file,'-optimized','.pdf')}
  if(tool==='pdf-images'){blob=await pdfToImages(file,Math.min(240,Math.max(72,Number($('[data-dpi]',card).value)||144)),(n,total)=>setProgress(card,n,total));name=outputName(file,'-pages','.zip')}
  if(tool==='images-pdf'){blob=await imagesToPdf(files);name='images.pdf'}
  if(tool==='docx-pdf'){blob=await convertFile(file,'writer','original',note=>status(card,note||'Конвертируем…'));name=outputName(file,'','.pdf')}
  if(tool==='pdf-docx'){status(card,'Восстанавливаем структуру Word…');const result=await convertPdfToDocx(file,(done,total)=>setProgress(card,done,total));blob=new Blob([result.docx],{type:DOCX_MIME_TYPE});name=outputName(file,'','.docx');if(result.report?.scanned?.length)notify('В PDF есть страницы-сканы. Для них потребуется отдельный OCR.')}
  download(blob,name);status(card,tool==='compress'?`Готово: ${(files[0].size/1048576).toFixed(2)} МБ → ${(blob.size/1048576).toFixed(2)} МБ`:'Готово — файл сохранён на устройстве.');notify(tool==='compress'&&blob.size>file.size?'Оптимизированный файл оказался больше исходного. Это нормально для некоторых PDF.':'Готово. Документ обработан локально.')
 }catch(error){status(card,'');throw error}
 finally{button.disabled=false;card.classList.remove('busy')}
}
$$('[data-tool]').forEach(card=>$('[data-run]',card).addEventListener('click',async()=>{try{await run(card)}catch(error){notify(error.message||'Ошибка обработки.',true);status(card,'Ошибка: '+(error.message||'не удалось выполнить операцию'))}}))
window.addEventListener('online',()=>{offlineState.textContent='Локальная обработка · сеть доступна'})
window.addEventListener('offline',()=>{offlineState.textContent='Офлайн · локальная обработка'})
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;$('#install-app').hidden=false})
$('#install-app').addEventListener('click',async()=>{if(!installPrompt)return;installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;$('#install-app').hidden=true})
async function registerOffline(){
 if(import.meta.env.DEV){engineState.textContent='Режим разработки · офлайн-кэш отключён; движки запускаются по запросу.';return}
 if(!('serviceWorker'in navigator)){engineState.textContent='Браузер не поддерживает Service Worker.';return}
 try{
  await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`,{scope:import.meta.env.BASE_URL})
  if(!navigator.serviceWorker.controller){engineState.textContent='Подключаем офлайн-режим…';const timer=setTimeout(()=>engineState.textContent='Офлайн-кэш не активировался. Перезагрузи страницу и проверь доступность хранилища браузера.',15_000);navigator.serviceWorker.addEventListener('controllerchange',()=>{clearTimeout(timer);location.reload()},{once:true});return}
  if(!crossOriginIsolated){
   const key='pdf-workbench-coi-reload'
   if(!sessionStorage.getItem(key)){sessionStorage.setItem(key,'1');location.reload();return}
   engineState.textContent='Браузер не включил изолированный режим. DOCX-конвертация недоступна в этом браузере или на этом хостинге.'
   return
  }
  sessionStorage.removeItem('pdf-workbench-coi-reload')
  engineState.textContent='Подготавливаем локальные движки…'
  await warmPdfEngine()
  if(navigator.storage?.persist)await navigator.storage.persist()
  engineState.textContent='PDF-движок готов. Подготавливаем Office…'
  await preloadOffice(note=>engineState.textContent=note)
 }catch{engineState.textContent='Не удалось включить офлайн-кэш. Проверь HTTPS и настройки браузера.'}
}
registerOffline()
