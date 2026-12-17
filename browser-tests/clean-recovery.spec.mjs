import {test,expect} from '@playwright/test';
import {readSaved} from './workspace-fixtures.mjs';
test('export to ZIP, restore in a fresh browser context, verify exact documents and offline reopening',async({page,browser,request})=>{
 test.setTimeout(90000);
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const fixture=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),N=await import('/src/notebooks-model.mjs'),{openNotebooks}=await import('/src/notebooks-store.mjs');
  const s=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture());
  const a=M.makeText({title:'Ficha privada de prueba',text:'ἡ παιδεία ἀγαθή ἐστιν.'}),b=M.makeText({title:'Opción B de prueba',text:'οἱ μαθηταὶ γράφουσιν.'});
  M.addText(s,a);M.addText(s,b);s.exam=M.blankExam('greek2');s.exam.title='Examen de recuperación';s.exam.a=M.passage(a);s.exam.b=M.passage(b);s.exam.a.marks=[1];s.exam.a.glossary=[{entry:'παιδεία',meaning:'educación'}];s.exam.questions[1].body='Pregunta conservada';M.saveVersion(s);M.markUsed(s,'2026-12-14T12:00:00Z');
  s.collections.push({id:M.id(),title:'Colección de prueba',members:[a.id,b.id],recordedAt:'2026-12-14T12:00:00Z'});
  await (await import('/browser-tests/workspace-fixtures.mjs')).saveFixture(s);
  const n=N.newNotebook('Diario de recuperación'),card=N.addNotebookEntry(n,a),discard=N.addNotebookEntry(n,b);card.notes='Nota docente privada de prueba';card.questions=[{id:'q',prompt:'Pregunta de tarjeta'}];card.passage.marks=[1];
  const db=await openNotebooks();
  try{const first=await db.save(n);N.discardEntry(n,discard.id);const second=await db.save(n,first.id);await db.registerUse(n.id,second.id);return {workspace:s,notebooks:await db.exportAll(),notebookId:n.id};}finally{db.close();}
 });
 await page.reload();await page.getByRole('button',{name:'Historial',exact:true}).click();
 const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Exportar copia académica ZIP',exact:true}).click();const saved=await dl;const file=await saved.path();
 const fresh=await browser.newContext({viewport:{width:834,height:1194}});
 const target=await fresh.newPage(),network='/__kibotos_test_network__';
 try{
  await target.goto(new URL('/',page.url()).href);await expect(target.getByText('43 de 43 pasajes',{exact:true})).toBeVisible();
  await target.getByRole('button',{name:'Historial',exact:true}).click();
  const chooser=target.waitForEvent('filechooser');await target.getByRole('button',{name:'Restaurar copia académica ZIP',exact:true}).click();await (await chooser).setFiles(file);
  const d=target.getByRole('dialog');await expect(d.getByRole('heading',{name:'Restaurar copia académica',exact:true})).toBeVisible();
  const prior=target.waitForEvent('download');await d.getByRole('button',{name:'Descargar copia previa',exact:true}).click();await prior;
  await d.getByLabel('He guardado la copia previa y autorizo sustituir el banco y los exámenes.').check();
  await d.getByRole('button',{name:'Restaurar copia verificada',exact:true}).click();await expect(d).toHaveCount(0);
  const snapshot=async()=>({workspace:await readSaved(target),notebooks:await target.evaluate(async()=>{const {openNotebooks}=await import('/src/notebooks-store.mjs'),db=await openNotebooks();try{return await db.exportAll();}finally{db.close();}})});
  const expected={workspace:fixture.workspace,notebooks:fixture.notebooks};expect(await snapshot()).toEqual(expected);
  await target.evaluate(async()=>{await navigator.serviceWorker.ready;});await expect.poll(()=>target.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await request.post(network,{data:'offline'});
  await target.reload();await expect(target.getByRole('heading',{name:'Historial académico',exact:true})).toBeVisible();expect(await snapshot()).toEqual(expected);
  await target.getByRole('button',{name:'Δοκιμαστής',exact:true}).click();await expect(target.locator('.preview').getByRole('heading',{name:'Examen de recuperación',exact:true})).toBeVisible();
  await target.getByRole('button',{name:'Cuadernos',exact:true}).click();await target.getByLabel('Mis cuadernos').selectOption(fixture.notebookId);await expect(target.getByRole('heading',{name:'Editar tarjeta'})).toBeVisible();
  await expect(target.getByText('Descartes recuperables (1)',{exact:true})).toBeVisible();
 }finally{await request.post(network,{data:'online'});await fresh.close();}
});
