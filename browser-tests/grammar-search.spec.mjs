import {test,expect} from '@playwright/test';
test('shared grammar picker separates bank and external evidence and ratifies only explicitly',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),state=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture());
  const own=M.makeText({title:'Ficha gramatical de prueba',text:'ὁ λόγος λόγος.',author:'Autor de prueba',tags:[{concept:'Artículo',evidence:'ὁ',start:0,end:1,reviewStatus:'teacher-ratified'},{concept:'Aoristo',evidence:'λόγος',reviewStatus:'manual-first-pass'}]});
  M.addText(state,own);await (await import('/browser-tests/workspace-fixtures.mjs')).saveFixture(state);
  const {loadWork}=await import('/src/library.mjs'),{prepareExternalComparison,makeExternalBackup}=await import('/src/external-annotations.mjs'),{openAnalysisStore}=await import('/src/analysis-store.mjs');
  const catalog=await(await fetch('/data/catalog.json')).json(),w=catalog.find(x=>x.work==='Biblioteca'&&x.author==='Pseudo-Apolodoro'),parsed=await loadWork(w),part=parsed.parts[0];
  const token=M.words(part.text).find(x=>x.word==='τοῦ');if(!token)throw Error('fixture article not found');
  const xml='<treebank><sentence id="1" document_id="fixture" analysis="auto"><word id="1" form="'+token.word+'" div_section="'+part.ref+'" lemma="ὁ" postag="l-s---mg-" relation="ATR" head="0"/></sentence></treebank>';
  const bytes=new TextEncoder().encode(xml),prefix=new TextEncoder().encode('blob '+bytes.byteLength+'\0'),git=new Uint8Array(prefix.length+bytes.length);git.set(prefix);git.set(bytes,prefix.length);
  const blob=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',git)),b=>b.toString(16).padStart(2,'0')).join('');
  const source={id:'synthetic-grammar-fixture',format:'glaux',repo:'example/treebank',ref:'e'.repeat(40),path:'fixture.xml',blob,document:'fixture',editionUrn:w.urn,license:'fixture'};
  const x=await prepareExternalComparison(parsed,source,bytes.buffer),s=await openAnalysisStore();
  try{const b=await makeExternalBackup(x,await s.exportBackup(),100);if(b.runs.length!==1)throw Error('fixture not aligned');await s.importBackup(b);}finally{s.close();}
 });
 await page.reload();await page.getByRole('button',{name:'Buscador gramatical',exact:true}).click();
 const d=page.getByRole('dialog');
 await d.getByLabel('Buscar concepto',{exact:true}).fill('articulo');
 await expect(d.getByRole('combobox',{name:'Concepto',exact:true})).toBeVisible();
 await d.getByRole('combobox',{name:'Concepto',exact:true}).selectOption('Artículo',{timeout:5000});
 await d.getByRole('button',{name:'Buscar evidencias',exact:true}).click();
 await expect(d.getByText('1 resultados · 1 del banco · 0 del corpus anotado',{exact:true})).toBeVisible();
 await d.getByRole('button',{name:'Ficha gramatical de prueba',exact:true}).click();
 await expect(d.locator('mark')).toHaveText('ὁ');
 await d.getByRole('combobox',{name:'Ámbito',exact:true}).selectOption('corpus',{timeout:5000});
 await d.getByRole('button',{name:'Buscar evidencias',exact:true}).click();
 await expect(d.getByText(/0 resultados.*activa propuestas/)).toBeVisible();
 await d.getByLabel('Incluir propuestas pendientes',{exact:true}).check();
 await d.getByRole('button',{name:'Buscar evidencias',exact:true}).click();
 await expect(d.getByText('1 resultados · 0 del banco · 1 del corpus anotado',{exact:true})).toBeVisible();
 await d.getByRole('button',{name:'Pseudo-Apolodoro · Biblioteca 1.1.1',exact:true}).click();
 await expect(d.locator('mark')).toHaveText('τοῦ');
 await expect(d.getByText('Propuesta externa',{exact:true}).first()).toBeVisible();
 page.once('dialog',x=>x.accept());await d.getByRole('button',{name:'Confirmar esta etiqueta',exact:true}).click();
 await expect(page.locator('#status')).toContainText('Etiqueta ratificada');
 const saved=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),state=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture()),t=state.texts.find(x=>x.title==='Pseudo-Apolodoro · Biblioteca 1.1.1');
  return {tags:t?.tags,exam:state.exam.a};
 });
 expect(saved.tags).toHaveLength(1);expect(saved.tags[0].reviewStatus).toBe('teacher-ratified');expect(saved.tags[0].evidence).toBe('τοῦ');expect(saved.exam).toBeNull();
 await d.getByRole('button',{name:'Usar como A',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Texto A',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Buscar gramática',exact:true}).click();
 await expect(page.getByRole('dialog').getByRole('heading',{name:'Buscador gramatical'})).toBeVisible();
 await expect(page.getByRole('dialog').getByLabel('Solo traducción')).toBeChecked();
});

test('complex syntax uses three literal anchors, preserves the source and requires explicit ratification',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const baseline=await page.evaluate(async()=>{
  const {loadWork}=await import('/src/library.mjs'),{prepareExternalComparison}=await import('/src/external-annotations.mjs'),{openAnalysisStore}=await import('/src/analysis-store.mjs'),M=await import('/src/model.mjs');
  const catalog=await(await fetch('/data/catalog.json')).json(),w=catalog.find(x=>x.work==='Biblioteca'&&x.author==='Pseudo-Apolodoro'),parsed=await loadWork(w),part=parsed.parts.find(p=>p.ref==='1.3.2');
  const forms=['ἀποθανούσης','Εὐρυδίκης','κατῆλθεν'];for(const form of forms)if(M.words(part.text).filter(x=>x.word===form).length!==1)throw Error('Ambiguous fixture token '+form);
  // A deliberately minimal synthetic graph on the public-domain TEI passage;
  // no third-party annotated XML is bundled with the browser test.
  const xml='<treebank><sentence id="1" document_id="fixture" analysis="auto"><word id="1" form="'+forms[0]+'" div_section="1.3.2" lemma="ἀποθνήσκω" postag="v-sapafg-" relation="ADV" head="3"/><word id="2" form="'+forms[1]+'" div_section="1.3.2" lemma="Εὐρυδίκη" postag="n-s---fg-" relation="SBJ" head="1"/><word id="3" form="'+forms[2]+'" div_section="1.3.2" lemma="κατέρχομαι" postag="v3saia---" relation="PRED" head="0"/></sentence></treebank>';
  const bytes=new TextEncoder().encode(xml),prefix=new TextEncoder().encode('blob '+bytes.byteLength+'\0'),git=new Uint8Array(prefix.length+bytes.length);git.set(prefix);git.set(bytes,prefix.length);
  const blob=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',git)),b=>b.toString(16).padStart(2,'0')).join('');
  const source={id:'synthetic-complex-fixture',format:'glaux',repo:'example/treebank',ref:'e'.repeat(40),path:'complex-fixture.xml',blob,document:'fixture',editionUrn:w.urn,license:'fixture'};
  const s=await openAnalysisStore();try{
   const comparison=await prepareExternalComparison(parsed,source,bytes.buffer);
   const report=await s.importExternalComparison(comparison,1);
   if(report.runs!==1)throw Error('Synthetic graph not stored');
  }finally{s.close();}
  return part.text;
 });
 await page.reload();await page.getByRole('button',{name:'Buscador gramatical',exact:true}).click();
 const d=page.getByRole('dialog');
 await d.getByLabel('Buscar concepto',{exact:true}).fill('genitivo absoluto');
 await d.getByRole('combobox',{name:'Concepto',exact:true}).selectOption('Genitivo absoluto');
 await d.getByRole('combobox',{name:'Ámbito',exact:true}).selectOption('corpus');
 await d.getByRole('button',{name:'Buscar evidencias',exact:true}).click();
 await expect(d.getByText(/0 resultados.*activa propuestas/)).toBeVisible();
 await d.getByLabel('Incluir propuestas pendientes',{exact:true}).check();
 await d.getByRole('button',{name:'Buscar evidencias',exact:true}).click();
 await expect(d.getByText('1 resultados · 0 del banco · 1 del corpus anotado',{exact:true})).toBeVisible();
 await d.getByRole('button',{name:'Pseudo-Apolodoro · Biblioteca 1.3.2',exact:true}).click();
 await expect(d.locator('mark')).toHaveText(['ἀποθανούσης','Εὐρυδίκης','κατῆλθεν']);
 const before=await page.evaluate(async()=>{const M=await import('/src/model.mjs');return (await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture()).texts.filter(x=>x.tags.some(t=>t.concept==='Genitivo absoluto')).length;});
 expect(before).toBe(0);
 page.once('dialog',x=>x.accept());await d.getByRole('button',{name:'Confirmar esta etiqueta',exact:true}).click();
 await expect(page.locator('#status')).toContainText('Etiqueta ratificada');
 const saved=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),{openAnalysisStore}=await import('/src/analysis-store.mjs'),state=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture()),t=state.texts.find(x=>x.title==='Pseudo-Apolodoro · Biblioteca 1.3.2');
  const s=await openAnalysisStore();try{return {text:t.text,tag:t.tags[0],stats:await s.stats(),exam:state.exam.a};}finally{s.close();}
 });
 expect(saved.text).toBe(baseline);expect(saved.tag.reviewStatus).toBe('teacher-ratified');
 expect(saved.tag.ranges.map(r=>r.text)).toEqual(['ἀποθανούσης','Εὐρυδίκης','κατῆλθεν']);
 expect(saved.tag.provenance.ruleRevision).toBe('agdt-explicit-2');expect(saved.stats.reviews).toBe(0);expect(saved.exam).toBeNull();
});
