import {test,expect} from '@playwright/test';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
const normalize=s=>s.split('\n').map(x=>x.replace(/\s+/gu,' ').trim()).filter(Boolean);
test('Word and print use identical visible content and preserve Greek marks; long notebook produces PDF pages in Chromium',async({page,browserName},info)=>{
 test.setTimeout(90000);
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const fixture=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),N=await import('/src/notebooks-model.mjs'),{makeCvProfile}=await import('/src/pau-cv.mjs'),{openNotebooks}=await import('/src/notebooks-store.mjs');
  const s=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture());
  const a=M.makeText({title:'Ficha A · Ἀθήνη',text:'ὁ λόγος ἐστὶ καλός.\nὁ θεὸς λέγει.',author:'Autor de prueba',reference:'1.2.3'});
  M.addText(s,a);const {loadWork,libraryPassage}=await import('/src/library.mjs'),catalog=await(await fetch('/data/catalog.json')).json(),work=catalog.find(w=>w.local&&w.author==='Lisias'),data=await loadWork(work),b=libraryPassage(work,[data.parts[0]],data.license);M.addText(s,b);
  if(!b)throw Error('Missing local source');
  const e=M.blankExam('greek2','va');e.title='Examen de prova · Grec II';e.a=M.passage(a);e.b=M.passage(b);e.a.marks=[1,3];e.a.syntax='ὁ λόγος ἐστὶ καλός';e.a.glossary=[{entry:'λόγος',meaning:'paraula & discurs'}];e.common='Instruccions de prova.';
  e.cvProfile=makeCvProfile('cv-2027');
  Object.assign(e.cvProfile.a,{analysis:'λόγος',decline:'καλός',syntax1:'Analisa «ὁ λόγος».',syntax2:'Analisa «ὁ θεὸς».',etym1:'λόγος',etym2:'θεὸς'});
  const forms=M.words(b.text).map(x=>x.word);Object.assign(e.cvProfile.b,{analysis:forms[0],decline:forms[1],syntax1:'Analisa «'+forms[0]+'».',syntax2:'Analisa «'+forms[1]+'».'});
  Object.assign(e.cvProfile.common,{reverse:'La [[fotografia]] i la [[biologia]].',topic:'Tema de prova.',short1:'Qüestió primera.',short2:'Qüestió segona.',commentary:'Fragment de prova.',commentaryRef:'REFERENCIA_PRIVADA_COMENTARIO'});
  M.assertExportReady(e);s.exam=e;await (await import('/browser-tests/workspace-fixtures.mjs')).saveFixture(s);
  const n=N.newNotebook('Quadern llarg de prova','greek2','va');n.subtitle='2026-2027';n.introduction='Introducció del quadern.';
  for(let i=0;i<12;i++){
   const card=N.addNotebookEntry(n,i===0?b:a);card.title='Targeta de prova '+(i+1);card.notes='NOTA_DOCENT_PRIVADA_'+i;
   card.passage.text=(card.passage.text+'\n').repeat(4).trimEnd();card.passage.marks=[1];card.passage.glossary=[{entry:'λόγος',meaning:'paraula & discurs'}];card.questions=[{id:'p'+i,prompt:'Analisa morfològicament el fragment de prova.\nTraduïx el text.'}];
  }
  const db=await openNotebooks();try{await db.save(n);return {id:n.id};}finally{db.close();}
 });
 await page.reload();await page.getByRole('button',{name:'Δοκιμαστής',exact:true}).click();
 await page.evaluate(()=>{window.__testPrintCalls=0;window.print=()=>{window.__testPrintCalls=(window.__testPrintCalls||0)+1;};});
 const dir=info.outputPath('document-audit');await mkdir(dir,{recursive:true});
 async function compare(name,selector){
  const download=page.waitForEvent('download');await page.getByRole('button',{name:'Word',exact:true}).click();
  const file=await download;await file.saveAs(dir+'/'+name+'.docx');const bytes=await readFile(await file.path());
  const word=await page.evaluate(async bytes=>{
   const {getZip}=await import('/src/export-docx.mjs'),Zip=await getZip(),z=await Zip.loadAsync(new Uint8Array(bytes));
   const raw=await z.file('word/document.xml').async('string'),doc=new DOMParser().parseFromString(raw,'application/xml'),ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
   if(doc.getElementsByTagName('parsererror').length)throw Error('Invalid OOXML');
   const paragraphs=[...doc.getElementsByTagNameNS(ns,'p')].map(p=>[...p.getElementsByTagName('*')].filter(n=>n.localName==='t'||n.localName==='br').map(n=>n.localName==='br'?'\n':n.textContent).join(''));
   const marks=[...doc.getElementsByTagNameNS(ns,'r')].filter(r=>r.getElementsByTagNameNS(ns,'u').length).map(r=>[...r.getElementsByTagNameNS(ns,'t')].map(n=>n.textContent).join(''));
   const margins=doc.getElementsByTagNameNS(ns,'pgMar')[0];
   return {paragraphs,marks,margins:['left','right','top','bottom'].map(x=>margins.getAttributeNS(ns,x)),raw};
  },Array.from(bytes));
  if(name==='exam')await page.evaluate(()=>{
   Object.defineProperty(navigator,'canShare',{value:()=>true});
   Object.defineProperty(navigator,'share',{value:async({files})=>{window.sharedType=files[0].type;}});
  });
  await page.getByRole('button',{name:'Imprimir / PDF',exact:true}).click();
  if(name==='exam'){
   for(const tag of ['strong','p']){
    const positions=await page.locator(selector+' .question>'+tag+'.numbered>span:last-child').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().left));
    expect(positions.length).toBeGreaterThan(1);
    expect(Math.max(...positions)-Math.min(...positions)).toBeLessThan(1);
   }
   const starts=await page.locator(selector+' .exam-header span:last-child').evaluateAll(nodes=>nodes.map(n=>n.getBoundingClientRect().left));
   expect(starts).toHaveLength(2);expect(starts[0]).toBe(starts[1]);
  }
  const visible=await page.locator(selector).evaluate(node=>({paragraphs:[...node.querySelectorAll('h2,h3,p,.question>strong')].map(n=>n.textContent),marks:[...node.querySelectorAll('u')].map(n=>n.textContent)}));
  const printed=await page.locator('#print .preview').evaluate(node=>({paragraphs:[...node.querySelectorAll('h2,h3,p,.question>strong')].map(n=>n.textContent),marks:[...node.querySelectorAll('u')].map(n=>n.textContent)}));
  expect(visible.paragraphs).toEqual(printed.paragraphs);expect(visible.marks).toEqual(printed.marks);
  expect(word.paragraphs.flatMap(normalize)).toEqual(printed.paragraphs.flatMap(normalize));expect(word.marks).toEqual(printed.marks);if(name==='exam')expect(word.marks).toEqual(expect.arrayContaining(['fotografia','biologia','λόγος']));
  expect(word.margins).toEqual(['1701',name==='exam'?'1701':'1417','1417','1417']);expect(word.raw).not.toContain('NOTA_DOCENT_PRIVADA_');expect(word.raw).not.toContain('REFERENCIA_PRIVADA_COMENTARIO');expect(word.raw).not.toContain('Fragment de prova.');
  if(name==='exam'&&await page.evaluate(async()=> (await import('/src/exam-pdf.mjs')).isIOS())){
   expect(await page.evaluate(()=>window.__testPrintCalls)).toBe(0);
   const link=page.getByRole('link',{name:'Descargar PDF'});
   await expect(link).toBeVisible({timeout:30000});
   const bytes=await link.evaluate(async a=>Array.from(new Uint8Array(await (await fetch(a.href)).arrayBuffer())));
   await writeFile(dir+'/ipad.pdf',Buffer.from(bytes));
   await page.getByRole('button',{name:'Compartir PDF'}).click();
   expect(await page.evaluate(()=>window.sharedType)).toBe('application/pdf');
   expect(Buffer.from(bytes.slice(0,5)).toString()).toBe('%PDF-');
   await page.getByRole('dialog').getByRole('button',{name:'Cerrar'}).click();
  }else expect(await page.evaluate(()=>window.__testPrintCalls)).toBeGreaterThan(0);
  if(browserName==='chromium'){
   const pdf=await page.pdf({path:dir+'/'+name+'.pdf',preferCSSPageSize:true,printBackground:false});
   expect(pdf.subarray(0,5).toString()).toBe('%PDF-');expect(pdf.length).toBeGreaterThan(1000);
   if(name==='notebook')expect((pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length).toBeGreaterThan(1);
  }
 }
 await compare('exam','main .preview');
 await page.getByRole('button',{name:'Cuadernos',exact:true}).click();await page.getByLabel('Mis cuadernos').selectOption(fixture.id);await expect(page.getByRole('heading',{name:'Editar tarjeta'})).toBeVisible();
 await compare('notebook','main .notebook-sheet');
});
