import {test,expect} from '@playwright/test';
import {readSaved} from './workspace-fixtures.mjs';
test('K07 imports reviewed private corpus, filters scope, and resolves exact source parent',async({page})=>{
 await page.goto('/');await expect(page.getByText('0 de 0 fichas',{exact:true})).toBeVisible();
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
 const saved=await readSaved(page);expect(saved.exam.a.text).toBe(b.readings[2].text);expect(saved.exam.a.source.teacherReading.sourceAnchor).toEqual(b.readings[2].sourceAnchor);expect(saved.texts[1].text).toBe(b.readings[1].text);
 await page.locator('nav').getByRole('button',{name:'Banco',exact:true}).click();d=await upload();await expect(d.getByText('0 nuevas · 4 existentes · 2 candidatas de traducción',{exact:true})).toBeVisible();
 await expect(d.getByRole('button',{name:'Incorporar lecturas',exact:true})).toBeDisabled();await d.getByRole('button',{name:'Cancelar',exact:true}).click();expect(await readSaved(page)).toEqual(saved);
});
