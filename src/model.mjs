import {validateCvProfile,cvQuestions,cvProfileErrors} from './pau-cv.mjs';
// Kibotos K01: domain model; no DOM and no dependency on the Latin bank.
export const SCHEMA='kibotos/v1';
export const KEY='kibotos:v1:workspace';
export const clone=x=>JSON.parse(JSON.stringify(x));
export const id=()=>globalThis.crypto.randomUUID();
export const searchKey=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/ς/g,'σ').trim();
export const exactKey=s=>String(s??'').normalize('NFC').replace(/\s+/gu,' ').trim();
export const words=s=>Array.from(String(s).matchAll(/[\p{Script=Greek}\p{M}]+(?:[’ʼ᾽'][\p{Script=Greek}\p{M}]*)?/gu),m=>({word:m[0],start:m.index,end:m.index+m[0].length}));
export const TAGS=['Primera declinación','Segunda declinación','Tercera declinación','Adjetivo de dos terminaciones','Adjetivo de tres terminaciones','Artículo','Pronombres','Comparativo','Superlativo','Presente','Imperfecto','Futuro','Aoristo sigmático','Aoristo temático','Perfecto','Pluscuamperfecto','Verbo contracto','Verbo en -μι','Voz media','Voz pasiva','Subjuntivo','Optativo','Imperativo','Participio concertado','Participio atributivo','Participio predicativo','Genitivo absoluto','Infinitivo concertado','Infinitivo no concertado','Infinitivo articular','Posición atributiva','Posición predicativa','Subordinada de relativo','Subordinada completiva','Subordinada temporal','Subordinada causal','Subordinada final','Subordinada consecutiva','Subordinada condicional','Subordinada concesiva','Construcción con ἄν','Optativo oblicuo'];
const ensure=(condition,message)=>{if(!condition)throw Error(message);};
const str=(s,max=200000)=>typeof s==='string'&&s.length<=max;
export function validateText(t){
 ensure(t&&str(t.id,400)&&t.id&&str(t.title,400)&&t.title.trim()&&str(t.text)&&words(t.text).length>0,'Ficha griega inválida.');
 ensure(['own','library','pau'].includes(t.origin)&&str(t.author,400)&&str(t.work,400)&&str(t.reference,600),'Procedencia inválida.');
 ensure(['B','M','A','?'].includes(t.difficulty)&&Array.isArray(t.tags)&&t.tags.every(a=>a&&TAGS.includes(a.concept)&&str(a.evidence,1000)&&a.evidence.trim()&&t.text.includes(a.evidence)),'Etiquetas sin evidencia válida.');
 if(t.origin==='library')ensure(t.source&&str(t.source.urn,600)&&t.source.urn.startsWith('urn:cts:greekLit:')&&str(t.source.url,2000)&&t.source.url.startsWith('https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/')&&str(t.source.license,300)&&t.source.license&&str(t.source.edition,600),'Fuente bibliográfica incompleta.');
 if(t.origin==='pau')ensure(t.pau&&str(t.pau.region,100)&&t.pau.region.trim()&&Number.isInteger(t.pau.year)&&t.pau.year>=1990&&t.pau.year<=2100&&str(t.pau.session,100)&&t.pau.session.trim()&&str(t.pau.source,2000)&&t.pau.source.trim(),'Convocatoria PAU incompleta.');
 return t;
}
export function makeText(values){return validateText({id:id(),title:'',text:'',author:'',work:'',reference:'',origin:'own',difficulty:'?',tags:[],createdAt:new Date().toISOString(),...clone(values)});}
export function blankExam(course='greek2',lang='es'){
 const questions=course==='greek1'?[['translation','Traducción del texto',6],['morph','Comprensión morfosintáctica (elige tres de las preguntas propuestas)',3],['lex','Plurilingüismo (elige una de las preguntas propuestas)',1]]:[['translation','Traducción del texto',5],['morph','Análisis morfológico de las palabras subrayadas',1],['syntax','Análisis sintáctico',1],['lex','Etimología',1],['literature','Cultura',2]];
 const va={translation:'Traducció del text',morph:course==='greek1'?'Comprensió morfosintàctica (tria tres de les preguntes proposades)':'Anàlisi morfològica de les paraules subratllades',lex:course==='greek1'?'Plurilingüisme (tria una de les preguntes proposades)':'Etimologia',syntax:'Anàlisi sintàctica',literature:'Cultura'};
 if(lang==='va')for(const q of questions)q[1]=va[q[0]];
 return {id:id(),course,title:(lang==='va'?'Examen de '+(course==='greek1'?'Grec I':'Grec II'):'Examen de '+(course==='greek1'?'Griego I':'Griego II')),lang,type:'partial',date:'',unit:'',a:null,b:null,questions:questions.map(([kind,prompt,points])=>({kind,prompt,points,body:''})),common:'',createdAt:new Date().toISOString()};
}
export function validatePassage(p){
 if(p===null)return;
 validateText(p.source);
 ensure(str(p.text)&&words(p.text).length>0&&Array.isArray(p.marks)&&p.marks.every(i=>Number.isSafeInteger(i)&&i>=0&&i<words(p.text).length)&&new Set(p.marks).size===p.marks.length,'Marcas de texto inválidas.');
 ensure(Array.isArray(p.glossary)&&p.glossary.every(x=>x&&str(x.entry,500)&&x.entry.trim()&&str(x.meaning,4000)&&x.meaning.trim()),'Glosario inválido.');
 ensure(str(p.syntax,10000)&&(!p.syntax||p.text.includes(p.syntax)),'Fragmento sintáctico no presente en el texto.');
}
export function validateExam(e){
 ensure(e&&str(e.id,400)&&e.id&&['greek1','greek2'].includes(e.course)&&str(e.title,400)&&str(e.date,30)&&str(e.unit,100)&&['es','va'].includes(e.lang)&&['partial','final','review'].includes(e.type)&&str(e.common,20000)&&Array.isArray(e.questions)&&e.questions.length>0&&e.questions.length<=30,'Examen inválido.');
 ensure(e.questions.every(q=>q&&str(q.kind,60)&&str(q.prompt,2000)&&str(q.body,20000)&&typeof q.points==='number'&&Number.isFinite(q.points)&&q.points>=0&&q.points<=10),'Preguntas inválidas.');
 validatePassage(e.a);validatePassage(e.b);if(e.cvProfile){ensure(e.course==='greek2','Perfil exclusivo de Griego II.');validateCvProfile(e.cvProfile);}return e;
}
export function passage(t){validateText(t);return {source:clone(t),text:t.text,marks:[],glossary:[],syntax:''};}
export function replacePassageText(p,text){
 ensure(words(text).length>0,'El texto debe contener griego.');
 if(p.text!==text){p.text=text;p.marks=[];p.syntax='';p.glossary=[];}
 return p;
}
export function examQuestions(e){return e.cvProfile?cvQuestions(e):e.questions;}
export function total(e){return Math.round(examQuestions(e).reduce((n,q)=>n+q.points,0)*100)/100;}
export function assertExportReady(e){validateExam(e);ensure(e.a&&total(e)===10,'Se necesita un texto A y una puntuación total de 10.');const errors=cvProfileErrors(e);ensure(!errors.length,errors.join(' '));return e;}
export function emptyState(){return {schema:SCHEMA,texts:[],exam:blankExam(),versions:[],uses:[],collections:[]};}
export function validateState(s){
 ensure(s&&s.schema===SCHEMA&&Array.isArray(s.texts)&&Array.isArray(s.versions)&&Array.isArray(s.uses)&&Array.isArray(s.collections),'Copia incompatible con Kibotos K01.');
 s.texts.forEach(validateText);ensure(new Set(s.texts.map(t=>t.id)).size===s.texts.length,'Identificadores duplicados.');
 validateExam(s.exam);
 for(const a of [...s.versions,...s.uses]){ensure(a&&str(a.id,400)&&a.id&&str(a.date,40)&&!Number.isNaN(Date.parse(a.date)),'Registro inválido.');validateExam(a.exam);}
 for(const c of s.collections)ensure(c&&str(c.id,400)&&str(c.title,100)&&Array.isArray(c.members)&&c.members.every(x=>str(x,400)),'Colección inválida.');
 return s;
}
export function findDuplicate(texts,t){return texts.find(x=>x.id!==t.id&&exactKey(x.text)===exactKey(t.text));}
export function addText(s,t){validateText(t);ensure(!s.texts.some(x=>x.id===t.id),'Identificador existente.');const same=findDuplicate(s.texts,t);if(same)throw Error('Texto idéntico ya presente: '+same.title);s.texts.push(clone(t));return t;}
export function updateText(s,t){validateText(t);const i=s.texts.findIndex(x=>x.id===t.id);ensure(i>=0,'Ficha no encontrada.');const old=s.texts[i];ensure(old.origin===t.origin,'No puede cambiarse la procedencia.');if(old.origin!=='own')for(const k of ['text','author','work','reference','source','pau'])ensure(JSON.stringify(old[k])===JSON.stringify(t[k]),'El testimonio original es inmutable; crea una adaptación propia.');ensure(!findDuplicate(s.texts,t),'Texto idéntico ya presente.');s.texts[i]=clone(t);}
export function queryTexts(texts,{query='',author='',origin='',tag='',difficulty=''}={}){
 const q=searchKey(query);return texts.filter(t=>(!author||t.author===author)&&(!origin||t.origin===origin)&&(!tag||t.tags.some(x=>x.concept===tag))&&(!difficulty||t.difficulty===difficulty)&&(!q||searchKey([t.title,t.author,t.work,t.reference,t.text,...t.tags.map(a=>a.concept)].join(' ')).includes(q)));
}
export function saveVersion(s){validateExam(s.exam);const a={id:id(),date:new Date().toISOString(),exam:clone(s.exam)};s.versions.unshift(a);return a;}
export function restoreVersion(s,versionId){const a=s.versions.find(x=>x.id===versionId);ensure(a,'Versión no encontrada.');saveVersion(s);s.exam={...clone(a.exam),id:id()};return s.exam;}
export function markUsed(s){assertExportReady(s.exam);const a={id:id(),date:new Date().toISOString(),exam:clone(s.exam)};s.uses.unshift(a);return a;}
export function usesOf(s,t){return s.uses.filter(a=>[a.exam.a,a.exam.b].some(p=>p&&(p.source.id===t.id||exactKey(p.text)===exactKey(t.text))));}
export function head(s){return searchKey(String(s).split(/[,+]/)[0].replace(/\s*\([^)]*\).*/u,''));}
export function requiredStart(unit){if(unit==='Básicas')return 0;if(unit==='Preposiciones')return 4;const ns=String(unit).match(/\d+/g);return ns?Math.max(...ns.map(Number)):Infinity;}
export function requiredAt(rows,unit){const n=requiredStart(unit);return Number.isFinite(n)?rows.filter(r=>requiredStart(r.unit)<=n):[];}
export function lookupLexicon(rows,query){const q=searchKey(query);if(!q)return [];const found=rows.filter(r=>searchKey(r.entry).includes(q)||searchKey(r.meaning).includes(q));const seen=new Set();return found.filter(r=>{const k=exactKey(r.entry)+'\u0000'+exactKey(r.meaning);if(seen.has(k))return false;seen.add(k);return true;}).sort((a,b)=>Number(head(b.entry)===q)-Number(head(a.entry)===q));}

export function setLanguage(e,lang){
 if(e.lang===lang)return e;
 const old=blankExam(e.course,e.lang),next=blankExam(e.course,lang);
 if(e.title===old.title)e.title=next.title;
 for(const q of e.questions){const a=old.questions.find(x=>x.kind===q.kind),b=next.questions.find(x=>x.kind===q.kind);if(a&&b&&q.prompt===a.prompt)q.prompt=b.prompt;}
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
