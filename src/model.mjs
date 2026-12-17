import {validateTeacherReading,validateTeacherBundle,teacherMetadata} from './teacher-readings.mjs';
import {sourceProvider} from './library-source.mjs';
import {validateArchiveDocument,validateArchiveBundle} from './pau-archive.mjs';
import {commentarySample,cultureDefaults,targetsFor,reverseExample,cultureChoices,localizeCulture,validateCvProfile,cvQuestions,cvProfileErrors,makeCvProfile} from './pau-cv.mjs';
// Kibotos K01: domain model; no DOM and no dependency on the Latin bank.
export const SCHEMA='kibotos/v1';
export const KEY='kibotos:v1:workspace';
export const clone=x=>JSON.parse(JSON.stringify(x));
export const id=()=>globalThis.crypto.randomUUID();
export const searchKey=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/ς/g,'σ').trim();
export const exactKey=s=>String(s??'').normalize('NFC').replace(/\s+/gu,' ').trim();
export const words=s=>Array.from(String(s).matchAll(/[\p{Script=Greek}\p{M}]+(?:[’ʼ᾽'][\p{Script=Greek}\p{M}]*)?/gu),m=>({word:m[0],start:m.index,end:m.index+m[0].length}));
export const TAGS=["Primera declinación","Segunda declinación","Tercera declinación","Adjetivo de dos terminaciones","Adjetivo de tres terminaciones","Artículo","Pronombres","Comparativo","Superlativo","Presente","Imperfecto","Futuro","Aoristo","Aoristo sigmático","Aoristo temático","Perfecto","Pluscuamperfecto","Verbo contracto","Verbo en -μι","Voz media","Voz medio-pasiva","Voz pasiva","Subjuntivo","Optativo","Imperativo","Participio","Participio concertado","Participio atributivo","Participio predicativo","Genitivo absoluto","Infinitivo","Infinitivo concertado","Infinitivo no concertado","Infinitivo articular","Posición atributiva","Posición predicativa","Subordinada de relativo","Subordinada completiva","Subordinada temporal","Subordinada causal","Subordinada final","Subordinada consecutiva","Subordinada condicional","Subordinada concesiva","Construcción con ἄν","Optativo oblicuo","Declinación contracta","Declinación ática","Dual","Tema en oclusiva","Tema en líquida","Tema en nasal","Tema en sigma","Tema en vocal o diptongo","Adjetivo irregular","Pronombre relativo","Pronombre interrogativo","Pronombre indefinido","Pronombre reflexivo","Pronombre demostrativo","Pronombre personal","Numeral","Aoristo radical atemático","Aoristo de líquidas o nasales","Aoristo en -κ-","Aoristo pasivo en -θη-","Aoristo pasivo en -η-","Futuro contracto","Perfecto medio-pasivo","Aumento","Reduplicación","Participio de presente","Participio de aoristo","Participio de futuro","Participio de perfecto","Infinitivo de presente","Infinitivo de aoristo","Infinitivo de futuro","Infinitivo de perfecto","Nominativo sujeto","Nominativo atributo","Vocativo","Acusativo de objeto directo","Acusativo de extensión","Acusativo de relación","Doble acusativo","Genitivo posesivo","Genitivo partitivo","Genitivo de comparación","Genitivo regido","Dativo de objeto indirecto","Dativo de instrumento","Dativo de interés","Dativo de posesión","Complemento agente","Preposición con acusativo","Preposición con genitivo","Preposición con dativo","Predicativo","Aposición","Artículo sustantivador","Participio sustantivado","Participio final","Participio temporal","Participio causal","Participio concesivo","Participio condicional","Participio completivo","Acusativo con infinitivo","Infinitivo complementario","Infinitivo consecutivo","Infinitivo final","Optativo potencial","Subjuntivo eventual","Subjuntivo exhortativo","Condicional real","Condicional eventual","Condicional potencial","Condicional irreal","Interrogativa indirecta","Discurso indirecto","Correlación μέν… δέ","Coordinación copulativa","Coordinación adversativa","Elipsis","Crasis","Elisión"];
const ensure=(condition,message)=>{if(!condition)throw Error(message);};
const str=(s,max=200000)=>typeof s==='string'&&s.length<=max;
// Legacy bank labels are registered, not certified ratifications. A documentary
// first-pass label is pending even if it has an exact textual anchor.
export function grammarTagState(tag){
 if(tag.reviewStatus==='teacher-ratified')return 'ratified';
 if(tag.reviewStatus==='audited')return 'audited';
 if(tag.reviewStatus===undefined||tag.reviewStatus==='registered')return 'registered';
 return 'pending';
}
export function grammarTagRanges(text,tag){
 if(Array.isArray(tag.ranges)&&tag.ranges.length){
  let previous=-1;
  for(const r of tag.ranges){
   if(!r||!Number.isSafeInteger(r.start)||!Number.isSafeInteger(r.end)||r.start<0||r.end<=r.start||r.start<previous||typeof r.text!=='string'||text.slice(r.start,r.end)!==r.text||r.end>text.length)return null;
   previous=r.end;
  }
  if(!tag.ranges.some(r=>r.start===tag.start&&r.end===tag.end&&r.text===tag.evidence))return null;
  return tag.ranges;
 }
 if(Number.isSafeInteger(tag.start)&&Number.isSafeInteger(tag.end)&&tag.start>=0&&tag.end>tag.start&&text.slice(tag.start,tag.end)===tag.evidence)return [{start:tag.start,end:tag.end,text:tag.evidence}];
 // Resolve only a unique legacy occurrence; never choose among repeated forms.
 if(tag.start===undefined&&tag.end===undefined&&typeof tag.evidence==='string'){
  const positions=evidenceLocations(text,tag.evidence);
  if(positions.length===1)return [{...positions[0],text:tag.evidence}];
 }
 return null;
}
export const isLiterary=t=>t.genre==='poetry'||t.pau?.purpose==='commentary';
export const isTranslationEligible=t=>!isLiterary(t)&&(t.origin!=='teacher'||t.teacherReading?.scope==='translation-candidate');
// Imported Word witnesses retain literal underlines even when only part of
// a Greek token was underlined. Only whole tokens become exam marks.
export function docxMarks(text,ranges){
 const ordered=[...ranges].sort((a,b)=>a.start-b.start||a.end-b.end),merged=[];
 for(const r of ordered){const last=merged.at(-1);if(last&&r.start<=last.end)last.end=Math.max(last.end,r.end);else merged.push({start:r.start,end:r.end});}
 const result=[];let j=0;
 for(const [i,w] of words(text).entries()){
  while(j<merged.length&&merged[j].end<=w.start)j++;
  if(merged[j]&&merged[j].start<=w.start&&merged[j].end>=w.end)result.push(i);
 }
 return result;
}
export function validateDocxImport(t){
 const m=t.docxImport,d=m?.document;
 ensure(t.origin==='own'&&m?.schema==='kibotos/docx-reading/v1'&&d&&str(d.filename,500)&&/\.docx$/iu.test(d.filename)&&Number.isSafeInteger(d.bytes)&&d.bytes>0&&d.bytes<=16*1024*1024&&/^[a-f0-9]{64}$/.test(d.sha256)&&d.redistribution==='local-only'&&/^[a-f0-9]{64}$/.test(m.textSha256),'Procedencia Word inválida.');
 const number=n=>Number.isSafeInteger(n)&&n>=1&&n<=10000;
 ensure(Array.isArray(m.paragraphs)&&m.paragraphs.length>=1&&m.paragraphs.length<=5000&&m.paragraphs.every((n,i)=>number(n)&&(i===0||n===m.paragraphs[i-1]+1)),'Párrafos de origen Word inválidos.');
 let last=0;
 ensure(Array.isArray(m.underlines)&&m.underlines.length<=20000&&m.underlines.every(r=>{const ok=r&&Number.isSafeInteger(r.start)&&Number.isSafeInteger(r.end)&&r.start>=last&&r.end>r.start&&r.end<=t.text.length&&r.text===t.text.slice(r.start,r.end);if(ok)last=r.end;return ok;}),'Subrayados Word sin ancla literal.');
 ensure(Array.isArray(m.marks)&&JSON.stringify(m.marks)===JSON.stringify(docxMarks(t.text,m.underlines)),'Marcas Word incongruentes.');
 ensure(Array.isArray(m.glossary)&&m.glossary.length<=5000&&m.glossary.every(x=>x&&str(x.entry,500)&&x.entry.trim()&&words(x.entry).length&&str(x.meaning,4000)&&x.meaning.trim()),'Glosas Word inválidas.');
 const selected=new Set(m.paragraphs);
 for(const rows of [m.glossaryParagraphs,m.questionParagraphs]){
  ensure(Array.isArray(rows)&&rows.length<=5000&&rows.every(r=>{const ok=r&&number(r.number)&&!selected.has(r.number)&&str(r.text)&&r.text.trim();if(ok)selected.add(r.number);return ok;}),'Párrafos docentes Word incongruentes.');
 }
 ensure(Array.isArray(m.ignoredGlosses)&&m.ignoredGlosses.length<=20000&&m.ignoredGlosses.every(r=>r&&number(r.number)&&str(r.text)&&r.text.trim()&&m.glossaryParagraphs.some(p=>p.number===r.number&&p.text.includes(r.text))),'Líneas de glosa pendientes inválidas.');
 ensure(str(m.syntax,10000)&&(!m.syntax||t.text.includes(m.syntax)),'Fragmento sintáctico Word no literal.');
 return m;
}
export function validateText(t){
 ensure(t&&str(t.id,400)&&t.id&&str(t.title,400)&&t.title.trim()&&str(t.text)&&words(t.text).length>0,'Ficha griega inválida.');
 ensure(['own','library','pau','teacher'].includes(t.origin)&&str(t.author,400)&&str(t.work,400)&&str(t.reference,600),'Procedencia inválida.');
 ensure(['B','M','A','?'].includes(t.difficulty)&&Array.isArray(t.tags)&&t.tags.every(a=>a&&TAGS.includes(a.concept)&&str(a.evidence,1000)&&a.evidence.trim()&&t.text.includes(a.evidence)&&((a.start===undefined&&a.end===undefined)||(Number.isSafeInteger(a.start)&&Number.isSafeInteger(a.end)&&a.start>=0&&a.end>a.start&&t.text.slice(a.start,a.end)===a.evidence))),'Etiquetas sin evidencia válida.');
 ensure(t.tags.every(a=>a.ranges===undefined||(Array.isArray(a.ranges)&&a.ranges.length>=1&&a.ranges.length<=100&&grammarTagRanges(t.text,a)!==null)),'Rangos de evidencia inválidos.');
 if(t.genre!==undefined)ensure(['prose','poetry','unknown'].includes(t.genre),'Género inválido.');
 if(t.origin==='library')ensure(t.source&&str(t.source.urn,600)&&t.source.urn.startsWith('urn:cts:greekLit:')&&str(t.source.url,2000)&&sourceProvider(t.source)!==null&&str(t.source.license,300)&&t.source.license&&str(t.source.edition,600),'Fuente bibliográfica incompleta.');
 if(t.origin==='pau')ensure(t.pau&&str(t.pau.region,100)&&t.pau.region.trim()&&Number.isInteger(t.pau.year)&&t.pau.year>=1990&&t.pau.year<=2100&&str(t.pau.session,100)&&t.pau.session.trim()&&str(t.pau.source,2000)&&t.pau.source.trim(),'Convocatoria PAU incompleta.');
 if(t.origin==='teacher')validateTeacherReading(t.teacherReading,t);
 if(t.docxImport!==undefined)validateDocxImport(t);
 return t;
}
export function makeText(values){return validateText({id:id(),title:'',text:'',author:'',work:'',reference:'',origin:'own',difficulty:'?',tags:[],createdAt:new Date().toISOString(),...clone(values)});}
// The original schemas remain readable; only Greek II can be created or edited.
export function assertActiveGreek2(document){
 ensure(document?.course==='greek2','Documento histórico de Griego I: sólo consulta y exportación.');
 return document;
}
export function blankExam(course='greek2',lang='es'){
 assertActiveGreek2({course});
 const questions=[['translation','Traducción del texto',5],['morph','Análisis morfológico de las palabras subrayadas',1],['syntax','Análisis sintáctico',1],['lex','Etimología',1],['literature','Cultura',2]];
 const va={translation:'Traducció del text',morph:'Anàlisi morfològica de les paraules subratllades',lex:'Etimologia',syntax:'Anàlisi sintàctica',literature:'Cultura'};
 if(lang==='va')for(const q of questions)q[1]=va[q[0]];
 return {id:id(),course,title:lang==='va'?'Examen de Grec II':'Examen de Griego II',lang,type:'partial',date:'',unit:'',a:null,b:null,questions:questions.map(([kind,prompt,points])=>({kind,prompt,points,body:''})),common:'',createdAt:new Date().toISOString()};
}
// Model selection starts a new independent document, never rewrites another.
export function createExamForModel(mode='',lang='es'){
 const e=blankExam('greek2',lang);
 if(mode!==''){e.cvProfile=makeCvProfile(mode);e.cvProfile.common=cultureDefaults(lang);}
 return validateExam(e);
}
export const passageTitle=p=>p.editorialTitle||p.source.title;
export function validatePassage(p){
 if(p===null)return;
 validateText(p.source);
 if(p.editorialTitle!==undefined)ensure(str(p.editorialTitle,400)&&p.editorialTitle.trim(),'Título editorial inválido.');
 ensure(str(p.text)&&words(p.text).length>0&&Array.isArray(p.marks)&&p.marks.every(i=>Number.isSafeInteger(i)&&i>=0&&i<words(p.text).length)&&new Set(p.marks).size===p.marks.length,'Marcas de texto inválidas.');
 ensure(Array.isArray(p.glossary)&&p.glossary.every(x=>x&&str(x.entry,500)&&x.entry.trim()&&str(x.meaning,4000)&&x.meaning.trim()),'Glosario inválido.');
 for(const k of ['decline','secondRoot'])ensure(p[k]===undefined||words(p.text).some(w=>w.word===p[k]),'Forma ajena al pasaje.');
 ensure(p.syntaxAlt===undefined||str(p.syntaxAlt,10000)&&p.text.includes(p.syntaxAlt),'Segunda construcción ajena al pasaje.');
 ensure(p.etym===undefined||p.etym===''||words(p.text).some(w=>w.word===p.etym),'Étimo ajeno al texto.');
 ensure(str(p.syntax,10000)&&(!p.syntax||p.text.includes(p.syntax)),'Fragmento sintáctico no presente en el texto.');
}
export function validateExam(e){
 ensure(e&&str(e.id,400)&&e.id&&['greek1','greek2'].includes(e.course)&&str(e.title,400)&&str(e.date,30)&&str(e.unit,100)&&['es','va'].includes(e.lang)&&['partial','final','review'].includes(e.type)&&str(e.common,20000)&&Array.isArray(e.questions)&&e.questions.length>0&&e.questions.length<=30,'Examen inválido.');
 ensure(e.questions.every(q=>q&&str(q.kind,60)&&str(q.prompt,2000)&&str(q.body,20000)&&typeof q.points==='number'&&Number.isFinite(q.points)&&q.points>=0&&q.points<=10),'Preguntas inválidas.');
 if(e.freeCommon)validateCvProfile({...makeCvProfile(),common:e.freeCommon});
 validatePassage(e.a);validatePassage(e.b);if(e.cvProfile){ensure(e.course==='greek2','Perfil exclusivo de Griego II.');validateCvProfile(e.cvProfile);}return e;
}
export function passage(t){validateText(t);const d=t.docxImport;return {source:clone(t),text:t.text,marks:d?[...d.marks]:[],glossary:d?clone(d.glossary):[],syntax:d?.syntax||''};}
export function replacePassageText(p,text){
 ensure(words(text).length>0,'El texto debe contener griego.');
 if(p.text!==text){delete p.etym;delete p.decline;delete p.secondRoot;delete p.syntaxAlt;p.text=text;p.marks=[];p.syntax='';p.glossary=[];}
 return p;
}
export function balanceRoots(e){
 const p=e.cvProfile;
 if(!p||!e.a||p.derivationFormat!=='two-roots')return;
 const q=p.a;
 if(e.b){
  if(p.autoRoot&&p.autoRoot===q.etym2&&p.b.etym1)q.etym2='';
  delete p.autoRoot;
 }else if(q.etym1&&!q.etym2){
  const t=targetsFor(e.a,e.lang);
  if(t)q.etym2=p.autoRoot=q.etym1===t.etym2?t.etym1:t.etym2;
 }
}
export function suggestQuestions(e,slot){
 const pass=e[slot],p=e.cvProfile,t=targetsFor(pass,e.lang);
 if(!p)e.freeCommon??=cultureDefaults(e.lang);
 if(!t)return;
 const other=slot==='a'?'b':'a';
 const c=p?p.common:e.freeCommon;
 if(!c.commentary&&!c.commentaryRef&&!e[other])Object.assign(c,commentarySample);
 if(!p){
  pass.decline||=t.decline;
  pass.syntaxAlt||=t.fragmentAlt;
  pass.secondRoot||=t.etym2;
  if(!pass.marks.length)pass.marks=[words(pass.text).findIndex(w=>w.word.normalize('NFC')===t.analysis.normalize('NFC'))];
  pass.syntax||=t.fragment;
  pass.etym||=e[other]?.etym===t.etym1?t.etym2:t.etym1;
  return;
 }
 const q=p[slot];
 for(const k of ['analysis','decline','syntax1','syntax2'])q[k]||=t[k];
 const used=[p[other].etym1,other==='a'&&p.autoRoot===p.a.etym2?'':p[other].etym2].filter(Boolean);
 if(!q.etym1&&!q.etym2&&used.length<2)q.etym1=used.includes(t.etym1)?t.etym2:t.etym1;
 balanceRoots(e);
}
export function examPass(e,slot){
 const pass=e[slot],q=e.cvProfile?.[slot]||(!e.cvProfile&&pass?.decline&&e.questions.some(x=>x.kind==='morph'&&!x.body)?{analysis:'',decline:pass.decline}:null);
 if(!q||!pass)return pass;
 const targets=[q.analysis,q.decline].flatMap(v=>words(v).map(w=>w.word.normalize('NFC')));
 const marks=new Set(pass.marks);
 words(pass.text).forEach((w,i)=>{if(targets.includes(w.word.normalize('NFC')))marks.add(i);});
 return {...pass,marks:[...marks]};
}
export function syntaxInQuestion(e){
 return !e.cvProfile&&[e.a,e.b].some(p=>p?.etym!==undefined)&&e.questions.some(q=>q.kind==='syntax'&&!q.body);
}
function freeAlternatives(e,options){
 const profile=makeCvProfile('teacher-gr2');
 profile.common=e.freeCommon;
 for(const slot of options){
  const p=e[slot],q=profile[slot],tokens=words(p.text);
  q.analysis=p.marks.map(i=>tokens[i].word).join(', ');
  q.decline=p.decline||'';
  const ask=v=>v?(e.lang==='va'?'Analisa sintàcticament «':'Analiza sintácticamente «')+v+'».':'';
  q.syntax1=ask(p.syntax);q.syntax2=ask(p.syntaxAlt);
  q.etym1=p.etym||'';
  if(options.length===1)q.etym2=p.secondRoot||'';
 }
 return cvQuestions({...e,cvProfile:profile});
}
export function examQuestions(e){
 if(e.cvProfile)return cvQuestions(e);
 const va=e.lang==='va',options=['a','b'].filter(s=>e[s]);
 const choices=e.freeCommon?freeAlternatives(e,options):[];
 return e.questions.map(q=>{
  if(q.body||!options.length)return q;
  const alt=choices.find(x=>x.kind===(q.kind==='literature'?'culture':q.kind));
  if(alt&&(q.kind==='literature'||q.kind==='translation'||options.every(s=>q.kind==='morph'?e[s].decline:q.kind==='syntax'?e[s].syntaxAlt:e[s].etym&&(e.b||e[s].secondRoot))))return {...q,body:alt.body,parts:alt.parts};
  const items=options.flatMap(s=>{
   const p=e[s],tokens=words(p.text);
   const v=q.kind==='syntax'&&syntaxInQuestion(e)&&p.syntax?'«'+p.syntax+'»':q.kind==='lex'?p.etym:q.kind==='morph'?p.marks.map(i=>tokens[i].word).join(', '):'';
   return v?[e.b?v+' ('+s.toUpperCase()+')':v]:[];
  });
  if(!items.length)return q.kind==='morph'?{...q,prompt:q.prompt.replace(/ de las palabras subrayadas| de les paraules subratllades/u,'')}:q;
  const lead=q.kind==='syntax'?(va?'Analisa sintàcticament ':'Analiza sintácticamente '):q.kind==='lex'?(va?'Escriu dos derivats moderns de ':'Escribe dos derivados modernos de '):(va?'Analisa ':'Analiza ');
  return {...q,body:lead+items.join(' o ')+'.'};
 });
}
export function total(e){return Math.round(examQuestions(e).reduce((n,q)=>n+q.points,0)*100)/100;}
export function assertExportReady(e){validateExam(e);ensure(e.a&&total(e)===10,'Se necesita un texto A y una puntuación total de 10.');if(syntaxInQuestion(e))for(const p of [e.a,e.b])if(p?.etym!==undefined){
  ensure(p.syntax&&words(p.syntax).length&&words(p.syntax).length<words(p.text).length,'Selecciona una palabra o construcción para sintaxis.');
  if(e.questions.some(q=>q.kind==='lex'&&!q.body))ensure(p.etym,'Elige un étimo del pasaje.');
  if(e.questions.some(q=>q.kind==='morph'&&!q.body))ensure(p.marks.length,'Subraya una forma para morfología.');
 }
 if(!e.cvProfile&&e.freeCommon){
  const auto=k=>e.questions.some(q=>q.kind===k&&!q.body);
  if(auto('literature')){
   const {topic,short1,short2}=e.freeCommon;
   ensure(topic.trim()&&short1.trim()&&short2.trim()&&exactKey(short1)!==exactKey(short2),'Elige un tema y dos cuestiones breves distintas.');
  }
  if(auto('lex')&&e.a.etym&&(e.b?.etym||!e.b&&e.a.secondRoot)){
   ensure(e.a.etym!==(e.b?e.b.etym:e.a.secondRoot),'Selecciona dos étimos distintos.');
   ensure(examQuestions(e).find(q=>q.kind==='lex'&&q.parts)?.parts.filter(x=>x.underline).length>=2,'Subraya los helenismos con dobles corchetes.');
  }
  if(auto('syntax'))for(const p of [e.a,e.b])if(p?.syntaxAlt)ensure(p.syntax!==p.syntaxAlt&&words(p.syntaxAlt).length<words(p.text).length,'Elige construcciones distintas.');
 }
 const errors=cvProfileErrors(e);ensure(!errors.length,errors.join(' '));return e;}
export function emptyState(){return {schema:SCHEMA,texts:[],exam:blankExam(),versions:[],uses:[],collections:[],pauDocuments:[]};}
export function validateState(s){
 ensure(s&&s.schema===SCHEMA&&Array.isArray(s.texts)&&Array.isArray(s.versions)&&Array.isArray(s.uses)&&Array.isArray(s.collections),'Copia incompatible con Kibotos K01.');
 if(s.pauDocuments!==undefined){ensure(Array.isArray(s.pauDocuments),'Archivo PAU inválido.');s.pauDocuments.forEach(validateArchiveDocument);ensure(new Set(s.pauDocuments.map(d=>d.id)).size===s.pauDocuments.length,'Documentos duplicados.');}
 s.texts.forEach(validateText);ensure(new Set(s.texts.map(t=>t.id)).size===s.texts.length,'Identificadores duplicados.');
 validateExam(s.exam);
 for(const a of [...s.versions,...s.uses]){ensure(a&&str(a.id,400)&&a.id&&str(a.date,40)&&!Number.isNaN(Date.parse(a.date)),'Registro inválido.');validateExam(a.exam);}
 for(const a of s.uses)if(a.academic!==undefined)validateUseMetadata(a.academic);
 for(const rows of [s.versions,s.uses])ensure(new Set(rows.map(a=>a.id)).size===rows.length,'Identificadores de historial duplicados.');
 for(const c of s.collections)ensure(c&&str(c.id,400)&&str(c.title,100)&&Array.isArray(c.members)&&c.members.every(x=>str(x,400)),'Colección inválida.');
 return s;
}
export function findDuplicate(texts,t){return texts.find(x=>x.id!==t.id&&exactKey(x.text)===exactKey(t.text));}
// Documentary identity is not textual identity. Keep independent editions,
// references, exam sessions and options, even when their Greek is identical.
export function documentaryIdentity(t){
 if(t.docxImport)return JSON.stringify(['docx',t.docxImport.document.sha256,t.docxImport.paragraphs]);
 if(t.origin==='teacher')return JSON.stringify(['teacher',t.teacherReading.document.id,t.teacherReading.key]);
 if(t.origin==='library')return JSON.stringify(['library',t.source.urn,t.source.url,t.reference,exactKey(t.text)]);
 if(t.origin==='pau')return JSON.stringify(['pau',t.pau.region,t.pau.year,t.pau.session,t.pau.documentId||t.pau.source,t.pau.option||t.reference,t.pau.purpose||'translation',t.pau.option?'':exactKey(t.text)]);
 return null;
}
export function findImportDuplicate(texts,t){const key=documentaryIdentity(t);return key?texts.find(x=>x.id!==t.id&&documentaryIdentity(x)===key):findDuplicate(texts,t);}
export function addText(s,t){validateText(t);ensure(!s.texts.some(x=>x.id===t.id),'Identificador existente.');const same=findImportDuplicate(s.texts,t);if(same)throw Error('Ficha o testimonio ya presente: '+same.title);s.texts.push(clone(t));return t;}
// Exact groups and loose orthographic comparison are informational only.
export function witnessGroups(texts){
 const exact=new Map(),loose=new Map();
 const put=(map,key,t)=>{if(!map.has(key))map.set(key,[]);map.get(key).push(t);};
 for(const t of texts){put(exact,exactKey(t.text),t);put(loose,searchKey(t.text).replace(/[^\p{L}\p{N}\s]/gu,'').replace(/\s+/gu,' ').trim(),t);}
 return {exact,loose,related(t){const literal=(exact.get(exactKey(t.text))||[]).filter(x=>x.id!==t.id);const other=(loose.get(searchKey(t.text).replace(/[^\p{L}\p{N}\s]/gu,'').replace(/\s+/gu,' ').trim())||[]).filter(x=>x.id!==t.id&&exactKey(x.text)!==exactKey(t.text));return {literal,variants:other};}};
}
// Idempotent import: preserve identifiers, teacher labels and other witnesses.
// A different reading of the same reference is a separate textual witness.
export function importLibraryReferences(s,items){
 const result={added:0,existing:0,updatedScope:0};const draft=clone(s.texts);
 for(const t of items){validateText(t);ensure(t.origin==='library','Se esperaba una referencia bibliográfica.');const old=draft.find(x=>documentaryIdentity(x)===documentaryIdentity(t));
  if(old){result.existing++;const scope=t.source.curriculumScope;if(scope&&!old.source.curriculumScope){old.source.curriculumScope=clone(scope);result.updatedScope++;}continue;}
  ensure(!draft.some(x=>x.id===t.id),'Identificador existente.');draft.push(clone(t));result.added++;
 }
 s.texts=draft;return result;
}
// JS UTF-16 offsets preserve the exact polytonic source; no accent folding.
export function evidenceLocations(text,evidence){const found=[];if(typeof evidence!=='string'||!evidence.trim())return found;for(let from=0;;){const start=text.indexOf(evidence,from);if(start<0)break;found.push({start,end:start+evidence.length});from=start+1;}return found;}
export function anchorEvidence(text,concept,evidence,occurrence){const locations=evidenceLocations(text,evidence);ensure(TAGS.includes(concept)&&locations.length,'Evidencia literal no encontrada.');ensure(Number.isInteger(occurrence)&&occurrence>=0&&occurrence<locations.length,'Selecciona una ocurrencia concreta.');return {concept,evidence,...locations[occurrence]};}
export function updateText(s,t){validateText(t);const i=s.texts.findIndex(x=>x.id===t.id);ensure(i>=0,'Ficha no encontrada.');const old=s.texts[i];ensure(old.origin===t.origin&&JSON.stringify(old.docxImport)===JSON.stringify(t.docxImport),'No puede cambiarse la procedencia.');if(old.origin!=='own'||old.docxImport)for(const k of ['text','author','work','reference','source','pau','genre','teacherReading'])ensure(JSON.stringify(old[k])===JSON.stringify(t[k]),'El testimonio original es inmutable; crea una adaptación propia.');if(t.origin==='own'&&old.text!==t.text)ensure(!findDuplicate(s.texts,t),'Texto idéntico ya presente.');s.texts[i]=clone(t);}
export function queryTexts(texts,{query='',author='',origin='',tag='',difficulty='',includePending=false}={}){
 const q=searchKey(query);return texts.filter(t=>(!author||t.author===author)&&(!origin||t.origin===origin)&&(!tag||t.tags.some(x=>x.concept===tag&&(includePending||grammarTagState(x)!=='pending')))&&(!difficulty||t.difficulty===difficulty)&&(!q||searchKey([t.title,t.author,t.work,t.reference,t.text,...t.tags.map(a=>a.concept)].join(' ')).includes(q)));
}
// A draft's identity and its document's identity are deliberately different.
// The document key excludes control locks, internal IDs and timestamps;
// it includes all fields that are rendered, including both exact passages.
export function examDocumentKey(e){
 const visiblePass=p=>p&&({title:passageTitle(p),text:p.text,marks:[...p.marks].sort((a,b)=>a-b),syntax:p.syntax,glossary:p.glossary.map(g=>[g.entry,g.meaning]),reference:[p.source.author,p.source.work,p.source.reference],source:p.source.source?[p.source.source.urn,p.source.source.edition,p.source.source.license,p.source.source.url]:null});
 return JSON.stringify([e.course,e.title,e.lang,e.type,e.date,e.unit,e.common,visiblePass(e.a),visiblePass(e.b),!!e.cvProfile,examQuestions(e).map(q=>[q.prompt,q.points,q.body,q.parts])]);
}
const draftKey=e=>{const {id,createdAt,...content}=e;return JSON.stringify(content);};
export function archiveExam(s,exam){
 validateExam(exam);
 const previous=s.versions.find(v=>draftKey(v.exam)===draftKey(exam));
 if(previous)return previous;
 const a={id:id(),date:new Date().toISOString(),exam:clone(exam)};s.versions.unshift(a);return a;
}
export function saveVersion(s){return archiveExam(s,s.exam);}
export function archiveLegacyDraft(s){
 ensure(s.exam.course==='greek1','No hay borrador histórico de Griego I.');
 const original=s.exam;archiveExam(s,original);s.exam=blankExam('greek2',original.lang);return s.exam;
}
export function restoreVersion(s,versionId){const a=s.versions.find(x=>x.id===versionId);ensure(a,'Versión no encontrada.');assertActiveGreek2(a.exam);saveVersion(s);s.exam={...clone(a.exam),id:id()};return s.exam;}
function validAcademicDate(v){
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
 const d=new Date(v+'T00:00:00Z');return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===v;
}
export function validateUseMetadata(a){
 ensure(a&&typeof a==='object'&&str(a.title,400)&&a.title.trim()&&validAcademicDate(a.date)&&['partial','final','review'].includes(a.type)&&str(a.unit,100),'Datos académicos inválidos.');
 return a;
}
export function useMetadata(a){return a.academic||{title:a.exam.title,type:a.exam.type,date:validAcademicDate(a.exam.date)?a.exam.date:a.date.slice(0,10),unit:a.exam.unit};}
export function updateUseMetadata(s,useId,metadata){
 const a=s.uses.find(x=>x.id===useId);ensure(a,'Uso no encontrado.');
 a.academic=clone(validateUseMetadata(metadata));return a;
}
export function markUsed(s,now=new Date().toISOString()){
 assertActiveGreek2(s.exam);assertExportReady(s.exam);ensure(typeof now==='string'&&!Number.isNaN(Date.parse(now)),'Fecha de registro inválida.');
 const a={id:id(),date:now,exam:clone(s.exam)},key=examDocumentKey(a.exam),meta=useMetadata(a);
 const existing=s.uses.find(u=>examDocumentKey(u.exam)===key&&useMetadata(u).date===meta.date&&useMetadata(u).type===meta.type);
 if(existing)return existing;
 s.uses.unshift(a);return a;
}
export function isDocumentUsed(s,e){const key=examDocumentKey(e);return s.uses.some(u=>examDocumentKey(u.exam)===key);}
export function usesOf(s,t){const literal=exactKey(t.text);return s.uses.filter(a=>[a.exam.a,a.exam.b].some(p=>p&&(p.source.id===t.id||exactKey(p.text)===literal||exactKey(p.source.text)===literal)));}
export function filterExamHistory(records,{query='',course='',type='',dateFrom='',dateTo='',academic=false}={}){
 const q=searchKey(query);
 return records.filter(a=>{
  const e=a.exam,meta=academic?useMetadata(a):{title:e.title,type:e.type,date:a.date.slice(0,10),unit:e.unit};
  const text=[meta.title,meta.unit,e.title,e.unit,...[e.a,e.b].filter(Boolean).flatMap(p=>[passageTitle(p),p.source.title,p.source.author,p.source.work,p.source.reference,p.text])].join(' ');
  return (!course||e.course===course)&&(!type||meta.type===type)&&(!dateFrom||meta.date>=dateFrom)&&(!dateTo||meta.date<=dateTo)&&(!q||searchKey(text).includes(q));
 }).sort((a,b)=>(academic?useMetadata(b).date: b.date).localeCompare(academic?useMetadata(a).date:a.date)||b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}
export function head(s){return searchKey(String(s).split(/[,+]/)[0].replace(/\s*\([^)]*\).*/u,''));}
export function requiredStart(unit){if(unit==='Básicas')return 0;if(unit==='Preposiciones')return 4;const ns=String(unit).match(/\d+/g);return ns?Math.max(...ns.map(Number)):Infinity;}
export function requiredAt(rows,unit){const n=requiredStart(unit);return Number.isFinite(n)?rows.filter(r=>requiredStart(r.unit)<=n):[];}
export function lookupLexicon(rows,query){const q=searchKey(query);if(!q)return [];const found=rows.filter(r=>searchKey(r.entry).includes(q)||searchKey(r.meaning).includes(q));const seen=new Set();return found.filter(r=>{const k=exactKey(r.entry)+'\u0000'+exactKey(r.meaning);if(seen.has(k))return false;seen.add(k);return true;}).sort((a,b)=>Number(head(b.entry)===q)-Number(head(a.entry)===q));}

export function setLanguage(e,lang){
 assertActiveGreek2(e);if(e.lang===lang)return e;
 const old=blankExam(e.course,e.lang),next=blankExam(e.course,lang);
 if(e.title===old.title)e.title=next.title;
 for(const q of e.questions){const a=old.questions.find(x=>x.kind===q.kind),b=next.questions.find(x=>x.kind===q.kind);if(a&&b&&q.prompt===a.prompt)q.prompt=b.prompt;}
 if(e.cvProfile){
  if(e.cvProfile.common.reverse===reverseExample(e.lang))e.cvProfile.common.reverse=reverseExample(lang);
  for(const slot of ['a','b']){
   const t=targetsFor(e[slot],e.lang);
   for(const k of ['syntax1','syntax2'])if(t&&e.cvProfile[slot][k]===t[k])e.cvProfile[slot][k]=targetsFor(e[slot],lang)[k];
  }
 }
 if(e.freeCommon){
  localizeCulture(e.freeCommon,e.lang,lang);
  if(e.freeCommon.reverse===reverseExample(e.lang))e.freeCommon.reverse=reverseExample(lang);
 }
 if(e.cvProfile)localizeCulture(e.cvProfile.common,e.lang,lang);
 e.lang=lang;return e;
}
export function etymologyCandidates(units,limit){
 const max=requiredStart(limit),seen=new Set(),out=[];
 if(!Number.isFinite(max))return out;
 for(const rows of units.slice(0,max))for(const [entry,derivatives] of rows){
  const key=head(entry);if(!key||seen.has(key)||String(derivatives).split(',').filter(x=>x.trim()).length<2)continue;
  seen.add(key);out.push(entry);
 }return out;
}

export function importPauArchive(s,bundle){
 validateArchiveBundle(bundle);
 const draft=clone(s),result={documents:0,passages:0,existing:0};
 draft.pauDocuments??=[];
 for(const d of bundle.documents){
  const old=draft.pauDocuments.find(x=>x.id===d.id);
  if(old){ensure(JSON.stringify(old)===JSON.stringify(d),'El documento ya existe con datos diferentes; no se ha sobrescrito.');result.existing++;}
  else{draft.pauDocuments.push(clone(d));result.documents++;}
  for(const p of d.passages){
   const key='pau:'+d.id.slice(7)+':'+p.purpose+':'+p.option;
   const prior=draft.texts.find(x=>x.id===key);
   if(prior){ensure(prior.text===p.text&&prior.pau?.documentId===d.id,'Conflicto de testimonio PAU.');continue;}
   const t=makeText({id:key,title:p.title,author:p.author,work:p.work,reference:p.reference,text:p.text,tags:(p.evidences||[]).map(e=>({...e,reviewStatus:e.reviewStatus||'documentary-pending'})),origin:'pau',genre:p.genre,pau:{region:d.region,year:d.year,session:d.session,source:d.source.portal,documentId:d.id,option:p.option,purpose:p.purpose,page:p.page}});
   addText(draft,t);result.passages++;
  }
 }
 validateState(draft);s.texts=draft.texts;s.pauDocuments=draft.pauDocuments;return result;
}

export function importTeacherReadings(s,bundle){
 validateTeacherBundle(bundle);
 const draft=clone(s),result={added:0,existing:0,candidates:0,context:0,mixed:0};
 for(const p of bundle.readings){
  const metadata=teacherMetadata(bundle.document,p);
  const t=makeText({id:'teacher:'+bundle.document.sha256+':'+p.key,origin:'teacher',genre:p.genre,title:p.title,author:p.author,work:p.work,reference:p.reference,text:p.text,teacherReading:metadata});
  const old=draft.texts.find(x=>documentaryIdentity(x)===documentaryIdentity(t));
  if(old){ensure(old.text===t.text&&old.author===t.author&&old.work===t.work&&old.reference===t.reference&&JSON.stringify(old.teacherReading)===JSON.stringify(t.teacherReading),'Conflicto en el documento docente; no se ha sobrescrito.');result.existing++;}
  else{addText(draft,t);result.added++;}
  result[p.scope==='translation-candidate'?'candidates':p.scope==='context-with-translation'?'context':'mixed']++;
 }
 validateState(draft);s.texts=draft.texts;return result;
}

 // RC1 fixtures had no durable seed flag. Never silently remove them.
 // Exact payload (except identity and creation time), no edits, no reference
 // in any exam, collection, notebook revision or recoverable discard.
export function legacyExampleCandidates(state,examples,notebooks=[]){
 const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
 const key=t=>{const {id,createdAt,...rest}=t;return JSON.stringify(canonical(rest));};
 const keys=new Set(examples.map(key)),protectedIds=new Set(),protectedTexts=new Set();
 const protect=p=>{if(!p)return;protectedIds.add(p.source.id);protectedTexts.add(exactKey(p.source.text));protectedTexts.add(exactKey(p.text));};
 for(const e of [state.exam,...state.versions.map(v=>v.exam),...state.uses.map(u=>u.exam)]){protect(e.a);protect(e.b);}
 for(const c of state.collections)for(const id of c.members)protectedIds.add(id);
 for(const b of notebooks)for(const r of b.revisions)for(const e of [...r.content.entries,...r.content.discarded.map(d=>d.entry)])protect(e.passage);
 return state.texts.filter(t=>t.origin==='library'&&!protectedIds.has(t.id)&&!protectedTexts.has(exactKey(t.text))&&keys.has(key(t)));
}

// September through August, using the corrected academic date when available.
export function cultureYear(date){
 if(!validAcademicDate(date))return '';
 const start=Number(date.slice(0,4))-(Number(date.slice(5,7))<9?1:0);
 return start+'-'+(start+1);
}
export function cultureCoverage(uses,year){
 const counts=new Map(),comments=new Map();let total=0,custom=0;
 const catalogs=['topic','short1'].map(key=>new Map(['es','va'].flatMap(lang=>cultureChoices(lang,key).map(x=>[exactKey(x.value),x.code]))));
 for(const u of uses){
  const e=u.exam,c=e.cvProfile?.common||e.freeCommon;
  if(!year||!c||e.course!=='greek2'||cultureYear(useMetadata(u).date)!==year)continue;
  total++;
  const codes=new Set();
  for(const key of ['topic','short1','short2']){
   const value=exactKey(c[key]);if(!value)continue;
   const code=catalogs[key==='topic'?0:1].get(value);
   if(code)codes.add(code);else custom++;
  }
  for(const code of codes)counts.set(code,(counts.get(code)||0)+1);
  if(c.commentary.trim()){
   const key=exactKey(c.commentary);
   comments.set(key,(comments.get(key)||0)+1);
  }
 }
 return {year,total,custom,counts,comments};
}
export function setLiteraryPassage(e,t){
 assertActiveGreek2(e);validateText(t);
 ensure((e.cvProfile||e.freeCommon)&&isLiterary(t),'Selecciona una ficha literaria para el comentario PAU.');
 ensure(t.text.length<=20000,'El fragmento supera el límite de la pregunta.');
 const ref=[t.author,t.work,t.reference].filter(Boolean).join(' · ')||t.title;
 Object.assign(e.cvProfile?.common||e.freeCommon,{commentary:t.text,commentaryRef:ref});
}
