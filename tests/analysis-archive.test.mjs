import test from 'node:test';
import assert from 'node:assert/strict';
import {createPartCollector,validateArchiveManifest,ARCHIVE_SCHEMA} from '../src/analysis-archive.mjs';
import {createCorpusUnit} from '../src/corpus-units.mjs';
import {validateCorpusUnit,prepareAnalysisJob} from '../src/analysis-records.mjs';
import {validateAnalysisBackup} from '../src/analysis-backup.mjs';
test('each fragment keeps unit and active job together, with reservations removed',async()=>{
 const work={urn:'urn:cts:greekLit:fixture.work.edition',sha256:'f'.repeat(64)},versions={engine:'fixture',engineData:'1',selector:'none',syntax:'none',rules:'1',source:'none'};
 const c=createPartCollector(1,{target:1024});
 for(let i=0;i<3;i++){
  const u=await validateCorpusUnit(await createCorpusUnit(work,String(i+1),'main','ὁ λόγος.'));
  const j=await prepareAnalysisJob(u,{kind:'grammar-evidence',versions});
  c.add({units:[u],jobs:[{...j,status:'leased',attempts:1,lease:{token:'secret'},error:null,createdAt:0}],runs:[],reviews:[]});
 }
 const parts=c.finish();assert.equal(parts.length,3);
 for(const p of parts){assert(!p.json.includes('secret'));const x=await validateAnalysisBackup(JSON.parse(p.json));assert.equal(x.units.length,1);assert.equal(x.jobs[0].status,'queued');}
 const rows=parts.map(p=>({path:p.path,bytes:p.bytes,sha256:'b'.repeat(64),counts:p.counts}));
 const m={schema:ARCHIVE_SCHEMA,createdAt:1,parts:rows,totalBytes:rows.reduce((n,r)=>n+r.bytes,0),counts:{units:3,jobs:3,runs:0,reviews:0}};
 assert.equal(validateArchiveManifest(m),m);assert.throws(()=>validateArchiveManifest({...m,totalBytes:0}));assert.throws(()=>validateArchiveManifest({...m,parts:[{...rows[0],path:'../bad.json'},...rows.slice(1)]}));
});
