import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
const read=page=>page.evaluate(async()=>{
 const {openWorkspaceStore}=await import('/src/workspace-store.mjs'),db=await openWorkspaceStore();
 try{return (await db.read())?.state??null;}finally{db.close();}
});
const nav=(page,name)=>page.locator('nav').getByRole('button',{name,exact:true}).click();
const idle=page=>expect(page.locator('#workspace-status')).toBeHidden();
const legacy=page=>page.evaluate(()=>localStorage.getItem('kibotos:v1:workspace'));
test('K06b UI migrates exact documents, edits, registers, backs up and restores IndexedDB offline',async({page,browser,request})=>{
 test.setTimeout(120000);
 await page.goto('/browser-tests/blank.html');await expect(page.getByRole('heading',{name:'Fixture de pruebas'})).toBeVisible();
 const fixture=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),N=await import('/src/notebooks-model.mjs'),{openNotebooks}=await import('/src/notebooks-store.mjs');
  const s=M.emptyState();
  const a=M.makeText({title:'Ficha de migración',text:'ἡ παιδεία ἀγαθή ἐστιν.'});
  M.addText(s,a);s.exam.a=M.passage(a);s.exam.a.marks=[1];s.exam.a.glossary=[{entry:'παιδεία',meaning:'educación'}];s.exam.title='Examen anterior';M.saveVersion(s);M.markUsed(s,'2026-12-14T12:00:00Z');
  s.collections.push({id:M.id(),title:'Colección',members:[a.id]});
  const raw=JSON.stringify(s,null,2);localStorage.setItem(M.KEY,raw);
  const n=N.newNotebook('Cuaderno anterior');N.addNotebookEntry(n,a);const db=await openNotebooks();
  try{await db.save(n);return {raw,s,notebooks:await db.exportAll(),notebookId:n.id};}finally{db.close();}
 });
 await page.goto('/#exam');
 await expect(page.getByRole('heading',{name:'Δοκιμαστής · Creador de exámenes'})).toBeVisible();await idle(page);
 expect(await read(page)).toEqual(fixture.s);expect(await legacy(page)).toBe(fixture.raw);
 await page.goto('/#exam'); // ordinary reopening: the authority marker must win
 await expect(page.getByLabel('Título',{exact:true})).toHaveValue('Examen anterior');await idle(page);
 await page.getByLabel('Título',{exact:true}).fill('Examen actualizado');await page.getByLabel('Título',{exact:true}).press('Tab');
 await expect.poll(async()=>(await read(page)).exam.title).toBe('Examen actualizado');await idle(page);
 await nav(page,'Banco');await page.getByRole('button',{name:'Nuevo texto',exact:true}).click();
 await page.getByLabel('Título',{exact:true}).fill('Ficha nueva');await page.getByLabel('Texto griego',{exact:true}).fill('οἱ μαθηταὶ γράφουσιν.');
 await page.getByRole('button',{name:'Guardar ficha',exact:true}).click();
 await expect(page.getByText('2 de 2 fichas',{exact:true})).toBeVisible();await idle(page);
 await page.getByRole('button',{name:'Usar como B',exact:true}).click();await idle(page);
 await expect(page.locator('.preview').getByRole('heading',{name:'Texto B · Ficha nueva',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Guardar versión',exact:true}).click();await idle(page);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Registrar uso',exact:true}).click();await idle(page);
 const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Word',exact:true}).click();expect((await dl).suggestedFilename()).toMatch(/\.docx$/);
 const expected=await read(page);expect(expected.texts).toHaveLength(2);expect(expected.uses).toHaveLength(2);expect(expected.uses[1].exam).toEqual(fixture.s.uses[0].exam);expect(expected.exam.a).toEqual(fixture.s.exam.a);
 expect(await legacy(page)).toBe(fixture.raw);
 await nav(page,'Historial');
 await page.getByText('Copias avanzadas',{exact:true}).click();
 const json=page.waitForEvent('download');await page.getByRole('button',{name:'Exportar copia JSON',exact:true}).click();
 expect(JSON.parse(await readFile(await (await json).path(),'utf8'))).toEqual(expected);
 const zip=page.waitForEvent('download');await page.getByRole('button',{name:'Exportar copia académica ZIP',exact:true}).click();const file=await (await zip).path();
 const fresh=await browser.newContext({viewport:{width:834,height:1194}}),target=await fresh.newPage(),network='/__kibotos_test_network__';
 try{
  await target.goto(new URL('/#history',page.url()).href);
  await expect(target.getByRole('heading',{name:'Historial académico',exact:true})).toBeVisible();await idle(target);
  const chooser=target.waitForEvent('filechooser');await target.getByRole('button',{name:'Restaurar copia académica ZIP',exact:true}).click();await (await chooser).setFiles(file);
  const d=target.getByRole('dialog');await expect(d.getByRole('heading',{name:'Restaurar copia académica',exact:true})).toBeVisible();
  const prior=target.waitForEvent('download');await d.getByRole('button',{name:'Descargar copia previa',exact:true}).click();await prior;
  await d.getByLabel('He guardado la copia previa y autorizo sustituir el banco y los exámenes.').check();
  await d.getByRole('button',{name:'Restaurar copia verificada',exact:true}).click();await expect(d).toHaveCount(0);
  expect(await read(target)).toEqual(expected);expect(await legacy(target)).toBeNull();
  const notebooks=await target.evaluate(async()=>{const {openNotebooks}=await import('/src/notebooks-store.mjs'),db=await openNotebooks();try{return await db.exportAll();}finally{db.close();}});
  expect(notebooks).toEqual(fixture.notebooks);
  await target.evaluate(async()=>{await navigator.serviceWorker.ready;});await expect.poll(()=>target.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await request.post(network,{data:'offline'});await target.reload();
  await expect(target.getByRole('heading',{name:'Historial académico',exact:true})).toBeVisible();expect(await read(target)).toEqual(expected);
  await nav(target,'Cuadernos');await target.getByLabel('Mis cuadernos').selectOption(fixture.notebookId);await expect(target.getByRole('heading',{name:'Editar tarjeta'})).toBeVisible();
 }finally{await request.post(network,{data:'online'});await fresh.close();}
});
test('K06b UI single writer, retained attempts and old-version divergence stop writes',async({page,context})=>{
 test.setTimeout(90000);
 await page.goto('/#exam');await expect(page.getByLabel('Título',{exact:true})).toBeVisible();await idle(page);
 const other=await context.newPage();
 try{
  await other.goto('/#exam');await expect(other.getByLabel('Título',{exact:true})).toBeVisible();
  await expect(other.locator('#workspace-status')).toContainText('sólo lectura');
  await other.getByLabel('Título',{exact:true}).fill('Intento rechazado');await other.getByLabel('Título',{exact:true}).press('Tab');
  await expect(other.getByRole('button',{name:'Descargar intento no guardado',exact:true})).toBeVisible();
  await page.getByLabel('Título',{exact:true}).fill('Guardado por A');await page.getByLabel('Título',{exact:true}).press('Tab');await idle(page);
  await expect.poll(async()=>(await read(page)).exam.title).toBe('Guardado por A');
  await expect(other.locator('#workspace-status')).toContainText('han cambiado');
  await page.close();
  other.once('dialog',d=>d.accept());await other.getByRole('button',{name:'Recuperar edición',exact:true}).click();
  await expect(other.getByLabel('Título',{exact:true})).toHaveValue('Guardado por A');
  const dl=other.waitForEvent('download');await other.getByRole('button',{name:'Descargar intento no guardado',exact:true}).click();
  expect(JSON.parse(await readFile(await (await dl).path(),'utf8')).exam.title).toBe('Intento rechazado');
  other.once('dialog',d=>d.accept());await other.getByRole('button',{name:'Descartar intento',exact:true}).click();await idle(other);
  await other.getByLabel('Título',{exact:true}).fill('Guardado por B');await other.getByLabel('Título',{exact:true}).press('Tab');
  await expect.poll(async()=>(await read(other)).exam.title).toBe('Guardado por B');await idle(other);
  const divergent=await other.evaluate(async()=>{const M=await import('/src/model.mjs'),s=M.emptyState();s.exam.title='Escritura de versión antigua';const raw=JSON.stringify(s);localStorage.setItem(M.KEY,raw);return raw;});
  await other.getByLabel('Título',{exact:true}).fill('No sobrescribir');await other.getByLabel('Título',{exact:true}).press('Tab');
  await expect(other.locator('#workspace-status')).toContainText('han cambiado');
  expect((await read(other)).exam.title).toBe('Guardado por B');expect(await legacy(other)).toBe(divergent);
  const recovery=other.waitForEvent('download');await other.getByRole('button',{name:'Descargar datos guardados en IndexedDB',exact:true}).click();
  expect(JSON.parse(await readFile(await (await recovery).path(),'utf8')).exam.title).toBe('Guardado por B');
 }finally{await other.close();}
});
test('K06b bank renders a bounded page and reveals selected new records',async({page})=>{
 await page.goto('/browser-tests/blank.html');await expect(page.getByRole('heading',{name:'Fixture de pruebas'})).toBeVisible();
 await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),s=M.emptyState();
  s.texts=Array.from({length:171},(_,i)=>M.makeText({title:'Ficha '+String(i+1).padStart(3,'0'),text:'ὁ λόγος '+i}));
  localStorage.setItem(M.KEY,JSON.stringify(s));
 });
 await page.goto('/');await expect(page.getByText('171 de 171 fichas',{exact:true})).toBeVisible();await idle(page);
 const list=page.locator('.bank-layout .list');
 await expect(list.locator('.item')).toHaveCount(80);await expect(list.getByRole('button',{name:'Ficha 001',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Página siguiente',exact:true}).click();
 await expect(list.getByRole('button',{name:'Ficha 081',exact:true})).toBeVisible();await expect(list.getByRole('button',{name:'Ficha 001',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Página siguiente',exact:true}).click();
 await expect(list.locator('.item')).toHaveCount(11);await expect(page.getByRole('button',{name:'Página siguiente',exact:true})).toBeDisabled();
 await page.getByLabel('Buscar',{exact:true}).fill('Ficha 001');await expect(list.locator('.item')).toHaveCount(1);
 await page.getByLabel('Buscar',{exact:true}).fill('');
 await page.getByRole('button',{name:'Nuevo texto',exact:true}).click();await page.getByLabel('Título',{exact:true}).fill('Nueva ficha final');await page.getByLabel('Texto griego',{exact:true}).fill('ἡ γυνή.');await page.getByRole('button',{name:'Guardar ficha',exact:true}).click();await idle(page);
 await expect(list.getByRole('button',{name:'Nueva ficha final',exact:true})).toBeVisible();expect((await read(page)).texts).toHaveLength(172);
});

test('K06c default refuses to silently recreate a missing authoritative database',async({page})=>{
 await page.goto('/');await expect(page.getByText('43 de 43 pasajes',{exact:true})).toBeVisible();await idle(page);
 const marker=await page.evaluate(()=>localStorage.getItem('kibotos:v2:workspace-authority'));
 expect(marker).toBe('indexeddb:kibotos-workspace-v2:v1');
 // This deletes ONLY an empty isolated test database, after the editor closes.
 await page.goto('/browser-tests/blank.html');
 await page.evaluate(async()=>{await new Promise((resolve,reject)=>{
  const q=indexedDB.deleteDatabase('kibotos-workspace-v2');q.onsuccess=()=>resolve();q.onerror=()=>reject(q.error);q.onblocked=()=>reject(Error('test database remains open'));
 });});
 await page.goto('/');await expect(page.getByRole('heading',{name:'No se ha podido abrir Kibotos'})).toBeVisible();
 await expect(page.getByText(/Falta IndexedDB después del cambio de almacenamiento/)).toBeVisible();
 await expect(page.getByText('Corpus griego · 43 pasajes',{exact:true})).toHaveCount(0);
 expect(await page.evaluate(()=>localStorage.getItem('kibotos:v2:workspace-authority'))).toBe(marker);
});
