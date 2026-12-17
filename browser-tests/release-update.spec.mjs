import {test,expect} from '@playwright/test';
import {readSaved} from './workspace-fixtures.mjs';
test('bank draft survives navigation and PWA update requires clean sole client',async({page,context,request})=>{
 test.setTimeout(90000);
 const control='/__kibotos_test_release__';await request.post(control,{data:'current'});
 let other;
 try{
  await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
  await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await page.getByRole('button',{name:'Nuevo texto',exact:true}).click();
  await page.getByLabel('Título',{exact:true}).fill('Ficha conservada tras actualizar');
  await page.getByLabel('Texto griego',{exact:true}).fill('ὁ διδάσκαλος λέγει.');
  await page.getByRole('button',{name:'Léxico',exact:true}).click();
  await page.getByRole('button',{name:'Banco',exact:true}).click();
  await expect(page.getByLabel('Título',{exact:true})).toHaveValue('Ficha conservada tras actualizar');
  await expect(page.getByLabel('Texto griego',{exact:true})).toHaveValue('ὁ διδάσκαλος λέγει.');
  await page.getByRole('button',{name:'Actualizar',exact:true}).click();
  await expect(page.locator('#status')).toContainText('Guarda la ficha');
  await page.getByRole('button',{name:'Guardar ficha',exact:true}).click();
  await expect(page.getByText('1 de 1 fichas',{exact:true})).toBeVisible();
  const saved=JSON.stringify(await readSaved(page));
  other=await context.newPage();await other.goto('/');await expect(other.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
  await request.post(control,{data:'next'});
  await page.evaluate(async()=>{await (await navigator.serviceWorker.getRegistration()).update();});
  await expect.poll(()=>page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting),{timeout:30000}).toBe(true);
  await page.getByRole('button',{name:'Actualizar',exact:true}).click();
  await expect(page.locator('#status')).toContainText('Cierra las otras pestañas');
  expect(await page.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration()).waiting)).toBe(true);
  await other.close();other=null;
  // Activation deliberately reloads this document. Observe that navigation
  // before querying its service worker or localStorage, instead of racing it.
  await Promise.all([
   page.waitForEvent('framenavigated',{predicate:f=>f===page.mainFrame(),timeout:30000}),
   page.getByRole('button',{name:'Actualizar',exact:true}).click()
  ]);
  await page.waitForLoadState('domcontentloaded');
  await expect(page.getByText('1 de 1 fichas',{exact:true})).toBeVisible();
  await expect.poll(()=>page.evaluate(async()=>!!navigator.serviceWorker.controller&&(await caches.keys()).some(k=>k.startsWith('kibotos-shell-ci-next-'))&&!(await navigator.serviceWorker.getRegistration()).waiting),{timeout:30000}).toBe(true);
  expect(JSON.stringify(await readSaved(page))).toBe(saved);
  const caches=await page.evaluate(()=>globalThis.caches.keys());expect(caches.filter(k=>k.startsWith('kibotos-shell-'))).toHaveLength(1);
 }finally{if(other)await other.close();await request.post(control,{data:'current'});}
});
test('one click waits for a new worker and reloads a clean client',async({page,request})=>{
 test.setTimeout(90000);
 const control='/__kibotos_test_release__';
 await request.post(control,{data:'current'});
 try{
  await page.goto('/');
  await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
  await request.post(control,{data:'next'});
  await Promise.all([page.waitForEvent('framenavigated',{predicate:f=>f===page.mainFrame(),timeout:30000}),page.getByRole('button',{name:'Actualizar',exact:true}).click()]);
  await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
  expect(await page.evaluate(async()=> (await caches.keys()).some(k=>k.startsWith('kibotos-shell-ci-next-')))).toBe(true);
 }finally{await request.post(control,{data:'current'});}
});
