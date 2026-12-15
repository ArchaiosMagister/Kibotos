import {test,expect} from '@playwright/test';
test('K06 legacy JSON migration exact, idempotent, independent concurrent handles and recovery',async({page})=>{
 await page.goto('/browser-tests/blank.html');await expect(page.getByRole('heading',{name:'Fixture de pruebas'})).toBeVisible();
 const result=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),{openWorkspaceStore}=await import('/src/workspace-store.mjs');
  const a=await openWorkspaceStore(),b=await openWorkspaceStore();
  try{
   const original=M.emptyState(),t=M.makeText({id:'a',title:'A',text:'ὁ λόγος.',author:'Platón',tags:[{concept:'Artículo',evidence:'ὁ',start:0,end:1,reviewStatus:'teacher-ratified'}]});
   M.addText(original,t);original.exam.a=M.passage(t);M.saveVersion(original);M.markUsed(original);
   original.collections.push({id:'c',title:'Grupo',members:['a']});
   const raw=JSON.stringify(original,null,2);localStorage.setItem(M.KEY,raw);
   const first=await a.migrateLegacy(raw),other=await b.migrateLegacy(raw);
   const exact=JSON.stringify(first.state)===JSON.stringify(original);
   const next=M.clone(first.state);next.texts[0].title='Revisado';
   const delta=await a.commit(first.revision,next);
   const stale=M.clone(other.state);stale.exam.title='No debe guardarse';
   let conflict=false;try{await b.commit(other.revision,stale);}catch{conflict=true;}
   const retry=await b.migrateLegacy(raw);
   let diverged=false;try{await b.migrateLegacy(JSON.stringify({...original,future:true}));}catch{diverged=true;}
   const copy=await b.legacyRecovery(),page=await b.listTextPage({author:'Platón',tag:'Artículo',query:'λογος'},0,1);
   const latest=await b.read(),noop=await b.commit(latest.revision,latest.state);
   return {created:first.created,again:other.created,retry:retry.created,exact,conflict,diverged,delta,
    saved:latest.state.texts[0].title,examExact:JSON.stringify(latest.state.exam)===JSON.stringify(original.exam),
    legacyExact:copy.raw===raw&&localStorage.getItem(M.KEY)===raw,sha:copy.sha256,
    unchanged:await b.assertLegacyUnchanged(raw),noop:noop.changed,
    found:page.rows.map(x=>x.id),total:page.total};
  }finally{a.close();b.close();}
 });
 expect(result).toMatchObject({created:true,again:false,retry:false,exact:true,conflict:true,diverged:true,saved:'Revisado',examExact:true,legacyExact:true,unchanged:true,noop:false,found:['a'],total:1});
 expect(result.sha).toMatch(/^[a-f0-9]{64}$/);expect(result.delta).toMatchObject({puts:1,deletes:0,examChanged:false,layoutChanged:false});
});
test('K06 large bank outside localStorage: indexed pages, reopen and one-record edit',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/browser-tests/blank.html');await expect(page.getByRole('heading',{name:'Fixture de pruebas'})).toBeVisible();
 const result=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),{openWorkspaceStore}=await import('/src/workspace-store.mjs');
  const original=M.emptyState(),base='ὁ λόγος καὶ ἡ γυνή. '.repeat(65);
  // A synthetic volume, not a corpus of Greek readings.
  original.texts=Array.from({length:3000},(_,i)=>M.makeText({id:'synthetic-'+String(i).padStart(4,'0'),title:'Prueba '+i,text:base+i,author:i%2?'Platón':'Lisias'}));
  const size=new TextEncoder().encode(JSON.stringify(original)).length;
  const before=localStorage.getItem(M.KEY),a=await openWorkspaceStore();
  try{await a.initialize(original);}finally{a.close();}
  const b=await openWorkspaceStore();
  try{
   const p1=await b.listTextPage({author:'Platón'},0,40),p2=await b.listTextPage({author:'Platón'},p1.nextOffset,40);
   const snap=await b.read();snap.state.texts[17].title='Sólo esta ficha';
   const delta=await b.commit(snap.revision,snap.state);
   const one=await b.readText('synthetic-0017'),other=await b.readText('synthetic-0018');
   return {size,count:snap.state.texts.length,pages:[p1.rows.length,p2.rows.length],total:p1.total,
    different:new Set([...p1.rows,...p2.rows].map(x=>x.id)).size,delta,one:one.title,other:other.title,
    localUntouched:localStorage.getItem(M.KEY)===before};
  }finally{b.close();}
 });
 expect(result.size).toBeGreaterThan(5*1024*1024);
 expect(result).toMatchObject({count:3000,pages:[40,40],total:1500,different:80,one:'Sólo esta ficha',other:'Prueba 18',localUntouched:true});
 expect(result.delta).toMatchObject({puts:1,deletes:0,examChanged:false,layoutChanged:false});
});
