import {defaultQuestions,freeProfile,syntaxInQuestion,examPass,words,assertExportReady,examQuestions,passageTitle} from './model.mjs';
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
function marked(p,props={size:26},layout={after:180},suffix=""){let at=0,all='';for(const [i,w] of words(p.text).entries()){all+=runs(p.text.slice(at,w.start),props)+run(w.word,{underline:p.marks.includes(i),...props});at=w.end;}all+=runs(p.text.slice(at),props)+suffix;return paragraph(all,layout);}
export function documentCourse(d){
 return (d.lang==='va'?'Grec ':'Griego ')+(d.course==='greek1'?'I':'II');
}
export function documentType(d){
 return (d.lang==='va'?{partial:'Examen parcial',final:'Examen final',review:'Repàs'}:{partial:'Examen parcial',final:'Examen final',review:'Repaso'})[d.type];
}
export function documentTitle(d,p,slot){
 return (d.b?(d.lang==='va'?'TEXT ':'TEXTO ')+slot+': ':'')+passageTitle(p);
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
  [[standard?type:e.title,e.unit].filter(Boolean).join(' '),standard?course:course+' · '+type],
  [va?'Nom i cognoms:':'Nombre y apellidos:',[(va?'Data:':'Fecha:'),e.date].filter(Boolean).join(' ')]
 ];
}
export function referenceParts(pass){
 const {author,work,reference,source}=pass.source;
 const credit=source?.provider==='first1k'?'First1KGreek':source?.provider==='perseus'?'Perseus':'';
 const tail=[reference,credit].filter(Boolean).join(', ');
 if(!author&&!work&&!tail)return [];
 return [' ('+(author||'')+(author&&(work||tail)?', ':''),work||'',(work&&tail?' ':'')+tail+')'];
}
const examFont={size:21,font:'Palatino Linotype'};
const spacing={before:40,line:240,justify:true};
// Both renderers consume the same paragraphs. Preserve manually edited questions.
export function printQuestions(e){
 const questions=examQuestions(e),slots=['a','b'].filter(s=>e[s]);
 const profile=e.cvProfile||(e.freeCommon&&slots.length?freeProfile(e,slots):null);
 const va=e.lang==='va',t=(es,val)=>va?val:es;
 const defaults=e.course==='greek2'&&!e.cvProfile?defaultQuestions(e.lang):[];
 const field=v=>v.trim()||'________________';
 const parts=text=>[{text}];
 const groups=[];
 function add(title,answers=[]){
  const heading=[{marker:true,text:(groups.length+1)+'. '}];
  heading.push(...(typeof title==='string'?parts(title):title));
  groups.push({heading,answers:answers.map((a,i)=>[{marker:true,text:String.fromCharCode(97+i)+'. '},...(typeof a==='string'?parts(a):a)])});
 }
 for(const [i,q] of questions.entries()){
  const original=e.questions[i];
  const standard=e.cvProfile||defaults.some(([kind,prompt,points])=>original.kind===kind&&original.prompt===prompt&&original.points===points&&!original.body);
  const fallback=()=>{
   add(q.prompt+' ('+q.points+' p.)');
   if(q.body)groups.at(-1).answers.push(q.parts||parts(q.body));
  };
  if(!standard){fallback();continue;}
  if(q.kind==='translation'){
   add(e.b?t('Traducción de uno de los dos textos. (5p.)','Traducció d’un dels dos textos. (5p.)'):t('Traducción del texto. (5p.)','Traducció del text. (5p.)'));
   continue;
  }
  if(!profile){fallback();continue;}
  const c=profile.common;
  if(['morph','syntax','morphosyntax'].includes(q.kind)){
   for(const kind of q.kind==='morphosyntax'?['morph','syntax']:[q.kind]){
    const morph=kind==='morph';
    if(!e.cvProfile&&!slots.every(s=>morph?e[s].decline:e[s].syntaxAlt)){fallback();continue;}
    const subject=morph?t('morfología','morfologia'):t('sintaxis','sintaxi');
    const title=t('Contesta una de las siguientes preguntas sobre ','Contesta una de les preguntes següents sobre ')+subject+(e.b?t(' correspondiente al texto traducido',' corresponent al text traduït'):'')+' (1p.):';
    add(title,slots.flatMap(s=>{
     const x=profile[s],suffix=e.b?' ('+s.toUpperCase()+')':'';
     const lines=morph?[t('Analiza morfológicamente ','Analisa morfològicament ')+field(x.analysis),'Declina '+field(x.decline)]:[field(x.syntax1),field(x.syntax2)];
     return lines.map(line=>line.replace(/\.$/u,'')+suffix+(/[?!]$/u.test(line)?'':'.'));
    }));
   }
  }else if(q.kind==='lex'){
   const roots=slots.flatMap(s=>[profile[s].etym1,profile[s].etym2]).filter(v=>v.trim());
   if(roots.length!==2||profile.derivationFormat!=='two-roots'){fallback();continue;}
   const reverse=parts(t('Indica de qué étimos griegos provienen las palabras subrayadas en la siguiente oración: ','Indica de quins ètims grecs provenen les paraules subratllades en l’oració següent: '));
   reverse.push(...field(c.reverse).split(/\[\[([\p{L}\p{M}·-]+)\]\]/gu).map((text,j)=>({text,italic:true,underline:j%2===1})));
   if(c.rootList.trim())reverse.push({text:t('\nListado de étimos: ','\nLlistat d’ètims: ')+c.rootList});
   add(t('Etimología. Elige una de estas dos cuestiones','Etimologia. Tria una d’estes dos qüestions')+(e.b?t(' sin importar el texto traducido',' independentment del text traduït'):'')+' (1p.):',[
    t('Escribe dos derivados etimológicos de ','Escriu dos derivats etimològics de ')+roots[0]+t(' y otros dos de ',' i dos més de ')+roots[1]+'.',reverse]);
  }else if(q.kind==='culture'||q.kind==='literature'){
   add([{text:'Redacta el tema de cultura '},{text:field(c.topic),italic:true},{text:t(' (1,5p.) y elige una de estas dos cuestiones breves (0,5p.):',' (1,5p.) i tria una d’estes dos qüestions breus (0,5p.):')}],[field(c.short1),field(c.short2)]);
  }else fallback();
 }
 return groups;
}

function headerXML(e){
 const borders=['top','left','bottom','right'].map(side=>'<w:'+side+' w:val="single" w:sz="4" w:space="'+1+'" w:color="auto"/>').join('');
 const bold={...examFont,bold:true};
 return examHeader(e).map(([left,right])=>{
  const tabs='<w:tab w:val="left" w:pos="6720"/>';
  return paragraph(runs(left,bold)+(right?'<w:r><w:tab/></w:r>'+runs(right,bold):''),{
   before:40,after:100,line:264,keepNext:true,extra:'<w:pBdr>'+borders+'</w:pBdr><w:tabs>'+tabs+'</w:tabs>'
  });
 }).join('');
}
export function documentXML(e){
 assertExportReady(e);
 let body=headerXML(e);
 const text=(value,props={},layout={})=>plain(value,{...examFont,...props},{...spacing,...layout});
 if(e.common)body+=text(e.common);
 for(const [slot,p] of [['A',e.a],['B',e.b]]){
  if(!p)continue;
  body+=text(documentTitle(e,p,slot),{bold:true},{center:true,after:20,keepNext:true});
  const credit=referenceParts(p).map((part,i)=>runs(part,{...examFont,italic:i===1})).join('');
  body+=marked(examPass(e,slot.toLowerCase()),examFont,{...spacing,before:200,after:160,line:480},credit);
  if(p.syntax&&!syntaxInQuestion(e))body+=text((e.lang==='va'?'Fragment per a l’anàlisi sintàctica: ':'Fragmento para análisis sintáctico: ')+p.syntax);
  if(p.glossary.length)body+=text(p.glossary.map(x=>x.entry+': '+x.meaning).join(' · '));
 }
 const rich=(parts,bold=false)=>parts.map(x=>runs(x.text,{...examFont,bold,italic:x.italic,underline:x.underline})).join('');
 for(const [i,{heading,answers}] of printQuestions(e).entries()){
  body+=paragraph(rich(heading,true),{...spacing,before:i?40:200,after:i>=3?40:100,keepNext:!!answers.length,ind:'<w:ind w:left="687" w:hanging="327"/>'});
  answers.forEach((parts,j)=>{
   body+=paragraph(rich(parts),{...spacing,after:i<3&&j===answers.length-1?100:40,ind:'<w:ind w:left="1064" w:hanging="344"/>'});
  });
 }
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
