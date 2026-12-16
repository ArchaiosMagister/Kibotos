// Compose two independently verified alignments: teacher -> library ->
// published GLAUx node. Never infer a lemma from spelling alone.
import {createCorpusUnit,sha256Text} from './corpus-units.mjs';
import {unitVersionKey,validateCorpusUnit,prepareAnalysisJob,automaticRecord} from './analysis-records.mjs';
import {collateTeacherInventory,COLLATION_REVISION} from './teacher-collation.mjs';
import {parseTreebank,alignTreebank,ALIGNMENT_REVISION} from './annotation-alignment.mjs';
import {verifyAnnotationBytes} from './external-annotations.mjs';
import {BACKUP_SCHEMA} from './analysis-backup.mjs';
import {TEACHER_MORPHOLOGY,TEACHER_MORPHOLOGY_RULES,teacherMorphologyEvidence,verifyTeacherMorphologyHashes,closedTeacherSentence,validDependencyFields} from './teacher-morphology-record.mjs';
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const address=(ref,start,end)=>JSON.stringify([ref,start,end]);
const validNode=(n,s)=>n&&n.lexical&&!n.artificial&&n.analysis===s.annotationLayer&&typeof n.lemma==='string'&&n.lemma.trim()&&/^[a-z0-9-]{9}$/u.test(n.postag);
export async function prepareTeacherMorphology(inventory,parsed,descriptor,bytes){
 ensure(parsed?.source.urn===descriptor.editionUrn&&descriptor.format==='glaux'&&['manual','auto'].includes(descriptor.annotationLayer),'Fuente no identificada para el corpus docente.');
 const source=await verifyAnnotationBytes(descriptor,bytes),xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
 ensure(!/<!DOCTYPE|<!ENTITY/iu.test(xml),'El XML anotado contiene declaraciones no admitidas.');
 const tree=parseTreebank(xml,descriptor);
 ensure(!descriptor.actualNodes||tree.tokens.length===descriptor.actualNodes,'Recuento de nodos distinto del fichero auditado.');
 return buildTeacherMorphology(inventory,parsed,source,tree);
}
export async function buildTeacherMorphology(inventory,parsed,source,tree){
 ensure(source?.editionUrn===parsed?.source.urn&&source.format==='glaux','Edición de anotaciones incompatible.');
 const report=await collateTeacherInventory(inventory,[parsed]),rows=report.rows.filter(r=>r.edition.urn===source.editionUrn);
 const requested=new Set(rows.flatMap(r=>r.refs)),parts=parsed.parts.filter(p=>requested.has(p.ref));
 ensure(parts.length===requested.size&&new Set(parts.map(p=>p.ref)).size===parts.length,'Referencias bibliográficas ambiguas.');
 const libUnits=await Promise.all(parts.map(p=>createCorpusUnit(parsed.source,p.ref,'main',p.text))),libByRef=new Map(libUnits.map(u=>[u.ref,u]));
 // Limit the source comparison to exact cited references. No fallback by
 // guessed section; range or editorial nodes are not assigned heuristically.
 const sourceTree={...tree,tokens:tree.tokens.filter(t=>requested.has(t.ref))};
 const alignment=alignTreebank(libUnits,sourceTree),nodes=new Map();
 for(const match of alignment.matches){
  const key=address(match.ref,match.start,match.end);
  ensure(!nodes.has(key),'Nodo bibliográfico duplicado.');nodes.set(key,match);
 }
 const unitMap=new Map(inventory.units.map(u=>[unitVersionKey(u),u]));
 const sourceSentences=new Map();
 for(const n of tree.tokens){if(!sourceSentences.has(n.sentence))sourceSentences.set(n.sentence,[]);sourceSentences.get(n.sentence).push(n);}
 const records=[],covered=new Set(),translationCovered=new Set(),rejected={caseVariant:0,missingTreebank:0,invalidSource:0};
 for(const row of rows){
  for(const p of row.sourceRefs)ensure(libByRef.get(p.ref)?.textSha256===p.textSha256,'El cotejo textual ya no coincide con la edición anotada.');
  // Include all original unit identities in this shared reference block.
  // A later expansion of the teacher corpus creates a new calculation.
  const basis=await sha256Text(JSON.stringify([COLLATION_REVISION,ALIGNMENT_REVISION,row.records.map(r=>r.unitId),row.sourceRefs.map(p=>[p.ref,p.textSha256])]));
  for(const r of row.records){
   const unit=unitMap.get(r.unitId);ensure(unit,'Unidad docente ausente.');
   const occurrences=[];
   for(const p of row.pairs.filter(p=>p.unitId===r.unitId)){
    const match=nodes.get(address(p.ref,p.sourceStart,p.sourceEnd));
    if(p.kind==='case-variant'||match?.kind==='case-variant'){rejected.caseVariant++;continue;}
    if(!match){rejected.missingTreebank++;continue;}
    if(!validNode(match.source,source)||!validDependencyFields(match.source)){rejected.invalidSource++;continue;}
    ensure(match.word===p.sourceWord&&unit.text.slice(p.start,p.end)===p.word&&!covered.has(p.occurrenceId),'Cadena de anclaje morfológico alterada.');
    occurrences.push({anchor:{unitId:r.unitId,start:p.start,end:p.end,word:p.word},library:{ref:p.ref,start:p.sourceStart,end:p.sourceEnd,word:p.sourceWord,kind:p.kind},node:match.source,sourceKind:match.kind,status:'external-proposal'});
    covered.add(p.occurrenceId);if(p.translation)translationCovered.add(p.occurrenceId);
   }
   occurrences.sort((a,b)=>a.anchor.start-b.anchor.start);
   const closedSentences=[];
   const localSentences=new Map();
   for(const o of occurrences){if(!localSentences.has(o.node.sentence))localSentences.set(o.node.sentence,[]);localSentences.get(o.node.sentence).push(o);}
   for(const [sentence,local] of localSentences){
    // Use the entire verified XML, not the reference-filtered tree. An omitted,
    // artificial, unanchored or non-punctuation nonlexical node blocks closure.
    const all=sourceSentences.get(sentence)||[];
    if(!all.length||all.some(n=>n.artificial||!n.lexical&&!/^[\p{P}]+$/u.test(n.form)))continue;
    const ids=all.filter(n=>n.lexical).map(n=>n.id);
    if(JSON.stringify(ids)!==JSON.stringify(local.map(o=>o.node.id))||!closedTeacherSentence(local,unit))continue;
    closedSentences.push({sentence,nodeIds:ids});
   }
   records.push({unit,payload:{schema:TEACHER_MORPHOLOGY,rules:TEACHER_MORPHOLOGY_RULES,basis,source,edition:row.edition,sourceRefs:row.sourceRefs,occurrences,closedSentences}});
  }
 }
 const originalUnits=inventory.units.filter(u=>u.urn===source.editionUrn),translation=new Set(inventory.projections.filter(p=>p.translation&&unitMap.get(p.unitId)?.urn===source.editionUrn).flatMap(p=>p.tokens.map(t=>t.occurrenceId)));
 const total=originalUnits.reduce((n,u)=>n+u.tokens.length,0);
 return {source,records,summary:{units:originalUnits.length,comparedUnits:records.length,occurrences:total,proposed:covered.size,unproposed:total-covered.size,translation:translation.size,translationProposed:translationCovered.size,translationUnproposed:translation.size-translationCovered.size,manual:source.annotationLayer==='manual'?covered.size:0,automatic:source.annotationLayer==='auto'?covered.size:0,sourceLexical:sourceTree.tokens.filter(t=>t.lexical&&!t.artificial).length,libraryAligned:alignment.summary.matched,rejected,issues:report.issues.filter(i=>i.group&&inventory.groups.find(g=>g.key===i.group)?.urn===source.editionUrn)}};
}
export async function makeTeacherMorphologyBackup(comparison,now=Date.now()){
 ensure(comparison?.source&&Array.isArray(comparison.records)&&comparison.records.length<=10000&&Number.isSafeInteger(now)&&now>=0,'Lote morfológico inválido.');
 const out={schema:BACKUP_SCHEMA,createdAt:now,units:[],jobs:[],runs:[],reviews:[]},ids=new Set();
 for(const row of comparison.records){
  const unit=await validateCorpusUnit(row.unit),p=row.payload;
  ensure(!ids.has(unit.id)&&JSON.stringify(p.source)===JSON.stringify(comparison.source),'Unidad o fuente morfológica duplicada.');ids.add(unit.id);
  await verifyTeacherMorphologyHashes(p);
  const versions={engine:'external-treebank',engineData:p.source.sha256,selector:'none',syntax:'none',rules:p.rules+'+'+p.basis,source:p.source.repo+'@'+p.source.ref+'/'+p.source.path};
  const job=await prepareAnalysisJob(unit,{kind:'external-morphology',versions}),j={...job,status:'done',attempts:1,lease:null,error:null,createdAt:now,completedAt:now};
  out.units.push(unit);out.jobs.push(j);out.runs.push(automaticRecord(j,unit,{payload:p,evidence:teacherMorphologyEvidence(p)},now));
 }
 return out;
}
// Sources may have more than one historical calculation. Group per occurrence
// and per source; do not make an older proposal or identical duplicate a vote.
export function morphologyCoverage(inventory,runs){
 const byOccurrence=new Map(),units=new Map(inventory.units.map(u=>[unitVersionKey(u),u])),translation=new Set(inventory.projections.filter(p=>p.translation).flatMap(p=>p.tokens.map(t=>t.occurrenceId)));
 for(const run of runs){
  if(run?.kind!=='external-morphology'||!units.has(run.unitId)||run.status!=='automatic')continue;
  const u=units.get(run.unitId);
  for(const o of run.payload.occurrences){
   const id=JSON.stringify([run.unitId,o.anchor.start,o.anchor.end]);
   if(!byOccurrence.has(id))byOccurrence.set(id,new Map());
   const key=JSON.stringify([run.payload.source.id,run.payload.source.blob,o.node.id,o.node.lemma,o.node.postag]);
   const choices=byOccurrence.get(id);if(!choices.has(key))choices.set(key,{...o,source:run.payload.source,runKey:run.key});
  }
 }
 const rows=inventory.records.flatMap(r=>r.occurrences.map(o=>({id:o.id,unitId:r.unitId,textId:r.textId,reference:r.canonicalRefs.join('–'),author:r.author,work:r.work,word:o.word,start:o.start,end:o.end,translation:translation.has(o.id),proposals:[...(byOccurrence.get(o.id)?.values()||[])]})));
 return {rows,summary:{total:rows.length,proposed:rows.filter(r=>r.proposals.length).length,translation:rows.filter(r=>r.translation).length,translationProposed:rows.filter(r=>r.translation&&r.proposals.length).length,divergent:rows.filter(r=>morphologyStatus(r)==='divergent').length}};
}

 // An occurrence is counted once, even when several sources or historical
 // calculations support the same lemma and tag. Source diversity is not a vote.
export function morphologyStatus(row){
 const proposals=row.proposals;
 if(!proposals.length)return 'pending';
 return new Set(proposals.map(p=>JSON.stringify([p.node.lemma.normalize('NFC'),p.node.postag]))).size>1?'divergent':'documented';
}
export function filterMorphologyRows(rows,{translationOnly=true,status='all',author='',query=''}={}){
 const q=query.trim().normalize('NFC');
 return rows.filter(r=>(!translationOnly||r.translation)&&(!author||r.author===author)&&(status==='all'||(status==='proposed'?r.proposals.length>0:morphologyStatus(r)===status))&&(!q||r.word.normalize('NFC').includes(q)||r.proposals.some(p=>p.node.lemma.normalize('NFC').includes(q))));
}
export function morphologyReviewByAuthor(rows){
 const groups=new Map();
 function totals(){return {total:0,proposed:0,pending:0,divergent:0,manual:0,automatic:0};}
 function add(s,r){
  s.total++;const status=morphologyStatus(r);
  if(status==='pending')s.pending++;else s.proposed++;
  if(status==='divergent')s.divergent++;
  if(r.proposals.some(p=>p.node.analysis==='manual'))s.manual++;
  if(r.proposals.some(p=>p.node.analysis==='auto'))s.automatic++;
 }
 for(const r of rows){
  if(!groups.has(r.author))groups.set(r.author,{author:r.author,all:totals(),translation:totals()});
  const g=groups.get(r.author);add(g.all,r);if(r.translation)add(g.translation,r);
 }
 return [...groups.values()];
}


// K10a: a documentary concordance, not a lemma selector. The grouping key
// preserves accents and POS. Homonymous entries sharing both remain unresolved.
export const TEACHER_LEMMA_INDEX='kibotos/teacher-lemma-index/v1';
const lemmaIdentity=n=>JSON.stringify([n.lemma.normalize('NFC'),n.postag[0]]);
const lemmaSort=(a,b)=>a.lemma.localeCompare(b.lemma,'el')||a.pos.localeCompare(b.pos)||a.key.localeCompare(b.key);
function countLemmaRows(rows){
 const counts={total:rows.length,documented:0,divergent:0,pending:0};
 for(const r of rows)counts[morphologyStatus(r)]++;
 return counts;
}
function lemmaScope(r,{translationOnly=true,author=''}={}){
 return (!translationOnly||r.translation)&&(!author||r.author===author);
}
function lemmaEntryScope(r,filters){
 return lemmaScope(r,filters)&&(filters.includeDivergent||r.status==='documented');
}
export function buildTeacherLemmaIndex(inventory,runs){
 const coverage=morphologyCoverage(inventory,runs),groups=new Map();
 for(const r of coverage.rows){
  const status=morphologyStatus(r),choices=new Map();
  for(const p of r.proposals){
   const key=lemmaIdentity(p.node);
   if(!choices.has(key))choices.set(key,[]);
   choices.get(key).push(p);
  }
  for(const [key,proposals] of choices){
   if(!groups.has(key)){
    const [lemma,pos]=JSON.parse(key);groups.set(key,{key,lemma,pos,entries:[]});
   }
   groups.get(key).entries.push({...r,status,matching:proposals});
  }
 }
 return {schema:TEACHER_LEMMA_INDEX,groups:[...groups.values()].sort(lemmaSort),rows:coverage.rows,authors:[...new Set(coverage.rows.map(r=>r.author))].sort((a,b)=>a.localeCompare(b,'es'))};
}
export function searchTeacherLemmas(index,filters={}){
 const {query='',pos='',sort='frequency',offset=0,limit=60}=filters;
 ensure(['frequency','alphabetical','forms'].includes(sort),'Orden léxico inválido.');
 ensure(Number.isSafeInteger(offset)&&offset>=0&&Number.isSafeInteger(limit)&&limit>0&&limit<=200,'Página léxica inválida.');
 const term=query.trim().normalize('NFC'),scoped=index.rows.filter(r=>lemmaScope(r,filters)),rows=[];
 for(const g of index.groups){
  if(pos&&g.pos!==pos)continue;
  const entries=g.entries.filter(r=>lemmaEntryScope(r,filters));
  if(!entries.length||term&&!g.lemma.includes(term)&&!entries.some(r=>r.word.normalize('NFC').includes(term)))continue;
  const documented=entries.filter(r=>r.status==='documented').length,divergent=entries.length-documented;
  rows.push({key:g.key,lemma:g.lemma,pos:g.pos,documented,divergent,forms:new Set(entries.map(r=>r.word.normalize('NFC'))).size});
 }
 rows.sort((a,b)=>sort==='alphabetical'?lemmaSort(a,b):sort==='forms'?b.forms-a.forms||b.documented-a.documented||lemmaSort(a,b):b.documented-a.documented||b.divergent-a.divergent||lemmaSort(a,b));
 return {rows:rows.slice(offset,offset+limit),total:rows.length,offset,nextOffset:offset+limit<rows.length?offset+limit:null,counts:countLemmaRows(scoped)};
}
export function teacherLemmaConcordance(inventory,index,key,filters={}){
 const g=index.groups.find(g=>g.key===key);if(!g)return null;
 const units=new Map(inventory.units.map(u=>[unitVersionKey(u),u]));
 const entries=g.entries.filter(r=>lemmaEntryScope(r,filters)).map(r=>{
  const u=units.get(r.unitId);
  ensure(u&&u.text.slice(r.start,r.end)===r.word,'Ocurrencia sin ancla literal.');
  return {...r,text:u.text};
 });
 const forms=new Map(),authors=new Map();
 for(const r of entries){
  if(!authors.has(r.author))authors.set(r.author,{author:r.author,documented:0,divergent:0});
  authors.get(r.author)[r.status]++;
  // Count each reading at most once per original occurrence, even if
  // several sources or historical runs contain it. Divergent alternatives
  // are not added to the documented frequency.
  const tags=new Set(r.matching.map(p=>p.node.postag));
  for(const postag of tags){
   const form=r.word.normalize('NFC'),k=JSON.stringify([form,postag]);
   if(!forms.has(k))forms.set(k,{key:k,form,postag,variants:new Set(),documented:0,divergent:0});
   const f=forms.get(k);f.variants.add(r.word);f[r.status]++;
  }
 }
 return {key:g.key,lemma:g.lemma,pos:g.pos,documented:entries.filter(r=>r.status==='documented').length,divergent:entries.filter(r=>r.status==='divergent').length,entries,authors:[...authors.values()].sort((a,b)=>a.author.localeCompare(b.author,'es')),forms:[...forms.values()].map(f=>({...f,variants:[...f.variants]})).sort((a,b)=>b.documented-a.documented||b.divergent-a.divergent||a.form.localeCompare(b.form,'el')||a.postag.localeCompare(b.postag))};
}
export async function readTeacherLemmaIndex(store,inventory){
 const ids=new Set(inventory.records.map(r=>r.unitId)),runs=[];
 if(ids.size)await store.scanRuns((u,r)=>{
  if(u.layer==='teacher:original'&&ids.has(u.id)&&r.unitId===u.id&&r.kind==='external-morphology'&&r.status==='automatic')runs.push(r);
 },{kind:'external-morphology'});
 return buildTeacherLemmaIndex(inventory,runs);
}

// K10b/c: documentary inflection groups and comparable lower-bound
// frequencies. Denominators include all original occurrences (also pending).
// No unattested paradigm slots, headwords or resolved homonyms are inferred.
export function teacherLemmaFeatureGroups(concordance){
 const groups=new Map();
 for(const r of concordance.entries){
  for(const postag of new Set(r.matching.map(p=>p.node.postag))){
   if(!groups.has(postag))groups.set(postag,{postag,documented:0,divergent:0});
   groups.get(postag)[r.status]++;
  }
 }
 return [...groups.values()].map(g=>({...g,forms:concordance.forms.filter(f=>f.postag===g.postag)}))
  .sort((a,b)=>b.documented-a.documented||b.divergent-a.divergent||a.postag.localeCompare(b.postag));
}
export function teacherLemmaFrequencies(index,key){
 const g=index.groups.find(g=>g.key===key);if(!g)return null;
 const matches=new Map(g.entries.map(r=>[r.id,r.status]));
 const empty=()=>({total:0,covered:0,documented:0,divergent:0,pending:0,unresolved:0});
 const summary=()=>({all:empty(),translation:empty()});
 const total=summary(),authors=new Map(index.authors.map(author=>[author,{author,...summary()}]));
 function add(scope,row){
  const status=morphologyStatus(row),match=matches.get(row.id);
  scope.total++;
  if(status==='pending')scope.pending++;else scope.covered++;
  if(status==='divergent')scope.unresolved++;
  if(match==='documented')scope.documented++;
  if(match==='divergent')scope.divergent++;
 }
 for(const r of index.rows){
  const a=authors.get(r.author);
  add(total.all,r);add(a.all,r);
  if(r.translation){add(total.translation,r);add(a.translation,r);}
 }
 const rate=s=>({...s,perThousand:s.total&&s.covered?1000*s.documented/s.total:null});
 const finish=s=>({...s,all:rate(s.all),translation:rate(s.translation)});
 return {key,...finish(total),authors:[...authors.values()].map(finish)};
}


// Private, session-only teaching resource. All lexical links remain candidates.
export function parseTeacherEtymology(data){
 const clean=(v,n)=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=n&&!/[\p{C}<>]/u.test(v);
 const page=n=>Number.isSafeInteger(n)&&n>0&&n<=10000;
 ensure(data?.schema==='kibotos/etymology/v1'&&clean(data.source,150)&&Array.isArray(data.rows)&&data.rows.length>0&&data.rows.length<=5000,'Repertorio etimológico inválido.');
 const seen=new Set();
 const rows=data.rows.map((r,i)=>{
  const error='Ficha etimológica inválida · '+(i+1);
  ensure(clean(r?.lemma,80)&&/^\p{Script=Greek}[\p{Script=Greek}\p{M}]*$/u.test(r.lemma)&&page(r.page),error);
  const lemma=r.lemma.normalize('NFC');
  ensure(!seen.has(lemma),'Lema repetido en la ficha '+(i+1));seen.add(lemma);
  const pair=v=>{
   ensure(Array.isArray(v)&&v.length===2&&v.every(x=>clean(x,80)&&/^\p{Script=Latin}[\p{Script=Latin}\p{M}·’'-]*$/u.test(x)),error);
   const out=v.map(x=>x.normalize('NFC'));
   ensure(out[0].toLowerCase()!==out[1].toLowerCase(),error);return out;
  };
  const entry={lemma,page:r.page,es:pair(r.es),va:pair(r.va)};
  if(r.witness!==undefined){
   const w=r.witness;
   ensure(clean(w?.file,100)&&page(w.page)&&[0,1].includes(w.index),error);
   entry.witness={file:w.file,page:w.page,index:w.index};
  }
  return entry;
 });
 return {source:data.source,rows};
}
export function searchTeacherEtymology(bank,index,{query='',language='both',attested=false}={}){
 const q=query.trim().normalize('NFC'),modern=q.toLowerCase(),groups=new Map();
 for(const g of index?.groups||[]){
  const entries=g.entries.filter(e=>e.translation&&e.status==='documented');
  if(!entries.length)continue;
  if(!groups.has(g.lemma))groups.set(g.lemma,[]);
  groups.get(g.lemma).push({key:g.key,pos:g.pos,count:entries.length});
 }
 return bank.rows.filter(r=>(!attested||groups.has(r.lemma))&&(!q||r.lemma.includes(q)||
  ['es','va'].some(k=>(language==='both'||language===k)&&r[k].some(x=>x.toLowerCase().includes(modern)))))
  .map(r=>({...r,links:groups.get(r.lemma)||[]})).sort((a,b)=>a.lemma.localeCompare(b.lemma,'el'));
}
