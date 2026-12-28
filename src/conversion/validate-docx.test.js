import {describe,it,expect} from 'vitest'
import JSZip from 'jszip'
import {validateDocxArchive} from './validate-docx'

async function fixture(){
 const zip=new JSZip()
 zip.file('[Content_Types].xml','<Types/>')
 zip.file('word/document.xml','<document/>')
 return zip.generateAsync({type:'uint8array'})
}
describe('validateDocxArchive',()=>{
 it('accepts a DOCX package with required parts',async()=>{const bytes=await fixture();expect(()=>validateDocxArchive(bytes)).not.toThrow()})
 it('rejects random bytes',()=>expect(()=>validateDocxArchive(new Uint8Array([1,2,3]))).toThrow())
 it('rejects ZIP packages missing DOCX parts',async()=>{
  const zip=new JSZip();zip.file('readme.txt','not a document')
  const bytes=await zip.generateAsync({type:'uint8array'})
  expect(()=>validateDocxArchive(bytes)).toThrow('отсутствует структура DOCX')
 })
})
