import {PDFDocument} from 'pdf-lib'
import type {Layout} from './formats'
const A4:[number,number]=[595.28,841.89]
export async function imageToPdf(file:File,layout:Layout):Promise<Blob>{
 const doc=await PDFDocument.create(),bytes=new Uint8Array(await file.arrayBuffer())
 let image
 if(file.type==='image/jpeg')image=await doc.embedJpg(bytes)
 else if(file.type==='image/png')image=await doc.embedPng(bytes)
 else{
  const bitmap=await createImageBitmap(file),canvas=new OffscreenCanvas(bitmap.width,bitmap.height),ctx=canvas.getContext('2d')
  if(!ctx)throw new Error('Canvas недоступен.')
  ctx.drawImage(bitmap,0,0);bitmap.close()
  const png=new Uint8Array(await (await canvas.convertToBlob({type:'image/png'})).arrayBuffer());image=await doc.embedPng(png)
 }
 const size=layout==='original'?[image.width*.75,image.height*.75] as [number,number]:layout==='landscape'?[A4[1],A4[0]] as [number,number]:A4
 const scale=Math.min((size[0]-36)/image.width,(size[1]-36)/image.height),width=image.width*scale,height=image.height*scale
 doc.addPage(size).drawImage(image,{x:(size[0]-width)/2,y:(size[1]-height)/2,width,height})
 return new Blob([(await doc.save()).slice()],{type:'application/pdf'})
}
