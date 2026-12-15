import {corpusTokens,sha256Text,unitKey,TOKENIZER_REVISION} from './corpus-units.mjs';
import {validateTeacherMorphologyPayload} from './teacher-morphology-record.mjs';
const required=(ok,message)=>{if(!ok)throw Error(message);};
const string=(v,max=1000)=>typeof v==='string'&&v.trim().length>0&&v.length<=max;
export const KINDS=Object.freeze(['candidates','contextual-selection','syntax','grammar-evidence','external-alignment','external-semantics','external-morphology']);
export const VERSION_FIELDS=Object.freeze(['engine','engineData','selector','syntax','rules','source']);
export const unitVersionKey=u=>JSON.stringify([u.key,u.textSha256,u.tokenizer]);
export async function validateCorpusUnit(u){
 required(u&&typeof u.text==='string'&&u.text.length<=200000&&u.tokenizer===TOKENIZER_REVISION,'Unidad o tokenizador inválidos.');
 required(u.key===unitKey(u.urn,u.editionSha256,u.ref,u.layer),'Identidad de unidad alterada.');
 required(u.textSha256===await sha256Text(u.text),'Huella de texto alterada.');
 required(JSON.stringify(u.tokens)===JSON.stringify(corpusTokens(u.text))&&u.tokens.length>0,'Posiciones de tokens alteradas.');
 return {...u,id:unitVersionKey(u)};
}
export async function prepareAnalysisJob(unit,{kind,versions,contextText=unit.text,unitOffset=0}){
 required(KINDS.includes(kind)&&versions&&VERSION_FIELDS.every(k=>string(versions[k],500)),'Cálculo sin revisión identificable.');
 required(typeof contextText==='string'&&contextText.length<=400000&&Number.isSafeInteger(unitOffset)&&unitOffset>=0&&contextText.slice(unitOffset,unitOffset+unit.text.length)===unit.text,'Contexto no anclado.');
 const contextSha256=await sha256Text(contextText);
 const revision=Object.fromEntries(VERSION_FIELDS.map(k=>[k,versions[k]]));
 const unitId=unitVersionKey(unit),key=JSON.stringify([unitId,kind,VERSION_FIELDS.map(k=>revision[k]),contextSha256,unitOffset]);
 return {key,unitId,kind,versions:revision,contextText,contextSha256,unitOffset};
}
export function validateAnchors(unit,evidence){
 required(Array.isArray(evidence)&&evidence.length<=20000,'Evidencias inválidas.');
 for(const e of evidence){
  required(e&&string(e.concept,300)&&Array.isArray(e.ranges)&&e.ranges.length>0&&e.ranges.length<=100,'Concepto o ámbitos inválidos.');
  let previous=-1;
  for(const r of e.ranges){
   required(r&&Number.isSafeInteger(r.start)&&Number.isSafeInteger(r.end)&&r.start>=0&&r.end>r.start&&r.end<=unit.text.length&&r.start>=previous&&typeof r.text==='string'&&unit.text.slice(r.start,r.end)===r.text,'Evidencia no literal, solapada o fuera de ámbito.');
   // UTF-16 offsets may not cut a surrogate pair.
   required(!(/[\uDC00-\uDFFF]/u.test(unit.text[r.start]||''))&&!(/[\uDC00-\uDFFF]/u.test(unit.text[r.end]||'')),'Rango UTF-16 partido.');
   previous=r.end;
  }
 }
 return evidence;
}
export function jsonValue(value,max=8000000){
 const s=JSON.stringify(value);
 required(typeof s==='string'&&s.length<=max,'Resultado no serializable o demasiado grande.');
 return JSON.parse(s);
}
export function automaticRecord(job,unit,{payload,evidence=[]},now){
 validateAnchors(unit,evidence);
 if(job.kind==='external-morphology')validateTeacherMorphologyPayload(unit,payload,job,evidence);
 return {key:job.key,unitId:job.unitId,kind:job.kind,versions:job.versions,contextSha256:job.contextSha256,unitOffset:job.unitOffset,status:'automatic',payload:jsonValue(payload),evidence:jsonValue(evidence),createdAt:now};
}
export function reviewRecord(run,unit,values,now){
 const {status,reviewer,decision,reason,evidence=[],supersedes=null,correction=null}=values;
 required(['audited','teacher-ratified'].includes(status)&&string(reviewer,200)&&['accept','reject','correct'].includes(decision)&&string(reason,10000),'Revisión explícita incompleta.');
 required(decision==='correct'?correction!==null:correction===null,'Corrección incompatible con decisión.');
 required(supersedes===null||string(supersedes,200),'Revisión anterior inválida.');
 validateAnchors(unit,evidence);
 return {id:crypto.randomUUID(),runKey:run.key,unitId:run.unitId,status,reviewer,decision,reason,evidence:jsonValue(evidence),correction:jsonValue(correction),supersedes,createdAt:now};
}
