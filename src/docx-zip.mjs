// Read only the three required OOXML parts. No extraction to disk, external
// relationships, macro execution or unbounded decompression.
export const DOCX_MAX_FILE=16*1024*1024,DOCX_MAX_XML=4*1024*1024;
const PARTS=new Set(['[Content_Types].xml','word/document.xml','word/styles.xml']);
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const crcTable=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
export function crc32(bytes){let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
export function docxDirectory(input){
 const bytes=input instanceof Uint8Array?input:new Uint8Array(input),v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 ensure(bytes.byteLength>=22&&bytes.byteLength<=DOCX_MAX_FILE,'Tamaño DOCX inválido o superior a 16 MiB.');
 const u16=i=>v.getUint16(i,true),u32=i=>v.getUint32(i,true);let eocd=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(u32(i)===0x06054b50&&i+22+u16(i+20)===bytes.length){eocd=i;break;}
 ensure(eocd>=0,'El archivo no es un ZIP DOCX válido.');
 const count=u16(eocd+10),centralSize=u32(eocd+12),central=u32(eocd+16);
 ensure(u16(eocd+4)===0&&u16(eocd+6)===0&&u16(eocd+8)===count&&count>0&&count<=10000&&central+centralSize===eocd,'ZIP dividido, ZIP64 o directorio inválido.');
 const found=new Map(),decode=new TextDecoder('utf-8',{fatal:true});let at=central;
 for(let i=0;i<count;i++){
  ensure(at+46<=eocd&&u32(at)===0x02014b50,'Directorio ZIP dañado.');
  const flags=u16(at+8),method=u16(at+10),crc=u32(at+16),packed=u32(at+20),size=u32(at+24),nameLen=u16(at+28),extra=u16(at+30),comment=u16(at+32),disk=u16(at+34),local=u32(at+42),end=at+46+nameLen+extra+comment;
  ensure(end<=eocd&&nameLen>0&&disk===0,'Entrada ZIP inválida.');
  const name=decode.decode(bytes.subarray(at+46,at+46+nameLen));
  ensure(!name.startsWith('/')&&!name.includes('\\')&&!name.includes('\0')&&!name.split('/').includes('..'),'Ruta DOCX no segura.');
  if(/(?:^|\/)vbaProject\.bin$/iu.test(name))throw Error('No se admiten documentos con macros.');
  if(PARTS.has(name)){
   ensure(!found.has(name)&&!(flags&0x41)&&[0,8].includes(method)&&packed!==0xffffffff&&size>0&&size<=DOCX_MAX_XML&&local+30<=central,'Parte DOCX duplicada, cifrada, demasiado grande o no compatible.');
   ensure(u32(local)===0x04034b50&&u16(local+6)===flags&&u16(local+8)===method,'Cabecera local ZIP incongruente.');
   const localNameLen=u16(local+26),start=local+30+localNameLen+u16(local+28);
   ensure(start<=central&&start+packed<=central&&decode.decode(bytes.subarray(local+30,local+30+localNameLen))===name,'Nombre o datos locales ZIP incongruentes.');
   if(!(flags&8))ensure(u32(local+14)===crc&&u32(local+18)===packed&&u32(local+22)===size,'Tamaños o CRC locales incongruentes.');
   found.set(name,{payload:bytes.subarray(start,start+packed),size,method,crc});
  }
  at=end;
 }
 ensure(at===eocd&&found.has('[Content_Types].xml')&&found.has('word/document.xml'),'Faltan partes principales del documento Word.');
 return found;
}
async function unpack(entry){
 let output;
 if(entry.method===0){ensure(entry.payload.length===entry.size,'Tamaño de parte sin comprimir inválido.');output=entry.payload;}
 else{
  ensure(typeof DecompressionStream==='function','Este navegador no permite descomprimir DOCX localmente.');
  const reader=new Blob([entry.payload]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  output=new Uint8Array(entry.size);let at=0;
  try{
   for(;;){const {done,value}=await reader.read();if(done)break;
    ensure(at+value.byteLength<=entry.size,'El XML descomprimido supera el tamaño declarado.');output.set(value,at);at+=value.byteLength;
   }
   ensure(at===entry.size,'Tamaño del XML descomprimido incongruente.');
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 }
 ensure(crc32(output)===entry.crc,'CRC incorrecto en una parte del DOCX.');
 return new TextDecoder('utf-8',{fatal:true}).decode(output);
}
export async function readDocxParts(input){
 const entries=docxDirectory(input),parts={};
 for(const [name,entry] of entries)parts[name]=await unpack(entry);
 return parts;
}
