import {test,expect} from '@playwright/test';
import {readSaved} from './workspace-fixtures.mjs';
test('bank, TEI, A/B, vocabulary, DOCX and history',async({page})=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 await expect(page.getByText('43 de 43 pasajes',{exact:true})).toBeVisible();
 await page.locator('nav').getByRole('button',{name:'Biblioteca',exact:true}).click();
 await page.getByLabel('Edición').selectOption({label:'Lisias · Sobre el asesinato de Eratóstenes'});
 await page.getByRole('button',{name:'Abrir / descargar obra',exact:true}).click();
 await page.getByRole('button',{name:'Seleccionar 1',exact:true}).click();
 expect(await (await readSaved(page)).texts).toHaveLength(0);
 await page.getByRole('button',{name:'Guardar en el banco',exact:true}).click();
 await expect(page.getByText('1 de 1 fichas',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Usar como A',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Δοκιμαστής · Creador de exámenes'})).toBeVisible();
 await page.locator('.word').first().click();await expect(page.locator('.preview u')).toHaveCount(1);
 await page.getByPlaceholder('Enunciado',{exact:true}).fill('λόγος');
 await page.getByPlaceholder('Traducción',{exact:true}).fill('palabra');
 await page.getByRole('button',{name:'Añadir manual',exact:true}).click();
 await expect(page.locator('.preview .gloss').first()).toContainText(/λ[όό]γ/);
 await page.getByRole('button',{name:'Guardar versión',exact:true}).click();
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Registrar uso',exact:true}).click();
 const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Word',exact:true}).click();expect((await dl).suggestedFilename()).toMatch(/\.docx$/);
 await page.getByRole('button',{name:'Historial',exact:true}).click();await expect(page.getByRole('button',{name:'Ver texto exacto'})).toHaveCount(1);
 await page.getByRole('button',{name:'Biblioteca',exact:true}).click();await page.getByLabel('Edición').selectOption({label:'Platón · Critón'});await page.getByRole('button',{name:'Abrir / descargar obra'}).click();await expect(page.getByText('43a',{exact:true}).first()).toBeVisible();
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
  await page.getByRole('button',{name:'Léxico',exact:true}).click();await expect(page.getByRole('heading',{name:'Léxico de Griego II'})).toBeVisible();
  const fresh=await context.newPage();await fresh.goto('/');await expect(fresh.getByRole('heading',{name:'Banco de textos'})).toBeVisible();await fresh.close();
 }finally{await request.post(control,{data:'online'});}
});
test('48 references: exact scopes, second import and preservation of IDs',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const read=async()=>(await readSaved(page)).texts;
 // The PAU bulk importer remains tested as a documentary model, not an ordinary UI action.
 await page.evaluate(async()=>{const M=await import('/src/model.mjs'),s=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture());M.addText(s,M.makeText({title:'Ficha propia de prueba',text:'ἡ παιδεία ἀγαθή.'}));await (await import('/browser-tests/workspace-fixtures.mjs')).saveFixture(s);});
 const initial=await read();expect(initial).toHaveLength(1);
 const importReadings=async()=>page.evaluate(async()=>{const M=await import('/src/model.mjs'),{cvReferencePassages}=await import('/src/library.mjs'),s=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture()),catalog=await(await fetch('/data/catalog.json')).json();M.importLibraryReferences(s,await cvReferencePassages(catalog));await (await import('/browser-tests/workspace-fixtures.mjs')).saveFixture(s);});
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
 const upload=async(existing=false)=>{
  await page.getByText('Más opciones del banco',{exact:true}).click();
  const pending=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Importar lecturas docentes',exact:true}).click();
  await (await pending).setFiles({name:'fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bundle))});
  const d=page.getByRole('dialog');await expect(d.getByRole('heading',{name:'Revisar corpus docente'})).toBeVisible();
  await expect(d.getByText(existing?'0 nuevas · 2 existentes · 1 candidatas de traducción':'2 nuevas · 0 existentes · 1 candidatas de traducción',{exact:true})).toBeVisible();
  if(existing){await expect(d.getByRole('button',{name:'Incorporar lecturas'})).toBeDisabled();await d.getByRole('button',{name:'Cancelar',exact:true}).click();}
  else await d.getByRole('button',{name:'Incorporar lecturas',exact:true}).click();
  await expect(d).toHaveCount(0);await expect(page.getByText('2 de 2 fichas',{exact:true})).toBeVisible();
 };
 await upload();await page.getByRole('button',{name:'Lectura de prueba 1',exact:true}).click();await expect(page.getByRole('button',{name:'Usar como A',exact:true})).toHaveCount(0);
 await page.locator('.list').getByRole('button',{name:'Lectura de prueba 0',exact:true}).click();await expect(page.getByRole('button',{name:'Usar como A',exact:true})).toBeVisible();await upload(true);
 await page.reload();await expect(page.getByText('2 de 2 fichas',{exact:true})).toBeVisible();
});

test('complete priority corpus, canonical references and offline editorial layer',async({page,request})=>{
 await page.goto('/');await expect(page.getByText('43 de 43 pasajes',{exact:true})).toBeVisible();
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 await expect.poll(()=>page.evaluate(()=>Boolean(navigator.serviceWorker.controller))).toBe(true);
 // Download the priority editions explicitly while online; installation alone
 // must not fetch or populate them.
 const downloaded=await page.evaluate(async()=>{
  const shell=await caches.open((await caches.keys()).find(k=>k.startsWith('kibotos-shell-')));
  if((await shell.keys()).some(r=>new URL(r.url).pathname.includes('/library/')))throw Error('Library was precached automatically');
  const {loadWork}=await import('/src/library.mjs'),catalog=await(await fetch('/data/catalog.json')).json();
  const c=await caches.open('kibotos-library-v1');if((await c.keys()).length)throw Error('Library was downloaded automatically');
  for(const w of catalog.filter(w=>w.canonical))await loadWork(w);
  return (await c.keys()).length;
 });expect(downloaded).toBe(3);
 const control='/__kibotos_test_network__';
 try{
  expect(await (await request.post(control,{data:'offline'})).text()).toBe('offline');
  await expect.poll(()=>page.evaluate(async()=>{try{await fetch('uncached-network-probe?'+Date.now(),{cache:'no-store'});return false;}catch{return true;}})).toBe(true);
  await page.reload();await expect(page.getByText('43 de 43 pasajes',{exact:true})).toBeVisible();
  const actual=await page.evaluate(async()=>{
   const {loadWork,libraryPassage}=await import('/src/library.mjs');
   const catalog=await (await fetch('/data/catalog.json')).json();
   const rows=[];
   for(const w of catalog.filter(w=>w.canonical)){
    const x=await loadWork(w),excluded=x.canonical.units.filter(u=>u.status==='editorial-only');
    rows.push({work:w.work,main:x.parts.length,all:x.canonical.units.length,counts:x.canonical.counts,excluded:excluded.map(u=>u.ref),allEditorialHaveText:excluded.every(u=>u.editorial.every(e=>e.text.trim()))});
    if(excluded.length){const gap=x.parts.findIndex((p,i)=>i>0&&p.canonicalOrdinal!==x.parts[i-1].canonicalOrdinal+1);if(gap<=0)throw Error('Missing canonical gap');let blocked=false;try{libraryPassage(w,x.parts.slice(gap-1,gap+1),x.license);}catch{blocked=true;}if(!blocked)throw Error('Editorial gap admitted');}
   }
   return rows;
  });
  expect(actual.map(x=>[x.work,x.main,x.all])).toEqual([['Epítome',173,177],['Biblioteca',209,209],['Anábasis',1457,1469]]);
  expect(actual.every(x=>x.allEditorialHaveText)).toBe(true);
  expect(actual.find(x=>x.work==='Anábasis').counts).toEqual({book:7,chapter:51,section:1469});
  await page.getByRole('button',{name:'Biblioteca',exact:true}).first().click();
  await page.getByLabel('Edición').selectOption({label:'Jenofonte · Anábasis'});
  await page.getByRole('button',{name:'Abrir / descargar obra'}).click();
  await page.getByLabel('Sección de la obra').selectOption('7.8');
  await page.getByRole('button',{name:'Consultar 7.8.25',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Referencia 7.8.25',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Guardar en el banco',exact:true})).toHaveCount(0);
 }finally{await request.post(control,{data:'online'});}
});
