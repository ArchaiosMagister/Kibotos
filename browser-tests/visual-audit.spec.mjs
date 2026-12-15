import {test,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
const cases=[['desktop',1440,900],['ipad-portrait',834,1194],['ipad-landscape',1194,834],['mobile',390,844],['narrow-mobile',360,800]];
for(const [size,width,height] of cases){
 test('release layout · '+size,async({page},info)=>{
  test.setTimeout(120000);await page.setViewportSize({width,height});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
  const fixture=await page.evaluate(async()=>{
   const M=await import('/src/model.mjs'),N=await import('/src/notebooks-model.mjs'),{makeCvProfile}=await import('/src/pau-cv.mjs'),{openNotebooks}=await import('/src/notebooks-store.mjs');
   const s=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture()),a=M.makeText({title:'Pasaje de prueba con un título docente considerablemente largo y referencias completas',text:'ὁ λόγος ἐστὶ καλός. ὁ θεὸς λέγει.',author:'Autor de prueba',reference:'Referencia canónica 7.8.25'}),b=M.makeText({title:'Opción B',text:'ἡ γυνὴ λέγει.'});
   M.addText(s,a);M.addText(s,b);s.exam=M.blankExam();s.exam.a=M.passage(a);s.exam.b=M.passage(b);s.exam.a.marks=[1];s.exam.a.glossary=[{entry:'λόγος',meaning:'Discurso, palabra, razonamiento: glosa extensa para verificar el ajuste de los controles y de la vista previa.'}];M.saveVersion(s);M.markUsed(s);s.exam.cvProfile=makeCvProfile();
   await (await import('/browser-tests/workspace-fixtures.mjs')).saveFixture(s);localStorage.setItem('kibotos:ui:zoom','1.2');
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
    const over=target?[...target.querySelectorAll('button:not(.word),.button,.field,.gloss-row,.panel,.panel p,.panel h1,.panel h2,.panel h3,.panel summary,.row,.section-heading,.disclosure,.item'),...(!dialog?document.querySelectorAll('.topbar button,.topbar .button,.topbar .brand,.topbar,.topbar nav,.topbar .tools'):[])].filter(n=>visible(n)&&n.clientWidth>0&&n.scrollWidth>n.clientWidth+3).slice(0,12).map(n=>({class:n.className||n.tagName,text:n.textContent.slice(0,100),extra:n.scrollWidth-n.clientWidth,children:[...n.children].map(c=>({tag:c.tagName,width:Math.round(c.getBoundingClientRect().width),scroll:c.scrollWidth,client:c.clientWidth,appearance:getComputedStyle(c).appearance}))})):[];
    const d=dialog?target?.getBoundingClientRect():null;
    const rect=n=>n.getBoundingClientRect();
    const label=n=>(n.getAttribute('aria-label')||n.textContent||n.tagName).trim().slice(0,60);
    const peers=target?[...target.querySelectorAll('.row,.section-heading'),...(!dialog?document.querySelectorAll('.topbar,.topbar nav,.topbar .tools'):[])]:[];
    const overlap=[],alignment=[];
    for(const group of peers){
     const children=[...group.children].filter(n=>visible(n)&&rect(n).width>0&&rect(n).height>0);
     for(let i=0;i<children.length;i++)for(let j=i+1;j<children.length;j++){
      const a=rect(children[i]),b=rect(children[j]);
      if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)overlap.push([label(children[i]),label(children[j])]);
     }
     if(group.matches('.row')&&children.some(n=>n.matches('.field'))){
      const controls=children.map(n=>n.matches('.field')?n.querySelector('input,select,textarea'):n.matches('button:not(.word),.button,select')?n:null).filter(n=>n&&visible(n));
      for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++){
       const a=rect(controls[i]),b=rect(controls[j]);
       if(Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>4&&Math.abs(a.bottom-b.bottom)>3)alignment.push({a:label(controls[i]),b:label(controls[j]),delta:Math.round(a.bottom-b.bottom)});
      }
     }
    }
    const blocks=!dialog&&target?[...target.children].filter(n=>visible(n)&&rect(n).height>0):[];
    const gaps=blocks.slice(1).map((b,i)=>Math.round((rect(b).top-rect(blocks[i]).bottom)*10)/10);
    return {width:root.clientWidth,scroll:root.scrollWidth,over,overlap:overlap.slice(0,12),alignment:alignment.slice(0,12),gaps,dialog:d?{left:d.left,right:d.right,top:d.top,bottom:d.bottom,height:innerHeight}:null};
   },dialog);
   expect(layout.scroll,JSON.stringify({name,theme,layout})).toBeLessThanOrEqual(layout.width+3);
   expect(layout.over,JSON.stringify({name,theme,layout})).toEqual([]);
   expect(layout.overlap,JSON.stringify({name,theme,layout})).toEqual([]);
   expect(layout.alignment,JSON.stringify({name,theme,layout})).toEqual([]);
   for(const gap of layout.gaps)expect(gap,JSON.stringify({name,theme,layout})).toBeGreaterThanOrEqual(8);
   if(layout.dialog){expect(layout.dialog.left).toBeGreaterThanOrEqual(-2);expect(layout.dialog.right).toBeLessThanOrEqual(layout.width+2);expect(layout.dialog.top).toBeGreaterThanOrEqual(-2);expect(layout.dialog.bottom).toBeLessThanOrEqual(layout.dialog.height+2);}
   if(capture)await page.screenshot({path:directory+'/'+theme+'-'+name+'.png',animations:'disabled'});
  };
  const nav=async(name,heading)=>{await page.locator('nav').getByRole('button',{name,exact:true}).click();await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible();};
  for(const theme of ['light','dark','oled']){
   await expect(page.locator('html')).toHaveAttribute('data-theme',theme);
   await nav('Banco','Banco de textos');await page.locator('.list').getByRole('button',{name:fixture.title,exact:true}).click();await audit('bank',theme,{capture:theme!=='oled'});
   const bankFilters=page.locator('summary').filter({hasText:/^Filtros$/});
   await bankFilters.click();await audit('bank-filters',theme,{capture:theme==='light'});await bankFilters.click();
   const bankEdit=page.locator('summary').filter({hasText:/^Editar ficha y etiquetas$/});
   await bankEdit.click();await page.locator('summary').filter({hasText:/^Autor, referencia y dificultad$/}).click();
   await page.locator('summary').filter({hasText:/^Etiquetas gramaticales \(0\)$/}).click();
   await audit('bank-edit',theme,{capture:theme==='light'});await bankEdit.click();
   await page.getByRole('button',{name:'Buscador gramatical',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();await audit('grammar',theme,{dialog:true,capture:theme==='dark'});await page.getByRole('dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
   await nav('Biblioteca','Biblioteca griega');await page.getByLabel('Edición',{exact:true}).selectOption({label:'Platón · Critón'});await page.getByRole('button',{name:'Abrir / descargar obra',exact:true}).click();await expect(page.getByRole('button',{name:'Guardar en el banco',exact:true})).toBeVisible();await audit('library',theme,{capture:theme!=='oled'});const libraryTools=page.locator('summary').filter({hasText:/^Herramientas de consulta$/});await libraryTools.click();await audit('library-tools',theme);await libraryTools.click();
   await nav('Δοκιμαστής','Δοκιμαστής · Creador de exámenes');await audit('exam',theme,{capture:true});const examFiles=page.locator('summary').filter({hasText:/^Archivos de examen$/});await examFiles.click();await audit('exam-files',theme,{capture:theme==='light'});await examFiles.click();
   await page.getByRole('button',{name:'Banco de textos…',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();await audit('picker',theme,{dialog:true,capture:theme==='dark'});await page.getByRole('dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
   await nav('Cuadernos','Cuadernos');await page.getByLabel('Mis cuadernos').selectOption(fixture.id);await expect(page.getByRole('heading',{name:'Editar tarjeta',exact:true})).toBeVisible();await audit('notebooks',theme,{capture:theme!=='oled'});const advanced=page.locator('details.disclosure').filter({has:page.locator('summary').filter({hasText:/^Programación gramatical$/})});if(!await advanced.evaluate(n=>n.open))await advanced.locator('summary').click();await audit('notebook-program',theme,{capture:theme==='light'});await advanced.locator('summary').click();
   await page.getByRole('button',{name:'Diario',exact:true}).click();await expect(page.getByRole('dialog')).toBeVisible();await audit('notebook-diary',theme,{dialog:true,capture:theme==='dark'});await page.getByRole('dialog').getByRole('button',{name:'Cerrar',exact:true}).click();
   await nav('Léxico','Léxico de Griego II');await audit('lexicon',theme,{capture:theme==='oled'});
   await nav('Historial','Historial académico');await audit('history',theme,{capture:theme==='light'});const historyAdvanced=page.locator('summary').filter({hasText:/^Copias avanzadas$/});await historyAdvanced.click();await audit('history-advanced',theme,{capture:theme==='light'});await historyAdvanced.click();
   if(theme!=='oled')await page.getByRole('button',{name:'Tema',exact:true}).click();
  }
  expect(errors).toEqual([]);
 });
}
