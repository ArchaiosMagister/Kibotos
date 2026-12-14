import {test,expect} from '@playwright/test';
test('shared grammar picker separates bank and external evidence and ratifies only explicitly',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),state=JSON.parse(localStorage.getItem(M.KEY));
  const own=M.makeText({title:'Ficha gramatical de prueba',text:'ὁ λόγος λόγος.',author:'Autor de prueba',tags:[{concept:'Artículo',evidence:'ὁ',start:0,end:1,reviewStatus:'teacher-ratified'},{concept:'Aoristo',evidence:'λόγος',reviewStatus:'manual-first-pass'}]});
  M.addText(state,own);localStorage.setItem(M.KEY,JSON.stringify(state));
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
  const M=await import('/src/model.mjs'),state=JSON.parse(localStorage.getItem(M.KEY)),t=state.texts.find(x=>x.title==='Pseudo-Apolodoro · Biblioteca 1.1.1');
  return {tags:t?.tags,exam:state.exam.a};
 });
 expect(saved.tags).toHaveLength(1);expect(saved.tags[0].reviewStatus).toBe('teacher-ratified');expect(saved.tags[0].evidence).toBe('τοῦ');expect(saved.exam).toBeNull();
 await d.getByRole('button',{name:'Usar como A',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Texto A',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Buscar gramática',exact:true}).click();
 await expect(page.getByRole('dialog').getByRole('heading',{name:'Buscador gramatical'})).toBeVisible();
 await expect(page.getByRole('dialog').getByLabel('Solo traducción')).toBeChecked();
});
