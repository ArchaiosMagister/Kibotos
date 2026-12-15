import {test,expect} from '@playwright/test';
import {readSaved} from './workspace-fixtures.mjs';
test('exam refresh previews exact copy, cancels cleanly and saves former version',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const original=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),{makeCvProfile,setCvQuestionLock}=await import('/src/pau-cv.mjs'),s=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture());
  const a=M.makeText({title:'Ficha anterior',text:'ὁ λόγος ἐστὶ καλός.'}),b=M.makeText({title:'Ficha B',text:'ἡ γυνὴ λέγει.'});
  M.addText(s,a);M.addText(s,b);s.exam=M.blankExam();s.exam.a=M.passage(a);s.exam.b=M.passage(b);s.exam.a.editorialTitle='Título docente A';
  s.exam.a.marks=[1,3];s.exam.a.glossary=[{entry:'λόγος',meaning:'palabra'}];s.exam.cvProfile=makeCvProfile();s.exam.cvProfile.a.analysis='λόγος';s.exam.cvProfile.a.decline='καλός';s.exam.cvProfile.b.analysis='γυνὴ';s.exam.cvProfile.common.topic='Tema conservado';
  setCvQuestionLock(s.exam,'a','analysis',true);setCvQuestionLock(s.exam,'a','decline',true);
  M.updateText(s,{...a,title:'Ficha actualizada',text:'νῦν ὁ λόγος ἐστὶ μέγας.'});
  await (await import('/browser-tests/workspace-fixtures.mjs')).saveFixture(s);return M.clone(s.exam);
 });
 const read=async()=>(await readSaved(page));
 await page.reload();await page.getByRole('button',{name:'Δοκιμαστής',exact:true}).click();
 await page.getByRole('button',{name:'Actualizar desde el banco',exact:true}).click();
 const d=page.getByRole('dialog');await expect(d.getByText('2 elementos sin ancla segura',{exact:true})).toBeVisible();
 await expect(d.getByRole('button',{name:'Aplicar actualización',exact:true})).toBeDisabled();
 await d.getByRole('button',{name:'Cancelar actualización',exact:true}).click();
 expect((await read()).exam).toEqual(original);
 await page.getByRole('button',{name:'Actualizar desde el banco',exact:true}).click();
 await d.getByLabel('He revisado la actualización y los elementos conservados.').check();
 await expect(d.getByRole('button',{name:'Aplicar actualización',exact:true})).toBeDisabled();
 await d.getByLabel('Acepto retirar los elementos sin ancla inequívoca.').check();
 await d.getByRole('button',{name:'Aplicar actualización',exact:true}).click();
 await expect(d).toHaveCount(0);await expect(page.getByLabel('Título del pasaje',{exact:true})).toHaveValue('Título docente A');
 const after=await read();expect(after.exam.a.text).toBe('νῦν ὁ λόγος ἐστὶ μέγας.');expect(after.exam.a.marks).toEqual([2]);expect(after.exam.a.glossary).toEqual(original.a.glossary);expect(after.exam.b).toEqual(original.b);
 expect(after.exam.cvProfile.a.analysis).toBe('λόγος');expect(after.exam.cvProfile.a.decline).toBe('');expect(after.exam.cvProfile.locks.a.analysis).toBe(true);expect(after.exam.cvProfile.locks.a.decline).toBeUndefined();
 expect(after.exam.cvProfile.common).toEqual(original.cvProfile.common);expect(after.versions.some(x=>JSON.stringify(x.exam)===JSON.stringify(original))).toBe(true);
 await expect(page.locator('.preview').getByRole('heading',{name:'Texto A · Título docente A',exact:true})).toBeVisible();
});
test('notebook refresh preserves teacher content and previous saved revision',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const fixture=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),N=await import('/src/notebooks-model.mjs'),{openNotebooks}=await import('/src/notebooks-store.mjs'),s=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture());
  const t=M.makeText({title:'Ficha de cuaderno',text:'ὁ λόγος ἐστὶ καλός.'});M.addText(s,t);
  const n=N.newNotebook('Actualización editorial'),e=N.addNotebookEntry(n,t);e.title='Tarjeta docente';e.passage.marks=[1,3];e.passage.glossary=[{entry:'λόγος',meaning:'palabra'}];e.questions=[{id:'q',prompt:'Pregunta docente'}];e.notes='Nota privada';
  N.setNotebookPlanningYear(n,'2026-2027');n.program=[{concept:'Artículo',role:'background'}];N.reviewNotebookEntry(n,e,'background',true);
  M.updateText(s,{...t,text:'νῦν ὁ λόγος ἐστὶ μέγας.'});await (await import('/browser-tests/workspace-fixtures.mjs')).saveFixture(s);
  const db=await openNotebooks();try{const r=await db.save(n);return {id:n.id,revision:r.id,original:r.content};}finally{db.close();}
 });
 await page.reload();await page.getByRole('button',{name:'Cuadernos',exact:true}).click();await page.getByLabel('Mis cuadernos').selectOption(fixture.id);
 await page.getByRole('button',{name:'Actualizar desde el banco',exact:true}).click();const d=page.getByRole('dialog');
 await d.getByLabel('Acepto retirar los elementos sin ancla inequívoca.').check();await d.getByLabel('He revisado la actualización y los elementos conservados.').check();await d.getByRole('button',{name:'Aplicar actualización',exact:true}).click();
 await expect(d).toHaveCount(0);await expect(page.getByLabel('Título de tarjeta')).toHaveValue('Tarjeta docente');
 await expect(page.getByLabel('Pregunta 1')).toHaveValue('Pregunta docente');
 await expect(page.getByText('Revisión desactualizada',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Guardar cuaderno',exact:true}).click();await expect(page.locator('#notebook-save-state')).toHaveText('Guardado');
 const history=await page.evaluate(async(id)=>{const {openNotebooks}=await import('/src/notebooks-store.mjs'),db=await openNotebooks();try{return await db.history(id);}finally{db.close();}},fixture.id);
 expect(history).toHaveLength(2);expect(history[0].content).toEqual(fixture.original);expect(history[1].content.entries[0].passage.marks).toEqual([2]);expect(history[1].content.entries[0].notes).toBe('Nota privada');expect(history[1].content.entries[0].passage.text).toBe('νῦν ὁ λόγος ἐστὶ μέγας.');
});
