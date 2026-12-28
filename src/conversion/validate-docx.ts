const MAX_ENTRIES=2000
const MAX_EXPANDED_BYTES=150*1024*1024
const MAX_RATIO=200
const EOCD=0x06054b50
const CENTRAL=0x02014b50

export function validateDocxArchive(buffer:ArrayBuffer|Uint8Array):void{
 const bytes=buffer instanceof Uint8Array?buffer:new Uint8Array(buffer)
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const start=Math.max(0,bytes.length-65_557)
 let eocd=-1
 for(let offset=bytes.length-22;offset>=start;offset--){if(view.getUint32(offset,true)===EOCD){eocd=offset;break}}
 if(eocd<0)throw new Error('DOCX не является корректным ZIP-архивом.')
 const disk=view.getUint16(eocd+4,true),centralDisk=view.getUint16(eocd+6,true)
 const diskEntries=view.getUint16(eocd+8,true),entries=view.getUint16(eocd+10,true)
 const centralSize=view.getUint32(eocd+12,true),centralOffset=view.getUint32(eocd+16,true)
 if(disk!==0||centralDisk!==0||diskEntries!==entries)throw new Error('Многотомные ZIP/DOCX архивы не поддерживаются.')
 if(entries===0||entries>MAX_ENTRIES)throw new Error('DOCX содержит недопустимое количество элементов.')
 if(centralOffset+centralSize>eocd)throw new Error('Повреждённая таблица ZIP-архива.')
 let offset=centralOffset,totalExpanded=0
 const names=new Set()
 for(let i=0;i<entries;i++){
  if(offset+46>bytes.length||view.getUint32(offset,true)!==CENTRAL)throw new Error('Повреждённая запись в DOCX архиве.')
  const flags=view.getUint16(offset+8,true),compressed=view.getUint32(offset+20,true),expanded=view.getUint32(offset+24,true)
  const nameLength=view.getUint16(offset+28,true),extraLength=view.getUint16(offset+30,true),commentLength=view.getUint16(offset+32,true)
  if(flags&1)throw new Error('Зашифрованные DOCX пока не поддерживаются.')
  if(compressed===0xffffffff||expanded===0xffffffff)throw new Error('ZIP64 DOCX пока не поддерживается.')
  const end=offset+46+nameLength+extraLength+commentLength
  if(end>bytes.length)throw new Error('Повреждённое имя элемента DOCX.')
  const name=new TextDecoder().decode(bytes.subarray(offset+46,offset+46+nameLength))
  const normalized=name.replace(/\\/g,'/')
  if(normalized.startsWith('/')||/^[A-Za-z]:/.test(normalized)||normalized.split('/').includes('..'))throw new Error('DOCX содержит небезопасный путь внутри архива.')
  if(expanded>0&&expanded>1024*1024&&compressed>0&&expanded/compressed>MAX_RATIO)throw new Error('DOCX содержит подозрительно сжатый элемент.')
  totalExpanded+=expanded
  if(totalExpanded>MAX_EXPANDED_BYTES)throw new Error('Распакованный DOCX превышает безопасный лимит 150 МБ.')
  names.add(normalized)
  offset=end
 }
 if(!names.has('[Content_Types].xml')||!names.has('word/document.xml'))throw new Error('В архиве отсутствует структура DOCX.')
}
