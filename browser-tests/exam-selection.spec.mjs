import {test,expect} from '@playwright/test';
import {readSaved} from './workspace-fixtures.mjs';
test('regenerate and lock one CV question; preview and replace only B from filtered bank',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const fixture=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),{makeCvProfile}=await import('/src/pau-cv.mjs'),s=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture());
  const text='ὁ λόγος ἐστὶ καλός. ὁ θεὸς λέγει.';
  const tags=[['Segunda declinación','λόγος'],['Presente','ἐστὶ'],['Adjetivo de tres terminaciones','καλός'],['Segunda declinación','θεὸς']].map(([concept,evidence])=>({concept,evidence,start:text.indexOf(evidence),end:text.indexOf(evidence)+evidence.length,reviewStatus:'teacher-ratified'}));
  const a=M.makeText({title:'Ficha A revisada',text,tags}),b=M.makeText({title:'Ficha B anterior',text:'ἡ γυνή.'}),c=M.makeText({title:'Ficha B nueva',text:'οἱ ἄνδρες φεύγουσι.',author:'Autor de prueba'});
  for(const t of [a,b,c])M.addText(s,t);
  s.exam.a=M.passage(a);s.exam.b=M.passage(b);s.exam.cvProfile=makeCvProfile();
  s.exam.cvProfile.a.decline='καλός';s.exam.cvProfile.b.analysis='γυνή';s.exam.cvProfile.common.topic='Tema conservado';
  s.exam.a.glossary=[{entry:'λόγος',meaning:'palabra'}];await (await import('/browser-tests/workspace-fixtures.mjs')).saveFixture(s);return {a:a.id,b:b.id,c:c.id};
 });
 const read=async()=>(await readSaved(page)).exam;
 await page.reload();await page.getByRole('button',{name:'Δοκιμαστής',exact:true}).click();
 await page.getByRole('button',{name:'Otra · Forma para análisis',exact:true}).click();await expect(page.getByLabel('Forma para análisis',{exact:true})).toHaveValue('λόγος');
 await page.getByRole('button',{name:'Otra · Forma para análisis',exact:true}).click();await expect(page.getByLabel('Forma para análisis',{exact:true})).toHaveValue('ἐστὶ');
 await page.getByRole('button',{name:'Elegir · Forma para análisis',exact:true}).click();
 const chooser=page.getByRole('dialog');
 await expect(chooser.locator('mark').filter({hasText:'θεὸς'})).toBeVisible();
 await chooser.getByRole('button',{name:'θεὸς',exact:true}).click();
 await expect(page.getByLabel('Forma para análisis',{exact:true})).toHaveValue('θεὸς');
 await page.getByRole('button',{name:'Elegir · Forma para análisis',exact:true}).click();
 await chooser.getByRole('button',{name:'ἐστὶ',exact:true}).click();
 await expect(page.getByLabel('Forma para análisis',{exact:true})).toHaveValue('ἐστὶ');
 await page.getByRole('button',{name:'Bloqueo · Forma para análisis',exact:true}).click();
 await expect(page.getByRole('button',{name:'Otra · Forma para análisis',exact:true})).toBeDisabled();
 await expect(page.getByRole('button',{name:'Bloqueo · Forma para análisis',exact:true})).toHaveAttribute('aria-pressed','true');
 const before=await read();expect(before.cvProfile.b.analysis).toBe('γυνή');
 await page.getByRole('button',{name:'B',exact:true}).click();
 await page.getByRole('button',{name:'Banco de textos…',exact:true}).click();
 const d=page.getByRole('dialog');
 await d.getByLabel('Ordenar por equilibrio',{exact:true}).check();
 await d.getByLabel('Excluir solapamientos',{exact:true}).check();
 await expect(d.getByRole('button',{name:'Ficha A revisada',exact:true})).toHaveCount(0);
 await d.getByLabel('Buscar',{exact:true}).fill('Ficha B nueva');
 await d.getByRole('button',{name:'Ficha B nueva',exact:true}).click();
 await expect(d.getByText('οἱ ἄνδρες φεύγουσι.',{exact:true})).toBeVisible();
 await expect(d.getByText('Diferencia: 4 palabras',{exact:true})).toBeVisible();
 expect(await read()).toEqual(before);
 page.once('dialog',x=>x.accept());await d.getByRole('button',{name:'Incorporar como B',exact:true}).click();
 await expect(d).toHaveCount(0);const after=await read();
 expect(after.a).toEqual(before.a);expect(after.b.source.id).toBe(fixture.c);
 expect(after.cvProfile.a).toEqual(before.cvProfile.a);expect(after.cvProfile.common).toEqual(before.cvProfile.common);expect(after.cvProfile.b.analysis).toBe('');
 expect(after.cvProfile.locks.a.analysis).toBe(true);
 await page.reload();await page.getByRole('button',{name:'Δοκιμαστής',exact:true}).click();
 await page.getByRole('button',{name:'A',exact:true}).click();await expect(page.getByRole('button',{name:'Otra · Forma para análisis',exact:true})).toBeDisabled();
});

test('K12 culture prompts follow document language, preserve custom edits and exclude duplicate choices',async({page})=>{
 await page.goto('/');await page.getByRole('button',{name:'Δοκιμαστής',exact:true}).click();
 page.once('dialog',d=>d.accept());
 await page.getByLabel('Modelo de examen',{exact:true}).selectOption('cv-2027');
 const menu=name=>page.getByLabel(name,{exact:true});
 await menu('Temario general').selectOption('La oratoria ática');
 await expect(menu('Subtema 1').locator('option')).toHaveCount(22);
 await menu('Subtema 1').selectOption({index:13});
 await expect(menu('Subtema 2').locator('option').nth(13)).toHaveJSProperty('disabled',true);
 await expect(menu('Subtema 2').locator('option').nth(14)).toHaveJSProperty('disabled',false);
 await menu('Cuestión breve 2').fill('Mi pregunta');await menu('Cuestión breve 2').blur();
 await menu('Lengua del documento').selectOption('va');
 await expect(menu('Tema de desarrollo (1,5 p.)')).toHaveValue('L’oratòria àtica');
 await expect(menu('Cuestión breve 1')).toHaveValue('El teatre: tragèdia i comèdia — Condicions de representació.');
 await expect(menu('Cuestión breve 2')).toHaveValue('Mi pregunta');
});

test('K12b stable lock layout, prompt height and private literary selection',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),F=await import('/browser-tests/workspace-fixtures.mjs'),s=await F.readFixture();
  s.exam=M.createExamForModel('cv-2027');s.exam.a=M.passage(M.makeText({title:'Ficha',text:'ἡ γυνή.'}));
  s.exam.cvProfile.a.analysis='γυνή';s.exam.cvProfile.common.short1='La prosa ática: la historiografía — Tucídides y Jenofonte: la guerra del Peloponeso y la Anábasis.';
  M.addText(s,M.makeText({title:'Canto IX',text:'ἄνδρα μοι ἔννεπε.\nμοῦσα.',genre:'poetry',author:'Autor privado',work:'Odisea',reference:'IX'}));
  await F.saveFixture(s);localStorage.setItem('kibotos:ui:zoom','1.2');
 });
 await page.reload();await page.getByRole('button',{name:'Δοκιμαστής',exact:true}).click();
 const lock=page.getByRole('button',{name:'Bloqueo · Forma para análisis',exact:true});
 const bounds=()=>lock.evaluate(n=>[...n.parentElement.children].map(c=>[c.offsetLeft,c.offsetTop,c.offsetWidth,c.offsetHeight]));
 for(const width of [360,390,834,1194,1440]){
  await page.setViewportSize({width,height:900});
  await page.waitForFunction(w=>window.innerWidth===w&&matchMedia('(width: '+w+'px)').matches,width);
  await expect(page.locator('#workspace-status')).toBeHidden();
  await page.reload();
  await page.getByRole('button',{name:'Δοκιμαστής',exact:true}).click();
  await lock.scrollIntoViewIfNeeded();
  await page.evaluate(async()=>{await document.fonts.ready;window.dispatchEvent(new Event('resize'));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));});
  // Wait for responsive media/container queries and the iPad viewport to settle.
  await page.waitForFunction(async()=>{
   const rect=()=>document.querySelector('.question-tools').getBoundingClientRect().toJSON();
   const a=JSON.stringify(rect());await new Promise(r=>setTimeout(r,350));
   return a===JSON.stringify(rect());
  });
  const old=await bounds();
  for(const pressed of ['true','false']){
  await lock.click();await expect(lock).toHaveAttribute('aria-pressed',pressed);expect(await bounds()).toEqual(old);
  await expect(page.locator('#workspace-status')).toBeHidden();expect(await bounds()).toEqual(old);
  }
  expect(await page.locator('.question-tools button').evaluateAll(ns=>ns.every(n=>n.scrollWidth<=n.clientWidth+2))).toBe(true);
  expect(await page.getByLabel('Cuestión breve 1',{exact:true}).evaluate(n=>n.scrollHeight<=n.clientHeight+2)).toBe(true);
 }
 await page.getByRole('button',{name:'Cobertura por curso'}).click();
 const d=page.getByRole('dialog');await expect(d.getByText('0/7 temas',{exact:true})).toBeVisible();
 await d.getByRole('button',{name:'Cerrar'}).click();await page.getByRole('button',{name:'Elegir fragmento griego'}).click();
 await d.locator('summary').filter({hasText:'Canto IX'}).click();await d.getByRole('button',{name:'Usar para el comentario'}).click();
 await expect(page.getByLabel('Fragmento literario',{exact:true})).toHaveValue('ἄνδρα μοι ἔννεπε.\nμοῦσα.');
 await expect(page.locator('main .preview').first()).not.toContainText('Autor privado');
});
