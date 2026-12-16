// Dropbox API v2 transport. Explicitly limited to Kibotos' separate file.
// Credentials are supplied by the caller and never enter an academic ZIP.
import {ACADEMIC_MAX,makeAcademicArchive,inspectAcademicArchive} from './academic-backup.mjs';
import {describeAcademic} from './dropbox-plan.mjs';
export const DROPBOX_FILE='/kibotos-academic-v1.zip';
export const DROPBOX_BLOCK=4*1024*1024;
const CONTENT='https://content.dropboxapi.com/2/files/';
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const isHash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s);
const validRev=s=>typeof s==='string'&&/^[a-zA-Z0-9]{1,200}$/.test(s);
export class DropboxRevisionConflict extends Error{}
export class DropboxTransportError extends Error{}
export async function dropboxContentHash(blob){
 ensure(blob&&Number.isSafeInteger(blob.size)&&blob.size>=0&&blob.size<=ACADEMIC_MAX,'Tamaño de archivo no admitido.');
 const blocks=new Uint8Array(Math.ceil(blob.size/DROPBOX_BLOCK)*32);
 for(let start=0,i=0;start<blob.size;start+=DROPBOX_BLOCK,i++){
  blocks.set(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.slice(start,start+DROPBOX_BLOCK).arrayBuffer())),i*32);
 }
 return hex(await crypto.subtle.digest('SHA-256',blocks));
}
function metadata(raw){
 ensure(raw&&validRev(raw.rev)&&Number.isSafeInteger(raw.size)&&raw.size>0&&raw.size<=ACADEMIC_MAX&&isHash(raw.content_hash),'Metadatos Dropbox incompletos o archivo demasiado grande.');
 // The endpoint is fixed; require the returned path when Dropbox supplies it.
 if(raw.path_lower!==undefined)ensure(raw.path_lower===DROPBOX_FILE,'Dropbox devolvió otra ruta.');
 return {revision:raw.rev,size:raw.size,contentHash:raw.content_hash};
}
async function boundedBlob(response,expected){
 const header=response.headers.get('Content-Length');
 if(header!==null&&Number.isFinite(Number(header))&&Number(header)>ACADEMIC_MAX)throw Error('Archivo remoto demasiado grande.');
 if(!response.body?.getReader){
  const blob=await response.blob();ensure(blob.size===expected,'Tamaño remoto incongruente.');return blob;
 }
 const reader=response.body.getReader(),chunks=[];let total=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;ensure(total<=expected&&total<=ACADEMIC_MAX,'Descarga supera el tamaño declarado.');chunks.push(value);}
  ensure(total===expected,'Descarga incompleta.');
  return new Blob(chunks,{type:'application/zip'});
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
}
export function createDropboxTransport({accessToken,fetcher=globalThis.fetch,makeArchive=makeAcademicArchive,inspectArchive=inspectAcademicArchive}={}){
 ensure(typeof accessToken==='function'&&typeof fetcher==='function','Transporte Dropbox sin sesión.');
 async function content(route,args,body,refresh=false){
  const token=await accessToken({refresh});
  ensure(typeof token==='string'&&token.trim()&&token.length<=16000&&!/[\r\n]/u.test(token),'Sesión Dropbox inválida.');
  let response;
  try{
   response=await fetcher(CONTENT+route,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(60000),
    headers:{Authorization:'Bearer '+token,'Dropbox-API-Arg':JSON.stringify(args),...(body?{'Content-Type':'application/octet-stream'}:{})},...(body?{body}:{})});
  }catch{throw new DropboxTransportError('No se pudo confirmar la operación con Dropbox. Comprueba la red antes de reintentar.');}
  if(response.ok)return response;
  if(response.status===401&&!refresh){await response.body?.cancel().catch(()=>{});return content(route,args,body,true);}
  if(response.status===409){
   const info=await response.json().catch(()=>null),e=info?.error;
   if(route==='download'&&e?.['.tag']==='path'&&e.path?.['.tag']==='not_found')return null;
   if(route==='upload'&&e?.['.tag']==='path'&&e.path?.reason?.['.tag']==='conflict')throw new DropboxRevisionConflict('Otro dispositivo cambió la copia de Kibotos en Dropbox. No se ha sobrescrito.');
  }
  throw new DropboxTransportError('Dropbox rechazó la operación ('+response.status+'). Comprueba los permisos y la conexión.');
 }
 return {
  async read(){
   const response=await content('download',{path:DROPBOX_FILE});
   if(!response)return null;
   let m;try{m=metadata(JSON.parse(response.headers.get('Dropbox-API-Result')||'null'));}catch{await response.body?.cancel().catch(()=>{});throw Error('Metadatos de descarga Dropbox inválidos.');}
   const blob=await boundedBlob(response,m.size);
   ensure(await dropboxContentHash(blob)===m.contentHash,'La huella de la descarga Dropbox no coincide.');
   const incoming=await inspectArchive(blob),snapshot={workspace:incoming.workspace,notebooks:incoming.notebooks};
   return {...m,snapshot,checkpoint:await describeAcademic(snapshot),blob};
  },
  async publish(snapshot,expectedRevision){
   ensure(expectedRevision===null||validRev(expectedRevision),'Falta una revisión remota válida.');
   const checkpoint=await describeAcademic(snapshot),{blob}=await makeArchive(snapshot.workspace,snapshot.notebooks);
   ensure(blob.size>0&&blob.size<=ACADEMIC_MAX,'Copia Dropbox demasiado grande.');
   const contentHash=await dropboxContentHash(blob);
   const response=await content('upload',{path:DROPBOX_FILE,autorename:false,strict_conflict:true,mute:true,mode:expectedRevision===null?'add':{'.tag':'update',update:expectedRevision}},blob);
   const m=metadata(await response.json().catch(()=>null));
   ensure(m.size===blob.size&&m.contentHash===contentHash,'Dropbox no confirmó exactamente los bytes enviados. Revisa antes de repetir.');
   // A successful HTTP response alone is not the final synchronization receipt.
   return {...m,checkpoint};
  }
 };
}
