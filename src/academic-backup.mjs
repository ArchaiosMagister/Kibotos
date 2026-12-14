// Private academic archive. The large analysis archive remains independent.
import {validateState} from './model.mjs';
import {validateNotebookBackup} from './notebooks-model.mjs';
import {sha256Text} from './corpus-units.mjs';
import {getZip} from './export-docx.mjs';
export const ACADEMIC_ARCHIVE='kibotos/academic-archive/v1',ACADEMIC_MAX=128*1024*1024;
const ensure=(ok,m)=>{if(!ok)throw Error(m);};
const size=s=>new TextEncoder().encode(s).byteLength;
const pathFor=i=>i===0?'workspace.json':'notebooks/'+String(i).padStart(4,'0')+'.json';
function verifyNotebooks(backups){
 ensure(Array.isArray(backups)&&backups.length<=1000,'Inventario de cuadernos inválido.');
 const notebooks=new Set(),revisions=new Set(),uses=new Set();
 for(const b of backups){
  validateNotebookBackup(b);ensure(!notebooks.has(b.notebookId),'Cuaderno duplicado.');notebooks.add(b.notebookId);
  for(const r of b.revisions){ensure(!revisions.has(r.id),'Identidad de revisión duplicada.');revisions.add(r.id);}
  for(const u of b.uses){ensure(!uses.has(u.id),'Identidad de uso duplicada.');uses.add(u.id);}
 }
 return backups;
}
export function validateAcademicManifest(m){
 ensure(m?.schema===ACADEMIC_ARCHIVE&&Number.isSafeInteger(m.createdAt)&&m.createdAt>=0&&m.createdAt<=8640000000000000&&Array.isArray(m.entries)&&m.entries.length>=1&&m.entries.length<=1001,'Inventario académico inválido.');
 let total=0;
 for(const [i,p] of m.entries.entries()){
  ensure(p?.path===pathFor(i)&&Number.isSafeInteger(p.bytes)&&p.bytes>0&&p.bytes<=ACADEMIC_MAX&&/^[a-f0-9]{64}$/.test(p.sha256),'Entrada académica inválida.');total+=p.bytes;
 }
 ensure(total<=ACADEMIC_MAX&&total===m.totalBytes,'Tamaño académico incongruente.');
 return m;
}
export async function makeAcademicArchive(workspace,notebooks,createdAt=Date.now()){
 validateState(workspace);verifyNotebooks(notebooks);
 const Zip=await getZip(),z=new Zip(),entries=[];let totalBytes=0;
 for(const [i,value] of [workspace,...notebooks].entries()){
  const json=JSON.stringify(value),bytes=size(json),path=pathFor(i);totalBytes+=bytes;
  ensure(totalBytes<=ACADEMIC_MAX,'La copia académica supera el límite. Exporta cuadernos individuales.');
  entries.push({path,bytes,sha256:await sha256Text(json)});z.file(path,json,{date:new Date(createdAt)});
 }
 const manifest=validateAcademicManifest({schema:ACADEMIC_ARCHIVE,createdAt,entries,totalBytes});
 z.file('manifest.json',JSON.stringify(manifest,null,2),{date:new Date(createdAt)});
 const blob=await z.generateAsync({type:'blob',mimeType:'application/zip',compression:'DEFLATE',compressionOptions:{level:3},streamFiles:true});
 ensure(blob.size<=ACADEMIC_MAX,'ZIP académico demasiado grande.');
 return {blob,manifest};
}
export async function inspectAcademicArchive(file){
 ensure(file&&typeof file.size==='number'&&file.size>0&&file.size<=ACADEMIC_MAX,'Tamaño ZIP académico inválido.');
 const Zip=await getZip(),z=await Zip.loadAsync(await file.arrayBuffer());
 const bounded=async(entry,limit)=>{
  ensure(entry&&!entry.dir&&Number.isSafeInteger(entry._data?.uncompressedSize)&&entry._data.uncompressedSize<=limit,'Entrada ZIP inválida o demasiado grande.');
  const bytes=await entry.async('uint8array');ensure(bytes.byteLength<=limit,'Entrada demasiado grande.');
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 };
 const manifest=validateAcademicManifest(JSON.parse(await bounded(z.file('manifest.json'),1024*1024)));
 const expected=new Set(['manifest.json',...manifest.entries.map(p=>p.path)]);
 for(const entry of Object.values(z.files))ensure(entry.dir?entry.name==='notebooks/':expected.has(entry.name)&&(!entry.unsafeOriginalName||entry.unsafeOriginalName===entry.name),'Entrada inesperada en el ZIP académico.');
 const values=[];
 for(const p of manifest.entries){
  const json=await bounded(z.file(p.path),p.bytes);
  ensure(size(json)===p.bytes&&await sha256Text(json)===p.sha256,'Huella incorrecta en '+p.path+'.');
  values.push(JSON.parse(json));
 }
 const workspace=validateState(values[0]),notebooks=verifyNotebooks(values.slice(1));
 return {manifest,workspace,notebooks};
}
