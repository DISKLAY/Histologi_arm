import type {OfficeJob,OfficeReply} from './convert'
import type {OfficeKind} from './formats'
type PropertySet={getPropertyValue(name:string):unknown;setPropertyValue(name:string,value:unknown):void}
type NameAccess<T>={getByName(name:string):T;getElementNames():string[]}
type OfficeDocument={getStyleFamilies():NameAccess<NameAccess<PropertySet>>;storeToURL(url:string,properties:unknown[]):void;close(deliverOwnership:boolean):void}
type ZetaThread={thrPort:MessagePort;css:{beans:{PropertyValue:new(value:{Name:string;Value:unknown})=>unknown}};zetajs:{catchUnoException(error:unknown):{Message?:string}|undefined};desktop:{loadComponentFromURL(url:string,target:string,flags:number,properties:unknown[]):OfficeDocument|null}}
declare const zetajsStore:{ZetaHelperThread:new()=>ZetaThread}
const {thrPort,css,zetajs,desktop}=new zetajsStore.ZetaHelperThread()
const property=(Name:string,Value:unknown)=>new css.beans.PropertyValue({Name,Value})
const reply=(message:OfficeReply)=>thrPort.postMessage(message)
const FILTERS:Record<OfficeKind,string>={writer:'writer_pdf_Export',calc:'calc_pdf_Export',impress:'impress_pdf_Export',draw:'draw_pdf_Export'}
thrPort.onmessage=({data:job}:MessageEvent<OfficeJob>)=>{
 let doc:OfficeDocument|null=null
 try{
  doc=desktop.loadComponentFromURL(`file://${job.from}`,'_blank',0,[property('Hidden',true)])
  if(!doc)throw new Error('LibreOffice не смог открыть документ. Возможно, файл повреждён или защищён паролем.')
  if(job.layout!=='original'&&(job.kind==='writer'||job.kind==='calc'))setOrientation(doc,job.kind,job.layout==='landscape')
  doc.storeToURL(`file://${job.to}`,[property('Overwrite',true),property('FilterName',FILTERS[job.kind])])
  reply({id:job.id})
 }catch(error){reply({id:job.id,error:describe(error)})}
 finally{try{doc?.close(true)}catch{}}
}
reply({ready:true})
function setOrientation(doc:OfficeDocument,kind:'writer'|'calc',landscape:boolean){
 const styles=doc.getStyleFamilies().getByName('PageStyles')
 for(const name of styles.getElementNames()){
  const style=styles.getByName(name);style.setPropertyValue('IsLandscape',landscape)
  const width=Number(style.getPropertyValue('Width')),height=Number(style.getPropertyValue('Height'))
  if((width>height)!==landscape){style.setPropertyValue('Width',height);style.setPropertyValue('Height',width)}
  if(kind==='calc'&&landscape)for(const [key,value]of[['PageScale',0],['ScaleToPages',0],['ScaleToPagesX',1],['ScaleToPagesY',0]]as const)try{style.setPropertyValue(key,value)}catch{}
 }
}
function describe(error:unknown){try{const message=zetajs.catchUnoException(error)?.Message;if(message)return message}catch{}return error instanceof Error&&error.message?error.message:'LibreOffice не смог конвертировать документ.'}
