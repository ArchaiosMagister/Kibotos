import {test,expect} from '@playwright/test';
test('analysis backup merge, atomic conflicts and separate academic workspace',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const result=await page.evaluate(async()=>{
  const {createCorpusUnit}=await import('/src/corpus-units.mjs');
  const {unitVersionKey}=await import('/src/analysis-records.mjs');
  const {openAnalysisStore}=await import('/src/analysis-store.mjs');
  const {readFixture}=await import('/browser-tests/workspace-fixtures.mjs'),original=JSON.stringify({...localStorage}),originalWorkspace=JSON.stringify(await readFixture());
  const w={urn:'urn:cts:greekLit:fixture.work.edition',sha256:'c'.repeat(64)},v={engine:'fixture',engineData:'1',selector:'none',syntax:'none',rules:'1',source:'none'};
  const u=await createCorpusUnit(w,'1','main','ὁ λόγος.');
  let s=await openAnalysisStore();await s.registerUnits([u]);
  const j=(await s.enqueue(unitVersionKey(u),{kind:'grammar-evidence',versions:v},100)).job;
  const live=await s.claimNext('fixture',{now:101,leaseMs:1000});
  const pending=await s.exportBackup(102);if(pending.jobs[0].lease!==null||pending.jobs[0].status!=='queued')throw Error('Live reservation exported');
  const r=await s.complete(j.key,live.lease.token,{payload:{source:'fixture'},evidence:[{concept:'fixture',ranges:[{start:2,end:7,text:'λόγος'}]}]},103);
  await s.review(r.key,{status:'teacher-ratified',reviewer:'fixture',decision:'accept',reason:'explicit'},104);
  const snapshot=await s.exportBackup(105);s.close();
  // Simulate a fresh analysis DB without touching the actual academic workspace.
  await new Promise((resolve,reject)=>{const d=indexedDB.deleteDatabase('kibotos-analysis-v1');d.onsuccess=resolve;d.onerror=()=>reject(d.error);d.onblocked=()=>reject(Error('blocked'));});
  s=await openAnalysisStore();
  try{
   let blocked=false;try{await s.importBackup(snapshot);}catch{blocked=true;}
   const empty=await s.stats(),imported=await s.importBackup(snapshot,{acceptReviews:true}),again=await s.importBackup(snapshot,{acceptReviews:true});
   const before=await s.stats(),extra=await createCorpusUnit(w,'2','main','ὁ θεός.');
   const bad=structuredClone(snapshot),{validateCorpusUnit}=await import('/src/analysis-records.mjs');
   bad.units.push(await validateCorpusUnit(extra));bad.runs[0].payload={source:'conflict'};
   let conflict=false;try{await s.importBackup(bad,{acceptReviews:true});}catch{conflict=true;}
   const after=await s.stats();
   return {blocked,empty,imported,again,before,after,conflict,academicUnchanged:original===JSON.stringify({...localStorage})&&originalWorkspace===JSON.stringify(await readFixture())};
  }finally{s.close();}
 });
 expect(result.blocked).toBe(true);expect(result.empty.units).toBe(0);
 expect(result.imported).toEqual({units:1,jobs:1,runs:1,reviews:1,completed:0,existing:0});
 expect(result.again.existing).toBe(4);expect(result.conflict).toBe(true);expect(result.after).toEqual(result.before);
 expect(result.academicUnchanged).toBe(true);
 await page.getByRole('button',{name:'Historial',exact:true}).click();
 await page.getByText('Copias avanzadas',{exact:true}).click();
 await expect(page.getByRole('heading',{name:'Copias de análisis'})).toBeVisible();
 await expect(page.getByText('1 unidades · 1 resultados · 1 revisiones · 0 pendientes · 0 fallidos',{exact:true})).toBeVisible();
});
