// Structural validation shared by computation and portable analysis backups.
// These are source proposals, not Lexicon candidates or teacher ratifications.
import {corpusTokens,sha256Text} from './corpus-units.mjs';
export const TEACHER_MORPHOLOGY='kibotos/teacher-morphology/v1';
export const TEACHER_MORPHOLOGY_RULES='teacher-library-treebank-v1';
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const string=(v,max=1000)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const git=v=>typeof v==='string'&&/^[a-f0-9]{40}$/.test(v);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const literalComparisonKey=s=>s.normalize('NFC').replace(/[’ʼ᾽']/gu,"'");
const kindOf=(a,b)=>a===b?'literal':literalComparisonKey(a)===literalComparisonKey(b)?'normalized':null;
const anchorKey=(start,end)=>JSON.stringify([start,end]);
const unitId=u=>JSON.stringify([u.key,u.textSha256,u.tokenizer]);
export function teacherMorphologyEvidence(payload){
 return payload.occurrences.map(o=>({concept:'external-morphology',ranges:[{start:o.anchor.start,end:o.anchor.end,text:o.anchor.word}]}));
}
export function validateTeacherMorphologyPayload(unit,payload,job,evidence){
 const p=payload,s=p?.source,e=p?.edition;
 ensure(unit.layer==='teacher:original'&&p?.schema===TEACHER_MORPHOLOGY&&p.rules===TEACHER_MORPHOLOGY_RULES&&sha(p.basis)&&s?.format==='glaux'&&s.editionUrn===unit.urn&&s.redistribution==='private-comparison-only'&&git(s.ref)&&git(s.blob)&&sha(s.sha256)&&Number.isSafeInteger(s.bytes)&&s.bytes>0&&s.bytes<=48000000&&string(s.id,200)&&string(s.document,200)&&string(s.repo,200)&&string(s.path,300)&&string(s.url,1000)&&string(s.license,2000)&&string(s.attribution,2000)&&['manual','auto'].includes(s.annotationLayer)&&['div_section','div_stephanus_section'].includes(s.referenceAttribute),'Procedencia de morfología externa inválida.');
 ensure(/^[\w.-]+\/[\w.-]+$/u.test(s.repo)&&/^[\w./-]+\.xml$/u.test(s.path)&&!s.path.startsWith('/')&&!s.path.split('/').includes('..')&&s.url==='https://raw.githubusercontent.com/'+s.repo+'/'+s.ref+'/'+s.path,'Ruta de anotaciones inválida.');
 ensure(e&&e.urn===unit.urn&&sha(e.sha256)&&string(e.name,1000)&&string(e.url,2000)&&string(e.license,1000)&&job.versions.engine==='external-treebank'&&job.versions.engineData===s.sha256&&job.versions.selector==='none'&&job.versions.syntax==='none'&&job.versions.rules===TEACHER_MORPHOLOGY_RULES+'+'+p.basis&&job.versions.source===s.repo+'@'+s.ref+'/'+s.path,'Revisión de morfología externa incompatible.');
 ensure(Array.isArray(p.sourceRefs)&&p.sourceRefs.length>0&&p.sourceRefs.length<=20&&Array.isArray(p.occurrences)&&p.occurrences.length<=unit.tokens.length,'Inventario de morfología externa inválido.');
 const refs=new Map();
 for(const r of p.sourceRefs){
  ensure(r&&string(r.ref,100)&&string(r.text,200000)&&sha(r.textSha256)&&!refs.has(r.ref),'Pasaje bibliográfico inválido.');
  refs.set(r.ref,new Map(corpusTokens(r.text).map(t=>[anchorKey(t.start,t.end),t.word])));
 }
 const tokens=new Map(unit.tokens.map(t=>[anchorKey(t.start,t.end),t.word])),seen=new Set(),sourceSeen=new Set(),librarySeen=new Set();
 let previous=-1;
 for(const o of p.occurrences){
  const a=o?.anchor,l=o?.library,n=o?.node,key=a&&anchorKey(a.start,a.end),lk=l&&JSON.stringify([l.ref,l.start,l.end]);
  ensure(a&&a.unitId===unitId(unit)&&tokens.get(key)===a.word&&a.start>=previous&&!seen.has(key),'Ocurrencia docente no literal o duplicada.');
  ensure(l&&refs.get(l.ref)?.get(anchorKey(l.start,l.end))===l.word&&!librarySeen.has(lk)&&kindOf(a.word,l.word)===l.kind&&l.kind!==null,'Ancla bibliográfica no literal o incompatible.');
  ensure(n&&string(n.id,200)&&!sourceSeen.has(n.id)&&string(n.sentence,200)&&n.ref===l.ref&&string(n.form,300)&&string(n.lemma,500)&&/^[a-z0-9-]{9}$/u.test(n.postag)&&n.analysis===s.annotationLayer&&n.lexical===true&&n.artificial===false&&kindOf(l.word,n.form)===o.sourceKind&&o.sourceKind!==null,'Nodo morfológico externo inválido.');
  ensure(o.status==='external-proposal'&&!Object.hasOwn(o,'selected')&&!Object.hasOwn(o,'ratified'),'Una anotación externa no es una decisión docente.');
  previous=a.end;seen.add(key);sourceSeen.add(n.id);librarySeen.add(lk);
 }
 ensure(same(evidence,teacherMorphologyEvidence(p)),'Evidencias morfológicas incoherentes.');
 return p;
}
export async function verifyTeacherMorphologyHashes(payload){
 for(const r of payload.sourceRefs)ensure(await sha256Text(r.text)===r.textSha256,'Huella bibliográfica alterada.');
}

// Render only documented fields of the published nine-character tag.
// Unknown codes remain visible in the raw tag, never become a guessed trait.
export function describeExternalPostag(tag){
 if(typeof tag!=='string'||!/^[a-z0-9-]{9}$/u.test(tag))return [];
 const maps=[
  {n:'Sustantivo',a:'Adjetivo',p:'Pronombre',l:'Artículo',m:'Numeral',v:'Verbo',d:'Adverbio',r:'Preposición',c:'Conjunción',g:'Partícula',i:'Interjección'},
  {'1':'1.ª persona','2':'2.ª persona','3':'3.ª persona'},
  {s:'Singular',p:'Plural',d:'Dual'},
  {p:'Presente',i:'Imperfecto',f:'Futuro',a:'Aoristo',r:'Perfecto',l:'Pluscuamperfecto'},
  {i:'Indicativo',s:'Subjuntivo',o:'Optativo',m:'Imperativo',n:'Infinitivo',p:'Participio'},
  {a:'Activa',m:'Media',p:'Pasiva',e:'Medio-pasiva'},
  {m:'Masculino',f:'Femenino',n:'Neutro',c:'Común'},
  {n:'Nominativo',g:'Genitivo',d:'Dativo',a:'Acusativo',v:'Vocativo'},
  {c:'Comparativo',s:'Superlativo'}
 ];
 return [...tag].flatMap((c,i)=>Object.hasOwn(maps[i],c)?[maps[i][c]]:[]);
}
