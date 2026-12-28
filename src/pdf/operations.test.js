import {describe,it,expect} from 'vitest'
import {PDFDocument} from 'pdf-lib'
import JSZip from 'jszip'
import {parseRanges,merge,split} from './operations.js'

async function pdfWithPages(count){
 const doc=await PDFDocument.create()
 for(let i=0;i<count;i++)doc.addPage([300,400])
 return new File([await doc.save()], 'fixture.pdf',{type:'application/pdf'})
}

describe('parseRanges',()=>{
 it('parses single pages and ranges',()=>expect(parseRanges('1-3, 5',6)).toEqual([[0,2],[4,4]]))
 it('rejects reversed and out-of-range values',()=>{expect(()=>parseRanges('4-2',5)).toThrow();expect(()=>parseRanges('1-6',5)).toThrow()})
 it('rejects malformed ranges',()=>expect(()=>parseRanges('1,x',5)).toThrow())
 it('rejects empty input',()=>expect(()=>parseRanges('',5)).toThrow())
 it('caps the number of ranges',()=>expect(()=>parseRanges(Array(51).fill('1').join(','),5)).toThrow())
})

describe('PDF operations',()=>{
 it('merges page sequences locally',async()=>{
  const result=await merge([await pdfWithPages(2),await pdfWithPages(1)])
  const output=await PDFDocument.load(await result.arrayBuffer())
  expect(output.getPageCount()).toBe(3)
 })
 it('splits selected ranges into separate PDFs in a ZIP',async()=>{
  const result=await split(await pdfWithPages(5),'1-2,4')
  const zip=await JSZip.loadAsync(result)
  const names=Object.keys(zip.files).filter(name=>!zip.files[name].dir)
  expect(names).toHaveLength(2)
  const first=await PDFDocument.load(await zip.file(names[0]).async('arraybuffer'))
  const second=await PDFDocument.load(await zip.file(names[1]).async('arraybuffer'))
  expect(first.getPageCount()).toBe(2)
  expect(second.getPageCount()).toBe(1)
 })
 it('rejects malformed PDF bytes',async()=>await expect(merge([new File(['no pdf'],'bad.pdf'),await pdfWithPages(1)])).rejects.toThrow())
})
