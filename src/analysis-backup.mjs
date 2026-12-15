// Private backup of derived records. Validation precedes one atomic merge.
import {validateCorpusUnit,prepareAnalysisJob,automaticRecord,reviewRecord} from './analysis-records.mjs';
import {verifyTeacherMorphologyHashes} from './teacher-morphology-record.mjs';
export const BACKUP_SCHEMA='kibotos/analysis-backup/v1';
export const BACKUP_LIMIT=128*1024*1024;
export const BACKUP_STORES=['units','jobs','runs','reviews'];
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const timestamp=v=>Number.isSafeInteger(v)&&v>=0;
const idOf=(store,row)=>['units','reviews'].includes(store)?row.id:row.key;
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export const equalRecords=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const fields=(obj,keys)=>Object.fromEntries(keys.map(k=>[k,obj[k]]));
const JOB_FIELDS=['key','unitId','kind','versions','contextText','contextSha256','unitOffset'];
const jobIdentity=j=>fields(j,JOB_FIELDS);
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function portableJob(j){
 // Never export a live reservation token or owner. An interrupted job is pending.
 return j.status==='leased'?{...j,status:'queued',lease:null,error:null}:j;
}
function index(store,rows){
 const m=new Map();for(const r of rows){const id=idOf(store,r);ensure(typeof id==='string'&&!m.has(id),'Identidad duplicada en '+store+'.');m.set(id,r);}return m;
}
export function validateReviewChains(reviews){
 const children=new Set();
 for(const r of reviews.values()){
  if(r.supersedes!==null){
   const prev=reviews.get(r.supersedes);
   ensure(prev&&prev.runKey===r.runKey&&prev.status===r.status&&prev.id!==r.id,'Cadena de revisión inválida.');
   ensure(!children.has(prev.id),'Dos revisiones incompatibles sustituyen a la misma decisión.');children.add(prev.id);
  }
 }
 const done=new Set();
 for(const r of reviews.values()){
  let current=r;const visited=new Set();
  while(current&&!done.has(current.id)){
   ensure(!visited.has(current.id),'Ciclo de revisiones.');visited.add(current.id);
   current=current.supersedes===null?null:reviews.get(current.supersedes);
  }
  for(const id of visited)done.add(id);
 }
}
export async function validateAnalysisBackup(raw){
 ensure(raw&&raw.schema===BACKUP_SCHEMA&&timestamp(raw.createdAt),'Formato de copia de análisis no reconocido.');
 for(const s of BACKUP_STORES)ensure(Array.isArray(raw[s])&&raw[s].length<=(s==='units'?10000:100000),'Lote inválido en '+s+'.');
 ensure(JSON.stringify(raw).length<=BACKUP_LIMIT,'Copia demasiado grande.');
 const units=await Promise.all(raw.units.map(async u=>{
  const v=await validateCorpusUnit(u);
  const clean=fields(v,['id','key','urn','editionSha256','ref','layer','text','textSha256','tokenizer','tokens']);
  ensure(equalRecords(u,clean),'Unidad no canónica en copia.');return clean;
 }));
 const um=index('units',units);
 const jobs=await Promise.all(raw.jobs.map(async j=>{
  const unit=um.get(j?.unitId);ensure(unit,'Trabajo sin unidad.');
  const expected=await prepareAnalysisJob(unit,j);
  ensure(equalRecords(jobIdentity(j),expected),'Identidad o contexto de trabajo alterados.');
  ensure(['queued','leased','failed','done'].includes(j.status)&&timestamp(j.createdAt)&&Number.isSafeInteger(j.attempts)&&j.attempts>=0,'Estado de trabajo inválido.');
  const p=portableJob(j);
  ensure(p.status==='failed'?typeof p.error==='string'&&p.error.trim()&&p.error.length<=10000:p.error===null,'Diagnóstico de trabajo inválido.');
  ensure(p.status==='done'?timestamp(p.completedAt)&&p.completedAt>=p.createdAt:p.completedAt===undefined,'Fecha de conclusión inválida.');
  ensure(p.lease===null,'Reserva exportada inválida.');
  return {...expected,status:p.status,attempts:p.attempts,lease:null,error:p.error,createdAt:p.createdAt,...(p.status==='done'?{completedAt:p.completedAt}:{})};
 }));
 const jm=index('jobs',jobs);
 const runs=await Promise.all(raw.runs.map(async r=>{
  const j=jm.get(r?.key),u=j&&um.get(j.unitId);
  ensure(j&&u&&j.status==='done'&&timestamp(r.createdAt)&&r.createdAt===j.completedAt,'Resultado sin trabajo terminado.');
  const expected=automaticRecord(j,u,{payload:r.payload,evidence:r.evidence},r.createdAt);
  ensure(equalRecords(r,expected),'Resultado o evidencia alterados.');if(j.kind==='external-morphology')await verifyTeacherMorphologyHashes(r.payload);return expected;
 }));
 const rm=index('runs',runs);
 for(const j of jobs)ensure((j.status==='done')===rm.has(j.key),'Trabajo y resultado incoherentes.');
 const reviews=raw.reviews.map(r=>{
  const run=rm.get(r?.runKey),u=run&&um.get(run.unitId);
  ensure(run&&u&&UUID.test(r.id)&&timestamp(r.createdAt)&&r.createdAt>=run.createdAt,'Revisión sin cálculo o identidad válida.');
  const expected={...reviewRecord(run,u,r,r.createdAt),id:r.id};
  ensure(equalRecords(r,expected),'Revisión alterada.');return expected;
 });
 const rev=index('reviews',reviews);validateReviewChains(rev);
 return {schema:BACKUP_SCHEMA,createdAt:raw.createdAt,units,jobs,runs,reviews};
}
export function planAnalysisMerge(current,incoming,{acceptReviews=false}={}){
 ensure(acceptReviews||incoming.reviews.length===0,'La copia contiene decisiones docentes: se requiere confirmación expresa.');
 const c=Object.fromEntries(BACKUP_STORES.map(s=>[s,index(s,current[s])]));
 const additions=Object.fromEntries(BACKUP_STORES.map(s=>[s,[]]));
 const updates=[],stats={units:0,jobs:0,runs:0,reviews:0,completed:0,existing:0};
 for(const s of ['units','runs','reviews'])for(const r of incoming[s]){
  const id=idOf(s,r),old=c[s].get(id);
  if(old){ensure(equalRecords(old,r),'Conflicto de '+s+': no se ha sobrescrito ningún dato.');stats.existing++;}
  else{c[s].set(id,r);additions[s].push(r);stats[s]++;}
 }
 for(const j of incoming.jobs){
  const old=c.jobs.get(j.key);
  if(!old){c.jobs.set(j.key,j);additions.jobs.push(j);stats.jobs++;continue;}
  ensure(equalRecords(jobIdentity(old),jobIdentity(j)),'Trabajo incompatible.');
  if(j.status==='done'&&old.status!=='done'){
   ensure(old.status!=='leased','Un trabajo tiene una reserva local: termina o recupera el trabajo antes de importar.');
   const next={...j,attempts:Math.max(old.attempts,j.attempts),createdAt:Math.min(old.createdAt,j.createdAt)};
   c.jobs.set(j.key,next);updates.push(next);stats.completed++;
  }else if(j.status==='done'&&old.status==='done'){
   ensure(old.completedAt===j.completedAt,'Conclusiones incompatibles.');
   stats.existing++;
  }else stats.existing++;
 }
 for(const j of c.jobs.values())ensure(c.units.has(j.unitId)&&(j.status==='done')===c.runs.has(j.key),'Conflicto entre trabajos y resultados.');
 for(const r of c.runs.values())ensure(c.jobs.has(r.key)&&c.units.has(r.unitId),'Resultado huérfano.');
 for(const r of c.reviews.values())ensure(c.runs.has(r.runKey),'Revisión huérfana.');
 validateReviewChains(c.reviews);
 return {additions,updates,stats};
}
