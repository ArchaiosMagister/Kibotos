import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {readSaved} from './workspace-fixtures.mjs';
test('Word import reads real OOXML styles and direct marks, stages separate Greek passages and preserves them in exams',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');await expect(page.getByText('43 de 43 pasajes',{exact:true})).toBeVisible();
 const fixture=await page.evaluate(async()=>{
  const {getZip}=await import('/src/export-docx.mjs'),{readTeacherDocx}=await import('/src/teacher-docx.mjs');
  const W='http://schemas.openxmlformats.org/wordprocessingml/2006/main',C='http://schemas.openxmlformats.org/package/2006/content-types';
  const p=s=>'<w:p>'+s+'</w:p>',r=(text,props='')=>'<w:r>'+(props?'<w:rPr>'+props+'</w:rPr>':'')+'<w:t xml:space="preserve">'+text+'</w:t></w:r>';
  const styles='<w:styles xmlns:w="'+W+'"><w:style w:type="character" w:styleId="BaseUnderline"><w:rPr><w:u w:val="single"/></w:rPr></w:style><w:style w:type="character" w:styleId="InheritedUnderline"><w:basedOn w:val="BaseUnderline"/></w:style></w:styles>';
  const doc='<w:document xmlns:w="'+W+'"><w:body>'+[
   p(r('Título docente')),p(r('Lisias, referencia de prueba')),
   p(r('ὁ ')+r('λό','<w:rStyle w:val="InheritedUnderline"/>')+r('γος','<w:rStyle w:val="InheritedUnderline"/>')+
    r(' καὶ ','<w:rStyle w:val="InheritedUnderline"/><w:u w:val="none"/>')+r('ὁ','<w:u w:val="single"/>')+r(' θεός.')),
   p(r('ἡ ')+r('γυ','<w:u w:val="single"/>')+r('νή.')),
   p(r('λόγος: palabra · θεός: dios')),p(r('βίος: —')),p(r('Analiza las palabras subrayadas.')),p(r('γυνή: mujer')),
   p(r('Texto visible ')+ '<w:del>'+r('eliminado')+'</w:del><w:ins>'+r('insertado')+'</w:ins>')
  ].join('')+'<w:sectPr/></w:body></w:document>';
  const types='<Types xmlns="'+C+'"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
  const Zip=await getZip(),z=new Zip();z.file('[Content_Types].xml',types);z.file('word/document.xml',doc);z.file('word/styles.xml',styles);
  const bytes=await z.generateAsync({type:'uint8array',compression:'DEFLATE'}),parsed=await readTeacherDocx(new File([bytes],'fixture.docx'));
  return {bytes:Array.from(bytes),paragraphs:parsed.paragraphs,warnings:parsed.warnings,hash:parsed.document.sha256};
 });
 expect(fixture.paragraphs[2]).toMatchObject({text:'ὁ λόγος καὶ ὁ θεός.',underlines:[{start:2,end:7,text:'λόγος'},{start:12,end:13,text:'ὁ'}]});
 expect(fixture.paragraphs[3]).toMatchObject({text:'ἡ γυνή.',underlines:[{start:2,end:4,text:'γυ'}]});
 expect(fixture.paragraphs[8].text).toBe('Texto visible insertado');expect(fixture.warnings.some(s=>s.includes('control de cambios'))).toBe(true);
 await page.getByText('Más opciones del banco',{exact:true}).click();
 const chooser=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Importar Word',exact:true}).click();
 await (await chooser).setFiles({name:'fixture.docx',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',buffer:Buffer.from(fixture.bytes)});
 const d=page.getByRole('dialog');await expect(d.getByRole('heading',{name:'Importar Word docente'})).toBeVisible();
 await expect(d.getByLabel('Párrafos del texto',{exact:true})).toHaveValue('3');
 await d.getByLabel('Título del pasaje',{exact:true}).fill('Primer pasaje Word');
 await d.getByLabel('Párrafos del vocabulario',{exact:true}).fill('5–6');
 await d.getByLabel('Párrafos de preguntas',{exact:true}).fill('7');
 await expect(d.getByText('2 palabras subrayadas completas · 2 glosas · 1 párrafos de preguntas',{exact:true})).toBeVisible();
 await d.getByText('Referencia y fragmento sintáctico',{exact:true}).click();
 await d.getByLabel('Autor',{exact:true}).fill('Lisias');await d.getByLabel('Referencia',{exact:true}).fill('6');
 await d.getByLabel('Fragmento sintáctico literal',{exact:true}).fill('ὁ θεός');
 await d.getByRole('button',{name:'Añadir pasaje a la selección',exact:true}).click();await expect(d.getByText('1 pasajes preparados',{exact:true})).toBeVisible();
 await d.getByLabel('Párrafos del texto',{exact:true}).fill('4');await d.getByLabel('Título del pasaje',{exact:true}).fill('Segundo pasaje Word');
 await d.getByLabel('Párrafos del vocabulario',{exact:true}).fill('8');await d.getByLabel('Párrafos de preguntas',{exact:true}).fill('');
 await d.getByLabel('Fragmento sintáctico literal',{exact:true}).fill('');await d.getByLabel('Referencia',{exact:true}).fill('7');
 await expect(d.getByText(/1 palabras parcialmente subrayadas/)).toBeVisible();
 await d.getByRole('button',{name:'Añadir pasaje a la selección',exact:true}).click();await expect(d.getByText('2 pasajes preparados',{exact:true})).toBeVisible();
 await expect(d.getByRole('button',{name:'Incorporar 2 fichas',exact:true})).toBeEnabled();await d.getByRole('button',{name:'Incorporar 2 fichas',exact:true}).click();await expect(d).toHaveCount(0);await expect(page.getByText('2 de 2 fichas',{exact:true})).toBeVisible();
 const saved=await readSaved(page),[a,b]=saved.texts;
 expect(a.title).toBe('Primer pasaje Word');expect(a.docxImport.document.sha256).toBe(fixture.hash);expect(a.docxImport.marks).toEqual([1,3]);expect(a.docxImport.glossary).toEqual([{entry:'λόγος',meaning:'palabra'},{entry:'θεός',meaning:'dios'}]);
 expect(a.docxImport.ignoredGlosses).toEqual([{number:6,text:'βίος: —'}]);expect(a.docxImport.questionParagraphs).toEqual([{number:7,text:'Analiza las palabras subrayadas.'}]);
 expect(b.docxImport.marks).toEqual([]);expect(b.docxImport.underlines[0].text).toBe('γυ');expect(b.docxImport.glossary).toEqual([{entry:'γυνή',meaning:'mujer'}]);
 await page.getByRole('button',{name:'Usar como A',exact:true}).click();
 await expect(page.locator('.preview u')).toHaveText(['λόγος','ὁ']);await expect(page.locator('.preview .gloss')).toContainText('λόγος: palabra');
 await expect(page.getByLabel('Fragmento de análisis sintáctico (literal)',{exact:true})).toHaveValue('ὁ θεός');
 await page.getByText('Original Word · datos docentes',{exact:true}).click();await expect(page.getByText('Analiza las palabras subrayadas.',{exact:true})).toBeVisible();
 const exact=await readSaved(page);expect(exact.exam.a.marks).toEqual([1,3]);expect(exact.exam.a.source).toEqual(a);
 // Exported Word can itself be reopened by the same reader with its marks.
 const dl=page.waitForEvent('download');await page.getByRole('button',{name:'Word',exact:true}).click();
 const exported=await readFile(await (await dl).path());
 const roundtrip=await page.evaluate(async bytes=>{
  const {readTeacherDocx}=await import('/src/teacher-docx.mjs');
  const p=await readTeacherDocx(new File([new Uint8Array(bytes)],'exportado.docx'));
  return p.paragraphs.find(x=>x.text==='ὁ λόγος καὶ ὁ θεός. (Lisias, 6)');
 },Array.from(exported));
 expect(roundtrip.underlines.map(r=>r.text)).toEqual(['λόγος','ὁ']);
 await page.reload();await expect(page.locator('.preview u')).toHaveText(['λόγος','ὁ']);expect((await readSaved(page)).texts).toEqual(saved.texts);
});
