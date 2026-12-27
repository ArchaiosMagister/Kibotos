import {syntaxInQuestion,examPass,words,assertExportReady,examQuestions,passageTitle} from './model.mjs';
import {sourceAttribution} from './library-source.mjs';
import {validateNotebook} from './notebooks-model.mjs';
const X='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R='http://schemas.openxmlformats.org/package/2006/relationships';
const XML='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
export function xml(s){return String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');}
const run=(s,{bold=false,underline=false,size=24,italic=false,font="Gentium Book Plus"}={})=>'<w:r><w:rPr><w:rFonts w:ascii="'+font+'" w:hAnsi="'+font+'" w:cs="'+font+'"/>'+(italic?'<w:i/>':'')+(bold?'<w:b/>':'')+(underline?'<w:u w:val="single"/>':'')+'<w:sz w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+xml(s)+'</w:t></w:r>';
const runs=(s,props)=>String(s).split(/\r?\n/).map(x=>run(x,props)).join('<w:r><w:br/></w:r>');
const paragraph=(r,{center=false,right=false,after=120,keepNext=false,keepLines=false,line=300,extra='',ind='',before=0,justify=false}={})=>'<w:p><w:pPr>'+(keepNext?'<w:keepNext/>':'')+(keepLines?'<w:keepLines/>':'')+extra+'<w:spacing w:before="'+before+'" w:after="'+after+'" w:line="'+line+'" w:lineRule="auto"/>'+ind+(center?'<w:jc w:val="center"/>':right?'<w:jc w:val="right"/>':justify?'<w:jc w:val="both"/>':'')+'</w:pPr>'+r+'</w:p>';
// Preserve authored line breaks without inserting a paragraph's after-spacing
// at every subquestion or line of instructions.
function plain(s,props={},para={}){return paragraph(runs(s??'',props),para);}
function marked(p,props={size:26},layout={after:180}){let at=0,all='';for(const [i,w] of words(p.text).entries()){all+=runs(p.text.slice(at,w.start),props)+run(w.word,{underline:p.marks.includes(i),...props});at=w.end;}all+=runs(p.text.slice(at),props);return paragraph(all,layout);}
export function documentCourse(d){
 return (d.lang==='va'?'Grec ':'Griego ')+(d.course==='greek1'?'I':'II');
}
export function documentType(d){
 return (d.lang==='va'?{partial:'Examen parcial',final:'Examen final',review:'Repàs'}:{partial:'Examen parcial',final:'Examen final',review:'Repaso'})[d.type];
}
export function documentTitle(d,p,slot){
 return (d.b?(d.lang==='va'?'Text ':'Texto ')+slot+' · ':'')+passageTitle(p);
}
export function examReference(p){
 const {author,work,reference,source}=p.source;
 const credit=source?.provider==='first1k'?'First1KGreek':source?.provider==='perseus'?'Perseus':'';
 return [author,work,reference,credit].filter(Boolean).join(', ');
}
export function examHeader(e){
 const course=documentCourse(e),type=documentType(e),va=e.lang==='va';
 const standard=!e.title||e.title==='Examen de '+course||e.title===type+' '+course;
 return [
  [standard?type+' '+course:e.title,[standard?'':course,standard?'':type,e.unit].filter(Boolean).join(' · ')],
  [va?'Nom i cognoms:':'Nombre y apellidos:',[(va?'Data:':'Fecha:'),e.date].filter(Boolean).join(' ')]
 ];
}
export function referenceParts(pass){
 const {author,work}=pass.source,full=examReference(pass);
 const start=author?author.length+2:0;
 return work?[full.slice(0,start),work,full.slice(start+work.length)]:[full,'',''];
}
const examFont={size:22,font:'Palatino Linotype'};
const spacing={before:40,line:240,justify:true};
const indent='<w:ind w:left="720" w:hanging="360"/>';
function headerXML(e){
 const borders=['top','left','bottom','right'].map(side=>'<w:'+side+' w:val="single" w:sz="4" w:space="'+(['top','bottom'].includes(side)?1:4)+'" w:color="auto"/>').join('');
 const bold={...examFont,bold:true};
 return examHeader(e).map(([left,right],i)=>{
  const tabs=i?'<w:tab w:val="left" w:pos="6720"/>':'<w:tab w:val="right" w:pos="8504"/>';
  return paragraph(runs(left,bold)+(right?'<w:r><w:tab/></w:r>'+runs(right,bold):''),{
   before:40,line:i?276:240,keepNext:true,extra:'<w:pBdr>'+borders+'</w:pBdr><w:tabs>'+tabs+'</w:tabs>'
  });
 }).join('');
}
export function documentXML(e){
 assertExportReady(e);
 let body=headerXML(e);
 const text=(value,props={},layout={})=>plain(value,{...examFont,...props},{...spacing,...layout});
 const prompt=(q,i)=>text((i+1)+'. '+q.prompt+' ('+q.points+' p.)',{},{ind:indent,keepNext:!!q.body});
 const answerLayout={...spacing,ind:'<w:ind w:left="720"/>'};
 if(e.common)body+=text(e.common);
 const questions=examQuestions(e);
 if(e.cvProfile)body+=prompt(questions[0],0)+text(questions[0].body,{},answerLayout);
 for(const [slot,p] of [['A',e.a],['B',e.b]]){
  if(!p)continue;
  body+=text(documentTitle(e,p,slot),{bold:true},{center:true,keepNext:true});
  body+=marked(examPass(e,slot.toLowerCase()),examFont,spacing);
  body+=paragraph(referenceParts(p).map((part,i)=>runs(part,{...examFont,italic:i===1})).join(''),{...spacing,right:true,after:360});
  if(p.syntax&&!syntaxInQuestion(e))body+=text((e.lang==='va'?'Fragment per a l’anàlisi sintàctica: ':'Fragmento para análisis sintáctico: ')+p.syntax);
  if(p.glossary.length)body+=text(p.glossary.map(x=>x.entry+': '+x.meaning).join(' · '));
 }
 questions.forEach((q,i)=>{
  if(e.cvProfile&&i===0)return;
  body+=prompt(q,i);
  if(q.body)body+=q.parts?paragraph(q.parts.map(x=>runs(x.text,{...examFont,underline:x.underline})).join(''),answerLayout):text(q.body,{},answerLayout);
 });
 body+='<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1701" w:bottom="1417" w:left="1701" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>';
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
