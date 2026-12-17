import {test,expect} from '@playwright/test';
import {readSaved} from './workspace-fixtures.mjs';
test('new installation has no seeded texts, no historical PAU entry points and actual installable icons',async({page})=>{
 await page.goto('/');await expect(page.getByText('Corpus griego · 43 pasajes',{exact:true})).toBeVisible();
 await expect(page.getByText('43 de 43 pasajes',{exact:true})).toBeVisible();
 await page.evaluate(async()=>{await navigator.serviceWorker.ready;});
 const result=await page.evaluate(async()=>{
  const keys=await caches.keys(),shell=await caches.open(keys.find(k=>k.startsWith('kibotos-shell-')));
  const library=await caches.open('kibotos-library-v1');
  const icons=await Promise.all(['icons/apple-touch-icon.png','icons/icon-192.png','icons/icon-512.png','icons/favicon-48.png'].map(async src=>{const img=new Image();img.src=src;await img.decode();return [img.naturalWidth,img.naturalHeight];}));
  return {legacy:localStorage.getItem('kibotos:v1:workspace'),authority:localStorage.getItem('kibotos:v2:workspace-authority'),texts:(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture()).texts.length,library:(await library.keys()).length,precache:(await shell.keys()).filter(r=>r.url.includes('/library/')).length,icons,apple:document.querySelector('link[rel=apple-touch-icon]').getAttribute('href')};
 });
 expect(result).toEqual({legacy:null,authority:'indexeddb:kibotos-workspace-v2:v1',texts:0,library:0,precache:0,icons:[[180,180],[192,192],[512,512],[48,48]],apple:'icons/apple-touch-icon.png'});
 await expect(page.getByRole('button',{name:/PAU/})).toHaveCount(0);
 await page.getByText('Más opciones del banco').click();
 await page.getByRole('button',{name:'Abrir Biblioteca',exact:true}).click();
 await expect(page.getByRole('button',{name:/PAU/})).toHaveCount(0);
 await page.locator('nav').getByRole('button',{name:'Δοκιμαστής',exact:true}).click();
 await expect(page.getByLabel('Modelo de examen',{exact:true})).toHaveValue('');
 await expect(page.getByLabel('Modelo de examen',{exact:true}).locator('option')).toHaveCount(3);
 await expect(page.getByRole('button',{name:/PAU/})).toHaveCount(0);
});
test('existing example removal is opt-in and protects actual teacher work',async({page})=>{
 await page.goto('/');await expect(page.getByText('43 de 43 pasajes',{exact:true})).toBeVisible();
 const fixture=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),{loadWork,libraryPassage}=await import('/src/library.mjs'),catalog=await(await fetch('/data/catalog.json')).json(),s=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture());
  const w=catalog.find(w=>w.local&&w.seed!==false),data=await loadWork(w,{remember:false}),[a,b]=data.parts.slice(0,2).map(p=>libraryPassage(w,[p],data.license));
  M.addText(s,a);M.addText(s,b);s.exam.a=M.passage(b);M.saveVersion(s);
  const own=M.makeText({title:'Texto propio conservado',text:'ὁ διδάσκαλος λέγει.'});M.addText(s,own);await (await import('/browser-tests/workspace-fixtures.mjs')).saveFixture(s);
  return {a:a.id,b:b.id,own:own.id,title:a.title,protectedTitle:b.title,exam:s.exam,versions:s.versions};
 });
 await page.reload();await expect(page.getByText('3 de 3 fichas',{exact:true})).toBeVisible();
 await page.getByText('Más opciones del banco',{exact:true}).click();
 await page.getByRole('button',{name:'Retirar fichas iniciales',exact:true}).click();
 const d=page.getByRole('dialog');await expect(d.getByRole('checkbox',{name:fixture.title,exact:true})).toBeVisible();
 await expect(d.getByRole('checkbox',{name:fixture.protectedTitle,exact:true})).toHaveCount(0);
 await d.getByRole('checkbox',{name:fixture.title,exact:true}).check();
 await expect(d.getByRole('button',{name:'Retirar seleccionadas',exact:true})).toBeDisabled();
 const dl=page.waitForEvent('download');await d.getByRole('button',{name:'Descargar copia académica previa',exact:true}).click();await dl;
 page.once('dialog',x=>x.accept());await d.getByRole('button',{name:'Retirar seleccionadas',exact:true}).click();await expect(d).toHaveCount(0);
 await expect(page.getByText('2 de 2 fichas',{exact:true})).toBeVisible();
 const after=await (await readSaved(page));
 expect(after.texts.map(t=>t.id)).toEqual([fixture.b,fixture.own]);expect(after.exam).toEqual(fixture.exam);expect(after.versions).toEqual(fixture.versions);
});

test('K05: sólo Griego II, sin listas heredadas; borrador histórico intacto',async({page})=>{
 await page.goto('/');await expect(page.getByText('43 de 43 pasajes',{exact:true})).toBeVisible();
 await page.locator('nav').getByRole('button',{name:'Léxico',exact:true}).click();
 await expect(page.getByRole('heading',{name:'Léxico de Griego II'})).toBeVisible();
 await expect(page.getByLabel('Repertorio',{exact:true})).toHaveCount(0);
 await page.locator('nav').getByRole('button',{name:'Δοκιμαστής',exact:true}).click();
 await expect(page.getByLabel('Asignatura',{exact:true})).toHaveCount(0);
 const historic=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),s=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture());
  s.exam={...s.exam,course:'greek1',title:'Documento histórico intacto',a:M.passage(M.makeText({title:'Ficha',text:'ὁ λόγος.'}))};
  await (await import('/browser-tests/workspace-fixtures.mjs')).saveFixture(s);return s.exam;
 });
 await page.reload();await expect(page.getByRole('heading',{name:'Borrador histórico de Griego I'})).toBeVisible();
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'Archivar y crear examen de Griego II'}).click();
 const saved=await (await readSaved(page));
 expect(saved.exam.course).toBe('greek2');expect(saved.versions[0].exam).toEqual(historic);
 await page.locator('nav').getByRole('button',{name:'Historial',exact:true}).click();
 await page.getByLabel('Consultar archivo histórico de Griego I').check();
 await expect(page.getByText('Documento histórico intacto',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Recuperar',exact:true})).toHaveCount(0);
});

test('K05: switching exam model archives original without mixing questions or options',async({page})=>{
 await page.goto('/#exam');await expect(page.getByLabel('Modelo de examen',{exact:true})).toBeVisible();
 const original=await (await readSaved(page)).exam;
 page.once('dialog',d=>d.dismiss());await page.getByLabel('Modelo de examen',{exact:true}).selectOption('cv-2027');
 await expect(page.getByLabel('Modelo de examen',{exact:true})).toHaveValue('');
 page.once('dialog',d=>d.accept());await page.getByLabel('Modelo de examen',{exact:true}).selectOption('cv-2027');
 await expect(page.getByText('Preguntas · PAU CV 2027',{exact:true})).toBeVisible();
 const s=await (await readSaved(page));
 expect(s.exam.cvProfile.mode).toBe('cv-2027');expect(s.exam.cvProfile.derivationFormat).toBe('two-roots');expect(s.versions[0].exam).toEqual(original);expect(s.exam.a).toBeNull();expect(s.exam.b).toBeNull();
 await expect(page.getByLabel('Modelo de examen').locator('option[value="cv-2028-proposed"]')).toHaveCount(0);
});
