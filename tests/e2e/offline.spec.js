import {test,expect} from '@playwright/test'
import JSZip from 'jszip'
import {PDFDocument,StandardFonts} from 'pdf-lib'
import {readFile} from 'node:fs/promises'

async function minimalPdf(){
 const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica),page=pdf.addPage([300,400])
 page.drawText('Offline PDF to DOCX smoke test',{x:30,y:350,size:14,font})
 return Buffer.from(await pdf.save())
}

async function minimalDocx(){
 const zip=new JSZip()
 zip.file('[Content_Types].xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`)
 zip.file('_rels/.rels',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`)
 zip.file('word/document.xml',`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Offline conversion smoke test</w:t></w:r></w:p><w:sectPr/></w:body></w:document>`)
 return zip.generateAsync({type:'nodebuffer'})
}

test('PWA shell and DOCX to PDF keep working after network is disabled',async({page,context})=>{
 const externalRequests=[]
 page.on('request',request=>{if(/^https?:$/.test(new URL(request.url()).protocol)&&new URL(request.url()).origin!==new URL('http://127.0.0.1:4173').origin)externalRequests.push(request.url())})
 page.on('console',message=>console.log('Browser console:',message.type(),message.text()))
 page.on('pageerror',error=>console.log('Browser page error:',error.message))
 await page.goto('/')
 await page.waitForTimeout(5_000)
 const readiness=await page.evaluate(async()=>{
  const registrations=await navigator.serviceWorker.getRegistrations()
  return {controller:!!navigator.serviceWorker.controller,registrations:registrations.map(reg=>({active:reg.active?.state,script:reg.active?.scriptURL})),isolated:crossOriginIsolated,state:document.querySelector('#engine-state')?.textContent,online:navigator.onLine}
 })
 console.log('Offline bootstrap readiness:',readiness)
 const cacheAudit=await page.evaluate(async()=>{
  const helper=new URL('./vendor/zetajs/1.2.0/zetaHelper.js',location.href).href
  const zeta=new URL('./vendor/zetajs/1.2.0/zeta.js',location.href).href
  const manifestUrl=new URL('./precache-manifest.json',location.href).href
  const manifestResponse=await caches.match(manifestUrl)
  const manifest=manifestResponse?await manifestResponse.json():null
  const entries=await Promise.all((await caches.keys()).map(async name=>{
   const cache=await caches.open(name)
   const keys=await cache.keys()
   return {name,hasHelper:keys.some(request=>request.url===helper),hasZeta:keys.some(request=>request.url===zeta),count:keys.length}
  }))
  return {helperCached:!!await caches.match(helper,{ignoreVary:true}),zetaCached:!!await caches.match(zeta,{ignoreVary:true}),manifestIncludesHelper:manifest?.includes('vendor/zetajs/1.2.0/zetaHelper.js'),manifestIncludesZeta:manifest?.includes('vendor/zetajs/1.2.0/zeta.js'),entries}
 })
 console.log('Offline cache audit:',cacheAudit)
 expect(readiness.controller).toBe(true)
 expect(readiness.isolated).toBe(true)
 const wasmMagic=await page.evaluate(async()=>Array.from(new Uint8Array(await (await fetch('./wasm/2025-05-13/soffice.wasm')).arrayBuffer()).slice(0,4)))
 console.log('Decompressed WASM signature:',wasmMagic)
 expect(wasmMagic).toEqual([0,97,115,109])
 await page.waitForFunction(()=>{
  const state=document.querySelector('#engine-state')?.textContent||''
  return state.includes('Office-движок готов')||state.includes('не удалось')||state.includes('не сохранился')||state.includes('не все файлы')||state.includes('аварийно')
 },null,{timeout:180_000})
 const engineMessage=await page.locator('#engine-state').textContent()
 console.log('Office engine final state:',engineMessage)
 expect(engineMessage).toContain('Office-движок готов')
 const cached=await page.evaluate(async()=>{
  const base=new URL('./wasm/2025-05-13/soffice.wasm',location.href)
  const required=[
   base.href,
   new URL('./wasm/2025-05-13/soffice.data',location.href).href,
   new URL('./vendor/zetajs/1.2.0/zeta.js',location.href).href,
   new URL('./vendor/zetajs/1.2.0/zetaHelper.js',location.href).href,
   new URL('./precache-manifest.json',location.href).href
  ]
  return {runtime:!!await caches.match(base.href),allRequiredCached:await Promise.all(required.map(async url=>!!await caches.match(url,{ignoreVary:true}))),controller:!!navigator.serviceWorker.controller}
 })
 expect(cached.runtime).toBe(true)
 expect(cached.allRequiredCached.every(Boolean)).toBe(true)
 expect(cached.controller).toBe(true)

 await context.setOffline(true)
 await page.reload()
 await expect(page.locator('[data-tool]')).toHaveCount(7)
 await expect(page.locator('#engine-state')).toContainText('Office-движок готов',{timeout:150_000})

 const docx=await minimalDocx()
 await page.locator('[data-tool="docx-pdf"] input[type="file"]').setInputFiles({
  name:'offline-fixture.docx',
  mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  buffer:docx
 })
 const [download]=await Promise.all([
  page.waitForEvent('download'),
  page.locator('[data-tool="docx-pdf"] [data-run]').click()
 ])
 const path=await download.path()
 expect(path).toBeTruthy()
 const bytes=await readFile(path)
 expect(bytes.subarray(0,5).toString()).toBe('%PDF-')
 
 const pdf=await minimalPdf()
 await page.locator('[data-tool="pdf-docx"] input[type="file"]').setInputFiles({name:'offline-fixture.pdf',mimeType:'application/pdf',buffer:pdf})
 const [wordDownload]=await Promise.all([
  page.waitForEvent('download'),
  page.locator('[data-tool="pdf-docx"] [data-run]').click()
 ])
 const wordPath=await wordDownload.path()
 expect(wordPath).toBeTruthy()
 const wordBytes=await readFile(wordPath)
 const wordZip=await JSZip.loadAsync(wordBytes)
 expect(wordZip.file('word/document.xml')).toBeTruthy()
 expect(externalRequests).toEqual([])
})
