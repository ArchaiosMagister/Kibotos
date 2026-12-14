import {test,expect} from '@playwright/test';
test('external comparison is anchored, private, idempotent and not a grammar decision',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const result=await page.evaluate(async()=>{
  const {prepareExternalComparison,makeExternalBackup}=await import('/src/external-annotations.mjs');
  const {openAnalysisStore}=await import('/src/analysis-store.mjs');
  const {loadWork}=await import('/src/library.mjs');
  const catalog=await(await fetch('/data/catalog.json')).json(),w=catalog.find(x=>x.work==='Biblioteca'&&x.author==='Pseudo-Apolodoro'),parsed=await loadWork(w);
  const u=parsed.parts[0],m=u.text.match(/[\p{Script=Greek}\p{M}]+/u)[0];
  const xml='<treebank><sentence id="1" document_id="fixture" analysis="auto"><word id="1" form="'+m+'" div_section="'+u.ref+'" lemma="fixture" postag="n--------" relation="PRED" head="0"/></sentence></treebank>';
  const bytes=new TextEncoder().encode(xml),prefix=new TextEncoder().encode('blob '+bytes.byteLength+'\0'),git=new Uint8Array(prefix.length+bytes.length);git.set(prefix);git.set(bytes,prefix.length);
  const blob=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',git)),b=>b.toString(16).padStart(2,'0')).join('');
  const source={id:'synthetic-fixture',format:'glaux',repo:'example/treebank',ref:'f'.repeat(40),path:'fixture.xml',blob,document:'fixture',editionUrn:w.urn,license:'fixture'};
  const x=await prepareExternalComparison(parsed,source,bytes.buffer),s=await openAnalysisStore();
  try{
   const first=await s.importBackup(await makeExternalBackup(x,await s.exportBackup(),100));
   const second=await s.importBackup(await makeExternalBackup(x,await s.exportBackup(),101));
   const backup=await s.exportBackup();
   return {matched:x.summary.matched,first,second,automatic:backup.runs.every(r=>r.status==='automatic'),reviews:backup.reviews.length,source:backup.runs[0]?.payload.source.id};
  }finally{s.close();}
 });
 expect(result.matched).toBe(1);expect(result.first.runs).toBe(1);expect(result.second.runs).toBe(0);expect(result.automatic).toBe(true);expect(result.reviews).toBe(0);
 await page.getByRole('button',{name:'Biblioteca',exact:true}).first().click();
 await page.getByLabel('Edición').selectOption({label:'Pseudo-Apolodoro · Biblioteca · incluida'});
 await page.getByRole('button',{name:'Abrir / descargar obra'}).click();
 await page.getByRole('button',{name:'Consultar anotaciones guardadas',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Anotaciones externas · 1.1.1'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'synthetic-fixture',exact:true})).toBeVisible();
});
