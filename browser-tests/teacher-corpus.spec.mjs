import {test,expect} from '@playwright/test';
import {readSaved} from './workspace-fixtures.mjs';
test('K07 imports reviewed private corpus, filters scope, and resolves exact source parent',async({page})=>{
 await page.goto('/');await expect(page.getByText('43 de 43 pasajes',{exact:true})).toBeVisible();
 const b=await page.evaluate(async()=>{
  const {sha256Text}=await import('/src/corpus-units.mjs'),sha='a'.repeat(64),urn='urn:cts:greekLit:tlg0540.tlg001.perseus-grc2';
  const base={author:'Lisias',work:'Discurso',genre:'prose',canonicalUrn:urn,group:'Docente',heading:'Pasaje',literalMarkers:true};
  const original=async(key,ref,paragraphNumber,text,title,scope)=>{
   const hash=await sha256Text(text);return {...base,key,canonicalRef:ref,canonicalRefs:[ref],reference:ref,title,text,scope,paragraphIndex:paragraphNumber-1,sourceAnchor:{kind:'original',paragraphNumber,start:0,end:text.length,sourceLength:text.length,sourceSha256:hash,textSha256:hash}};
  };
  const mixed=await original('lysias:16','16',881,'[16] [ὁ λόγος.] ἡ γυνή.','Mixto','mixed-context-and-reading');
  const start=mixed.text.indexOf('ἡ γυνή.'),text=mixed.text.slice(start),extract={...mixed,key:'lysias:16:translation',title:'Extracto',text,scope:'translation-candidate',sourceAnchor:{...mixed.sourceAnchor,kind:'extract',start,parentKey:mixed.key,textSha256:await sha256Text(text)}};
  return {schema:'kibotos/teacher-readings/v1',document:{id:'sha256:'+sha,sha256:sha,filename:'fixture.docx',bytes:100,profile:'cv-2027',redistribution:'local-only'},readings:[await original('lysias:14','14',874,'[14] ὁ λόγος.','Contexto','context-with-translation'),mixed,extract,await original('lysias:18','18',893,'[18] ὁ θεός.','Candidato','translation-candidate')]};
 });
 const upload=async()=>{
  await page.getByText('Más opciones del banco',{exact:true}).click();
  const chooser=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Importar lecturas docentes',exact:true}).click();
  await (await chooser).setFiles({name:'corpus.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(b))});
  const d=page.getByRole('dialog');await expect(d.getByRole('heading',{name:'Revisar corpus docente'})).toBeVisible();return d;
 };
 let d=await upload();await expect(d.getByText('4 nuevas · 0 existentes · 2 candidatas de traducción',{exact:true})).toBeVisible();
 expect((await readSaved(page)).texts).toHaveLength(0);
 await d.getByRole('button',{name:'Incorporar lecturas',exact:true}).click();await expect(d).toHaveCount(0);await expect(page.getByText('4 de 4 fichas',{exact:true})).toBeVisible();
 await expect(page.getByText('3 originales',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Sólo traducción',exact:true}).click();await expect(page.getByText('2 de 4 fichas',{exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Extracto',exact:true}).click();await expect(page.getByRole('button',{name:'Usar como A',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Ver original',exact:true}).click();await expect(page.getByRole('heading',{name:'Mixto',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Usar como A',exact:true})).toHaveCount(0);
 await page.getByRole('button',{name:'Sólo traducción',exact:true}).click();await page.getByRole('button',{name:'Extracto',exact:true}).click();await page.getByRole('button',{name:'Usar como A',exact:true}).click();
 await expect(page.locator('nav button[data-page="exam"]')).toHaveAttribute('aria-current','page');
 const saved=await readSaved(page);expect(saved.exam.a.text).toBe(b.readings[2].text);expect(saved.exam.a.source.teacherReading.sourceAnchor).toEqual(b.readings[2].sourceAnchor);expect(saved.texts[1].text).toBe(b.readings[1].text);
 await page.locator('nav').getByRole('button',{name:'Banco',exact:true}).click();d=await upload();await expect(d.getByText('0 nuevas · 4 existentes · 2 candidatas de traducción',{exact:true})).toBeVisible();
 await expect(d.getByRole('button',{name:'Incorporar lecturas',exact:true})).toBeDisabled();await d.getByRole('button',{name:'Cancelar',exact:true}).click();expect(await readSaved(page)).toEqual(saved);
 // The actual lexical inventory uses original unit identities. The mixed
 // extract is counted once and its concordance highlights the original word.
 await page.locator('nav').getByRole('button',{name:'Léxico',exact:true}).click();
 await expect(page.getByText('8 ocurrencias',{exact:true})).toBeVisible();await expect(page.getByText('4 de traducción',{exact:true})).toBeVisible();
 await expect(page.getByText('4 formas de traducción',{exact:true})).toBeVisible();
 await expect(page.getByText('0 de 3 unidades registradas en el almacén de análisis.',{exact:true})).toBeVisible();
 await page.getByLabel('Buscar forma griega',{exact:true}).fill('ἡ');
 await page.getByRole('button',{name:'ἡ',exact:true}).click();await expect(page.getByText('1 ocurrencias · formas literales, no lemas',{exact:true})).toBeVisible();await expect(page.locator('mark')).toHaveText('ἡ');
 await page.getByRole('button',{name:'Ver original',exact:true}).click();await expect(page.getByRole('heading',{name:'Mixto',exact:true})).toBeVisible();
 await page.locator('nav').getByRole('button',{name:'Léxico',exact:true}).click();
 await page.getByLabel('Buscar forma griega',{exact:true}).fill('ὁ');
 await page.getByRole('button',{name:'ὁ',exact:true}).click();await expect(page.getByText('1 ocurrencias · formas literales, no lemas',{exact:true})).toBeVisible();
 await page.getByLabel('Sólo traducción',{exact:true}).uncheck();await page.getByRole('button',{name:'ὁ',exact:true}).click();
 await expect(page.getByText('3 ocurrencias · formas literales, no lemas',{exact:true})).toBeVisible();await expect(page.locator('mark')).toHaveCount(3);
 await page.getByRole('button',{name:'Preparar unidades de análisis',exact:true}).click();
 await expect(page.getByText('3 de 3 unidades registradas en el almacén de análisis.',{exact:true})).toBeVisible();
 await expect(page.locator('#status')).toContainText('3 unidades nuevas');
 await page.getByRole('button',{name:'Preparar unidades de análisis',exact:true}).click();await expect(page.locator('#status')).toContainText('0 unidades nuevas · 3 ya registradas');
 const report=await page.evaluate(async()=>{
  const {openAnalysisStore}=await import('/src/analysis-store.mjs');const db=await openAnalysisStore();
  try{const b=await db.exportBackup();return {units:b.units.map(u=>({ref:u.ref,layer:u.layer,text:u.text})),jobs:b.jobs.length,runs:b.runs.length,reviews:b.reviews.length};}finally{db.close();}
 });
 expect(report.units).toHaveLength(3);expect(report.units.every(u=>u.layer==='teacher:original')).toBe(true);
 expect(report.units.some(u=>u.ref==='lysias:16:translation')).toBe(false);expect(report.units.find(u=>u.ref==='lysias:16').text).toBe(b.readings[1].text);
 expect([report.jobs,report.runs,report.reviews]).toEqual([0,0,0]);expect(await readSaved(page)).toEqual(saved);
 await page.reload();await expect(page.getByText('3 de 3 unidades registradas en el almacén de análisis.',{exact:true})).toBeVisible();
});

test('collation uses the three verified local TEI editions without importing or modifying the academic bank',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');await expect(page.getByText('43 de 43 pasajes',{exact:true})).toBeVisible();
 const fixture=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),{loadWork}=await import('/src/library.mjs'),{sha256Text,corpusTokens}=await import('/src/corpus-units.mjs'),{readFixture,saveFixture}=await import('/browser-tests/workspace-fixtures.mjs');
  const catalog=await (await fetch('/data/catalog.json')).json(),works=Array.isArray(catalog)?catalog:catalog.works;
  const urns=['urn:cts:greekLit:tlg0548.tlg002.perseus-grc2','urn:cts:greekLit:tlg0540.tlg001.perseus-grc2','urn:cts:greekLit:tlg0059.tlg022.perseus-grc2'];
  const editions=await Promise.all(urns.map(urn=>loadWork(works.find(w=>w.urn===urn),{remember:false})));
  const [a,l,p]=editions,byRef=(edition,ref)=>edition.parts.find(x=>x.ref===ref).text;
  const at=byRef(a,'7.3'),lt=byRef(l,'17'),pt1=byRef(p,'320c'),pt2=byRef(p,'320d'),ltokens=corpusTokens(lt),split=ltokens[Math.floor(ltokens.length/2)].start,sha='c'.repeat(64),variant='ψευδόλεξις';
  let paragraph=1;
  async function original(edition,key,refs,text,scope='translation-candidate'){
   const hash=await sha256Text(text),n=paragraph++;
   return {key,title:key,author:edition.source.author,work:edition.source.work,genre:'prose',canonicalUrn:edition.source.urn,canonicalRef:refs[0],canonicalRefs:refs,reference:refs.join('–'),scope,paragraphIndex:n-1,group:'Fixture',heading:'',literalMarkers:true,text,sourceAnchor:{kind:'original',paragraphNumber:n,start:0,end:text.length,sourceLength:text.length,sourceSha256:hash,textSha256:hash}};
  }
  const b={schema:'kibotos/teacher-readings/v1',document:{id:'sha256:'+sha,sha256:sha,filename:'fixture.docx',bytes:100,profile:'cv-2027',redistribution:'local-only'},readings:[
   await original(a,'epitome:7.3',['7.3'],'[3] '+at),
   await original(l,'lysias:17',['17'],'[17] '+lt.slice(0,split)),
   await original(l,'lysias:17-bis',['17'],'[17 bis] '+lt.slice(split),'context-with-translation'),
   await original(p,'protagoras:320c',['320c','320d'],'[320c] '+pt1+' [320d] '+pt2+' '+variant+'.')
  ]};
  const s=await readFixture();M.importTeacherReadings(s,b);await saveFixture(s);
  const remote=[at,lt,pt1,pt2].reduce((n,t)=>n+corpusTokens(t).length,0),translation=corpusTokens(at).length+corpusTokens(lt.slice(0,split)).length+corpusTokens(pt1).length+corpusTokens(pt2).length+1;
  return {state:s,remote,translation,variant};
 });
 await page.reload();await expect(page.getByText('4 de 4 fichas',{exact:true})).toBeVisible();
 await page.locator('nav').getByRole('button',{name:'Léxico',exact:true}).click();await page.getByRole('button',{name:'Cotejar ediciones',exact:true}).click();
 const d=page.getByRole('dialog');await expect(d.getByRole('heading',{name:'Cotejo con las ediciones de Biblioteca'})).toBeVisible();
 await expect(d.getByText(fixture.remote+' ancladas',{exact:true})).toBeVisible();await expect(d.getByText('1 sin ancla docente',{exact:true})).toBeVisible();
 await expect(d.getByText((fixture.translation-1)+'/'+fixture.translation+' de traducción',{exact:true})).toBeVisible();
 await d.getByRole('button',{name:'Platón · 320c–320d',exact:true}).click();await expect(d.locator('mark')).toHaveText(fixture.variant);
 const reportDownload=page.waitForEvent('download');await d.getByRole('button',{name:'Exportar cotejo privado',exact:true}).click();const dl=await reportDownload;
 const {readFile}=await import('node:fs/promises');const report=JSON.parse(await readFile(await dl.path(),'utf8'));
 expect(report.summary).toMatchObject({originals:4,local:fixture.remote+1,remote:fixture.remote,matched:fixture.remote,unmatchedLocal:1,unmatchedRemote:0,translation:fixture.translation,matchedTranslation:fixture.translation-1});
 expect(report.issues).toEqual([]);expect(report.rows).toHaveLength(3);expect(report.rows.find(r=>r.author==='Lisias').records).toHaveLength(2);expect(await readSaved(page)).toEqual(fixture.state);
 await d.getByLabel('Sólo diferencias',{exact:true}).uncheck();await expect(d.getByRole('button',{name:'Lisias · 17',exact:true})).toBeVisible();
 await d.getByRole('button',{name:'Cerrar',exact:true}).click();expect(await readSaved(page)).toEqual(fixture.state);
});
