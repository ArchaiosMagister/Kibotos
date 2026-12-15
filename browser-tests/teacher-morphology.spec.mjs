import {test,expect} from '@playwright/test';
import {readSaved} from './workspace-fixtures.mjs';
test('K08 imports byte-verified treebank proposals, keeps pending tokens and survives reimport without changing academic data',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/');await expect(page.getByText('0 de 0 fichas',{exact:true})).toBeVisible();
 const fixture=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),{loadWork}=await import('/src/library.mjs'),{sha256Text,corpusTokens}=await import('/src/corpus-units.mjs'),{readFixture,saveFixture}=await import('/browser-tests/workspace-fixtures.mjs');
  const urn='urn:cts:greekLit:tlg0540.tlg001.perseus-grc2',catalog=await (await fetch('/data/catalog.json')).json(),works=Array.isArray(catalog)?catalog:catalog.works;
  const parsed=await loadWork(works.find(w=>w.urn===urn)),text=parsed.parts.find(p=>p.ref==='17').text,sha='a'.repeat(64),hash=await sha256Text(text),tokens=corpusTokens(text);
  // A synthetic annotation source over a real library passage. These are
  // intentionally test labels, not actual morphological assertions.
  const xmlEscape=s=>s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const selected=tokens.slice(1).find(t=>tokens.filter(x=>x.word===t.word).length===1),grammatical=tokens.find((t,i)=>i>0&&t!==selected);
  const finite=tokens.find((t,i)=>i>0&&t!==selected&&t!==grammatical&&tokens.filter(x=>x.word===t.word).length===1);
  if(!selected||!grammatical||!finite)throw Error('Insufficient fixture tokens');
  const xml='<treebank version="2" xml:lang="grc"><sentence document_id="0540-001" id="1" analysis="manual">'+tokens.map((t,i)=>'<word id="'+(i+1)+'" div_section="17" form="'+xmlEscape(t.word.normalize('NFD'))+'" lemma="'+xmlEscape(t.word.normalize('NFD'))+'" postag="'+(i===0?'invalid':t===grammatical?'l-s---mn-':t===finite?'v3spia---':'n-s---mn-')+'" head="'+(t===selected?tokens.indexOf(finite)+1:0)+'" relation="'+(t===selected?'SBJ':t===finite?'PRED':'ATR')+'"/>').join('')+'</sentence></treebank>';
  const bytes=new TextEncoder().encode(xml),prefix=new TextEncoder().encode('blob '+bytes.length+'\0'),joined=new Uint8Array(prefix.length+bytes.length);joined.set(prefix);joined.set(bytes,prefix.length);
  const blob=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-1',joined)),b=>b.toString(16).padStart(2,'0')).join(''),sourceSha=await sha256Text(xml);
  const descriptor={id:'fixture-lysias',format:'glaux',repo:'fixture/treebank',ref:'b'.repeat(40),path:'xml/0540-001.xml',blob,document:'0540-001',editionUrn:urn,license:'Fixture only',attribution:'Synthetic fixture only',annotationLayer:'manual',referenceAttribute:'div_section',actualNodes:tokens.length,sha256:sourceSha,bytes:bytes.length};
  const reading={key:'lysias:17',title:'Lectura de prueba',author:'Lisias',work:'Discurso',genre:'prose',canonicalUrn:urn,canonicalRef:'17',canonicalRefs:['17'],reference:'17',scope:'translation-candidate',paragraphIndex:0,group:'Fixture',heading:'',literalMarkers:false,text,sourceAnchor:{kind:'original',paragraphNumber:1,start:0,end:text.length,sourceLength:text.length,sourceSha256:hash,textSha256:hash}};
  const s=await readFixture();M.importTeacherReadings(s,{schema:'kibotos/teacher-readings/v1',document:{id:'sha256:'+sha,sha256:sha,filename:'fixture.docx',bytes:100,profile:'cv-2027',redistribution:'local-only'},readings:[reading]});await saveFixture(s);
  return {state:s,bytes:Array.from(bytes),descriptor,count:tokens.length,word:selected.word,pending:tokens[0].word,grammatical:grammatical.word,syntaxWords:[selected,finite].sort((a,b)=>a.start-b.start).map(t=>t.word)};
 });
 // Override only the source manifest for this synthetic XML fixture.
 // The real production parser, verification, persistence and UI are used.
 await page.addInitScript(({descriptor,bytes})=>{
  const real=globalThis.fetch.bind(globalThis);
  globalThis.fetch=(input,init)=>{
   const url=typeof input==='string'?new URL(input,location.href).href:input instanceof URL?input.href:input.url;
   if(new URL(url).pathname.endsWith('/data/annotated-source-inventory.json'))return Promise.resolve(new Response(JSON.stringify({teacherFiles:[descriptor]}),{headers:{'Content-Type':'application/json'}}));
   if(url==='https://raw.githubusercontent.com/'+descriptor.repo+'/'+descriptor.ref+'/'+descriptor.path){
    if(init?.method!=='GET'||init?.credentials!=='omit'||init?.referrerPolicy!=='no-referrer'||init.body!==undefined)throw Error('Unexpected public XML request');
    return Promise.resolve(new Response(new Uint8Array(bytes)));
   }
   return real(input,init);
  };
 },{descriptor:fixture.descriptor,bytes:fixture.bytes});
 await page.reload();await expect(page.getByText('1 de 1 fichas',{exact:true})).toBeVisible();
 await page.locator('nav').getByRole('button',{name:'Léxico',exact:true}).click();
 await page.getByRole('button',{name:'Morfología del corpus',exact:true}).click();
 let d=page.getByRole('dialog');await expect(d.getByRole('heading',{name:'Morfología del corpus docente'})).toBeVisible();
 await expect(d.getByText('0/'+fixture.count+' ocurrencias con propuesta externa · 0/'+fixture.count+' de traducción · 0 con propuestas divergentes',{exact:true})).toBeVisible();
 await d.getByText('Importar anotaciones externas',{exact:true}).click();
 const file=d.getByLabel('XML original',{exact:true});
 const bad=Buffer.from(fixture.bytes);bad[bad.length-2]=65;
 await file.setInputFiles({name:'invalid.xml',mimeType:'application/xml',buffer:bad});await d.getByRole('button',{name:'Revisar propuestas',exact:true}).click();await expect(d.getByText('El XML no coincide con la revisión de origen fijada.',{exact:true})).toBeVisible();
 const setValid=()=>file.setInputFiles({name:'fixture.xml',mimeType:'application/xml',buffer:Buffer.from(fixture.bytes)});
 await d.getByRole('button',{name:'Descargar XML y revisar',exact:true}).click();
 await expect(d.getByRole('heading',{name:'Revisión de propuestas'})).toBeVisible();await expect(d.getByText((fixture.count-1)+'/'+fixture.count+' ocurrencias con propuesta · '+(fixture.count-1)+'/'+fixture.count+' de traducción',{exact:true})).toBeVisible();
 const readAnalysis=()=>page.evaluate(async()=>{const {openAnalysisStore}=await import('/src/analysis-store.mjs');const db=await openAnalysisStore();try{return await db.exportBackup();}finally{db.close();}});
 expect((await readAnalysis()).runs).toHaveLength(0);
 await d.getByRole('button',{name:'Incorporar propuestas',exact:true}).click();
 await expect(d.getByText((fixture.count-1)+'/'+fixture.count+' ocurrencias con propuesta externa · '+(fixture.count-1)+'/'+fixture.count+' de traducción · 0 con propuestas divergentes',{exact:true})).toBeVisible();
 await expect(d.getByText(/1 resultados nuevos/)).toBeVisible();
 const first=await readAnalysis();expect(first.units).toHaveLength(1);expect(first.runs).toHaveLength(1);expect(first.runs[0].payload.occurrences).toHaveLength(fixture.count-1);expect(first.reviews).toEqual([]);expect(first.runs[0].versions.selector).toBe('none');
 await d.getByLabel('Buscar forma o lema de origen',{exact:true}).fill(fixture.word);
 await d.getByRole('button',{name:fixture.word,exact:true}).click();
 await expect(d.getByText('Manual de origen',{exact:true})).toBeVisible();await expect(d.getByText('Sustantivo · Singular · Masculino · Nominativo',{exact:true})).toBeVisible();await expect(d.locator('mark')).toHaveText(fixture.word);
 await d.getByLabel('Buscar forma o lema de origen',{exact:true}).fill('');
 await d.getByText('Cobertura por autor',{exact:true}).click();
 await expect(d.getByText('Traducción: '+(fixture.count-1)+'/'+fixture.count+' con propuesta · 1 pendientes · 0 divergentes · '+(fixture.count-1)+' de fuente manual · 0 automáticas',{exact:true})).toBeVisible();
 const status=d.getByLabel('Estado de propuesta',{exact:true});
 await status.selectOption('divergent');await expect(d.getByText('No hay coincidencias.',{exact:true})).toBeVisible();
 await status.selectOption('pending');
 await d.getByRole('button',{name:fixture.pending,exact:true}).click();await expect(d.getByText(/Pendiente de análisis/)).toBeVisible();
 await setValid();await d.getByRole('button',{name:'Revisar propuestas',exact:true}).click();await expect(d.getByRole('heading',{name:'Revisión de propuestas'})).toBeVisible();await d.getByRole('button',{name:'Incorporar propuestas',exact:true}).click();await expect(d.getByText(/0 resultados nuevos/)).toBeVisible();
 const second=await readAnalysis();expect(second.runs).toEqual(first.runs);expect(second.jobs).toEqual(first.jobs);expect(await readSaved(page)).toEqual(fixture.state);
 await d.getByRole('button',{name:'Cerrar',exact:true}).click();await page.reload();await page.getByRole('button',{name:'Morfología del corpus',exact:true}).click();
 d=page.getByRole('dialog');await expect(d.getByText((fixture.count-1)+'/'+fixture.count+' ocurrencias con propuesta externa · '+(fixture.count-1)+'/'+fixture.count+' de traducción · 0 con propuestas divergentes',{exact:true})).toBeVisible();expect(await readSaved(page)).toEqual(fixture.state);
 await d.getByRole('button',{name:'Cerrar',exact:true}).click();
 await page.locator('nav').getByRole('button',{name:'Banco',exact:true}).click();
 await page.getByRole('button',{name:'Buscador gramatical',exact:true}).click();
 d=page.getByRole('dialog');
 await d.getByLabel('Buscar concepto',{exact:true}).fill('articulo');
 await d.getByLabel('Concepto',{exact:true}).selectOption('Artículo');
 await d.getByLabel('Ámbito',{exact:true}).selectOption('teacher');
 await d.getByLabel('Solo traducción',{exact:true}).check();
 await d.getByRole('button',{name:'Buscar evidencias',exact:true}).click();
 await expect(d.getByText(/0 resultados.*activa propuestas/)).toBeVisible();
 await d.getByLabel('Incluir propuestas pendientes',{exact:true}).check();
 await d.getByRole('button',{name:'Buscar evidencias',exact:true}).click();
 await expect(d.getByText(/1 resultados · corpus docente anotado/)).toBeVisible();
 await d.getByRole('button',{name:'Lectura de prueba',exact:true}).click();
 await expect(d.locator('mark')).toHaveText(fixture.grammatical);
 await expect(d.getByRole('button',{name:'Abrir ficha',exact:true})).toBeVisible();
 await expect(d.getByRole('button',{name:'Confirmar esta etiqueta',exact:true})).toHaveCount(0);
 await expect(d.getByRole('button',{name:'Guardar en banco',exact:true})).toHaveCount(0);
 await d.getByRole('button',{name:'Quitar Artículo',exact:true}).click();
 await d.getByLabel('Buscar concepto',{exact:true}).fill('nominativo sujeto');
 await d.getByLabel('Concepto',{exact:true}).selectOption('Nominativo sujeto');
 await d.getByRole('button',{name:'Buscar evidencias',exact:true}).click();
 await expect(d.getByText(/1 resultados · corpus docente anotado/)).toBeVisible();
 await d.getByRole('button',{name:'Lectura de prueba',exact:true}).click();
 await expect(d.locator('mark')).toHaveText(fixture.syntaxWords);
 expect(await readSaved(page)).toEqual(fixture.state);
 expect((await readAnalysis()).runs).toEqual(first.runs);
});
