// Compare the teacher edition with the verified library editions. This is
// textual collation, not morphology or a replacement for the teacher's text.
import {corpusTokens,sha256Text} from './corpus-units.mjs';
import {unitVersionKey} from './analysis-records.mjs';
import {alignTokens,ALIGNMENT_REVISION} from './annotation-alignment.mjs';
export const COLLATION_REVISION='teacher-ref-collation-v1+'+ALIGNMENT_REVISION;
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sortOrder=(a,b)=>a.paragraphNumber-b.paragraphNumber;
export function referencesFor(record,unit){
 const refs=record.canonicalRefs;
 if(refs.length===1)return unit.tokens.map((t,i)=>({...t,ref:refs[0],id:record.occurrences[i].id}));
 // Do not guess the limits between two Stephanus references. The teacher
 // edition carries literal bracketed reference markers.
 const marks=[...unit.text.matchAll(/\[(\d+[a-z]?)\]/gu)].filter(m=>refs.includes(m[1]));
 if(!equal(marks.map(m=>m[1]),refs))return null;
 let i=0;
 const tokens=[];
 for(const [j,t] of unit.tokens.entries()){
  while(i+1<marks.length&&marks[i+1].index<=t.start)i++;
  if(t.start<marks[i].index||t.start<marks[i].index+marks[i][0].length)return null;
  tokens.push({...t,ref:marks[i][1],id:record.occurrences[j].id});
 }
 return tokens;
}
// Reference components join the two parts of §17 and any multi-reference
// paragraph. Every source token is offered once per teacher document, not
// once per passage; a repeated word is bound only when alignment forces it.
function components(records){
 const groups=[];
 for(const record of [...records].sort(sortOrder)){
  const hits=groups.filter(g=>g.refs.some(ref=>record.canonicalRefs.includes(ref)));
  const records2=[record,...hits.flatMap(g=>g.records)].sort(sortOrder),refs=[...new Set(records2.flatMap(r=>r.canonicalRefs))];
  for(const g of hits)groups.splice(groups.indexOf(g),1);
  groups.push({records:records2,refs});
 }
 return groups.sort((a,b)=>sortOrder(a.records[0],b.records[0]));
}
function addCounts(a,b){
 for(const k of ['originals','local','remote','literal','normalized','caseVariant','matched','unmatchedLocal','unmatchedRemote','translation','matchedTranslation','unmatchedTranslation'])a[k]=(a[k]||0)+(b[k]||0);
 return a;
}
export async function collateTeacherInventory(inventory,editions){
 ensure(inventory?.schema==='kibotos/teacher-inventory/v1'&&Array.isArray(editions),'Cotejo sin inventario docente válido.');
 const byUrn=new Map();
 for(const data of editions){
  const w=data?.source;
  ensure(w&&typeof w.urn==='string'&&/^[a-f0-9]{64}$/.test(w.sha256)&&typeof w.edition==='string'&&typeof w.url==='string'&&Array.isArray(data.parts)&&typeof data.license==='string','Edición de cotejo no identificada.');
  ensure(!byUrn.has(w.urn),'Edición de cotejo repetida.');
  const refs=new Map();
  for(const [i,p] of data.parts.entries()){
   if(!refs.has(p.ref))refs.set(p.ref,[]);
   refs.get(p.ref).push({...p,ordinal:i});
  }
  byUrn.set(w.urn,{w,refs,license:data.license});
 }
 const byUnit=new Map(inventory.units.map(u=>[unitVersionKey(u),u]));
 const translation=new Set(inventory.projections.filter(p=>p.translation).flatMap(p=>p.tokens.map(t=>t.occurrenceId)));
 const rows=[],summary={},issues=[...inventory.issues],groups=[];
 for(const group of inventory.groups){
  const records=inventory.records.filter(r=>r.documentId===group.documentId&&byUnit.get(r.unitId)?.urn===group.urn);
  const edition=byUrn.get(group.urn),totals={};
  if(!edition){issues.push({group:group.key,reason:'edition-unavailable'});continue;}
  for(const comp of components(records)){
   const locals=[],remote=[],referenceParts=[],bad=[];
   for(const r of comp.records){
    const u=byUnit.get(r.unitId),tokens=referencesFor(r,u);
    if(!tokens){bad.push({textId:r.textId,reason:'ambiguous-reference-boundary'});continue;}
    locals.push(...tokens.map(t=>({...t,textId:r.textId,unitId:r.unitId})));
   }
   for(const ref of comp.refs){
    const found=edition.refs.get(ref)||[];
    if(found.length!==1){bad.push({ref,reason:found.length?'ambiguous-library-reference':'missing-library-reference'});continue;}
    referenceParts.push(found[0]);
   }
   referenceParts.sort((a,b)=>a.ordinal-b.ordinal);
   if(!equal(referenceParts.map(p=>p.ref),comp.refs)&&referenceParts.length===comp.refs.length)bad.push({reason:'reference-order'});
   if(bad.length){issues.push(...bad.map(x=>({...x,group:group.key})));continue;}
   for(const p of referenceParts)remote.push(...corpusTokens(p.text).map(t=>({...t,form:t.word,ref:p.ref,allowedRefs:[p.ref]})));
   const aligned=alignTokens(locals,remote),sourceRefs=[];
   for(const p of referenceParts)sourceRefs.push({ref:p.ref,text:p.text,textSha256:await sha256Text(p.text)});
   const pairs=aligned.pairs.map(pair=>{
    const l=locals[pair.localIndex],r=remote[pair.remoteIndex];
    return {occurrenceId:l.id,textId:l.textId,unitId:l.unitId,start:l.start,end:l.end,word:l.word,ref:r.ref,sourceStart:r.start,sourceEnd:r.end,sourceWord:r.word,kind:pair.kind,translation:translation.has(l.id)};
   });
   const left=new Set(pairs.map(p=>p.occurrenceId)),right=new Set(pairs.map(p=>JSON.stringify([p.ref,p.sourceStart,p.sourceEnd])));
   const counts={originals:comp.records.length,local:locals.length,remote:remote.length,literal:pairs.filter(p=>p.kind==='literal').length,normalized:pairs.filter(p=>p.kind==='normalized').length,caseVariant:pairs.filter(p=>p.kind==='case-variant').length,matched:pairs.length,unmatchedLocal:locals.length-pairs.length,unmatchedRemote:remote.length-pairs.length,translation:locals.filter(t=>translation.has(t.id)).length,matchedTranslation:pairs.filter(p=>p.translation).length};
   counts.unmatchedTranslation=counts.translation-counts.matchedTranslation;
   rows.push({group:group.key,author:group.author,work:group.work,edition:{urn:edition.w.urn,sha256:edition.w.sha256,name:edition.w.edition,url:edition.w.url,license:edition.license},refs:[...comp.refs],records:comp.records.map(r=>({textId:r.textId,title:r.title,unitId:r.unitId,reference:r.canonicalRefs.join('–'),text:byUnit.get(r.unitId).text})),sourceRefs,pairs,unmatchedLocal:locals.filter(t=>!left.has(t.id)).map(t=>({occurrenceId:t.id,textId:t.textId,unitId:t.unitId,start:t.start,end:t.end,word:t.word,translation:translation.has(t.id)})),unmatchedRemote:remote.filter(t=>!right.has(JSON.stringify([t.ref,t.start,t.end]))).map(({ref,start,end,word})=>({ref,start,end,word})),status:aligned.status,counts});
   addCounts(totals,counts);addCounts(summary,counts);
  }
  groups.push({key:group.key,author:group.author,work:group.work,...totals});
 }
 return {schema:'kibotos/teacher-collation/v1',revision:COLLATION_REVISION,summary,groups,rows,issues};
}
