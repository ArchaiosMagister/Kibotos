// Versioned private ZIP. Every fragment is a self-contained analysis-backup/v1.
import {BACKUP_SCHEMA,BACKUP_STORES,validateAnalysisBackup,portableJob} from './analysis-backup.mjs';
import {sha256Text} from './corpus-units.mjs';
import {getZip} from './export-docx.mjs';
export const ARCHIVE_SCHEMA='kibotos/analysis-archive/v1';
export const PART_TARGET=8*1024*1024,PART_MAX=32*1024*1024,ARCHIVE_MAX=512*1024*1024,MAX_PARTS=4096;
const ensure=(ok,m)=>{if(!ok)throw Error(m);};
const encoder=new TextEncoder(),size=s=>encoder.encode(s).byteLength;
const empty=now=>({schema:BACKUP_SCHEMA,createdAt:now,units:[],jobs:[],runs:[],reviews:[]});
const counts=p=>Object.fromEntries(BACKUP_STORES.map(k=>[k,p[k].length]));
const totalCounts=rows=>Object.fromEntries(BACKUP_STORES.map(k=>[k,rows.reduce((n,r)=>n+r.counts[k],0)]));
const partPath=i=>'parts/'+String(i+1).padStart(5,'0')+'.json';
export function createPartCollector(now,{target=PART_TARGET}={}){
 ensure(Number.isSafeInteger(now)&&now>=0&&Number.isSafeInteger(target)&&target>=1024&&target<=PART_MAX,'Límite de fragmentación inválido.');
 const parts=[],baseBytes=size(JSON.stringify(empty(now)));let batch=empty(now),estimate=baseBytes,total=0;
 const flush=()=>{
  if(!batch.units.length)return;
  const json=JSON.stringify(batch),bytes=size(json);
  ensure(bytes<=PART_MAX&&total+bytes<=ARCHIVE_MAX&&parts.length<MAX_PARTS,'Copia demasiado grande; exporta por edición.');
  parts.push({path:partPath(parts.length),json,bytes,counts:counts(batch)});total+=bytes;batch=empty(now);estimate=baseBytes;
 };
 return {add(group){
  ensure(group.units.length===1,'Fragmento sin unidad única.');
  const clean={...group,jobs:group.jobs.map(portableJob)};
  const increment=BACKUP_STORES.reduce((n,k)=>n+clean[k].reduce((z,r)=>z+size(JSON.stringify(r))+1,0),0);
  ensure(baseBytes+increment<=PART_MAX,'Una unidad supera el tamaño máximo de un fragmento.');
  if(batch.units.length&&(estimate+increment>target||batch.units.length>=500||batch.jobs.length+clean.jobs.length>10000||batch.runs.length+clean.runs.length>10000||batch.reviews.length+clean.reviews.length>10000))flush();
  for(const k of BACKUP_STORES)for(const r of clean[k])batch[k].push(r);
  estimate+=increment;
 },finish(){flush();return parts;}};
}
export function validateArchiveManifest(m){
 ensure(m?.schema===ARCHIVE_SCHEMA&&Number.isSafeInteger(m.createdAt)&&m.createdAt>=0&&Array.isArray(m.parts)&&m.parts.length<=MAX_PARTS,'Inventario ZIP inválido.');
 let bytes=0;
 for(const [i,p] of m.parts.entries()){
  ensure(p?.path===partPath(i)&&/^[a-f0-9]{64}$/.test(p.sha256)&&Number.isSafeInteger(p.bytes)&&p.bytes>0&&p.bytes<=PART_MAX,'Identidad o tamaño de fragmento inválido.');
  ensure(p.counts&&BACKUP_STORES.every(k=>Number.isSafeInteger(p.counts[k])&&p.counts[k]>=0&&p.counts[k]<=(k==='units'?10000:100000))&&p.counts.units>0,'Recuentos de fragmento inválidos.');
  bytes+=p.bytes;
 }
 ensure(bytes<=ARCHIVE_MAX&&m.totalBytes===bytes&&m.counts&&BACKUP_STORES.every(k=>m.counts[k]===totalCounts(m.parts)[k]),'Totales de inventario incongruentes.');
 return m;
}
export async function makeAnalysisArchive(parts,createdAt){
 const Zip=await getZip(),z=new Zip(),rows=[];
 for(const p of parts){
  ensure(size(p.json)===p.bytes,'Fragmento alterado.');
  rows.push({path:p.path,bytes:p.bytes,counts:p.counts,sha256:await sha256Text(p.json)});
  z.file(p.path,p.json,{date:new Date(createdAt)});
 }
 const manifest=validateArchiveManifest({schema:ARCHIVE_SCHEMA,createdAt,parts:rows,totalBytes:rows.reduce((n,r)=>n+r.bytes,0),counts:totalCounts(rows)});
 z.file('manifest.json',JSON.stringify(manifest,null,2),{date:new Date(createdAt)});
 const blob=await z.generateAsync({type:'blob',mimeType:'application/zip',compression:'DEFLATE',compressionOptions:{level:3},streamFiles:true});
 ensure(blob.size<=ARCHIVE_MAX,'ZIP demasiado grande.');
 return {blob,manifest};
}
async function inspectArchive(file){
 ensure(file&&typeof file.size==='number'&&file.size>0&&file.size<=ARCHIVE_MAX,'Tamaño ZIP inválido.');
 const Zip=await getZip(),z=await Zip.loadAsync(await file.arrayBuffer());
 const manifestFile=z.file('manifest.json');ensure(manifestFile,'Falta manifest.json.');
 // JSZip exposes the central-directory uncompressed size internally.
 // This is a conservative early check in addition to the actual UTF-8 bytes.
 const bounded=async(entry,limit)=>{
  ensure(entry&&!entry.dir&&Number.isSafeInteger(entry._data?.uncompressedSize)&&entry._data.uncompressedSize<=limit,'Entrada ZIP demasiado grande o inválida.');
  const bytes=await entry.async('uint8array');
  ensure(bytes.byteLength<=limit,'Entrada ZIP demasiado grande.');
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 };
 const manifest=validateArchiveManifest(JSON.parse(await bounded(manifestFile,4*1024*1024)));
 const expected=new Set(['manifest.json',...manifest.parts.map(p=>p.path)]);
 for(const entry of Object.values(z.files))ensure(entry.dir?entry.name==='parts/':expected.has(entry.name)&&(!entry.unsafeOriginalName||entry.unsafeOriginalName===entry.name),'Entrada inesperada en el ZIP.');
 const read=async p=>{
  const json=await bounded(z.file(p.path),p.bytes);
  ensure(size(json)===p.bytes&&await sha256Text(json)===p.sha256,'Huella incorrecta en '+p.path+'.');
  const raw=JSON.parse(json);
  ensure(raw.createdAt===manifest.createdAt&&BACKUP_STORES.every(k=>Array.isArray(raw[k])&&raw[k].length===p.counts[k]),'Contenido distinto del inventario.');
  return raw;
 };
 return {manifest,read};
}
export async function restoreAnalysisArchive(store,file,{acceptReviews=false,onProgress=()=>{}}={}){
 const {manifest,read}=await inspectArchive(file);
 ensure(acceptReviews||manifest.counts.reviews===0,'La copia contiene decisiones docentes: requiere confirmación.');
 // First pass: verify every part, including record relationships, before any write.
 const seenUnits=new Set(),seenReviews=new Set();
 for(const [i,p] of manifest.parts.entries()){
  const b=await validateAnalysisBackup(await read(p));
  for(const u of b.units){ensure(!seenUnits.has(u.id),'Unidad repetida entre fragmentos.');seenUnits.add(u.id);}
  for(const r of b.reviews){ensure(!seenReviews.has(r.id),'Revisión repetida entre fragmentos.');seenReviews.add(r.id);}
  onProgress({phase:'verify',done:i+1,total:manifest.parts.length});
 }
 // Second pass: each fragment is an atomic merge. Resume safely by reimporting.
 const stats={units:0,jobs:0,runs:0,reviews:0,completed:0,existing:0};
 let done=0;
 try{
  for(const p of manifest.parts){
   const b=await read(p),r=await store.importBackup(b,{acceptReviews});
   for(const k of Object.keys(stats))stats[k]+=r[k];
   done++;onProgress({phase:'merge',done,total:manifest.parts.length});
  }
 }catch(e){throw Error('Restauración detenida tras '+done+'/'+manifest.parts.length+' fragmentos. Los anteriores se conservan; corrige el conflicto y vuelve a importar. '+(e.message||e));}
 return {manifest,stats,done};
}
