import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {readSaved} from './workspace-fixtures.mjs';
async function openPartial(page){
 const disclosure=page.getByText('Más opciones del banco',{exact:true});
 await disclosure.click();
 await page.getByRole('button',{name:'Copias parciales',exact:true}).click();
 const d=page.getByRole('dialog');await expect(d.getByRole('heading',{name:'Copias parciales del banco',exact:true})).toBeVisible();return d;
}
test('partial bank exports all filtered rows across pages, imports only reviewed additions',async({page,browser})=>{
 test.setTimeout(90000);
 await page.goto('/');await expect(page.getByText('43 de 43 pasajes',{exact:true})).toBeVisible();
 await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),{readFixture,saveFixture}=await import('/browser-tests/workspace-fixtures.mjs');
  const s=await readFixture();
  s.texts=Array.from({length:82},(_,i)=>M.makeText({id:'f'+String(i+1).padStart(3,'0'),title:'Filtrada '+String(i+1).padStart(3,'0'),text:'ὁ λόγος '+i+'.'}));
  s.texts.push(M.makeText({id:'outside',title:'Fuera de los filtros',text:'ἡ γυνή.'}));
  await saveFixture(s);
 });
 await page.reload();await expect(page.getByText('83 de 83 fichas',{exact:true})).toBeVisible();
 await page.getByLabel('Buscar',{exact:true}).fill('Filtrada');await expect(page.getByText('82 de 83 fichas',{exact:true})).toBeVisible();
 const d=await openPartial(page);
 const filtered=page.waitForEvent('download');await d.getByRole('button',{name:'Exportar filtrados',exact:true}).click();
 const all=JSON.parse(await readFile(await (await filtered).path(),'utf8'));expect(all.scope).toBe('filtered');expect(all.texts).toHaveLength(82);expect(all.textHashes).toHaveLength(82);
 expect(all.texts.some(t=>t.id==='outside')).toBe(false);expect(all.exam).toBeUndefined();
 await d.getByRole('checkbox',{name:/Filtrada 001/}).check();await d.getByRole('checkbox',{name:/Filtrada 002/}).check();
 await d.getByRole('button',{name:'Siguiente',exact:true}).click();await d.getByRole('checkbox',{name:/Filtrada 082/}).check();
 const selected=page.waitForEvent('download');await d.getByRole('button',{name:'Exportar selección',exact:true}).click();
 const path=await (await selected).path(),bundle=JSON.parse(await readFile(path,'utf8'));
 expect(bundle.scope).toBe('selected');expect(bundle.texts.map(t=>t.id)).toEqual(['f001','f002','f082']);
 const fresh=await browser.newContext({viewport:{width:834,height:1194}}),target=await fresh.newPage();
 try{
  await target.goto(new URL('/',page.url()).href);await expect(target.getByText('43 de 43 pasajes',{exact:true})).toBeVisible();
  const prior=await target.evaluate(async rows=>{
   const M=await import('/src/model.mjs'),{readFixture,saveFixture}=await import('/browser-tests/workspace-fixtures.mjs');
   const s=await readFixture();s.texts=[rows[0],{...rows[1],title:'Título local conservado'}];
   s.exam.a=M.passage(s.texts[0]);M.saveVersion(s);M.markUsed(s,'2026-12-14T12:00:00Z');s.collections.push({id:'c',title:'Colección local',members:['f001']});
   await saveFixture(s);return s;
  },bundle.texts);
  await target.reload();await expect(target.getByText('2 de 2 fichas',{exact:true})).toBeVisible();
  const upload=async()=>{
   const p=await openPartial(target),chooser=target.waitForEvent('filechooser');
   await p.getByRole('button',{name:'Importar copia parcial',exact:true}).click();await (await chooser).setFiles(path);
   const review=target.getByRole('dialog');await expect(review.getByRole('heading',{name:'Revisar copia parcial',exact:true})).toBeVisible();return review;
  };
  let review=await upload();await expect(review.getByText('1 nuevas · 1 idénticas · 1 conflictos',{exact:true})).toBeVisible();
  await expect(review.getByRole('checkbox',{name:'Filtrada 082',exact:true})).toBeChecked();
  await expect(review.getByRole('checkbox')).toHaveCount(1);
  await review.getByRole('button',{name:'Incorporar seleccionadas',exact:true}).click();await expect(review).toHaveCount(0);
  const saved=await readSaved(target);expect(saved.texts).toEqual([...prior.texts,bundle.texts[2]]);
  for(const field of ['exam','versions','uses','collections','pauDocuments'])expect(saved[field]).toEqual(prior[field]);
  review=await upload();await expect(review.getByText('0 nuevas · 2 idénticas · 1 conflictos',{exact:true})).toBeVisible();
  await expect(review.getByRole('button',{name:'Incorporar seleccionadas',exact:true})).toBeDisabled();
  await review.getByRole('button',{name:'Cancelar',exact:true}).click();expect(await readSaved(target)).toEqual(saved);
 }finally{await fresh.close();}
});
