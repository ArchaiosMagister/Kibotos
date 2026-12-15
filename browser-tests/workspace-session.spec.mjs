import {test,expect} from '@playwright/test';
import {readSaved} from './workspace-fixtures.mjs';
test('two real tabs: only one bank/exam editor and explicit takeover preserves saved edits',async({page,context})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 await expect(page.locator('#workspace-status')).toBeHidden();
 const other=await context.newPage();
 try{
  await other.goto('/');await expect(other.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
  await expect(other.locator('#workspace-status')).toContainText('sólo lectura');
  await other.getByRole('button',{name:'Δοκιμαστής',exact:true}).click();
  await other.getByLabel('Título',{exact:true}).fill('Intento segunda pestaña');await other.getByLabel('Título',{exact:true}).press('Tab');
  await expect(other.getByRole('button',{name:'Descargar intento no guardado',exact:true})).toBeVisible();
  const read=async p=>(await readSaved(p)).exam.title;
  expect(await read(page)).not.toBe('Intento segunda pestaña');
  await page.getByRole('button',{name:'Δοκιμαστής',exact:true}).click();
  await page.getByLabel('Título',{exact:true}).fill('Guardado en primera pestaña');await page.getByLabel('Título',{exact:true}).press('Tab');
  await expect.poll(()=>read(page)).toBe('Guardado en primera pestaña');
  await expect(other.locator('#workspace-status')).toContainText('han cambiado');
  await page.close();
  other.once('dialog',d=>d.accept());await other.getByRole('button',{name:'Recuperar edición',exact:true}).click();
  await expect(other.getByLabel('Título',{exact:true})).toHaveValue('Guardado en primera pestaña');
  await other.getByLabel('Título',{exact:true}).fill('Segunda pestaña actualizada');await other.getByLabel('Título',{exact:true}).press('Tab');
  await expect.poll(()=>read(other)).toBe('Segunda pestaña actualizada');
  await expect(other.getByRole('button',{name:'Descargar intento no guardado',exact:true})).toBeVisible();
 }finally{await other.close();}
});
