import {cvReadingScope} from './pau-cv.mjs';
// Private teacher documents are independent witnesses, never official exam data.
const check=(condition,message)=>{if(!condition)throw Error(message);};
const string=(v,max)=>typeof v==='string'&&v.length<=max;
const nonempty=(v,max)=>string(v,max)&&v.trim().length>0;
const scopes={'translation-candidate':'Candidato docente de traducción','context-with-translation':'Contexto narrativo (no seleccionar)','mixed-context-and-reading':'Fragmento mixto (revisar antes de adaptar)'};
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
 return m;
}
export function teacherMetadata(d,p){
 return {document:{id:d.id,sha256:d.sha256,filename:d.filename,bytes:d.bytes,profile:d.profile,redistribution:d.redistribution},key:p.key,canonicalUrn:p.canonicalUrn,canonicalRef:p.canonicalRef,scope:p.scope,paragraphIndex:p.paragraphIndex,group:p.group,heading:p.heading,literalMarkers:p.literalMarkers};
}
export function validateTeacherBundle(b){
 check(b&&b.schema==='kibotos/teacher-readings/v1'&&Array.isArray(b.readings)&&b.readings.length>0&&b.readings.length<=2000,'Paquete de lecturas docentes inválido.');
 document(b.document);
 const keys=new Set();
 for(const p of b.readings){check(p&&nonempty(p.title,400)&&!keys.has(p.key),'Lectura repetida o sin título.');validateTeacherReading(teacherMetadata(b.document,p),p);keys.add(p.key);}
 return b;
}
