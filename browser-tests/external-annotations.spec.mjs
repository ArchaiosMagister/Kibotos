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
 await page.getByLabel('Edición').selectOption({label:'Pseudo-Apolodoro · Biblioteca'});
 await page.getByRole('button',{name:'Abrir / descargar obra'}).click();
 await page.getByRole('button',{name:'Consultar anotaciones guardadas',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Anotaciones externas · 1.1.1'})).toBeVisible();
 await expect(page.getByRole('heading',{name:'synthetic-fixture',exact:true})).toBeVisible();
});

test('legacy AGDT alignment gains a semantic layer without overwriting its review history',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const report=await page.evaluate(async()=>{
  const {prepareExternalComparison}=await import('/src/external-annotations.mjs'),{openAnalysisStore}=await import('/src/analysis-store.mjs'),{loadWork}=await import('/src/library.mjs'),{searchExternalGrammar}=await import('/src/grammar-search.mjs');
  const catalog=await(await fetch('/data/catalog.json')).json(),w=catalog.find(x=>x.work==='Biblioteca'&&x.author==='Pseudo-Apolodoro'),parsed=await loadWork(w);
  const xml='<treebank><sentence id="1" document_id="fixture" subdoc="1.3.2"><word id="1" form="ἀποθανούσης" lemma="ἀποθνήσκω" postag="v-sapafg-" relation="ADV" head="3" sg="adj crc tmp sml_lct"/><word id="2" form="Εὐρυδίκης" lemma="Εὐρυδίκη" postag="n-s---fg-" relation="SBJ" head="1"/><word id="3" form="κατῆλθεν" lemma="κατέρχομαι" postag="v3saia---" relation="PRED" head="0"/></sentence></treebank>';
  const bytes=new TextEncoder().encode(xml),prefix=new TextEncoder().encode('blob '+bytes.byteLength+'\0'),git=new Uint8Array(prefix.length+bytes.length);git.set(prefix);git.set(bytes,prefix.length);
  const blob=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',git)),b=>b.toString(16).padStart(2,'0')).join('');
  const source={id:'synthetic-sg-fixture',format:'agdt',repo:'example/treebank',ref:'e'.repeat(40),path:'semantic-fixture.xml',blob,document:'fixture',editionUrn:w.urn,license:'fixture'};
  const x=await prepareExternalComparison(parsed,source,bytes.buffer),s=await openAnalysisStore();
  try{
   const first=await s.importExternalComparison({...x,semanticRows:[]},1);
   const before=await s.exportBackup(2),original=before.runs[0];
   const reviewed=await s.review(original.key,{status:'audited',reviewer:'Fixture',decision:'accept',reason:'Preserve existing review',evidence:[]},2);
   const second=await s.importExternalComparison(x,3),again=await s.importExternalComparison(x,4);
   const after=await s.exportBackup(5),unchanged=after.runs.find(r=>r.key===original.key),hits=await searchExternalGrammar(s,catalog,['Participio temporal'],{includePending:true});
   return {first,second,again,originalSame:JSON.stringify(original)===JSON.stringify(unchanged),reviews:after.reviews,reviewed,hits:hits.map(r=>({ref:r.reference,semantic:r.evidence[0].sourceSemantic})),stats:await s.stats()};
  }finally{s.close();}
 });
 expect(report.first.runs).toBe(1);expect(report.second.runs).toBe(1);expect(report.second.units).toBe(0);expect(report.again.runs).toBe(0);
 expect(report.originalSame).toBe(true);expect(report.reviews).toEqual([report.reviewed]);expect(report.stats.runs).toBe(2);expect(report.hits).toEqual([{ref:'1.3.2',semantic:'adj crc tmp sml_lct'}]);
 await page.reload();await page.getByRole('button',{name:'Buscador gramatical',exact:true}).click();
 const d=page.getByRole('dialog');await d.getByLabel('Buscar concepto',{exact:true}).fill('participio temporal');
 await d.getByRole('combobox',{name:'Concepto',exact:true}).selectOption('Participio temporal');
 await d.getByRole('combobox',{name:'Ámbito',exact:true}).selectOption('corpus');
 await d.getByLabel('Incluir propuestas pendientes',{exact:true}).check();
 await d.getByRole('button',{name:'Buscar evidencias',exact:true}).click();
 await expect(d.getByText('1 resultados · 0 del banco · 1 del corpus anotado',{exact:true})).toBeVisible();
 await d.getByRole('button',{name:'Pseudo-Apolodoro · Biblioteca 1.3.2',exact:true}).click();
 await expect(d.getByText('Etiqueta SG original: adj crc tmp sml_lct',{exact:true})).toBeVisible();
 await expect(d.locator('mark')).toHaveText(['ἀποθανούσης','κατῆλθεν']);
 page.once('dialog',x=>x.accept());await d.getByRole('button',{name:'Confirmar esta etiqueta',exact:true}).click();
 await expect(page.locator('#status')).toContainText('Etiqueta ratificada');
 const tag=await page.evaluate(async()=>{const M=await import('/src/model.mjs');return (await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture()).texts.flatMap(t=>t.tags).find(t=>t.concept==='Participio temporal');});
 expect(tag.provenance.sourceSemantic).toBe('adj crc tmp sml_lct');expect(tag.reviewStatus).toBe('teacher-ratified');
});
