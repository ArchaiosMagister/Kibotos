import {cvReadingScope} from './pau-cv.mjs';
// Private teacher documents are independent witnesses, never official exam data.
const check=(condition,message)=>{if(!condition)throw Error(message);};
const string=(v,max)=>typeof v==='string'&&v.length<=max;
const nonempty=(v,max)=>string(v,max)&&v.trim().length>0;
const scopes={'translation-candidate':'Candidato docente de traducción','context-with-translation':'Contexto narrativo (no seleccionar)','mixed-context-and-reading':'Fragmento mixto (revisar antes de adaptar)'};
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const sourceKey=v=>typeof v==='string'&&/^[a-z0-9: .-]{1,100}$/.test(v);
const exactFields=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===keys.slice().sort().join(',');
const copy=v=>JSON.parse(JSON.stringify(v));
const hashText=async v=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,'0')).join('');
export const teacherScopeLabel=scope=>scopes[scope]||'Ámbito sin validar';
function document(d){
 check(d&&/^[a-f0-9]{64}$/.test(d.sha256)&&d.id==='sha256:'+d.sha256&&nonempty(d.filename,500)&&Number.isSafeInteger(d.bytes)&&d.bytes>0&&d.profile==='cv-2027'&&d.redistribution==='local-only','Documento docente privado inválido.');
}
export function validateTeacherReading(m,t){
 document(m?.document);
 const scope=cvReadingScope(m.canonicalUrn,m.canonicalRef);
 const kind=scope==='lysias-extracts-pending'?'lysias':scope;
 check(scope&&typeof m.key==='string'&&m.key.startsWith(kind+':')&&/^[a-z0-9: .-]{1,100}$/.test(m.key)&&Object.hasOwn(scopes,m.scope)&&Number.isSafeInteger(m.paragraphIndex)&&m.paragraphIndex>=0&&nonempty(m.group,200)&&string(m.heading,800)&&typeof m.literalMarkers==='boolean','Referencia docente inválida.');
 check(t&&t.genre==='prose'&&nonempty(t.text,200000)&&/\p{Script=Greek}/u.test(t.text)&&nonempty(t.author,400)&&nonempty(t.work,400)&&nonempty(t.reference,600),'Pasaje docente inválido.');
 if(m.canonicalRefs!==undefined){
  check(Array.isArray(m.canonicalRefs)&&m.canonicalRefs.length>=1&&m.canonicalRefs.length<=20&&m.canonicalRefs[0]===m.canonicalRef&&new Set(m.canonicalRefs).size===m.canonicalRefs.length&&m.canonicalRefs.every(ref=>cvReadingScope(m.canonicalUrn,ref)===scope),'Inventario de referencias canónicas inválido.');
 }
 if(m.sourceAnchor!==undefined){
  const a=m.sourceAnchor,base=['kind','paragraphNumber','start','end','sourceLength','sourceSha256','textSha256'];
  check(a&&['original','extract'].includes(a.kind)&&exactFields(a,a.kind==='extract'?[...base,'parentKey']:base)&&Number.isSafeInteger(a.paragraphNumber)&&a.paragraphNumber===m.paragraphIndex+1&&a.paragraphNumber>=1&&a.paragraphNumber<=100000&&Number.isSafeInteger(a.start)&&Number.isSafeInteger(a.end)&&Number.isSafeInteger(a.sourceLength)&&a.sourceLength<=200000&&a.start>=0&&a.end>a.start&&a.end<=a.sourceLength&&a.end-a.start===t.text.length&&sha(a.sourceSha256)&&sha(a.textSha256),'Ancla literal del cuaderno inválida.');
  if(a.kind==='original')check(a.start===0&&a.end===a.sourceLength&&a.sourceSha256===a.textSha256,'El original no cubre el párrafo íntegro.');
  else check(sourceKey(a.parentKey)&&a.parentKey!==m.key&&m.scope==='translation-candidate'&&(a.start>0||a.end<a.sourceLength),'Extracto de traducción sin origen válido.');
 }
 return m;
}
export function teacherMetadata(d,p){
 return {document:{id:d.id,sha256:d.sha256,filename:d.filename,bytes:d.bytes,profile:d.profile,redistribution:d.redistribution},key:p.key,canonicalUrn:p.canonicalUrn,canonicalRef:p.canonicalRef,scope:p.scope,paragraphIndex:p.paragraphIndex,group:p.group,heading:p.heading,literalMarkers:p.literalMarkers,...(p.canonicalRefs!==undefined?{canonicalRefs:copy(p.canonicalRefs)}:{}),...(p.sourceAnchor!==undefined?{sourceAnchor:copy(p.sourceAnchor)}:{})};
}
export function validateTeacherBundle(b){
 check(b&&b.schema==='kibotos/teacher-readings/v1'&&Array.isArray(b.readings)&&b.readings.length>0&&b.readings.length<=2000,'Paquete de lecturas docentes inválido.');
 document(b.document);
 const keys=new Set();
 for(const p of b.readings){check(p&&nonempty(p.title,400)&&!keys.has(p.key),'Lectura repetida o sin título.');validateTeacherReading(teacherMetadata(b.document,p),p);keys.add(p.key);}
 const byKey=new Map(b.readings.map(p=>[p.key,p])),originalParagraphs=new Set();
 for(const p of b.readings){
  const a=p.sourceAnchor;if(!a)continue;
  if(a.kind==='original'){check(!originalParagraphs.has(a.paragraphNumber),'Párrafo original duplicado en el corpus.');originalParagraphs.add(a.paragraphNumber);continue;}
  const parent=byKey.get(a.parentKey),pa=parent?.sourceAnchor;
  check(parent&&pa?.kind==='original'&&parent.scope==='mixed-context-and-reading'&&parent.canonicalUrn===p.canonicalUrn&&parent.canonicalRef===p.canonicalRef&&parent.paragraphIndex===p.paragraphIndex&&parent.author===p.author&&parent.work===p.work&&pa.sourceLength===a.sourceLength&&pa.sourceSha256===a.sourceSha256&&parent.text.slice(a.start,a.end)===p.text,'El extracto no coincide literalmente con el original mixto.');
 }
 return b;
}
export async function verifyTeacherBundle(raw){
 const b=validateTeacherBundle(copy(raw));
 for(const p of b.readings)if(p.sourceAnchor)check(await hashText(p.text)===p.sourceAnchor.textSha256,'Huella literal incorrecta: '+p.title);
 return b;
}
// Count original passages once, even when a mixed original has a selectable
// derived extract. Older teacher bundles remain usable but unanchored.
export function teacherCorpusGroups(texts){
 const groups=new Map();
 for(const t of texts){
  if(t.origin!=='teacher')continue;
  const m=t.teacherReading,key=JSON.stringify([m.document.id,m.canonicalUrn]);
  let g=groups.get(key);
  if(!g){g={key,document:copy(m.document),urn:m.canonicalUrn,author:t.author,work:t.work,originals:0,extracts:0,candidates:0,context:0,mixed:0,unanchored:0};groups.set(key,g);}
  if(m.sourceAnchor?.kind==='extract')g.extracts++;else g.originals++;
  if(!m.sourceAnchor)g.unanchored++;
  if(m.scope==='translation-candidate')g.candidates++;
  else if(m.scope==='context-with-translation')g.context++;
  else g.mixed++;
 }
 return [...groups.values()];
}
export const teacherCorpusKey=t=>t.origin==='teacher'?JSON.stringify([t.teacherReading.document.id,t.teacherReading.canonicalUrn]):'';

