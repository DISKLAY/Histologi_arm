import {pdfToDocx} from 'pdf-to-docx-browser'
import {PDFDocument} from 'pdf-lib'

self.addEventListener('message',async event=>{
 const {id,buffer}=event.data
 try{
  if(buffer.byteLength>50*1024*1024)throw new Error('PDF больше 50 МБ.')
  const source=await PDFDocument.load(buffer,{updateMetadata:false})
  const pages=source.getPageCount()
  if(!pages)throw new Error('В PDF нет страниц.')
  if(pages>30)throw new Error('Для защиты памяти устройства PDF → DOCX пока ограничен 30 страницами. Сначала раздели документ на части.')
  const result=await pdfToDocx(new Uint8Array(buffer),{
   onProgress:(done,total)=>self.postMessage({id,progress:{done,total}})
  })
  const docx=result.docx
  self.postMessage({id,done:true,docx,report:result.report},[docx.buffer])
 }catch(error){
  self.postMessage({id,error:error?.message||'Не удалось восстановить DOCX.',code:error?.code,report:error?.report})
 }
})
