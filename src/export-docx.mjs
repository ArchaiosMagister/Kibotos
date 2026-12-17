import {syntaxInQuestion,examPass,words,assertExportReady,examQuestions,passageTitle} from './model.mjs';
import {sourceAttribution} from './library-source.mjs';
import {validateNotebook} from './notebooks-model.mjs';
const X='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R='http://schemas.openxmlformats.org/package/2006/relationships';
const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
export function xml(s){return String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');}
const run=(s,{bold=false,underline=false,size=24}={})=>'<w:r><w:rPr><w:rFonts w:ascii="Gentium Book Plus" w:hAnsi="Gentium Book Plus" w:cs="Gentium Book Plus"/>'+(bold?'<w:b/>':'')+(underline?'<w:u w:val="single"/>':'')+'<w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+xml(s)+'</w:t></w:r>';
const runs=(s,props)=>String(s).split(/\r?\n/).map(x=>run(x,props)).join('<w:r><w:br/></w:r>');
const paragraph=(r,{center=false,right=false,after=120,keepNext=false,keepLines=false,line=300}={})=>'<w:p><w:pPr>'+(keepNext?'<w:keepNext/>':'')+(keepLines?'<w:keepLines/>':'')+'<w:spacing w:after="'+after+'" w:line="'+line+'" w:lineRule="auto"/>'+(center?'<w:jc w:val="center"/>':right?'<w:jc w:val="right"/>':'')+'</w:pPr>'+r+'</w:p>';
// Preserve authored line breaks without inserting a paragraph's after-spacing
// at every subquestion or line of instructions.
function plain(s,props={},para={}){return paragraph(runs(s??'',props),para);}
function marked(p){let at=0,all='';for(const [i,w] of words(p.text).entries()){all+=runs(p.text.slice(at,w.start),{size:26})+run(w.word,{underline:p.marks.includes(i),size:26});at=w.end;}all+=runs(p.text.slice(at),{size:26});return paragraph(all,{after:180});}
export function documentCourse(d){
 return (d.lang==='va'?'Grec ':'Griego ')+(d.course==='greek1'?'I':'II');
}
export function documentType(d){
 return (d.lang==='va'?{partial:'Examen parcial',final:'Examen final',review:'Repàs'}:{partial:'Examen parcial',final:'Examen final',review:'Repaso'})[d.type];
}
export function documentTitle(d,p,slot){
 return (d.b?(d.lang==='va'?'Text ':'Texto ')+slot+' · ':'')+passageTitle(p);
}
export function documentXML(e){
 assertExportReady(e);
 let body=plain(e.title,{bold:true,size:30},{center:true,after:200,keepNext:true})+plain([documentCourse(e),documentType(e),e.unit,e.date].filter(Boolean).join(' · '))+plain(e.lang==='va'?'Nom i cognoms: __________________________________':'Nombre y apellidos: __________________________________');
 if(e.common)body+=plain(e.common);if(e.cvProfile){const q=examQuestions(e)[0];body+=plain('1. '+q.prompt+' ('+q.points+' p.)',{bold:true},{keepNext:!!q.body})+plain(q.body);}
 for(const [slot,p] of [['A',e.a],['B',e.b]]){
  if(!p)continue;
  body+=plain(documentTitle(e,p,slot),{bold:true,size:26},{keepNext:true})+marked(examPass(e,slot.toLowerCase()));
  body+=plain([p.source.author,p.source.work,p.source.reference].filter(Boolean).join(', '),{size:20},{right:true});
  if(p.syntax&&!syntaxInQuestion(e))body+=plain((e.lang==='va'?'Fragment per a l’anàlisi sintàctica: ':'Fragmento para análisis sintáctico: ')+p.syntax);
  if(p.glossary.length)body+=plain(p.glossary.map(x=>x.entry+': '+x.meaning).join(' · '),{size:22});
 }
 examQuestions(e).forEach((q,i)=>{if(e.cvProfile&&i===0)return;body+=plain((i+1)+'. '+q.prompt+' ('+q.points+' p.)',{bold:true},{keepNext:!!q.body});if(q.body)body+=q.parts?paragraph(q.parts.map(x=>runs(x.text,{underline:x.underline})).join('')):plain(q.body);});
 const sources=[e.a,e.b].filter(p=>p?.source.source);
 if(sources.length){body+=plain(e.lang==='va'?'Fonts':'Fuentes',{bold:true,size:18},{keepNext:true});for(const p of sources){const s=p.source.source;body+=plain(sourceAttribution(s)+' · '+s.edition+' · '+s.urn+' · '+p.source.reference+' · '+s.license+' · '+s.url,{size:18},{keepLines:true,line:260,after:80});}}
 body+='<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1701" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>';
 return XML+'<w:document xmlns:w="'+X+'"><w:body>'+body+'</w:body></w:document>';
}
export function notebookDocumentXML(n){
 validateNotebook(n);if(!n.entries.length)throw Error('El cuaderno está vacío.');
 let body=plain(n.title,{bold:true,size:32},{center:true,after:240,keepNext:true})+plain([documentCourse(n),n.subtitle].filter(Boolean).join(' · '),{size:24},{center:true});
 if(n.introduction)body+=plain(n.introduction);
 for(const [i,e] of n.entries.entries()){
  const p=e.passage;
  body+=plain((i+1)+'. '+e.title,{bold:true,size:26},{keepNext:true})+marked(p);
  body+=plain([p.source.author,p.source.work,p.source.reference].filter(Boolean).join(', '),{size:20},{right:true});
  if(p.syntax)body+=plain((n.lang==='va'?'Fragment per a l’anàlisi sintàctica: ':'Fragmento para análisis sintáctico: ')+p.syntax);
  if(p.glossary.length)body+=plain(p.glossary.map(x=>x.entry+': '+x.meaning).join(' · '),{size:22});
  for(const [j,q] of e.questions.entries())body+=plain((j+1)+'. '+q.prompt,{}, {keepLines:q.prompt.length<350});
 }
 const sources=n.entries.filter(e=>e.passage.source.source);
 if(sources.length){body+=plain(n.lang==='va'?'Fonts':'Fuentes',{bold:true,size:18},{keepNext:true});for(const e of sources){const t=e.passage.source,s=t.source;body+=plain(sourceAttribution(s)+' · '+s.edition+' · '+s.urn+' · '+t.reference+' · '+s.license+' · '+s.url,{size:18},{keepLines:true,line:260,after:80});}}
 body+='<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1701" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>';
 return XML+'<w:document xmlns:w="'+X+'"><w:body>'+body+'</w:body></w:document>';
}
export function packageParts(e){
 return documentParts(documentXML(e));
}
function documentParts(document){
 return {'[Content_Types].xml':XML+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
 '_rels/.rels':XML+'<Relationships xmlns="'+R+'"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
 'word/document.xml':document};
}
let zipPromise;
export function getZip(){if(globalThis.JSZip)return Promise.resolve(globalThis.JSZip);return zipPromise??=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=new URL('../vendor/jszip.min.js',import.meta.url).href;s.onload=()=>globalThis.JSZip?resolve(globalThis.JSZip):reject(Error('JSZip no disponible.'));s.onerror=()=>{zipPromise=undefined;reject(Error('No se pudo cargar el exportador Word.'));};document.head.append(s);});}
export async function makeDocx(e){return zipDocument(packageParts(e));}
export async function makeNotebookDocx(n){return zipDocument(documentParts(notebookDocumentXML(n)));}
async function zipDocument(parts){const JSZip=await getZip(),z=new JSZip();for(const [path,content] of Object.entries(parts))z.file(path,content);return z.generateAsync({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',compression:'DEFLATE'});}
