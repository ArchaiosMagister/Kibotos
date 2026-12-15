// Private, derived analyses only. Does not implement morphology, select lemmas
// or modify lexical preferences in Lexicon Classicum or academic workspaces.
import {validateCorpusUnit,prepareAnalysisJob,automaticRecord,reviewRecord} from './analysis-records.mjs';
import {makeExternalBackup} from './external-annotations.mjs';
import {makeTeacherMorphologyBackup} from './teacher-morphology.mjs';
import {BACKUP_SCHEMA,BACKUP_STORES,portableJob,validateAnalysisBackup,planAnalysisMerge,equalRecords} from './analysis-backup.mjs';
import {createPartCollector} from './analysis-archive.mjs';
export const ANALYSIS_DB='kibotos-analysis-v1';
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const completed=t=>new Promise((resolve,reject)=>{t.oncomplete=()=>resolve();t.onabort=()=>reject(t.error||Error('Transacción abortada.'));});
const ensure=(ok,message)=>{if(!ok)throw Error(message);};
const time=n=>{ensure(Number.isSafeInteger(n)&&n>=0,'Fecha inválida.');return n;};
const stores=['units','jobs','runs','reviews'];
async function transaction(db,names,mode,fn){
 const t=db.transaction(names,mode),done=completed(t);done.catch(()=>{});
 try{const s=Object.fromEntries(names.map(k=>[k,t.objectStore(k)])),result=await fn(s);await done;return result;}
 catch(e){try{t.abort();}catch{}await done.catch(()=>{});throw e;}
}
export async function openAnalysisStore(){
 const opening=indexedDB.open(ANALYSIS_DB,1);
 opening.onupgradeneeded=()=>{
  const db=opening.result;
  for(const s of stores){
   if(db.objectStoreNames.contains(s))continue;
   const obj=db.createObjectStore(s,{keyPath:['units','reviews'].includes(s)?'id':'key'});
   if(s==='jobs'||s==='runs')obj.createIndex('byUnit','unitId');
   if(s==='reviews')obj.createIndex('byRun','runKey');
  }
 };
 const db=await req(opening);db.onversionchange=()=>db.close();
 const tx=(names,mode,fn)=>transaction(db,names,mode,fn);
 const read=(name,key)=>tx([name],'readonly',s=>req(s[name].get(key)));
 const list=(name,index,key)=>tx([name],'readonly',s=>req(s[name].index(index).getAll(key)));
 return {
  close:()=>db.close(),
  async registerUnits(units){
   ensure(Array.isArray(units)&&units.length<=10000,'Lote de unidades inválido.');
   const rows=await Promise.all(units.map(validateCorpusUnit));
   ensure(new Set(rows.map(u=>u.id)).size===rows.length,'Unidades duplicadas en lote.');
   return tx(['units'],'readwrite',async({units})=>{
    let added=0,existing=0;
    for(const row of rows){
     const old=await req(units.get(row.id));
     if(old){ensure(old.text===row.text&&JSON.stringify(old.tokens)===JSON.stringify(row.tokens),'Conflicto de unidad inmutable.');existing++;}
     else{await req(units.add(row));added++;}
    }
    return {added,existing};
   });
  },
  unit:id=>read('units',id),
  job:key=>read('jobs',key),
  run:key=>read('runs',key),
  runs:unitId=>list('runs','byUnit',unitId),
  reviews:runKey=>list('reviews','byRun',runKey),
  async enqueue(unitId,spec,now=Date.now()){
   time(now);const unit=await read('units',unitId);ensure(unit,'Unidad no registrada.');
   const job=await prepareAnalysisJob(unit,spec);
   return tx(['jobs','runs'],'readwrite',async({jobs,runs})=>{
    const old=await req(jobs.get(job.key));if(old)return {job:old,reused:true};
    ensure(!await req(runs.get(job.key)),'Resultado huérfano.');
    const row={...job,status:'queued',attempts:0,lease:null,error:null,createdAt:now};
    await req(jobs.add(row));return {job:row,reused:false};
   });
  },
  async claimNext(owner,{now=Date.now(),leaseMs=60000,kind=null}={}){
   time(now);ensure(typeof owner==='string'&&owner.trim()&&owner.length<=200&&Number.isSafeInteger(leaseMs)&&leaseMs>=1000&&leaseMs<=3600000,'Reserva inválida.');
   return tx(['jobs'],'readwrite',async({jobs})=>{
    const candidates=(await req(jobs.getAll())).filter(j=>(kind===null||j.kind===kind)&&(j.status==='queued'||j.status==='leased'&&j.lease.expiresAt<=now));
    candidates.sort((a,b)=>a.createdAt-b.createdAt||(a.key<b.key?-1:a.key>b.key?1:0));
    const j=candidates[0];if(!j)return null;
    const lease={owner,token:crypto.randomUUID(),expiresAt:now+leaseMs};
    const row={...j,status:'leased',attempts:j.attempts+1,lease,error:null};
    await req(jobs.put(row));return row;
   });
  },
  async renew(key,token,{now=Date.now(),leaseMs=60000}={}){
   time(now);ensure(Number.isSafeInteger(leaseMs)&&leaseMs>=1000&&leaseMs<=3600000,'Reserva inválida.');
   return tx(['jobs'],'readwrite',async({jobs})=>{
    const j=await req(jobs.get(key));checkLease(j,token,now);
    const row={...j,lease:{...j.lease,expiresAt:now+leaseMs}};await req(jobs.put(row));return row;
   });
  },
  async complete(key,token,result,now=Date.now()){
   time(now);return tx(['units','jobs','runs'],'readwrite',async({units,jobs,runs})=>{
    const job=await req(jobs.get(key));checkLease(job,token,now);
    const unit=await req(units.get(job.unitId));ensure(unit,'Unidad ausente.');
    ensure(!await req(runs.get(key)),'Resultado inmutable existente.');
    const row=automaticRecord(job,unit,result,now);
    await req(runs.add(row));await req(jobs.put({...job,status:'done',lease:null,completedAt:now,error:null}));
    return row;
   });
  },
  async fail(key,token,error,now=Date.now()){
   time(now);ensure(typeof error==='string'&&error.trim()&&error.length<=10000,'Fallo sin diagnóstico.');
   return tx(['jobs'],'readwrite',async({jobs})=>{const job=await req(jobs.get(key));checkLease(job,token,now);
    const row={...job,status:'failed',lease:null,error};await req(jobs.put(row));return row;});
  },
  async retry(key){
   return tx(['jobs'],'readwrite',async({jobs})=>{const job=await req(jobs.get(key));ensure(job?.status==='failed','Solo se reintentan fallos registrados.');
    const row={...job,status:'queued',lease:null,error:null};await req(jobs.put(row));return row;});
  },
  async review(key,values,now=Date.now()){
   time(now);return tx(['units','runs','reviews'],'readwrite',async({units,runs,reviews})=>{
    const run=await req(runs.get(key));ensure(run,'Resultado automático ausente.');
    const unit=await req(units.get(run.unitId));ensure(unit,'Unidad ausente.');
    const row=reviewRecord(run,unit,values,now);
    if(row.supersedes){
     const previous=await req(reviews.get(row.supersedes));
     ensure(previous?.runKey===key&&previous.status===row.status,'Revisión de otro cálculo o estado.');
     const history=await req(reviews.index('byRun').getAll(key));
     ensure(!history.some(r=>r.supersedes===previous.id),'Revisión ya sustituida: conflicto concurrente.');
    }
    await req(reviews.add(row));return row;
   });
  },
  // Read a consistent view without cloning all analysis payloads at once.
  // Visitor is synchronous and must not perform writes or await inside the transaction.
  async scanRuns(visitor,{kind=null}={}){
   ensure(typeof visitor==='function','Visitante de análisis inválido.');
   return tx(['units','runs'],'readonly',async({units,runs})=>{
    const unitMap=new Map((await req(units.getAll())).map(u=>[u.id,u]));
    return new Promise((resolve,reject)=>{
     let scanned=0;const cursor=runs.openCursor();
     cursor.onerror=()=>reject(cursor.error);
     cursor.onsuccess=()=>{
      const c=cursor.result;if(!c){resolve(scanned);return;}
      try{const r=c.value,u=unitMap.get(r.unitId);if(u&&(!kind||(Array.isArray(kind)?kind.includes(r.kind):r.kind===kind))){visitor(u,r);scanned++;}c.continue();}
      catch(e){reject(e);}
     };
    });
   });
  },
  async exportBackupParts(now=Date.now(),options={}){
   time(now);const collector=createPartCollector(now,options);
   return tx(stores,'readonly',async(s)=>{
    // The full snapshot shares one read transaction, without getAll() of runs.
    const keys=await req(s.units.getAllKeys());
    for(const id of keys){
     const u=await req(s.units.get(id));
     const jobs=await req(s.jobs.index('byUnit').getAll(id)),runs=await req(s.runs.index('byUnit').getAll(id)),reviews=[];
     for(const r of runs)reviews.push(...await req(s.reviews.index('byRun').getAll(r.key)));
     collector.add({units:[u],jobs,runs,reviews});
    }
    return collector.finish();
   });
  },
  async exportBackup(now=Date.now()){
   time(now);return tx(stores,'readonly',async(s)=>{
    const data={schema:BACKUP_SCHEMA,createdAt:now};
    for(const k of BACKUP_STORES)data[k]=await req(s[k].getAll());
    data.jobs=data.jobs.map(portableJob);return data;
   });
  },
  // A verified, freshly prepared treebank can contain tens of thousands of
  // occurrences. Merge by key in a single transaction, not by exporting the
  // entire existing database. Backups from files still use strict validation.
  async importExternalComparison(comparison,now=Date.now()){
   time(now);return this.mergeComparisonBundle(await makeExternalBackup(comparison,{jobs:[],runs:[]},now));
  },
  async importTeacherMorphology(comparison,now=Date.now()){
   time(now);return this.mergeComparisonBundle(await makeTeacherMorphologyBackup(comparison,now));
  },
  async mergeComparisonBundle(bundle){
   ensure(bundle?.schema===BACKUP_SCHEMA&&Array.isArray(bundle.units)&&Array.isArray(bundle.jobs)&&Array.isArray(bundle.runs)&&Array.isArray(bundle.reviews)&&!bundle.reviews.length,'Lote de contraste inválido.');
   const unitMap=new Map(bundle.units.map(u=>[u.id,u]));
   ensure(unitMap.size===bundle.units.length&&new Set(bundle.jobs.map(j=>j.key)).size===bundle.jobs.length&&bundle.jobs.length===bundle.runs.length,'Lote de cotejo inválido.');
   return tx(['units','jobs','runs'],'readwrite',async({units,jobs,runs})=>{
    const counts={units:0,jobs:0,runs:0,reviews:0,completed:0,existing:0};
    for(let i=0;i<bundle.jobs.length;i++){
     const j=bundle.jobs[i],r=bundle.runs[i],u=unitMap.get(j.unitId);
     ensure(u&&j.key===r.key&&j.unitId===r.unitId,'Resultado de cotejo sin unidad.');
     const oldUnit=await req(units.get(u.id));
     if(oldUnit){ensure(equalRecords(oldUnit,u),'Conflicto de unidad inmutable.');counts.existing++;}
     else{await req(units.add(u));counts.units++;}
     const oldJob=await req(jobs.get(j.key)),oldRun=await req(runs.get(r.key));
     if(oldRun){
      ensure(oldJob?.status==='done'&&oldJob.completedAt===oldRun.createdAt&&equalRecords(oldRun,{...r,createdAt:oldRun.createdAt}),'Conflicto de anotación externa; no se ha sobrescrito.');
      counts.existing+=2;continue;
     }
     if(oldJob){
      ensure(oldJob.status!=='done'&&oldJob.status!=='leased','Trabajo terminado o reservado incompatible.');
      await req(jobs.put({...j,createdAt:Math.min(oldJob.createdAt,j.createdAt),attempts:Math.max(oldJob.attempts,j.attempts)}));counts.completed++;
     }else{await req(jobs.add(j));counts.jobs++;}
     await req(runs.add(r));counts.runs++;
    }
    return counts;
   });
  },
  async importBackup(raw,options={}){
   const bundle=await validateAnalysisBackup(raw);
   return tx(stores,'readwrite',async(s)=>{
    const current={units:[],jobs:[],runs:[],reviews:[]};
    // Scoped reads: all local records for imported unit IDs (including review
    // chains) and any colliding review ID elsewhere; no full database clone.
    const knownReviews=new Set();
    for(const u of bundle.units){
     const old=await req(s.units.get(u.id));if(!old)continue;
     current.units.push(old);
     current.jobs.push(...await req(s.jobs.index('byUnit').getAll(u.id)));
     const runs=await req(s.runs.index('byUnit').getAll(u.id));current.runs.push(...runs);
     for(const r of runs)for(const v of await req(s.reviews.index('byRun').getAll(r.key))){current.reviews.push(v);knownReviews.add(v.id);}
    }
    for(const r of bundle.reviews)if(!knownReviews.has(r.id)){
     const old=await req(s.reviews.get(r.id));
     ensure(!old,'Identidad de revisión ya vinculada a otra unidad.');
    }
    const plan=planAnalysisMerge(current,bundle,options);
    for(const k of BACKUP_STORES)for(const r of plan.additions[k])await req(s[k].add(r));
    for(const j of plan.updates)await req(s.jobs.put(j));
    return plan.stats;
   });
  },
  async stats(){
   return tx(stores,'readonly',async(s)=>{
    const counts={units:await req(s.units.count()),runs:await req(s.runs.count()),reviews:await req(s.reviews.count()),queued:0,leased:0,failed:0,done:0};
    for(const j of await req(s.jobs.getAll()))counts[j.status]++;
    return counts;
   });
  }
 };
}
function checkLease(job,token,now){
 ensure(job?.status==='leased'&&typeof token==='string'&&job.lease.token===token&&job.lease.expiresAt>now,'Reserva caducada o perteneciente a otro trabajador.');
}
