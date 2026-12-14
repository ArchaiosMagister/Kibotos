import {test,expect} from '@playwright/test';
test('fragmented ZIP verifies all parts before merging and restores idempotently',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const result=await page.evaluate(async()=>{
  const {createCorpusUnit}=await import('/src/corpus-units.mjs'),{unitVersionKey}=await import('/src/analysis-records.mjs'),{openAnalysisStore}=await import('/src/analysis-store.mjs'),{makeAnalysisArchive,restoreAnalysisArchive}=await import('/src/analysis-archive.mjs'),{getZip}=await import('/src/export-docx.mjs');
  const work={urn:'urn:cts:greekLit:fixture.work.edition',sha256:'a'.repeat(64)},versions={engine:'fixture',engineData:'1',selector:'none',syntax:'none',rules:'1',source:'none'};
  const s=await openAnalysisStore();let restored;
  try{
   for(let i=0;i<3;i++){
    const u=await createCorpusUnit(work,String(i+1),'main','ὁ λόγος.');await s.registerUnits([u]);
    await s.enqueue(unitVersionKey(u),{kind:'grammar-evidence',versions},100+i);
    const j=await s.claimNext('fixture',{now:200+i,leaseMs:1000});
    const r=await s.complete(j.key,j.lease.token,{payload:{data:'x'.repeat(4000)},evidence:[{concept:'fixture',ranges:[{start:2,end:7,text:'λόγος'}]}]},300+i);
    await s.review(r.key,{status:'teacher-ratified',reviewer:'fixture',decision:'accept',reason:'explicit'},400+i);
   }
   const parts=await s.exportBackupParts(500,{target:1024}),archive=await makeAnalysisArchive(parts,500);
   const z=await(await getZip()).loadAsync(await archive.blob.arrayBuffer());z.file(parts.at(-1).path,'{}');const bad=await z.generateAsync({type:'blob'});
   s.close();await new Promise((resolve,reject)=>{const x=indexedDB.deleteDatabase('kibotos-analysis-v1');x.onsuccess=resolve;x.onerror=()=>reject(x.error);x.onblocked=()=>reject(Error('blocked'));});
   restored=await openAnalysisStore();let invalid=false;try{await restoreAnalysisArchive(restored,bad,{acceptReviews:true});}catch{invalid=true;}
   const empty=await restored.stats(),first=await restoreAnalysisArchive(restored,archive.blob,{acceptReviews:true}),again=await restoreAnalysisArchive(restored,archive.blob,{acceptReviews:true});
   const stats=await restored.stats();return {invalid,empty,first:first.stats,again:again.stats,stats,parts:parts.length};
  }finally{s.close();restored?.close();}
 });
 expect(result.invalid).toBe(true);expect(result.empty.units).toBe(0);
 expect(result.parts).toBe(3);expect(result.first).toEqual({units:3,jobs:3,runs:3,reviews:3,completed:0,existing:0});
 expect(result.again.existing).toBe(12);expect(result.stats).toEqual({units:3,runs:3,reviews:3,queued:0,leased:0,failed:0,done:3});
});
