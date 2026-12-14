import test from 'node:test';
import assert from 'node:assert/strict';
import {createCorpusUnit} from '../src/corpus-units.mjs';
import {validateCorpusUnit,prepareAnalysisJob,automaticRecord,reviewRecord} from '../src/analysis-records.mjs';
import {BACKUP_SCHEMA,validateAnalysisBackup,planAnalysisMerge,portableJob} from '../src/analysis-backup.mjs';
const work={urn:'urn:cts:greekLit:fixture.work.edition',sha256:'a'.repeat(64)},versions={engine:'fixture',engineData:'1',selector:'none',syntax:'none',rules:'1',source:'none'};
const empty=()=>({units:[],jobs:[],runs:[],reviews:[]});
async function fixture(){
 const u=await validateCorpusUnit(await createCorpusUnit(work,'1','main','ὁ λόγος.'));
 const j=await prepareAnalysisJob(u,{kind:'grammar-evidence',versions});
 const job={...j,status:'done',attempts:1,lease:null,error:null,createdAt:1,completedAt:2};
 const run=automaticRecord(job,u,{payload:{source:'fixture'},evidence:[{concept:'fixture',ranges:[{start:2,end:7,text:'λόγος'}]}]},2);
 const r=reviewRecord(run,u,{status:'teacher-ratified',reviewer:'fixture',decision:'accept',reason:'explicit'},3);
 return {schema:BACKUP_SCHEMA,createdAt:4,units:[u],jobs:[job],runs:[run],reviews:[r]};
}
test('backup validates identities and explicit reviews; merge is idempotent',async()=>{
 const b=await fixture(),v=await validateAnalysisBackup(b);
 assert.throws(()=>planAnalysisMerge(empty(),v),/confirmación/);
 const p=planAnalysisMerge(empty(),v,{acceptReviews:true});
 assert.deepEqual(p.stats,{units:1,jobs:1,runs:1,reviews:1,completed:0,existing:0});
 assert.deepEqual(planAnalysisMerge(v,v,{acceptReviews:true}).stats,{units:0,jobs:0,runs:0,reviews:0,completed:0,existing:4});
 const tampered=structuredClone(b);tampered.runs[0].evidence[0].ranges[0].text='θεός';
 await assert.rejects(validateAnalysisBackup(tampered));
 const orphan=structuredClone(b);orphan.units=[];await assert.rejects(validateAnalysisBackup(orphan));
 const conflict=structuredClone(v);conflict.runs[0].payload={source:'other'};
 assert.throws(()=>planAnalysisMerge(v,conflict,{acceptReviews:true}),/Conflicto/);
});
test('in-flight reservations are excluded; completed imports never overwrite live jobs',async()=>{
 const v=await validateAnalysisBackup(await fixture()),j=v.jobs[0];
 const {completedAt,...rest}=j,leased={...rest,status:'leased',lease:{owner:'secret owner',token:'secret token',expiresAt:1000}};
 assert.equal(portableJob(leased).status,'queued');assert.equal(portableJob(leased).lease,null);
 const local={units:v.units,jobs:[leased],runs:[],reviews:[]};
 assert.throws(()=>planAnalysisMerge(local,v,{acceptReviews:true}),/reserva local/);
 const pending={...local,jobs:[portableJob(leased)]};
 const merge=planAnalysisMerge(pending,v,{acceptReviews:true});
 assert.equal(merge.stats.completed,1);assert.equal(merge.updates[0].status,'done');
 const fork=structuredClone(v);const r=v.reviews[0],x={...r,id:crypto.randomUUID(),supersedes:r.id,createdAt:4},y={...x,id:crypto.randomUUID()};
 fork.reviews.push(x,y);await assert.rejects(validateAnalysisBackup(fork),/incompatibles/);
 const cycle=structuredClone(v);cycle.reviews[0].supersedes=cycle.reviews[0].id;await assert.rejects(validateAnalysisBackup(cycle));
});
