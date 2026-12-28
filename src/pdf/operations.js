import {PDFDocument} from 'pdf-lib'
import JSZip from 'jszip'
import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjs.GlobalWorkerOptions.workerSrc=workerUrl
const MAX_FILE=50*1024*1024,MAX_BATCH=100*1024*1024,MAX_FILES=20,MAX_PAGES=250,MAX_MERGED_PAGES=500,MAX_PIXELS=40_000_000,MAX_TOTAL_PIXELS=120_000_000

export async function warmPdfEngine(){await fetch(workerUrl,{cache:'force-cache'})}

export function parseRanges(input,count){
 const ranges=[]
 for(const raw of input.split(',')){
  const token=raw.trim();if(!token)continue
  const match=token.match(/^(\d+)(?:\s*-\s*(\d+))?$/)
  if(!match)throw new Error(`Неверный диапазон: ${token}`)
  const start=Number(match[1]),end=Number(match[2]||match[1])
  if(start<1||end<start||end>count)throw new Error(`Диапазон ${token} выходит за границы 1–${count}`)
  ranges.push([start-1,end-1])
  if(ranges.length>50)throw new Error('За одну операцию можно задать не более 50 диапазонов.')
 }
 if(!ranges.length)throw new Error('Укажи диапазоны страниц, например 1-3,5.')
 return ranges
}

function checkFile(file){
 if(!file)throw new Error('Выбери файл.')
 if(file.size===0)throw new Error('Файл пуст.')
 if(file.size>MAX_FILE)throw new Error('Файл больше 50 МБ.')
}
function checkBatch(files){
 if(files.length>MAX_FILES||files.reduce((sum,file)=>sum+file.size,0)>MAX_BATCH)throw new Error('Слишком большой пакет: максимум 20 файлов и 100 МБ суммарно.')
}
async function loadPdf(file){
 checkFile(file)
 const bytes=await file.arrayBuffer()
 if(!new TextDecoder().decode(bytes.slice(0,1024)).includes('%PDF-'))throw new Error('Файл не похож на PDF.')
 const doc=await PDFDocument.load(bytes,{updateMetadata:false})
 if(!doc.getPageCount()||doc.getPageCount()>MAX_PAGES)throw new Error(`Поддерживается от 1 до ${MAX_PAGES} страниц в одном файле.`)
 return doc
}
async function savePdf(doc){return new Blob([(await doc.save({useObjectStreams:true})).slice()],{type:'application/pdf'})}

export async function merge(files){
 checkBatch(files)
 if(files.length<2)throw new Error('Для объединения выбери минимум два PDF.')
 const out=await PDFDocument.create()
 for(const file of files){
  const source=await loadPdf(file)
  if(out.getPageCount()+source.getPageCount()>MAX_MERGED_PAGES)throw new Error(`В объединённом документе не может быть больше ${MAX_MERGED_PAGES} страниц.`)
  for(const page of await out.copyPages(source,source.getPageIndices()))out.addPage(page)
 }
 return savePdf(out)
}

export async function split(file,rangesText){
 const source=await loadPdf(file),ranges=parseRanges(rangesText,source.getPageCount()),zip=new JSZip()
 if(ranges.reduce((sum,[start,end])=>sum+end-start+1,0)>MAX_MERGED_PAGES)throw new Error('За одну операцию можно извлечь не более 500 страниц.')
 for(let i=0;i<ranges.length;i++){
  const out=await PDFDocument.create(),[start,end]=ranges[i]
  for(const page of await out.copyPages(source,Array.from({length:end-start+1},(_,n)=>start+n)))out.addPage(page)
  zip.file(`part-${String(i+1).padStart(2,'0')}-pages-${start+1}-${end+1}.pdf`,await out.save())
 }
 return zip.generateAsync({type:'blob'})
}

export async function compress(file,mode,dpi,onProgress){
 if(mode==='lossless'){
  const doc=await loadPdf(file)
  return savePdf(doc)
 }
 const task=await pdfjs.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,stopAtErrors:true}).promise
 try{
  if(task.numPages>MAX_PAGES)throw new Error('Слишком много страниц.')
  const out=await PDFDocument.create()
  let totalPixels=0
  for(let n=1;n<=task.numPages;n++){
   const page=await task.getPage(n),viewport=page.getViewport({scale:dpi/72}),pixels=viewport.width*viewport.height
   totalPixels+=pixels
   if(pixels>MAX_PIXELS||totalPixels>MAX_TOTAL_PIXELS)throw new Error('Превышен лимит разрешения для безопасного сжатия.')
   const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height)
   try{
    const context=canvas.getContext('2d');if(!context)throw new Error('Canvas недоступен.')
    await page.render({canvasContext:context,viewport}).promise
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.72))
    if(!blob)throw new Error('Не удалось сжать страницу.')
    const image=await out.embedJpg(await blob.arrayBuffer()),size=page.getViewport({scale:1})
    out.addPage([size.width,size.height]).drawImage(image,{x:0,y:0,width:size.width,height:size.height})
   }finally{canvas.width=canvas.height=1;page.cleanup()}
   onProgress?.(n,task.numPages)
  }
  return savePdf(out)
 }finally{await task.destroy()}
}

export async function pdfToImages(file,dpi,onProgress){
 checkFile(file)
 const task=await pdfjs.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,stopAtErrors:true}).promise
 try{
  if(task.numPages>MAX_PAGES)throw new Error('Слишком много страниц.')
  const zip=new JSZip();let totalPixels=0
  for(let n=1;n<=task.numPages;n++){
   const page=await task.getPage(n),viewport=page.getViewport({scale:dpi/72}),pixels=viewport.width*viewport.height
   totalPixels+=pixels
   if(pixels>MAX_PIXELS||totalPixels>MAX_TOTAL_PIXELS)throw new Error('Превышен лимит разрешения для экспорта изображений.')
   const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height)
   try{
    const context=canvas.getContext('2d');if(!context)throw new Error('Canvas недоступен.')
    await page.render({canvasContext:context,viewport}).promise
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
    if(!blob)throw new Error('Не удалось отрендерить страницу.')
    zip.file(`page-${String(n).padStart(4,'0')}.png`,blob)
   }finally{canvas.width=canvas.height=1;page.cleanup()}
   onProgress?.(n,task.numPages)
  }
  return zip.generateAsync({type:'blob'})
 }finally{await task.destroy()}
}

export async function imagesToPdf(files){
 checkBatch(files)
 if(!files.length)throw new Error('Выбери хотя бы одно изображение.')
 const out=await PDFDocument.create();let totalPixels=0
 for(const file of files){
  checkFile(file)
  let bitmap
  try{bitmap=await createImageBitmap(file)}catch{throw new Error(`Не удалось прочитать изображение ${file.name}.`)}
  try{
   const pixels=bitmap.width*bitmap.height;totalPixels+=pixels
   if(pixels>MAX_PIXELS||totalPixels>80_000_000)throw new Error('Превышен лимит размера изображений.')
   const canvas=document.createElement('canvas');canvas.width=bitmap.width;canvas.height=bitmap.height
   try{
    const context=canvas.getContext('2d');if(!context)throw new Error('Canvas недоступен.')
    context.drawImage(bitmap,0,0)
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.9))
    if(!blob)throw new Error('Не удалось обработать изображение.')
    const image=await out.embedJpg(await blob.arrayBuffer()),width=image.width*.75,height=image.height*.75
    out.addPage([width,height]).drawImage(image,{x:0,y:0,width,height})
   }finally{canvas.width=canvas.height=1}
  }finally{bitmap.close()}
 }
 return savePdf(out)
}
