import {test,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
const cases=[['desktop',1440,900],['ipad-portrait',834,1194],['ipad-landscape',1194,834],['mobile',390,844]];
for(const [size,width,height] of cases){
 test('release layout · '+size,async({page},info)=>{
  test.setTimeout(100000);await page.setViewportSize({width,height});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
  const fixture=await page.evaluate(async()=>{
   const M=await import('/src/model.mjs'),N=await import('/src/notebooks-model.mjs'),{makeCvProfile}=await import('/src/pau-cv.mjs'),{openNotebooks}=await import('/src/notebooks-store.mjs');
   const s=JSON.parse(localStorage.getItem(M.KEY)),a=M.makeText({title:'Pasaje de prueba con un título docente considerablemente largo y referencias completas',text:'ὁ λόγος ἐστὶ καλός. ὁ θεὸς λέγει.',author:'Autor de prueba',reference:'Referencia canónica 7.8.25'}),b=M.makeText({title:'Opción B',text:'ἡ γυνὴ λέγει.'});
   M.addText(s,a);M.addText(s,b);s.exam=M.blankExam();s.exam.a=M.passage(a);s.exam.b=M.passage(b);s.exam.a.marks=[1];s.exam.a.glossary=[{entry:'λόγος',meaning:'Discurso, palabra, razonamiento: glosa extensa para verificar el ajuste de los controles y de la vista previa.'}];M.saveVersion(s);M.markUsed(s);s.exam.cvProfile=makeCvProfile();
   localStorage.setItem(M.KEY,JSON.stringify(s));localStorage.setItem('kibotos:ui:zoom','1.2');
   const n=N.newNotebook('Cuaderno de auditoría'),e=N.addNotebookEntry(n,a);e.questions=[{id:'q',prompt:'Analiza el fragmento y traduce las oraciones.'}];e.notes='Nota de prueba';N.setNotebookPlanningYear(n,'2026-2027');n.program=[{concept:'Subordinada de relativo',role:'progressive',target:2}];
   const db=await openNotebooks();try{await db.save(n);return {id:n.id,title:a.title};}finally{db.close();}
  });
  await page.reload();await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
  const directory=info.outputPath('visual-audit');await mkdir(directory,{recursive:true});
  const audit=async(name,theme,{capture=false,dialog=false}={})=>{
   await page.evaluate(()=>document.fonts.ready);
   const layout=await page.evaluate(dialog=>{
    const root=document.documentElement,visible=n=>n.getClientRects().length&&getComputedStyle(n).visibility!=='hidden';
    const target=dialog?document.querySelector('dialog[open]'):document.querySelector('main');
    const over=target?[...target.querySelectorAll('button:not(.word),.button,.field,.gloss-row,.panel,.panel p,.panel h1,.panel h2,.panel h3,.panel summary'),...(!dialog?document.querySelectorAll('.topbar button,.topbar .button,.topbar .brand'):[])].filter(n=>visible(n)&&n.clientWidth>0&&n.scrollWidth>n.clientWidth+3).slice(0,12).map(n=>({class:n.className||n.tagName,text:n.textContent.slice(0,100),extra:n.scrollWidth-n.clientWidth,children:[...n.children].map(c=>({tag:c.tagName,width:Math.round(c.getBoundingClientRect().width),scroll:c.scrollWidth,client:c.clientWidth,appearance:getComputedStyle(c).appearance}))})):[];
    const d=dialog?target?.getBoundingClientRect():null;
    return {width:root.clientWidth,scroll:root.scrollWidth,over,dialog:d?{left:d.left,right:d.right,top:d.top,bottom:d.bottom,height:innerHeight}:null};
   },dialog);
   expect(layout.scroll,JSON.stringify({name,theme,layout})).toBeLessThanOrEqual(layout.width+3);
   expect(layout.over,JSON.stringify({name,theme,layout})).toEqual([]);
   if(layout.dialog){expect(layout.dialog.left).toBeGreaterThanOrEqual(-2);expect(layout.dialog.right).toBeLessThanOrEqual(layout.width+2);expect(layout.dialog.top).toBeGreaterThanOrEqual(-2);expect(layout.dialog.bottom).toBeLessThanOrEqual(layout.dialog.height+2);}
   if(capture)await page.screenshot({path:directory+'/'+theme+'-'+name+'.png',animations:'disabled'});
  };
  const nav=async(name,heading)=>{await page.locator('nav').getByRole('button',{name,exact:true}).click();await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();};
  for(const theme of ['light','dark','oled']){
   await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
   await nav('Banco','Banco de textos');await page.locator('.list').getByRole('button',{name:fixture.title,exact:true}).click();await audit('bank',theme,{capture:theme!=='oled'});
   await page.getByRole('button',{name:'Buscador gramatical',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();await audit('grammar',theme,{dialog:true,capture:theme==='dark'});await page.getByRole('dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
   await nav('Biblioteca','Biblioteca griega');await page.getByLabel('Edición',{exact:true}).selectOption({label:'Platón · Critón'});await page.getByRole('button',{name:'Abrir / descargar obra',exact:true}).click();await expect(page.getByRole('button',{name:'Guardar en el banco',exact:true})).toBeVisible();await audit('library',theme,{capture:theme!=='oled'});
   await nav('Δοκιμαστής','Δοκιμαστής · Creador de exámenes');await audit('exam',theme,{capture:true});
   await page.getByRole('button',{name:'Banco de textos…',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();await audit('picker',theme,{dialog:true,capture:theme==='dark'});await page.getByRole('dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
   await nav('Cuadernos','Cuadernos');await page.getByLabel('Mis cuadernos').selectOption(fixture.id);await expect(page.getByRole('heading',{name:'Editar tarjeta',exact:true})).toBeVisible();await audit('notebooks',theme,{capture:theme!=='oled'});const advanced=page.locator('details.disclosure').filter({has:page.locator('summary').filter({hasText:/^Programación gramatical$/})});if(!await advanced.evaluate(n=>n.open))await advanced.locator('summary').click();await audit('notebook-program',theme,{capture:theme==='light'});await advanced.locator('summary').click();
   await nav('Léxico','Léxico de GeneradorExamenes');await audit('lexicon',theme,{capture:theme==='oled'});
   await nav('Historial','Historial académico');await audit('history',theme,{capture:theme==='light'});
   if(theme!=='oled')await page.getByRole('button',{name:'Tema',exact:true}).click();
  }
  expect(errors).toEqual([]);
 });
}
