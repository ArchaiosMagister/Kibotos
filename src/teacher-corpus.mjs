// An original paragraph is the only analytical unit. A selectable extract
// points into that unit, never generates a second set of token identities.
import {validateText,isTranslationEligible} from './model.mjs';
import {createCorpusUnit,sha256Text,corpusTokens} from './corpus-units.mjs';
import {unitVersionKey} from './analysis-records.mjs';
export const TEACHER_LAYER='teacher:original';
export const TEACHER_INVENTORY='kibotos/teacher-inventory/v1';
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const keyOf=t=>JSON.stringify([t.teacherReading.document.id,t.teacherReading.canonicalUrn,t.teacherReading.key]);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const tokenId=(unitId,start,end)=>JSON.stringify([unitId,start,end]);
// Keep the literal spelling visible. NFC is only the grouping key, not an
// editorial emendation, accent-folding rule, lemma or morphological analysis.
export const formKey=word=>word.normalize('NFC');
function occurrence(unit,t,ordinal){
 const unitId=unitVersionKey(unit);
 return {id:tokenId(unitId,t.start,t.end),unitId,ordinal:ordinal+1,word:t.word,start:t.start,end:t.end};
}
function mappedOccurrence(o,start){
 return {occurrenceId:o.id,word:o.word,start:o.start-start,end:o.end-start,originalStart:o.start,originalEnd:o.end};
}
function projection(t,original,unit,occurrences){
 const m=t.teacherReading,a=m.sourceAnchor,pa=original.teacherReading.sourceAnchor;
 ensure(a.paragraphNumber===pa.paragraphNumber&&a.sourceSha256===pa.sourceSha256&&a.sourceLength===pa.sourceLength&&m.canonicalRef===original.teacherReading.canonicalRef&&t.author===original.author&&t.work===original.work&&JSON.stringify(m.canonicalRefs||[m.canonicalRef])===JSON.stringify(original.teacherReading.canonicalRefs||[original.teacherReading.canonicalRef]),'El extracto no corresponde a su testimonio original.');
 ensure(original.text.slice(a.start,a.end)===t.text,'El extracto no reproduce literalmente el original.');
 ensure(!occurrences.some(o=>(o.start<a.start&&o.end>a.start)||(o.start<a.end&&o.end>a.end)),'El extracto corta una ocurrencia griega.');
 const selected=occurrences.filter(o=>o.start>=a.start&&o.end<=a.end),tokens=selected.map(o=>mappedOccurrence(o,a.start));
 ensure(JSON.stringify(tokens.map(({word,start,end})=>({word,start,end})))===JSON.stringify(corpusTokens(t.text)),'Las posiciones del extracto no coinciden con la tokenización original.');
 return {textId:t.id,originalId:original.id,unitId:unitVersionKey(unit),key:m.key,scope:m.scope,kind:a.kind,start:a.start,end:a.end,translation:isTranslationEligible(t),tokens};
}
export async function buildTeacherInventory(texts){
 ensure(Array.isArray(texts),'Banco inválido.');
 const candidates=texts.filter(t=>t.origin==='teacher'),issues=[],eligible=[];
 for(const t of candidates){
  validateText(t);
  if(!t.teacherReading.sourceAnchor){issues.push({textId:t.id,reason:'unanchored-legacy'});continue;}
  eligible.push(t);
 }
 const byKey=new Map(),paragraphKeys=new Set(),units=[],records=[],originals=new Map(),projections=[],translationIds=new Set(),byOccurrence=new Map(),groups=new Map();
 for(const t of eligible){
  const k=keyOf(t);ensure(!byKey.has(k),'Identidad docente repetida.');byKey.set(k,t);
  const a=t.teacherReading.sourceAnchor;
  ensure(await sha256Text(t.text)===a.textSha256,'La huella del pasaje docente no coincide.');
  if(a.kind==='original'){
   const pk=JSON.stringify([t.teacherReading.document.id,a.paragraphNumber]);
   ensure(!paragraphKeys.has(pk),'Párrafo original repetido.');paragraphKeys.add(pk);
  }
 }
 const ordered=eligible.filter(t=>t.teacherReading.sourceAnchor.kind==='original').sort((a,b)=>cmp(a.teacherReading.document.id,b.teacherReading.document.id)||a.teacherReading.paragraphIndex-b.teacherReading.paragraphIndex);
 for(const t of ordered){
  const m=t.teacherReading;
  const unit=await createCorpusUnit({urn:m.canonicalUrn,sha256:m.document.sha256},m.key,TEACHER_LAYER,t.text);
  const id=unitVersionKey(unit),occurrences=unit.tokens.map((token,i)=>occurrence(unit,token,i));
  units.push(unit);originals.set(keyOf(t),{t,unit,occurrences});
  const record={textId:t.id,unitId:id,documentId:m.document.id,key:m.key,author:t.author,work:t.work,title:t.title,canonicalRefs:[...(m.canonicalRefs||[m.canonicalRef])],paragraphNumber:m.sourceAnchor.paragraphNumber,scope:m.scope,occurrences};
  records.push(record);
  for(const o of occurrences){ensure(!byOccurrence.has(o.id),'Identidad de ocurrencia repetida.');byOccurrence.set(o.id,{record,occurrence:o});}
  const groupKey=JSON.stringify([m.document.id,m.canonicalUrn]);
  if(!groups.has(groupKey))groups.set(groupKey,{key:groupKey,documentId:m.document.id,urn:m.canonicalUrn,author:t.author,work:t.work,originals:0,translationPassages:0,occurrences:0,translationOccurrences:0});
  const g=groups.get(groupKey);g.originals++;g.occurrences+=occurrences.length;
 }
 for(const t of eligible){
  const m=t.teacherReading,a=m.sourceAnchor;
  const key=a.kind==='original'?keyOf(t):JSON.stringify([m.document.id,m.canonicalUrn,a.parentKey]);
  const parent=originals.get(key);
  if(!parent){issues.push({textId:t.id,reason:'missing-original'});continue;}
  if(a.kind==='extract')ensure(parent.t.teacherReading.scope==='mixed-context-and-reading','El extracto no procede de un original mixto.');
  const p=projection(t,parent.t,parent.unit,parent.occurrences);projections.push(p);
  if(p.translation){
   const g=groups.get(JSON.stringify([m.document.id,m.canonicalUrn]));g.translationPassages++;
   for(const token of p.tokens)if(!translationIds.has(token.occurrenceId)){
    translationIds.add(token.occurrenceId);g.translationOccurrences++;
   }
  }
 }
 const forms=new Map();
 for(const {record,occurrence:o} of byOccurrence.values()){
  const key=formKey(o.word);
  if(!forms.has(key))forms.set(key,{form:key,count:0,translationCount:0,variants:new Set(),occurrences:[]});
  const f=forms.get(key),translation=translationIds.has(o.id);f.count++;if(translation)f.translationCount++;
  f.variants.add(o.word);
  f.occurrences.push({id:o.id,unitId:o.unitId,textId:record.textId,documentId:record.documentId,author:record.author,work:record.work,reference:record.canonicalRefs.join('–'),word:o.word,start:o.start,end:o.end,translation});
 }
 const rows=[...forms.values()].map(f=>({...f,variants:[...f.variants]})).sort((a,b)=>b.translationCount-a.translationCount||b.count-a.count||cmp(a.form,b.form));
 return {schema:TEACHER_INVENTORY,units,records,projections,forms:rows,groups:[...groups.values()],issues,counts:{originals:units.length,translationPassages:projections.filter(p=>p.translation).length,occurrences:byOccurrence.size,translationOccurrences:translationIds.size,forms:rows.length,translationForms:rows.filter(f=>f.translationCount>0).length}};
}
export function searchTeacherForms(inventory,{query='',translationOnly=true,offset=0,limit=80}={}){
 ensure(Number.isSafeInteger(offset)&&offset>=0&&Number.isSafeInteger(limit)&&limit>0&&limit<=200,'Página léxica inválida.');
 const term=formKey(query.trim()),rows=inventory.forms.filter(f=>(!translationOnly||f.translationCount>0)&&(!term||f.form.includes(term)));
 const ordered=translationOnly?rows:[...rows].sort((a,b)=>b.count-a.count||cmp(a.form,b.form));
 return {rows:ordered.slice(offset,offset+limit),total:ordered.length,offset,nextOffset:offset+limit<ordered.length?offset+limit:null};
}
export function teacherConcordance(inventory,form,{translationOnly=true}={}){
 const row=inventory.forms.find(f=>f.form===formKey(form));if(!row)return [];
 const units=new Map(inventory.units.map(u=>[unitVersionKey(u),u]));
 return row.occurrences.filter(o=>!translationOnly||o.translation).map(o=>{
  const u=units.get(o.unitId);ensure(u&&u.text.slice(o.start,o.end)===o.word,'Ocurrencia sin ancla literal.');
  return {...o,text:u.text};
 });
}
