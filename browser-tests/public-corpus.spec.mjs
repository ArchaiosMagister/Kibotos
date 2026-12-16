import {test,expect} from '@playwright/test';
import {readSaved} from './workspace-fixtures.mjs';
test('public corpus offline, no glossary, navigation, personal copies',async({page,request})=>{
 await page.goto('/');
 const open=()=>page.getByRole('button',{name:'Corpus griego · 43'}).click();
 await expect(page.getByText('Tu banco está vacío')).toBeVisible();
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 await expect.poll(()=>page.evaluate(()=>!!navigator.serviceWorker.controller)).toBe(true);
 const control='/__kibotos_test_network__';
 try{
  expect(await(await request.post(control,{data:'offline'})).text()).toBe('offline');
  await page.reload();await open();await expect(page.locator('.corpus-line')).toContainText('καταντᾷ');
 }finally{await request.post(control,{data:'online'});}
 const d=page.getByRole('dialog',{name:'Corpus griego'});
 await expect(d.locator('option')).toHaveCount(43);
 await expect(d.locator('.word').first()).toHaveText('καὶ');
 await d.locator('.word').nth(1).click();
 await expect(d.getByText('καταντάω',{exact:true}).first()).toBeVisible();
 await expect(d.getByText('Núcleo de la oración',{exact:false}).first()).toBeVisible();
 await d.getByLabel('Pasaje',{exact:true}).selectOption('42');
 await expect(d.locator('.corpus-line')).toContainText('πόλεως');
 await d.getByText('Usar como A',{exact:true}).click();
 await expect.poll(async()=> (await readSaved(page)).exam.a?.text).toContain('πόλεως');
 const s=await readSaved(page);expect(s.exam.a.glossary).toEqual([]);expect(s.texts).toEqual([]);
 await page.getByRole('button',{name:'Banco',exact:true}).click();await open();
 await d.getByText('Corpus y fuentes').click();await d.getByText('Añadir los 43 a mi banco').click();
 await expect.poll(async()=> (await readSaved(page)).texts.length).toBe(43);
 await open();await d.getByText('Corpus y fuentes').click();await d.getByText('Añadir los 43 a mi banco').click();
 await expect(d).toHaveCount(0);expect((await readSaved(page)).texts.length).toBe(43);
 await open();page.once('dialog',x=>x.accept('Lecturas'));
 await d.getByText('Añadir a cuaderno').click();
 await expect(page.getByRole('heading',{name:'Editar tarjeta'})).toBeVisible();
});
