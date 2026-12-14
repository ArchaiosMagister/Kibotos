// Private comparison layer, independent of any lemmatizer.
import {corpusUnits} from './corpus-units.mjs';
import {parseTreebank,alignTreebank,ALIGNMENT_REVISION} from './annotation-alignment.mjs';
import {validateCorpusUnit,prepareAnalysisJob,automaticRecord,unitVersionKey} from './analysis-records.mjs';
import {BACKUP_SCHEMA,equalRecords} from './analysis-backup.mjs';
const ensure=(v,m)=>{if(!v)throw Error(m);};
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
export const EXTERNAL_LIMIT=48000000;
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
 return {id:source.id,format:source.format,repo:source.repo,ref:source.ref,path:source.path,url,blob,sha256:hex(await crypto.subtle.digest('SHA-256',bytes)),bytes:bytes.byteLength,document:source.document,editionUrn:source.editionUrn,license:source.license,redistribution:'private-comparison-only',attribution:source.format==='glaux'?'Alek Keersmaekers et al., GLAUx; annotations from source treebanks retain their attribution. AGDT where marked manual: Celano, Crane, Almas, Ivanova, Yordanova.':'Perseus Digital Library, Tufts University; Celano, Crane, Almas, Ivanova, Yordanova.'};
}
export async function prepareExternalComparison(parsed,source,bytes){
 ensure(parsed.source.urn===source.editionUrn&&parsed.canonical,'La fuente anotada no corresponde a esta edición.');
 const provenance=await verifyAnnotationBytes(source,bytes);
 const units=await corpusUnits(parsed);
 const tree=parseTreebank(new TextDecoder('utf-8',{fatal:true}).decode(bytes),source);
 return buildExternalComparison(units,alignTreebank(units,tree),provenance);
}
export function buildExternalComparison(units,result,provenance){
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
 return {source:provenance,summary:result.summary,rows};
}
export async function makeExternalBackup(comparison,existing,now=Date.now()){
 const oldJobs=new Map(existing.jobs.map(j=>[j.key,j])),oldRuns=new Map(existing.runs.map(r=>[r.key,r]));
 const out={schema:BACKUP_SCHEMA,createdAt:now,units:[],jobs:[],runs:[],reviews:[]};
 const versions={engine:'external-annotation',engineData:comparison.source.sha256,selector:'none',syntax:'as-published',rules:ALIGNMENT_REVISION,source:comparison.source.repo+'@'+comparison.source.ref+'/'+comparison.source.path};
 for(const row of comparison.rows){
  const unit=await validateCorpusUnit(row.unit),job=await prepareAnalysisJob(unit,{kind:'external-alignment',versions});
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
  out.units.push(unit);out.jobs.push(done);out.runs.push(run);
 }
 return out;
}
