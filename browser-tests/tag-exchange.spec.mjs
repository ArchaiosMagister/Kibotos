import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {readSaved} from './workspace-fixtures.mjs';
test('teacher tag exchange preserves repeated occurrences, pending state and prior academic documents',async({page})=>{
 await page.goto('/');await expect(page.getByText('43 de 43 pasajes',{exact:true})).toBeVisible();
 const original=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),{readFixture,saveFixture}=await import('/browser-tests/workspace-fixtures.mjs');
  const s=await readFixture(),t=M.makeText({id:'repeated-article',title:'Ficha de revisión',text:'ὁ λόγος καὶ ὁ θεός.',tags:[{concept:'Artículo',evidence:'ὁ',start:0,end:1,reviewStatus:'teacher-ratified'}]});
  s.texts=[t];s.exam.a=M.passage(t);M.saveVersion(s);M.markUsed(s,'2026-12-14T12:00:00Z');await saveFixture(s);return s;
 });
 await page.reload();await expect(page.getByText('1 de 1 fichas',{exact:true})).toBeVisible();
 async function openExchange(){
  await page.getByText('Más opciones del banco',{exact:true}).click();await page.getByRole('button',{name:'Copias parciales',exact:true}).click();
  const d=page.getByRole('dialog');await d.getByText('Intercambio para revisión gramatical',{exact:true}).click();return d;
 }
 let d=await openExchange();
 const dl=page.waitForEvent('download');await d.getByRole('button',{name:'Intercambio de etiquetas · filtradas',exact:true}).click();
 const bundle=JSON.parse(await readFile(await (await dl).path(),'utf8'));
 expect(bundle.base.texts).toEqual(original.texts);expect(bundle.proposals).toEqual([]);
 const t=bundle.base.texts[0],start=t.text.lastIndexOf('ὁ');
 bundle.proposals=[{textId:t.id,concept:'Artículo',evidence:'ὁ',start:0,end:1,ranges:[{start:0,end:1,text:'ὁ'}]},
  {textId:t.id,concept:'Artículo',evidence:'ὁ',start,end:start+1,ranges:[{start,end:start+1,text:'ὁ'}]}];
 const upload=async(dialog)=>{
  const chooser=page.waitForEvent('filechooser');await dialog.getByRole('button',{name:'Importar propuestas gramaticales',exact:true}).click();
  await (await chooser).setFiles({name:'propuestas.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
  const review=page.getByRole('dialog');await expect(review.getByRole('heading',{name:'Revisar propuestas gramaticales'})).toBeVisible();return review;
 };
 let review=await upload(d);await expect(review.getByText('1 nuevas · 1 registradas · 0 conflictos',{exact:true})).toBeVisible();
 await expect(review.locator('mark')).toHaveCount(2);
 await expect(review.getByRole('button',{name:'Incorporar como pendientes'})).toBeDisabled();
 await review.getByRole('checkbox').check();await review.getByRole('button',{name:'Incorporar como pendientes'}).click();await expect(review).toHaveCount(0);
 let saved=await readSaved(page);expect(saved.texts[0].tags[0]).toEqual(t.tags[0]);expect(saved.texts[0].tags[1]).toMatchObject({start,reviewStatus:'exchange-pending'});
 for(const key of ['exam','versions','uses','collections','pauDocuments'])expect(saved[key]).toEqual(original[key]);
 // The existing editor provides explicit ratification, not a bulk automatic one.
 await page.getByText('Editar ficha y etiquetas',{exact:true}).click();
 await page.getByText('Etiquetas gramaticales (2)',{exact:true}).click();
 await expect(page.getByText('Pendiente',{exact:true})).toBeVisible();
 page.once('dialog',x=>x.accept());await page.getByRole('button',{name:'Confirmar',exact:true}).click();
 await page.getByRole('button',{name:'Guardar ficha',exact:true}).click();await expect(page.locator('#status')).toContainText('Guardado');
 saved=await readSaved(page);expect(saved.texts[0].tags[1]).toMatchObject({start,reviewStatus:'teacher-ratified',previousReviewStatus:'exchange-pending'});
 expect(saved.versions).toEqual(original.versions);expect(saved.uses).toEqual(original.uses);
 d=await openExchange();review=await upload(d);await expect(review.getByText('0 nuevas · 2 registradas · 0 conflictos',{exact:true})).toBeVisible();
 await expect(review.getByRole('button',{name:'Incorporar como pendientes'})).toBeDisabled();await review.getByRole('button',{name:'Cancelar'}).click();expect(await readSaved(page)).toEqual(saved);
});
