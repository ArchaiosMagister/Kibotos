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
test('offline after initial cache: real origin disconnect',async({page,context,request})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
 const control='/__kibotos_test_network__';
 try{
  const r=await request.post(control,{data:'offline'});expect(await r.text()).toBe('offline');
  await expect.poll(()=>page.evaluate(async()=>{try{await fetch('uncached-network-probe?'+Date.now(),{cache:'no-store'});return false;}catch{return true;}})).toBe(true);
  await page.reload();await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
  await page.getByRole('button',{name:'Léxico',exact:true}).click();await expect(page.getByRole('heading',{name:'Léxico de GeneradorExamenes'})).toBeVisible();
  const fresh=await context.newPage();await fresh.goto('/');await expect(fresh.getByRole('heading',{name:'Banco de textos'})).toBeVisible();await fresh.close();
 }finally{await request.post(control,{data:'online'});}
});
test('48 references: exact scopes, second import and preservation of IDs',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const read=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('kibotos:v1:workspace')).texts);
 const initial=await read();expect(initial).toHaveLength(8);
 const importReadings=async()=>{await page.getByRole('button',{name:'Biblioteca',exact:true}).first().click();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Incorporar lecturas PAU 2027'}).click();await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();};
 await importReadings();const all=await read();const refs=all.filter(t=>t.source?.curriculumScope?.profile==='cv-2027');expect(refs).toHaveLength(48);
 expect(refs.filter(t=>t.source.curriculumScope.scope==='epitome')).toHaveLength(15);
 expect(refs.filter(t=>t.source.curriculumScope.scope==='protagoras')).toHaveLength(12);
 expect(refs.filter(t=>t.source.curriculumScope.scope==='lysias-extracts-pending')).toHaveLength(21);
 expect(refs.every(t=>t.origin==='library'&&t.source.curriculumScope.status==='reference-only')).toBe(true);
 expect(initial.every(t=>all.some(x=>x.id===t.id))).toBe(true);
 await importReadings();expect((await read()).map(t=>t.id)).toEqual(all.map(t=>t.id));
});
test('private teacher reading import and selection scope',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const sha='b'.repeat(64),urn='urn:cts:greekLit:tlg0540.tlg001.perseus-grc2';
 const bundle={schema:'kibotos/teacher-readings/v1',document:{id:'sha256:'+sha,sha256:sha,filename:'fixture.docx',bytes:100,profile:'cv-2027',redistribution:'local-only'},readings:['translation-candidate','context-with-translation'].map((scope,i)=>({key:'lysias:'+(6+i),title:'Lectura de prueba '+i,author:'Lisias',work:'Discurso',reference:String(6+i),text:'ὁ λόγος.',genre:'prose',canonicalUrn:urn,canonicalRef:String(6+i),scope,paragraphIndex:i,group:'p'+i,heading:'',literalMarkers:false}))};
 const upload=async()=>{const pending=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Importar lecturas docentes',exact:true}).click();await (await pending).setFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});await expect(page.getByText('10 de 10 fichas',{exact:true})).toBeVisible();};
 await upload();await page.getByRole('button',{name:'Lectura de prueba 1',exact:true}).click();await expect(page.getByRole('button',{name:'Usar como A',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Lectura de prueba 0',exact:true}).click();await expect(page.getByRole('button',{name:'Usar como A',exact:true})).toBeVisible();await upload();
 await page.reload();await expect(page.getByText('10 de 10 fichas',{exact:true})).toBeVisible();
});
