import {test,expect} from '@playwright/test';
test('notebook journal, conflict protection, recovery and independent editorial copies',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const result=await page.evaluate(async()=>{
  const N=await import('/src/notebooks-model.mjs'),M=await import('/src/model.mjs'),{openNotebooks}=await import('/src/notebooks-store.mjs');
  const s=await openNotebooks();try{
   const t=M.makeText({title:'Fixture',text:'ὁ λόγος.',tags:[{concept:'Artículo',evidence:'ὁ',start:0,end:1,reviewStatus:'teacher-ratified'}]}),n=N.newNotebook('Cuaderno de prueba');N.addNotebookEntry(n,t);
   const bank=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture());M.addText(bank,t);await (await import('/browser-tests/workspace-fixtures.mjs')).saveFixture(bank);
   const r1=await s.save(n);n.title='Versión posterior';const r2=await s.save(n,r1.id);
   let conflict=false;try{await s.save({...n,title:'Otra pestaña'},r1.id);}catch{conflict=true;}
   const r3=await s.restore(n.id,r1.id,r2.id),use=await s.registerUse(n.id,r3.id);
   const backup=await s.export(n.id),again=await s.import(backup),history=await s.history(n.id);
   return {id:n.id,conflict,again,history:history.map(x=>x.content.title),use:use.revisionId===r3.id};
  }finally{s.close();}
 });
 expect(result.conflict).toBe(true);expect(result.again).toEqual({added:0,uses:0,advanced:false});expect(result.history).toEqual(['Cuaderno de prueba','Versión posterior','Cuaderno de prueba']);expect(result.use).toBe(true);
 await page.reload();
 await page.getByRole('button',{name:'Cuadernos',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Cuadernos',exact:true})).toBeVisible();
 await page.getByLabel('Mis cuadernos').selectOption(result.id);
 await expect(page.getByRole('heading',{name:'Editar tarjeta'})).toBeVisible();
 await page.getByLabel('Título de tarjeta').fill('Título docente');
 await expect(page.locator('.notebook-sheet').getByRole('heading',{name:'1. Título docente',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Guardar cuaderno',exact:true}).click();
 await expect(page.locator('#notebook-save-state')).toHaveText('Guardado');
 await page.getByRole('button',{name:'Descartar',exact:true}).click();
 await page.getByText('Descartes recuperables (1)',{exact:true}).click();
 await page.getByRole('button',{name:'Recuperar Título docente',exact:true}).click();
 await expect(page.locator('.notebook-sheet').getByRole('heading',{name:'1. Título docente',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Guardar cuaderno',exact:true}).click();
 await expect(page.locator('#notebook-save-state')).toHaveText('Guardado');
 await page.getByRole('button',{name:'Diario',exact:true}).click();
 await expect(page.getByRole('dialog').getByRole('heading',{name:'Diario del cuaderno'})).toBeVisible();
 await page.getByRole('dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
 const word=await page.evaluate(async(id)=>{const {openNotebooks}=await import('/src/notebooks-store.mjs'),{makeNotebookDocx,getZip}=await import('/src/export-docx.mjs');const s=await openNotebooks();try{const r=await s.get(id),blob=await makeNotebookDocx(r.content),z=await(await getZip()).loadAsync(await blob.arrayBuffer());return await z.file('word/document.xml').async('string');}finally{s.close();}},result.id);
 expect(word).toContain('Título docente');
 await page.getByRole('button',{name:'Banco',exact:true}).click();
 await expect(page.locator('.item').filter({has:page.getByRole('button',{name:'Fixture',exact:true})}).getByText('Utilizado',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Historial',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Usos de cuadernos'})).toBeVisible();
 await page.getByRole('button',{name:'Ver cuaderno exacto',exact:true}).click();
 await expect(page.getByRole('dialog').getByRole('heading',{name:'1. Fixture',exact:true})).toBeVisible();
});

test('cumulative selection keeps unreviewed cards out and invalidates exact scope after year change',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const id=await page.evaluate(async()=>{
  const N=await import('/src/notebooks-model.mjs'),M=await import('/src/model.mjs'),{openNotebooks}=await import('/src/notebooks-store.mjs');
  const bank=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture());
  for(const [title,text,concept] of [['Candidato presente','λύει.','Presente'],['Candidato aoristo','ἔλυσε.','Aoristo']]){
   const word=text.slice(0,-1);M.addText(bank,M.makeText({title,text,tags:[{concept,evidence:word,start:0,end:word.length,reviewStatus:'teacher-ratified'}]}));
  }
  await (await import('/browser-tests/workspace-fixtures.mjs')).saveFixture(bank);
  const n=N.newNotebook('Prueba acumulativa');N.setNotebookPlanningYear(n,'2026-2027');n.program=[{concept:'Presente',role:'progressive',target:1},{concept:'Aoristo',role:'progressive',target:1}];
  const s=await openNotebooks();try{await s.save(n);return n.id;}finally{s.close();}
 });
 await page.reload();await page.getByRole('button',{name:'Cuadernos',exact:true}).click();
 await page.getByLabel('Mis cuadernos').selectOption(id);
 await page.locator('summary').filter({hasText:/^Programación gramatical$/}).click();
 await page.getByRole('button',{name:'Selección acumulativa',exact:true}).click();
 const d=page.getByRole('dialog');await expect(d.getByText('Candidato presente',{exact:true})).toBeVisible();await expect(d.getByText('Candidato aoristo',{exact:true})).toHaveCount(0);
 page.once('dialog',x=>x.accept());await d.getByRole('button',{name:'Revisar e incorporar'}).click();await expect(d).toHaveCount(0);
 await expect(page.locator('.notebook-sheet').getByRole('heading',{name:'1. Candidato presente'})).toBeVisible();
 await page.getByRole('button',{name:'Selección acumulativa',exact:true}).click();
 await expect(d.getByText('Candidato aoristo',{exact:true})).toBeVisible();await expect(d.getByText('Candidato presente',{exact:true})).toHaveCount(0);
 page.once('dialog',x=>x.accept());await d.getByRole('button',{name:'Revisar e incorporar'}).click();
 await expect(page.locator('.notebook-sheet').getByRole('heading',{name:'2. Candidato aoristo'})).toBeVisible();
 await page.getByLabel('Curso académico',{exact:true}).fill('2027-2028');page.once('dialog',x=>x.accept());await page.getByLabel('Curso académico',{exact:true}).press('Tab');
 await expect(page.getByText('Sin revisar: 0 · Revisión desactualizada: 2 · Fuera de orden: 0',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Selección acumulativa',exact:true})).toBeDisabled();
 await page.getByRole('button',{name:'Guardar cuaderno',exact:true}).click();await expect(page.locator('#notebook-save-state')).toHaveText('Guardado');
});

test('K05: legacy notebook imported intact, read-only even at storage boundary',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const fixture=await page.evaluate(async()=>{
  const N=await import('/src/notebooks-model.mjs'),M=await import('/src/model.mjs'),{openNotebooks}=await import('/src/notebooks-store.mjs');
  const db=await openNotebooks();
  try{
   const n=N.newNotebook('Cuaderno antiguo');N.addNotebookEntry(n,M.makeText({title:'Ficha antigua',text:'ὁ λόγος.'}));n.course='greek1';
   const r=N.newRevision(n),bundle={schema:N.NOTEBOOK_BACKUP,notebookId:n.id,headId:r.id,revisions:[r],uses:[]};
   await db.import(bundle);
   let blocked=0;for(const f of [()=>db.save({...n,title:'Cambio'},r.id),()=>db.save({...n,course:'greek2'},r.id),()=>db.registerUse(n.id,r.id),()=>db.restore(n.id,r.id,r.id)])try{await f()}catch{blocked++}
   return {id:n.id,blocked,exact:JSON.stringify(await db.export(n.id))===JSON.stringify(bundle)};
  }finally{db.close()}
 });
 expect(fixture.blocked).toBe(4);expect(fixture.exact).toBe(true);
 await page.getByRole('button',{name:'Cuadernos',exact:true}).click();
 await page.getByLabel('Mis cuadernos').selectOption(fixture.id);
 await expect(page.getByRole('heading',{name:'Cuaderno histórico de Griego I'})).toBeVisible();
 await expect(page.getByRole('button',{name:'Guardar cuaderno',exact:true})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Exportar cuaderno JSON',exact:true})).toBeVisible();
});
