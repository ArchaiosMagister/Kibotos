// Diagnostic candidates for a shifted canonical paragraph boundary.
// Strict pairs are immutable; no result of this module is used for automatic
// morphology. A candidate is not an editorial correction or a ratification.
import {corpusTokens} from './corpus-units.mjs';
import {unitVersionKey} from './analysis-records.mjs';
import {referencesFor,COLLATION_REVISION} from './teacher-collation.mjs';
import {alignTokens,ALIGNMENT_REVISION} from './annotation-alignment.mjs';
export const BOUNDARY_REVISION='teacher-boundary-v1+'+ALIGNMENT_REVISION;
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const key=(ref,start,end)=>JSON.stringify([ref,start,end]);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function teacherBoundaryCandidates(inventory,editions,report){
 ensure(inventory?.schema==='kibotos/teacher-inventory/v1'&&report?.schema==='kibotos/teacher-collation/v1'&&report.revision===COLLATION_REVISION,'Cotejo estricto incompatible.');
 const units=new Map(inventory.units.map(u=>[unitVersionKey(u),u])),records=new Map(inventory.records.map(r=>[r.unitId,r]));
 const translation=new Set(inventory.projections.filter(p=>p.translation).flatMap(p=>p.tokens.map(t=>t.occurrenceId)));
 const gaps=[],groups=[],issues=[];
 for(const group of inventory.groups){
  const edition=editions.find(e=>e.source.urn===group.urn),rows=report.rows.filter(r=>r.group===group.key);
  if(!edition||!rows.length)continue;
  const byRef=new Map();
  for(const [ordinal,p] of edition.parts.entries()){if(byRef.has(p.ref))byRef.set(p.ref,null);else byRef.set(p.ref,{...p,ordinal});}
  const local=[],remote=[],fixed=[],localIndex=new Map(),remoteIndex=new Map(),usedUnits=new Set(),usedRefs=new Set();
  for(const row of rows){
   ensure(row.edition.urn===edition.source.urn&&row.edition.sha256===edition.source.sha256,'Edición del cotejo estricto alterada.');
   for(const r of row.records){
    const rec=records.get(r.unitId),unit=units.get(r.unitId);
    ensure(rec&&unit&&unit.text===r.text&&!usedUnits.has(r.unitId),'Unidad repetida o alterada.');
    usedUnits.add(r.unitId);
    const tokens=referencesFor(rec,unit);
    ensure(tokens,'Referencias docentes ambiguas.');
    for(const t of tokens){
     const p=byRef.get(t.ref);ensure(p,'Referencia docente ausente.');
     localIndex.set(t.id,local.length);local.push({...t,unitId:r.unitId,textId:rec.textId,ordinal:p.ordinal,translation:translation.has(t.id)});
    }
   }
   for(const r of row.sourceRefs){
    const p=byRef.get(r.ref);ensure(p&&p.text===r.text&&!usedRefs.has(r.ref),'Referencia bibliográfica alterada o repetida.');
    usedRefs.add(r.ref);
    for(const t of corpusTokens(r.text)){remoteIndex.set(key(r.ref,t.start,t.end),remote.length);remote.push({...t,ref:r.ref,ordinal:p.ordinal,form:t.word});}
   }
   for(const p of row.pairs){
    const i=localIndex.get(p.occurrenceId),j=remoteIndex.get(key(p.ref,p.sourceStart,p.sourceEnd));
    ensure(Number.isSafeInteger(i)&&Number.isSafeInteger(j)&&local[i].word===p.word&&local[i].ref===p.ref&&remote[j].word===p.sourceWord,'Pareja estricta alterada.');
    fixed.push({i,j,kind:p.kind});
   }
  }
  fixed.sort((a,b)=>a.i-b.i);
  if(!local.every((t,i)=>!i||t.ordinal>=local[i-1].ordinal)||!remote.every((t,i)=>!i||t.ordinal>=remote[i-1].ordinal)||!fixed.every((p,i)=>!i||p.i>fixed[i-1].i&&p.j>fixed[i-1].j)){issues.push({group:group.key,reason:'noncanonical-order'});continue;}
  const result={key:group.key,author:group.author,work:group.work,candidates:0,translationCandidates:0,crossReference:0,translationCrossReference:0,gaps:0};
  for(let k=1;k<fixed.length;k++){
   const a=fixed[k-1],z=fixed[k];
   if(a.kind==='case-variant'||z.kind==='case-variant')continue;
   const l=local.slice(a.i+1,z.i),r=remote.slice(a.j+1,z.j);
   // No unbounded prefix/suffix; only adjacent, explicit, anchored gaps.
   if(!l.length||!r.length||l.length>80||r.length>80||local[z.i].ordinal-local[a.i].ordinal>1||remote[z.j].ordinal-remote[a.j].ordinal>1)continue;
   const refs=[...new Map(l.map(t=>[t.ref,t.ordinal]))];
   const aligned=alignTokens(l,r.map(t=>({...t,allowedRefs:refs.filter(([,ordinal])=>Math.abs(ordinal-t.ordinal)<=1).map(([ref])=>ref)})));
   const pairs=aligned.pairs.filter(p=>p.kind!=='case-variant');
   if(!pairs.some(p=>l[p.localIndex].ref!==r[p.remoteIndex].ref))continue;
   const candidates=pairs.map(p=>{
    const t=l[p.localIndex],u=r[p.remoteIndex];
    return {occurrenceId:t.id,unitId:t.unitId,textId:t.textId,declaredRef:t.ref,start:t.start,end:t.end,word:t.word,sourceRef:u.ref,sourceStart:u.start,sourceEnd:u.end,sourceWord:u.word,kind:p.kind,translation:t.translation,crossReference:t.ref!==u.ref,status:'boundary-proposal'};
   });
   const bound=p=>({occurrenceId:local[p.i].id,sourceRef:remote[p.j].ref,sourceStart:remote[p.j].start,sourceEnd:remote[p.j].end});
   gaps.push({group:group.key,author:group.author,work:group.work,editionSha256:edition.source.sha256,before:bound(a),after:bound(z),candidates});
   result.gaps++;result.candidates+=candidates.length;result.translationCandidates+=candidates.filter(p=>p.translation).length;
   result.crossReference+=candidates.filter(p=>p.crossReference).length;result.translationCrossReference+=candidates.filter(p=>p.translation&&p.crossReference).length;
  }
  groups.push(result);
 }
 const summary=Object.fromEntries(['candidates','translationCandidates','crossReference','translationCrossReference','gaps'].map(k=>[k,groups.reduce((n,g)=>n+g[k],0)]));
 return {schema:'kibotos/teacher-boundary-proposals/v1',revision:BOUNDARY_REVISION,summary,groups,gaps,issues};
}
