// Grammar search is an evidence projection, not a morphology engine.
import {TAGS,searchKey,grammarTagState,grammarTagRanges,isTranslationEligible} from './model.mjs';
import {ALIGNMENT_REVISION} from './annotation-alignment.mjs';
export const GRAMMAR_RULE_REVISION='agdt-explicit-1';
const KNOWN=new Set(TAGS);
const ensure=(ok,m)=>{if(!ok)throw Error(m);};
const normalized=s=>searchKey(s).replace(/[^\p{L}\p{N}\p{M}]+/gu,' ').trim();
export function validateTaxonomy(t){
 ensure(t?.schema==='kibotos/grammar-taxonomy/v1'&&Array.isArray(t.categories),'Repertorio gramatical inválido.');
 const concepts=t.categories.flatMap(g=>g.concepts);
 ensure(new Set(concepts).size===concepts.length&&concepts.length===TAGS.length&&concepts.every(c=>KNOWN.has(c)),'Repertorio y etiquetas no coinciden.');
 return t;
}
export function filterConcepts(taxonomy,query){
 const words=normalized(query).split(/\s+/u).filter(Boolean);
 return taxonomy.categories.map(g=>({...g,concepts:g.concepts.filter(c=>{
  const label=normalized(g.group+' '+c);return words.every(w=>label.includes(w));
 })})).filter(g=>g.concepts.length);
}
export const stateLabel=s=>({ratified:'Ratificada',audited:'Auditada',registered:'Registrada (legado)',pending:'Pendiente',external:'Propuesta externa'}[s]||s);
const normForm=s=>s.normalize('NFC').replace(/[’ʼ᾽']/gu,"'");
const validTag=s=>typeof s==='string'&&/^[a-z0-9-]{9}$/u.test(s);
const relation=s=>String(s||'').replace(/_(?:AP_CO|CO|AP)$/u,'');
const nominal=p=>['n','p','a','l','m'].includes(p[0])||p[0]==='v'&&p[4]==='p';
export function explicitMorphConcepts(tag){
 if(!validTag(tag))return [];
 const [pos,person,num,tense,mood,voice,gender,casus,degree]=tag,found=[];
 if(pos==='l')found.push('Artículo');if(pos==='p')found.push('Pronombres');if(pos==='m')found.push('Numeral');
 if(num==='d'&&(nominal(tag)||pos==='v'&&mood!=='n'))found.push('Dual');
 if(['a','d'].includes(pos)&&degree==='c')found.push('Comparativo');
 if(['a','d'].includes(pos)&&degree==='s')found.push('Superlativo');
 if(nominal(tag)&&casus==='v')found.push('Vocativo');
 if(pos==='v'){
  const time=({p:'Presente',i:'Imperfecto',f:'Futuro',a:'Aoristo',r:'Perfecto',l:'Pluscuamperfecto'})[tense];
  if(time)found.push(time);
  const mode=({s:'Subjuntivo',o:'Optativo',m:'Imperativo',p:'Participio',n:'Infinitivo'})[mood];if(mode)found.push(mode);
  const suffix=({p:'presente',a:'aoristo',f:'futuro',r:'perfecto'})[tense];
  if(suffix&&['p','n'].includes(mood))found.push((mood==='p'?'Participio':'Infinitivo')+' de '+suffix);
  if(voice==='m')found.push('Voz media');if(voice==='p')found.push('Voz pasiva');
  if(voice==='e'){found.push('Voz medio-pasiva');if(tense==='r')found.push('Perfecto medio-pasivo');}
 }
 return found;
}
function anchorValid(unit,x,tokenMap){
 const a=x?.anchor,s=x?.source;
 if(!a||!s||a.unitId!==unit.id||a.ref!==unit.ref||!['literal','normalized'].includes(a.kind)||typeof s.form!=='string'||typeof s.id!=='string'||typeof s.sentence!=='string'||!validTag(s.postag))return false;
 const t=tokenMap.get(a.start);
 return !!t&&t.end===a.end&&t.word===a.word&&unit.text.slice(a.start,a.end)===a.word&&normForm(s.form)===normForm(a.word);
}
function range(x){return {start:x.anchor.start,end:x.anchor.end,text:x.anchor.word};}
const distinctRanges=xs=>[...new Map(xs.map(x=>[x.anchor.start,range(x)])).values()].sort((a,b)=>a.start-b.start);
export function externalGrammarEvidence(unit,run,concepts){
 const payload=run?.payload;
 if(unit?.layer!=='main'||run?.unitId!==unit.id||run.kind!=='external-alignment'||run.status!=='automatic'||payload?.schema!=='kibotos/external-comparison/v1'||payload.alignmentRevision!==ALIGNMENT_REVISION||!payload.source?.id||!Array.isArray(payload.occurrences))return [];
 const wanted=new Set(concepts),tokenMap=new Map(unit.tokens.map(t=>[t.start,t]));
 const occurrences=payload.occurrences.filter(x=>anchorValid(unit,x,tokenMap)),byId=new Map(),duplicate=new Set();
 for(const x of occurrences){if(byId.has(x.source.id))duplicate.add(x.source.id);byId.set(x.source.id,x);}
 const clean=occurrences.filter(x=>!duplicate.has(x.source.id)),out=[];
 const push=(concept,rule,nodes)=>{
  if(!wanted.has(concept)||!KNOWN.has(concept))return;
  const primary=range(nodes[0]),ranges=distinctRanges(nodes);
  out.push({concept,status:'external',ranges,primary,rule,ruleRevision:GRAMMAR_RULE_REVISION,runKey:run.key,sourceId:payload.source.id,sourceUrl:payload.source.url,sourceLicense:payload.source.license,sourceAnalysis:nodes[0].source.analysis,postag:nodes[0].source.postag,relation:nodes[0].source.relation,sourceNode:nodes[0].source.id,sourceNodes:nodes.map(n=>n.source.id)});
 };
 for(const x of clean){
  const tag=x.source.postag,rel=relation(x.source.relation);
  for(const c of explicitMorphConcepts(tag))push(c,'postag:'+tag,[x]);
  const head=x.source.headId&&byId.get(x.source.headId);
  // Only dependencies whose two endpoints are in the same canonical unit,
  // with unambiguous exact anchors and the same original sentence.
  if(!head||duplicate.has(head.source.id)||head===x||x.source.sentence!==head.source.sentence||x.head?.status!=='anchored'||x.head.anchor.unitId!==unit.id||x.head.anchor.start!==head.anchor.start||x.head.anchor.end!==head.anchor.end)continue;
  const htag=head.source.postag;
  if(nominal(tag)&&tag[7]==='n'&&rel==='SBJ'&&htag[0]==='v')push('Nominativo sujeto','SBJ+n',[x,head]);
  if(nominal(tag)&&tag[7]==='n'&&rel==='PNOM'&&htag[0]==='v')push('Nominativo atributo','PNOM+n',[x,head]);
  if(nominal(tag)&&tag[7]==='a'&&rel==='OBJ'&&htag[0]==='v')push('Acusativo de objeto directo','OBJ+a',[x,head]);
  if(nominal(tag)&&nominal(htag)&&rel==='APOS')push('Aposición','APOS',[x,head]);
  if(nominal(tag)&&['ADV','ATR','OBJ'].includes(rel)&&htag[0]==='r'&&head.source.relation==='AuxP'){
   const label=({a:'Preposición con acusativo',g:'Preposición con genitivo',d:'Preposición con dativo'})[tag[7]];
   if(label)push(label,'AuxP+case',[head,x]);
  }
 }
 return out;
}
export function bankGrammarEvidence(text,concepts,{includePending=false}={}){
 const chosen=new Set(concepts),out=[];
 for(const a of text.tags){
  if(!chosen.has(a.concept))continue;
  const status=grammarTagState(a);
  if(status==='pending'&&!includePending)continue;
  const ranges=grammarTagRanges(text.text,a);
  out.push({concept:a.concept,status,ranges:ranges||[],primary:ranges?.find(r=>r.start===a.start&&r.end===a.end)||ranges?.[0]||null,evidence:a.evidence,sourceId:a.provenance?.sourceId||null,rule:a.provenance?.rule||null});
 }
 return out;
}
export function matchGrammarConcepts(evidence,concepts,mode='all'){
 if(!concepts.length)return false;
 const found=new Set(evidence.map(e=>e.concept));
 return mode==='any'?concepts.some(c=>found.has(c)):concepts.every(c=>found.has(c));
}
export function grammarMetadataMatch(t,filters){
 const {query='',author='',work='',origin='',region='',year='',session='',difficulty='',translationOnly=false}=filters;
 return (!author||t.author===author)&&(!work||t.work===work)&&(!origin||t.origin===origin)&&(!region||t.pau?.region===region)&&(!year||String(t.pau?.year)===String(year))&&(!session||t.pau?.session===session)&&(!difficulty||t.difficulty===difficulty)&&(!translationOnly||isTranslationEligible(t))&&(!query||searchKey([t.title,t.author,t.work,t.reference,t.text].join(' ')).includes(searchKey(query)));
}
export function searchBankGrammar(texts,concepts,filters={}){
 return texts.filter(t=>grammarMetadataMatch(t,filters)).map(t=>({kind:'bank',id:t.id,title:t.title,author:t.author,work:t.work,reference:t.reference,text:t.text,origin:t.origin,evidence:bankGrammarEvidence(t,concepts,filters)})).filter(r=>matchGrammarConcepts(r.evidence,concepts,filters.mode));
}
export async function searchExternalGrammar(store,catalog,concepts,filters={}){
 if(!concepts.length||!filters.includePending)return [];
 if(filters.region||filters.year||filters.session||filters.origin&&filters.origin!=='library'||filters.difficulty&&filters.difficulty!=='?')return [];
 const editions=new Map(catalog.map(w=>[w.urn+'|'+w.sha256,w])),found=new Map();
 await store.scanRuns((u,r)=>{
  const w=editions.get(u.urn+'|'+u.editionSha256);
  if(!w||!w.canonical||u.layer!=='main')return;
  const meta={title:w.author+' · '+w.work+' '+u.ref,author:w.author,work:w.work,reference:u.ref,text:u.text,origin:'library',genre:w.genre,difficulty:'?'};
  if(!grammarMetadataMatch(meta,filters))return;
  const evidence=externalGrammarEvidence(u,r,concepts);
  if(!evidence.length)return;
  if(!found.has(u.id))found.set(u.id,{kind:'corpus',id:u.id,...meta,urn:u.urn,editionSha256:u.editionSha256,textSha256:u.textSha256,evidence:[]});
  found.get(u.id).evidence.push(...evidence);
 },{kind:'external-alignment'});
 return [...found.values()].filter(r=>matchGrammarConcepts(r.evidence,concepts,filters.mode)).sort((a,b)=>a.author.localeCompare(b.author,'es')||a.work.localeCompare(b.work,'es')||a.reference.localeCompare(b.reference,'es',{numeric:true}));
}
export function ratifiedTag(text,proposal){
 ensure(proposal?.status==='external'&&KNOWN.has(proposal.concept)&&proposal.primary&&Array.isArray(proposal.ranges),'Propuesta gramatical inválida.');
 const p=proposal.primary;
 const tag={concept:proposal.concept,evidence:p.text,start:p.start,end:p.end,ranges:proposal.ranges.map(r=>({...r})),reviewStatus:'teacher-ratified',provenance:{type:'external-confirmed-by-teacher',sourceId:proposal.sourceId,sourceUrl:proposal.sourceUrl,sourceLicense:proposal.sourceLicense,sourceAnalysis:proposal.sourceAnalysis,sourceNode:proposal.sourceNode,sourceNodes:proposal.sourceNodes,runKey:proposal.runKey,rule:proposal.rule,ruleRevision:proposal.ruleRevision}};
 ensure(grammarTagRanges(text,tag)!==null,'La propuesta no coincide con el texto.');
 return tag;
}
