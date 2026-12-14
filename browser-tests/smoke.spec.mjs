import {test,expect} from '@playwright/test';
test('bank, TEI, A/B, vocabulary, DOCX and history',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 await expect(page.getByText('8 de 8 fichas',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Lisias · Sobre el asesinato de Eratóstenes 1',exact:true}).click();
 await page.getByRole('button',{name:'Usar como A',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Δοκιμαστής · Creador de exámenes'})).toBeVisible();
 await page.locator('.word').first().click();await expect(page.locator('.preview u')).toHaveCount(1);
 await page.getByLabel('Buscar lema o traducción en GeneradorExamenes').fill('λογος');
 await page.getByRole('button',{name:'Añadir',exact:true}).first().click();
 await expect(page.locator('.preview .gloss').first()).toContainText(/λ[όό]γ/);
 await page.getByRole('button',{name:'Guardar versión',exact:true}).click();
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Registrar uso',exact:true}).click();
 const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Word',exact:true}).click();expect((await dl).suggestedFilename()).toMatch(/\.docx$/);
 await page.getByRole('button',{name:'Historial',exact:true}).click();await expect(page.getByRole('button',{name:'Ver texto exacto'})).toHaveCount(1);
 await page.getByRole('button',{name:'Biblioteca',exact:true}).click();await page.getByLabel('Edición').selectOption({label:'Platón · Critón · incluida'});await page.getByRole('button',{name:'Abrir / descargar obra'}).click();await expect(page.getByText('43a',{exact:true}).first()).toBeVisible();
 await page.getByRole('button',{name:'Tema',exact:true}).click();await expect(page.locator('html')).toHaveAttribute('data-theme','dark');
 expect(errors).toEqual([]);
});
test('offline after initial cache',async({page,context})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
 await context.setOffline(true);await page.reload();await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();await page.getByRole('button',{name:'Léxico',exact:true}).click();await expect(page.getByRole('heading',{name:'Léxico de GeneradorExamenes'})).toBeVisible();
});