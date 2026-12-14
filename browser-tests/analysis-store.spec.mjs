import {test,expect} from '@playwright/test';
test('private persistent analysis queue: concurrency, retries, versions, offline reopen',async({page,context,request})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
 const setup=await page.evaluate(async()=>{
  const {createCorpusUnit}=await import('/src/corpus-units.mjs');
  const {unitVersionKey}=await import('/src/analysis-records.mjs');
  const {openAnalysisStore}=await import('/src/analysis-store.mjs');
  const w={urn:'urn:cts:greekLit:fixture.work.edition',sha256:'d'.repeat(64)};
  const units=await Promise.all([createCorpusUnit(w,'1','main','ὁ λόγος.'),createCorpusUnit(w,'2','main','ὁ θεός.')]);
  const s=await openAnalysisStore(),v={engine:'fixture',engineData:'1',selector:'none',syntax:'none',rules:'1',source:'none'};
  const added=await s.registerUnits(units),again=await s.registerUnits(units);
  const a=await s.enqueue(unitVersionKey(units[0]),{kind:'candidates',versions:v},100);
  const b=await s.enqueue(unitVersionKey(units[0]),{kind:'candidates',versions:v},101);
  s.close();return {added,again,a:a.job.key,reused:b.reused,unitId:unitVersionKey(units[0]),v};
 });
 expect(setup.added).toEqual({added:2,existing:0});expect(setup.again).toEqual({added:0,existing:2});expect(setup.reused).toBe(true);
 const second=await context.newPage();await second.goto('/');
 const claim=async(p,owner)=>p.evaluate(async owner=>{const {openAnalysisStore}=await import('/src/analysis-store.mjs');const s=await openAnalysisStore();try{return await s.claimNext(owner,{now:200,leaseMs:1000});}finally{s.close();}},owner);
 const claims=await Promise.all([claim(page,'tab-a'),claim(second,'tab-b')]);expect(claims.filter(Boolean)).toHaveLength(1);
 const old=claims.find(Boolean);
 const result=await page.evaluate(async({setup,old})=>{
  const {openAnalysisStore}=await import('/src/analysis-store.mjs');const s=await openAnalysisStore();
  try{
   const fresh=await s.claimNext('recovery',{now:1200,leaseMs:1000});let staleBlocked=false;
   try{await s.complete(old.key,old.lease.token,{payload:[]},1201);}catch{staleBlocked=true;}
   await s.fail(fresh.key,fresh.lease.token,'fixture failure',1202);await s.retry(fresh.key);
   const j=await s.claimNext('retry',{now:1203,leaseMs:1000});
   let anchorBlocked=false;try{await s.complete(j.key,j.lease.token,{payload:[],evidence:[{concept:'fixture',ranges:[{start:0,end:1,text:'ἡ'}]}]},1204);}catch{anchorBlocked=true;}
   const evidence=[{concept:'fixture',ranges:[{start:2,end:7,text:'λόγος'}]}];
   const r=await s.complete(j.key,j.lease.token,{payload:{candidates:[]},evidence},1205);
   const audit=await s.review(r.key,{status:'audited',reviewer:'fixture auditor',decision:'accept',reason:'comparison',evidence},1206);
   const teacher=await s.review(r.key,{status:'teacher-ratified',reviewer:'fixture teacher',decision:'accept',reason:'explicit review',evidence},1207);
   const newer=await s.enqueue(setup.unitId,{kind:'candidates',versions:{...setup.v,engineData:'2'}},1208);
   return {staleBlocked,anchorBlocked,attempts:j.attempts,key:r.key,newer:newer.job.key,teacher:teacher.id,audit:audit.id,stats:await s.stats()};
  }finally{s.close();}
 },{setup,old});
 expect(result.staleBlocked).toBe(true);expect(result.anchorBlocked).toBe(true);expect(result.attempts).toBe(3);
 expect(result.key).not.toBe(result.newer);expect(result.stats).toEqual({units:2,runs:1,reviews:2,queued:1,leased:0,failed:0,done:1});
 await second.close();
 const control='/__kibotos_test_network__';
 try{
  expect(await(await request.post(control,{data:'offline'})).text()).toBe('offline');
  await expect.poll(()=>page.evaluate(async()=>{try{await fetch('uncached-network-probe?'+Date.now(),{cache:'no-store'});return false;}catch{return true;}})).toBe(true);
  await page.reload();await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
  const restored=await page.evaluate(async({key,newer})=>{
   const {openAnalysisStore}=await import('/src/analysis-store.mjs');const s=await openAnalysisStore();
   try{return {run:await s.run(key),reviews:await s.reviews(key),newer:await s.job(newer),stats:await s.stats()};}finally{s.close();}
  },result);
  expect(restored.run.status).toBe('automatic');expect(restored.reviews.map(r=>r.status).sort()).toEqual(['audited','teacher-ratified']);
  expect(restored.newer.status).toBe('queued');expect(restored.stats).toEqual(result.stats);
 }finally{await request.post(control,{data:'online'});}
});
