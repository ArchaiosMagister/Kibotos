// Local documentary archive. No network request, solutions or generated questions.
const req=(ok,msg)=>{if(!ok)throw Error(msg);};
const string=(v,max=200000)=>typeof v==='string'&&v.length<=max;
const nonempty=(v,max)=>string(v,max)&&v.trim().length>0;
const hash=/^[a-f0-9]{64}$/;
export function validateArchiveDocument(d){
 req(d&&typeof d==='object'&&d.source&&hash.test(d.source.sha256)&&d.id==='sha256:'+d.source.sha256,'Huella documental inválida.');
 req(nonempty(d.region,100)&&Number.isInteger(d.year)&&d.year>=1990&&d.year<=2100&&nonempty(d.session,100),'Convocatoria inválida.');
 req(nonempty(d.source.filename,500)&&nonempty(d.source.portal,2000)&&Number.isSafeInteger(d.source.bytes)&&d.source.bytes>0&&d.source.redistribution==='local-only','Fuente incompleta o no local.');
 req(Number.isSafeInteger(d.source.pages)&&d.source.pages>0&&d.source.pages<=100&&Array.isArray(d.pageTexts)&&d.pageTexts.length===d.source.pages&&d.pageTexts.every(p=>nonempty(p,200000)),'Páginas documentales incompletas.');
 req(Array.isArray(d.sections)&&d.sections.length>0&&d.sections.length<=40&&d.sections.every(q=>nonempty(q.id,50)&&nonempty(q.text)&&((q.points===null)||(Number.isFinite(q.points)&&q.points>=0&&q.points<=10))),'Preguntas documentales inválidas.');
 req(Array.isArray(d.passages)&&d.passages.length>0&&d.passages.length<=40,'Pasajes documentales inválidos.');
 const ids=new Set();
 for(const p of d.passages){
  req(nonempty(p.option,20)&&/^[A-Za-z0-9_-]+$/.test(p.option)&&['translation','commentary'].includes(p.purpose)&&['prose','poetry','unknown'].includes(p.genre)&&Number.isInteger(p.page)&&p.page>=1&&p.page<=d.source.pages,'Opción documental inválida.');
  req(['title','author','work','reference','text','markedText','notes'].every(k=>string(p[k]))&&nonempty(p.title,400)&&nonempty(p.text)&&/\p{Script=Greek}/u.test(p.text),'Transcripción griega incompleta.');
  if(p.evidences!==undefined)req(Array.isArray(p.evidences)&&p.evidences.every(e=>nonempty(e.concept,200)&&nonempty(e.evidence,1000)&&Number.isSafeInteger(e.start)&&Number.isSafeInteger(e.end)&&e.start>=0&&e.end>e.start&&p.text.slice(e.start,e.end)===e.evidence),'Evidencia documental sin ancla literal.');
  const key=p.purpose+':'+p.option;req(!ids.has(key),'Opción repetida.');ids.add(key);
 }
 req(Array.isArray(d.underlined)&&d.underlined.every(x=>Number.isInteger(x.page)&&x.page>=1&&x.page<=d.source.pages&&nonempty(x.text,1000)&&['es','va','grc'].includes(x.language)),'Subrayados inválidos.');
 req(Array.isArray(d.sourceAnomalies)&&d.sourceAnomalies.every(x=>nonempty(x,4000)),'Incidencias documentales inválidas.');
 req(nonempty(d.transcriptionStatus,200),'Falta estado del cotejo.');
 return d;
}
export function validateArchiveBundle(b){
 req(b&&b.schema==='kibotos/pau-archive/v1'&&Array.isArray(b.documents)&&b.documents.length>0&&b.documents.length<=200,'Formato de archivo PAU no reconocido.');
 b.documents.forEach(validateArchiveDocument);req(new Set(b.documents.map(d=>d.id)).size===b.documents.length,'Documentos repetidos en el lote.');return b;
}
