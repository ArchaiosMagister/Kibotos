// Local Word reading. The teacher selects text, vocabulary and questions;
// no automatic assignment to the official syllabus or exam model.
import {readDocxParts,DOCX_MAX_FILE} from './docx-zip.mjs';
import {words,makeText,docxMarks,clone} from './model.mjs';
import {sha256Text,isGreekWord} from './corpus-units.mjs';
const namespaces=['http://schemas.openxmlformats.org/wordprocessingml/2006/main','http://purl.oclc.org/ooxml/wordprocessingml/main'];
const CONTENT='http://schemas.openxmlformats.org/package/2006/content-types';
const MAIN='application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const element=(n,k)=>n&&namespaces.includes(n.namespaceURI)&&n.localName===k;
const children=n=>Array.from(n?.children||[]);
const child=(n,k)=>children(n).find(e=>element(e,k))||null;
const attr=(n,k)=>n?.getAttributeNS(n.namespaceURI,k)??n?.getAttribute('w:'+k)??null;
const parseXml=(xml,parse)=>{
 ensure(typeof xml==='string'&&!/<!DOCTYPE|<!ENTITY/iu.test(xml),'El DOCX contiene declaraciones XML no admitidas.');
 const doc=parse(xml);ensure(doc?.documentElement&&!doc.getElementsByTagNameNS('*','parsererror').length,'XML de Word ilegible.');return doc;
};
const underline=(rPr,previous)=>{
 const u=child(rPr,'u');if(!u)return previous;
 const value=(attr(u,'val')||'single').toLowerCase();
 return ['none','false','0','off'].includes(value)?'none':value==='words'?'words':'single';
};
function styleResolver(styles){
 const rows=new Map();let defaultParagraph=null,defaultCharacter=null,defaultUnderline='none';
 if(styles){
  const root=styles.documentElement;ensure(element(root,'styles'),'Parte de estilos Word inválida.');
  defaultUnderline=underline(child(child(child(root,'docDefaults'),'rPrDefault'),'rPr'),'none');
  for(const s of children(root).filter(n=>element(n,'style'))){
   const key=attr(s,'styleId'),kind=attr(s,'type');
   if(!key)continue;
   ensure(!rows.has(key),'Estilo Word duplicado.');
   rows.set(key,{kind,base:attr(child(s,'basedOn'),'val'),rPr:child(s,'rPr')});
   if(['1','true','on'].includes(attr(s,'default'))){if(kind==='paragraph')defaultParagraph=key;if(kind==='character')defaultCharacter=key;}
  }
 }
 function inherit(key,value,seen=new Set()){
  if(!key||!rows.has(key))return value;
  ensure(!seen.has(key)&&seen.size<100,'Ciclo o profundidad excesiva en estilos Word.');seen.add(key);
  const s=rows.get(key);return underline(s.rPr,inherit(s.base,value,seen));
 }
 return {paragraph:p=>inherit(attr(child(child(p,'pPr'),'pStyle'),'val')||defaultParagraph,defaultUnderline),
  run:(r,value)=>{const props=child(r,'rPr'),key=attr(child(props,'rStyle'),'val')||defaultCharacter;return underline(props,inherit(key,value));}};
}
const skipped=new Set(['del','moveFrom','drawing','pict','object','txbxContent','instrText','delText','pPrChange','rPrChange']);
function literalParagraph(p,styles,number){
 let text='';const ranges=[],pUnderline=styles.paragraph(p);
 const append=(value,mode)=>{
  const at=text.length;text+=value;
  if(mode==='none'||!value)return;
  const add=(start,end)=>{
   if(end<=start)return;const last=ranges.at(-1);
   if(last&&last.end===start)last.end=end;else ranges.push({start,end});
  };
  if(mode==='words')for(const m of value.matchAll(/\S+/gu))add(at+m.index,at+m.index+m[0].length);
  else add(at,at+value.length);
 };
 const traverse=(n,mode='none',depth=0)=>{
  ensure(depth<150,'Estructura XML demasiado profunda.');
  for(const e of children(n)){
   if(!namespaces.includes(e.namespaceURI)||skipped.has(e.localName)||element(e,'p')||element(e,'pPr')||element(e,'rPr'))continue;
   if(element(e,'r'))traverse(e,styles.run(e,pUnderline),depth+1);
   else if(element(e,'t'))append(e.textContent||'',mode);
   else if(element(e,'tab'))append('\t',mode);
   else if(element(e,'br')||element(e,'cr'))append('\n',mode);
   else if(element(e,'noBreakHyphen'))append('\u2011',mode);
   else if(element(e,'softHyphen'))append('\u00ad',mode);
   else traverse(e,mode,depth+1);
  }
 };
 traverse(p);
 return {number,text,underlines:ranges.map(r=>({...r,text:text.slice(r.start,r.end)})),greekWords:words(text).filter(w=>isGreekWord(w.word)).length};
}
export function parseTeacherDocxParts(parts,parse=xml=>new DOMParser().parseFromString(xml,'application/xml')){
 const types=parseXml(parts['[Content_Types].xml'],parse),root=types.documentElement;
 ensure(root.namespaceURI===CONTENT&&root.localName==='Types','Tipos de contenido DOCX inválidos.');
 const overrides=Array.from(root.getElementsByTagNameNS(CONTENT,'Override'));
 ensure(overrides.filter(x=>x.getAttribute('PartName')==='/word/document.xml'&&x.getAttribute('ContentType')===MAIN).length===1&&!overrides.some(x=>/macroEnabled|vbaProject/iu.test(x.getAttribute('ContentType')||'')),'No es un documento Word .docx sin macros.');
 const doc=parseXml(parts['word/document.xml'],parse),body=child(doc.documentElement,'body');
 ensure(element(doc.documentElement,'document')&&body,'El Word no tiene un cuerpo de texto.');
 const styles=styleResolver(parts['word/styles.xml']?parseXml(parts['word/styles.xml'],parse):null),paragraphs=[],warnings=[];
 const seen=new Set(),walk=(node,depth=0)=>{
  ensure(depth<150,'Estructura XML demasiado profunda.');
  for(const e of children(node)){
   if(!namespaces.includes(e.namespaceURI))continue;
   seen.add(e.localName);
   if(skipped.has(e.localName))continue;
   if(element(e,'p')){ensure(paragraphs.length<10000,'Demasiados párrafos en el DOCX.');paragraphs.push(literalParagraph(e,styles,paragraphs.length+1));}
   else walk(e,depth+1);
  }
 };
 walk(body);
 // Count tracked changes and tables even when nested within a paragraph.
 const exists=k=>namespaces.some(ns=>doc.getElementsByTagNameNS(ns,k).length>0);
 if(exists('ins')||exists('del')||exists('moveTo')||exists('moveFrom'))warnings.push('Hay control de cambios: se lee el texto visible final, sin eliminaciones; revisa el pasaje.');
 if(seen.has('tbl'))warnings.push('Hay tablas: sus párrafos se muestran en orden de lectura, sin reconstruir las celdas.');
 if(['drawing','pict','object','txbxContent','footnoteReference','endnoteReference','fldSimple','instrText'].some(exists))warnings.push('Imágenes, cuadros de texto, notas y códigos de campo no se importan; revisa el texto visible.');
 ensure(paragraphs.some(p=>p.greekWords>0),'No se han encontrado párrafos con texto griego en el cuerpo principal.');
 return {paragraphs,warnings};
}
export async function readTeacherDocx(file){
 ensure(file&&typeof file.name==='string'&&/\.docx$/iu.test(file.name)&&file.name.length<=500&&Number.isSafeInteger(file.size)&&file.size>0&&file.size<=DOCX_MAX_FILE,'Selecciona un Word .docx de hasta 16 MiB.');
 const bytes=await file.arrayBuffer();ensure(bytes.byteLength===file.size,'Tamaño del archivo Word incongruente.');
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 const parsed=parseTeacherDocxParts(await readDocxParts(bytes));
 return {...parsed,document:{filename:file.name,bytes:file.size,sha256,redistribution:'local-only'}};
}
// The selectors use paragraph numbers as displayed, not offsets in XML.
export function parseParagraphSelection(spec,total,{contiguous=false,required=false}={}){
 ensure(typeof spec==='string'&&spec.length<=2000&&Number.isSafeInteger(total)&&total>=1&&total<=10000,'Selección de párrafos inválida.');
 if(!spec.trim()){ensure(!required,'Selecciona los párrafos del texto.');return [];}
 const picked=new Set();
 for(const part of spec.trim().split(/\s*,\s*/u)){
  const m=part.match(/^(\d+)(?:\s*[-–—]\s*(\d+))?$/u);ensure(m,'Usa números o intervalos, por ejemplo 3–5, 8.');
  const a=Number(m[1]),b=Number(m[2]||m[1]);ensure(Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&a>=1&&a<=b&&b<=total,'Párrafo fuera del documento.');
  for(let n=a;n<=b;n++){ensure(!picked.has(n),'Párrafo repetido en la selección.');picked.add(n);}
 }
 const ids=[...picked].sort((a,b)=>a-b);
 if(contiguous)ensure(ids.every((n,i)=>i===0||n===ids[i-1]+1),'El pasaje debe ser un tramo continuo.');
 return ids;
}
export function parseDocxGlossary(rows){
 const glossary=[],ignored=[],seen=new Set();
 for(const p of rows)for(const raw of p.text.split(/\r?\n|\s+·\s+/u)){
  const s=raw.trim();if(!s||/^(?:vocabulari[o]?|glosario|[ABCD]|[-–—_?.…]+)$/iu.test(s))continue;
  const m=s.match(/^(.+?)(?::|\s+[–—]\s+)\s*(.*)$/u);
  const entry=m?.[1].trim(),meaning=m?.[2].trim();
  if(!entry||!words(entry).some(w=>isGreekWord(w.word))||!meaning||/^[-–—_?.…]+$/u.test(meaning)||entry.length>500||meaning.length>4000){ignored.push({number:p.number,text:s});continue;}
  const key=JSON.stringify([entry,meaning]);if(!seen.has(key)){seen.add(key);glossary.push({entry,meaning});}
 }
 return {glossary,ignored};
}
export function selectDocxPassage(parsed,{textSelection,glossSelection='',questionSelection=''}){
 const total=parsed.paragraphs.length,ids=parseParagraphSelection(textSelection,total,{contiguous:true,required:true}),gids=parseParagraphSelection(glossSelection,total),qids=parseParagraphSelection(questionSelection,total);
 ensure(new Set([...ids,...gids,...qids]).size===ids.length+gids.length+qids.length,'Texto, vocabulario y preguntas no pueden compartir párrafos.');
 const rows=ns=>ns.map(n=>{const p=parsed.paragraphs[n-1];ensure(p?.number===n,'Inventario de párrafos incongruente.');return p;});
 let text='';const underlines=[];
 for(const [i,p] of rows(ids).entries()){
  if(i)text+='\n';const at=text.length;text+=p.text;
  for(const r of p.underlines){ensure(p.text.slice(r.start,r.end)===r.text,'Subrayado Word sin ancla literal.');underlines.push({start:at+r.start,end:at+r.end,text:r.text});}
 }
 ensure(text.length<=200000&&words(text).some(w=>isGreekWord(w.word)),'El pasaje seleccionado no contiene griego o es demasiado largo.');
 const marks=docxMarks(text,underlines),tokens=words(text),marked=new Set(marks);let cursor=0,partialCount=0;
 for(const [i,t] of tokens.entries()){while(cursor<underlines.length&&underlines[cursor].end<=t.start)cursor++;if(!marked.has(i)&&underlines[cursor]&&underlines[cursor].start<t.end)partialCount++;}
 const clean=rows=>rows.filter(p=>p.text.trim()).map(({number,text})=>({number,text}));
 const glossaryParagraphs=clean(rows(gids)),questionParagraphs=clean(rows(qids)),{glossary,ignored}=parseDocxGlossary(glossaryParagraphs);
 return {text,paragraphs:ids,underlines,marks,glossary,ignoredGlosses:ignored,glossaryParagraphs,questionParagraphs,warnings:[...parsed.warnings,...(partialCount?['Hay '+partialCount+' palabras parcialmente subrayadas: se conserva el rango original, pero no se convierten en marcas de palabra completa.']:[]),...(ignored.length?['Hay '+ignored.length+' líneas de vocabulario sin glosa inequívoca; se conservan para revisión y no se inventan traducciones.']:[])]};
}
export async function makeDocxReading(parsed,selection,{title,author='',work='',reference='',genre='unknown',syntax=''}){
 const p=selectDocxPassage(parsed,selection);
 const docxImport={schema:'kibotos/docx-reading/v1',document:clone(parsed.document),paragraphs:p.paragraphs,textSha256:await sha256Text(p.text),underlines:p.underlines,marks:p.marks,glossary:p.glossary,ignoredGlosses:p.ignoredGlosses,glossaryParagraphs:p.glossaryParagraphs,questionParagraphs:p.questionParagraphs,syntax};
 return makeText({title:title.trim(),author:author.trim(),work:work.trim(),reference:reference.trim(),text:p.text,genre,origin:'own',docxImport});
}
