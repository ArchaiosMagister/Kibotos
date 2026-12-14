import {test,expect} from '@playwright/test';
test('notebook journal, conflict protection, recovery and independent editorial copies',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const result=await page.evaluate(async()=>{
  const N=await import('/src/notebooks-model.mjs'),M=await import('/src/model.mjs'),{openNotebooks}=await import('/src/notebooks-store.mjs');
  const s=await openNotebooks();try{
   const t=M.makeText({title:'Fixture',text:'ὁ λόγος.'}),n=N.newNotebook('Cuaderno de prueba');N.addNotebookEntry(n,t);
   const r1=await s.save(n);n.title='Versión posterior';const r2=await s.save(n,r1.id);
   let conflict=false;try{await s.save({...n,title:'Otra pestaña'},r1.id);}catch{conflict=true;}
   const r3=await s.restore(n.id,r1.id,r2.id),use=await s.registerUse(n.id,r3.id);
   const backup=await s.export(n.id),again=await s.import(backup),history=await s.history(n.id);
   return {id:n.id,conflict,again,history:history.map(x=>x.content.title),use:use.revisionId===r3.id};
  }finally{s.close();}
 });
 expect(result.conflict).toBe(true);expect(result.again).toEqual({added:0,uses:0,advanced:false});expect(result.history).toEqual(['Cuaderno de prueba','Versión posterior','Cuaderno de prueba']);expect(result.use).toBe(true);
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
 await page.getByRole('button',{name:'Historial',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Usos de cuadernos'})).toBeVisible();
 await page.getByRole('button',{name:'Ver cuaderno exacto',exact:true}).click();
 await expect(page.getByRole('dialog').getByRole('heading',{name:'1. Fixture',exact:true})).toBeVisible();
});
