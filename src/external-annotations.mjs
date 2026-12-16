// Private comparison layer, independent of any lemmatizer.
import {corpusUnits} from './corpus-units.mjs';
import {parseTreebank,alignTreebank,ALIGNMENT_REVISION} from './annotation-alignment.mjs';
import {validateCorpusUnit,prepareAnalysisJob,automaticRecord,unitVersionKey} from './analysis-records.mjs';
import {BACKUP_SCHEMA,equalRecords} from './analysis-backup.mjs';
const ensure=(v,m)=>{if(!v)throw Error(m);};
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
export const EXTERNAL_LIMIT=48000000;
export const SEMANTIC_REVISION='agdt-sg-1';
export function annotationUrl(source){
 ensure(source&&/^[\w.-]+\/[\w.-]+$/.test(source.repo)&&/^[a-f0-9]{40}$/.test(source.ref)&&/^[a-f0-9]{40}$/.test(source.blob)&&typeof source.path==='string'&&/^[\w./-]+\.xml$/.test(source.path)&&!source.path.split('/').includes('..')&&!source.path.startsWith('/'),'Identidad de fuente inválida.');
 return 'https://raw.githubusercontent.com/'+source.repo+'/'+source.ref+'/'+source.path;
}
export async function verifyAnnotationBytes(source,bytes){
 const url=annotationUrl(source);
 ensure(bytes instanceof ArrayBuffer&&bytes.byteLength>0&&bytes.byteLength<=EXTERNAL_LIMIT,'Tamaño de XML externo inválido.');
 const prefix=new TextEncoder().encode('blob '+bytes.byteLength+'\0'),git=new Uint8Array(prefix.length+bytes.byteLength);
 git.set(prefix);git.set(new Uint8Array(bytes),prefix.length);
 const blob=hex(await crypto.subtle.digest('SHA-1',git));
 ensure(blob===source.blob,'El XML no coincide con la revisión de origen fijada.');
 const sha256=hex(await crypto.subtle.digest('SHA-256',bytes));
 ensure((source.sha256===undefined||source.sha256===sha256)&&(source.bytes===undefined||source.bytes===bytes.byteLength),'La huella SHA-256 o el tamaño no coinciden con la fuente fijada.');
 return {id:source.id,format:source.format,repo:source.repo,ref:source.ref,path:source.path,url,blob,sha256,bytes:bytes.byteLength,document:source.document,editionUrn:source.editionUrn,license:source.license,redistribution:'private-comparison-only',...(source.referenceAttribute?{referenceAttribute:source.referenceAttribute}:{}),...(source.annotationLayer?{annotationLayer:source.annotationLayer}:{}),attribution:source.attribution|| (source.format==='glaux'?'Alek Keersmaekers et al., GLAUx; annotations from source treebanks retain their attribution. AGDT where marked manual: Celano, Crane, Almas, Ivanova, Yordanova.':'Perseus Digital Library, Tufts University; Celano, Crane, Almas, Ivanova, Yordanova.')};
}
// Optional, explicitly requested acquisition of a pinned public XML.
// No teacher data, credentials, or search terms are included in this GET.
// The file is not retained in the service-worker shell or repository.
export async function downloadAnnotationBytes(source,{fetcher=globalThis.fetch}={}){
 ensure(Number.isSafeInteger(source?.bytes)&&source.bytes>0&&source.bytes<=EXTERNAL_LIMIT&&/^[a-f0-9]{64}$/u.test(source.sha256||''),'La fuente no tiene tamaño y SHA-256 fijados.');
 const url=annotationUrl(source);
 let response;try{response=await fetcher(url,{method:'GET',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(60000)});}catch{throw Error('No se pudo descargar el XML. Puedes seleccionar el fichero original guardado en tu dispositivo.');}
 ensure(response.ok,'La fuente anotada respondió HTTP '+response.status+'.');
 const reader=response.body?.getReader();
 ensure(reader,'No se pudo leer el XML descargado.');
 const result=new Uint8Array(source.bytes);let offset=0;
 try{
  for(;;){const {done,value}=await reader.read();if(done)break;ensure(offset+value.byteLength<=result.byteLength,'El XML supera el tamaño fijado.');result.set(value,offset);offset+=value.byteLength;}
  ensure(offset===result.byteLength,'Descarga incompleta del XML.');
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 await verifyAnnotationBytes(source,result.buffer);
 return result.buffer;
}
export async function prepareExternalComparison(parsed,source,bytes){
 ensure(parsed.source.urn===source.editionUrn&&parsed.canonical,'La fuente anotada no corresponde a esta edición.');
 const provenance=await verifyAnnotationBytes(source,bytes);
 const units=await corpusUnits(parsed);
 const xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes),tree=parseTreebank(xml,source);
 return buildExternalComparison(units,alignTreebank(units,tree),provenance,source.format==='agdt'?readAgdtSemanticLabels(xml):null);
}
export function readAgdtSemanticLabels(xml){
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 ensure(doc.documentElement?.localName==='treebank'&&!doc.getElementsByTagName('parsererror').length,'Treebank semántico inválido.');
 const labels=new Map();
 for(const sentence of doc.getElementsByTagName('sentence'))for(const word of sentence.getElementsByTagName('word')){
  const id=sentence.getAttribute('id')+':'+word.getAttribute('id'),sg=word.getAttribute('sg')||'';
  if(sg.trim()&&!word.hasAttribute('artificial')&&!word.hasAttribute('insertion_id')){
   ensure(!labels.has(id)&&sg.length<=1000,'Etiqueta SG inválida o duplicada.');labels.set(id,sg);
  }
 }
 return labels;
}
export function buildExternalComparison(units,result,provenance,semanticLabels=null){
 const byKey=new Map(units.map(u=>[u.key,u]));
 const occurrences=new Map(),bound=new Map();
 for(const x of result.matches){
  const u=byKey.get(x.unitKey);
  ensure(u&&u.textSha256===x.textSha256&&u.text.slice(x.start,x.end)===x.word,'Ancla externa inválida.');
  ensure(!bound.has(x.source.id),'Nodo de fuente duplicado.');
  const anchor={unitId:unitVersionKey(u),ref:u.ref,start:x.start,end:x.end,word:x.word,kind:x.kind};
  bound.set(x.source.id,anchor);
  if(!occurrences.has(u.key))occurrences.set(u.key,[]);
  occurrences.get(u.key).push({anchor,source:x.source});
 }
 const rows=[],scopeByRef=new Map();
 for(const r of result.rows)for(const ref of r.refs||[r.ref]){if(!scopeByRef.has(ref))scopeByRef.set(ref,[]);scopeByRef.get(ref).push(r);}
 for(const [key,items] of occurrences){
  const unit=byKey.get(key);
  // A citation can cover multiple sections. Do not copy its unanchored nodes
  // into a guessed section. Record the original range on each source node.
  const sourceRows=scopeByRef.get(unit.ref)||[];
  const links=items.map(x=>({...x,head:x.source.head==='0'?{status:'root'}:bound.has(x.source.headId)?{status:'anchored',anchor:bound.get(x.source.headId)}:{status:'unresolved'}}));
  const payload={schema:'kibotos/external-comparison/v1',source:provenance,alignmentRevision:ALIGNMENT_REVISION,scope:sourceRows,occurrences:links};
  rows.push({unit,payload,evidence:links.map(x=>({concept:'external-alignment',ranges:[{start:x.anchor.start,end:x.anchor.end,text:x.anchor.word}]}))});
 }
 const semanticRows=[];
 if(semanticLabels&&provenance.format==='agdt'){
  for(const row of rows){
   const occurrences=row.payload.occurrences.map(x=>({...x,sg:semanticLabels.get(x.source.id)||''}));
   if(!occurrences.some(x=>x.sg))continue;
   semanticRows.push({unit:row.unit,payload:{schema:'kibotos/external-semantics/v1',source:provenance,alignmentRevision:ALIGNMENT_REVISION,semanticRevision:SEMANTIC_REVISION,occurrences},evidence:row.evidence});
  }
 }
 return {source:provenance,summary:result.summary,rows,semanticRows};
}
export async function makeExternalBackup(comparison,existing,now=Date.now()){
 const oldJobs=new Map(existing.jobs.map(j=>[j.key,j])),oldRuns=new Map(existing.runs.map(r=>[r.key,r]));
 const out={schema:BACKUP_SCHEMA,createdAt:now,units:[],jobs:[],runs:[],reviews:[]};
 const baseVersions={engine:'external-annotation',engineData:comparison.source.sha256,selector:'none',syntax:'as-published',rules:ALIGNMENT_REVISION,source:comparison.source.repo+'@'+comparison.source.ref+'/'+comparison.source.path};
 const semanticRows=comparison.semanticRows||[];
 ensure(!semanticRows.length||comparison.source.format==='agdt','Semántica SG sólo de AGDT.');
 const unitMap=new Map(),rowKeys=new Set(),baseRows=new Map(comparison.rows.map(row=>[unitVersionKey(row.unit),row]));
 const allRows=[...comparison.rows.map(row=>({row,kind:'external-alignment'})),...semanticRows.map(row=>({row,kind:'external-semantics'}))];
 for(const {row,kind} of allRows){
  const semantic=kind==='external-semantics';
  const unit=await validateCorpusUnit(row.unit),versions=semantic?{...baseVersions,rules:ALIGNMENT_REVISION+'+'+SEMANTIC_REVISION}:baseVersions,job=await prepareAnalysisJob(unit,{kind,versions});
  if(semantic){
   const original=baseRows.get(unit.id),nodes=row.payload?.occurrences;
   ensure(row.payload?.schema==='kibotos/external-semantics/v1'&&row.payload.semanticRevision===SEMANTIC_REVISION&&row.payload.source?.format==='agdt'&&equalRecords(row.payload.source,comparison.source)&&row.payload.alignmentRevision===ALIGNMENT_REVISION&&original?.payload.alignmentRevision===ALIGNMENT_REVISION&&Array.isArray(nodes)&&nodes.every(x=>typeof x.sg==='string'&&x.sg.length<=1000)&&equalRecords(nodes.map(({sg,...node})=>node),original.payload.occurrences)&&equalRecords(row.evidence,original.evidence),'La capa SG no corresponde al cotejo original.');
  }
  ensure(!rowKeys.has(job.key),'Resultado de cotejo duplicado.');rowKeys.add(job.key);
  const oldUnit=unitMap.get(unit.id);ensure(!oldUnit||equalRecords(oldUnit,unit),'Unidad de cotejo incompatible.');unitMap.set(unit.id,unit);
  const old=oldJobs.get(job.key),oldRun=oldRuns.get(job.key);
  let done={...job,status:'done',attempts:1,lease:null,error:null,createdAt:now,completedAt:now};
  let run=automaticRecord(done,unit,row,now);
  if(oldRun){
   const expected=automaticRecord(job,unit,row,oldRun.createdAt);
   ensure(equalRecords(oldRun,expected)&&old?.status==='done','Conflicto de anotación externa; no se ha sobrescrito.');
   done=old;run=oldRun;
  }else if(old){
   ensure(old.status!=='leased','Una tarea de comparación tiene una reserva local.');
   done={...done,createdAt:Math.min(old.createdAt,now),attempts:Math.max(old.attempts,1)};
  }
  out.jobs.push(done);out.runs.push(run);
 }
 out.units=[...unitMap.values()];
 return out;
}
