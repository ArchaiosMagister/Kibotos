import {test,expect} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
test('reference-local comparison of fixed external annotations',async({page},info)=>{
 test.setTimeout(600000);
 const catalog=JSON.parse(await readFile('data/catalog.json','utf8')),manifest=JSON.parse(await readFile('audit-annotations/manifest.json','utf8'));
 await page.goto('/');
 const result=await page.evaluate(async({catalog,manifest})=>{
  const {loadWork}=await import('/src/library.mjs');
  const {corpusUnits}=await import('/src/corpus-units.mjs');
  const {parseTreebank,alignTreebank,compareAligned,ALIGNMENT_REVISION}=await import('/src/annotation-alignment.mjs');
  const {verifySourceBytes}=await import('/src/library-source.mjs');
  const {verifyAnnotationBytes,buildExternalComparison,readAgdtSemanticLabels}=await import('/src/external-annotations.mjs');
  const {openAnalysisStore}=await import('/src/analysis-store.mjs');
  const {externalGrammarEvidence,searchExternalGrammar,COMPLEX_CONCEPTS,GRAMMAR_RULE_REVISION,SEMANTIC_CONCEPTS,SEMANTIC_RULE_REVISION}=await import('/src/grammar-search.mjs');
  const {TAGS}=await import('/src/model.mjs');
  const store=await openAnalysisStore();
  const corpus=new Map(),comparison=new Map(),results=[],manualSemantics=new Map();
  for(const s of manifest){
   let units=corpus.get(s.editionUrn);
   if(!units){units=await corpusUnits(await loadWork(catalog.find(w=>w.urn===s.editionUrn)));corpus.set(s.editionUrn,units);}
   const response=await fetch('/'+s.file);if(!response.ok)throw Error('Source unavailable '+s.id);
   const bytes=await response.arrayBuffer();await verifySourceBytes(s,bytes);
   const xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes),tree=parseTreebank(xml,s);
   // Read original AGDT semantic labels for this isolated audit only.
   // They are not written into the existing comparison runs.
   if(s.format==='agdt'){
    const doc=new DOMParser().parseFromString(xml,'application/xml');
    for(const sentence of doc.getElementsByTagName('sentence'))for(const w of sentence.getElementsByTagName('word')){
     const id=w.getAttribute('id');if(id)manualSemantics.set(sentence.getAttribute('id')+':'+id,w.getAttribute('sg')||'');
    }
   }
   const x=alignTreebank(units,tree);
   if(x.matches.some(m=>{const u=units.find(v=>v.key===m.unitKey);return !u||u.text.slice(m.start,m.end)!==m.word||u.textSha256!==m.textSha256;}))throw Error('Invalid anchor');
   if(x.summary.matched+x.summary.unmatchedLocal!==x.summary.local||x.summary.matched+x.summary.unmatchedRemote!==x.summary.remote||x.summary.sourceLexical!==x.summary.remote+x.summary.unreferenced+x.summary.editorialOnly+x.summary.outside)throw Error('Count reconciliation failed');
   if(s.id.endsWith('-library'))comparison.set(s.id,x.matches);
   const provenance=await verifyAnnotationBytes(s,bytes),prepared=buildExternalComparison(units,x,provenance,s.format==='agdt'?readAgdtSemanticLabels(xml):null);
   const saved=await store.importExternalComparison(prepared,1);
   const again=await store.importExternalComparison(prepared,2);
   if(saved.runs!==prepared.rows.length+prepared.semanticRows.length||again.runs!==0||again.units!==0||again.jobs!==0||again.reviews!==0)throw Error('Production import not idempotent: '+s.id);
   results.push({id:s.id,sha256:s.sha256,blob:s.blob,bytes:s.bytes,expectedNodes:s.expectedTokens,counts:x.summary,references:x.rows,storedRuns:saved.runs,semanticRuns:prepared.semanticRows.length});
  }
  const stats=await store.stats(),grammar={},complex={},complexSet=new Set(COMPLEX_CONCEPTS);
  // Source semantic comparisons are agreement diagnostics, not gold-standard precision.
  const semanticPrefixes={'Participio concertado':['adj crc'],'Participio atributivo':['adj atr'],'Participio sustantivado':['sbs '],'Participio predicativo':['adj spl'],'Participio completivo':['adj spl'],'Infinitivo articular':['dpd art'],'Subordinada de relativo':['dpn adj_cls'],'Subordinada completiva':['dpn sbs_cls'],'Subordinada temporal':['dpn adv_cls tmp'],'Subordinada causal':['dpn adv_cls cau'],'Subordinada final':['dpn adv_cls fnl'],'Subordinada condicional':['dpn adv_cls cnd'],'Subordinada consecutiva':['dpn adv_cls cns','dpd vrb unc cns'],'Infinitivo consecutivo':['dpd vrb unc cns']};
  let payloadBytes=0;
  await store.scanRuns((u,r)=>{
   payloadBytes+=new TextEncoder().encode(JSON.stringify(r)).byteLength;
   const source=r.payload.source.id;if(!grammar[source])grammar[source]={units:0,evidences:0,concepts:{}};
   grammar[source].units++;
   const candidates=externalGrammarEvidence(u,r,TAGS);
   for(const e of candidates){
    if(e.status!=='external'||e.ranges.some(x=>u.text.slice(x.start,x.end)!==x.text))throw Error('Projected evidence not literal');
    grammar[source].evidences++;grammar[source].concepts[e.concept]=(grammar[source].concepts[e.concept]||0)+1;
    if(complexSet.has(e.concept)){
     if(e.ruleRevision!==GRAMMAR_RULE_REVISION||e.sourceNodes.length!==e.ranges.length||e.ranges.length<2)throw Error('Complex candidate without distinct anchors');
     const bySource=complex[source]||(complex[source]={}),entry=bySource[e.concept]||(bySource[e.concept]={count:0,manual:0,auto:0,unknown:0,semanticAgreement:0,semanticMismatch:0,semanticUnavailable:0,sample:[]});
     entry.count++;const kind=e.sourceAnalysis==='manual'?'manual':e.sourceAnalysis==='auto'?'auto':'unknown';entry[kind]++;
     const prefixes=semanticPrefixes[e.concept],sg=source==='agdt-library'?manualSemantics.get(e.sourceNode):null;
     const semanticStatus=!prefixes||!sg?'semanticUnavailable':prefixes.some(p=>sg===p||sg.startsWith(p+' ')||p.endsWith(' ')&&sg.startsWith(p))?'semanticAgreement':'semanticMismatch';
     entry[semanticStatus]++;
     // Deterministic bounded review index; references/offsets only, no copied Greek or SG payloads.
     if(entry.sample.length<12)entry.sample.push({ref:u.ref,start:e.primary.start,end:e.primary.end,rule:e.rule,kind,semanticStatus});
    }
   }
  },{kind:'external-alignment'});
  const dual=await searchExternalGrammar(store,catalog,['Dual'],{includePending:true});
  if(!dual.length||dual.some(r=>r.evidence.some(e=>e.status!=='external')))throw Error('Production search failed');
  const complexResults=await searchExternalGrammar(store,catalog,COMPLEX_CONCEPTS,{includePending:true,mode:'any'});
  if(!complexResults.length||complexResults.some(r=>r.evidence.some(e=>e.status!=='external')))throw Error('Complex syntax search failed');
  const complexReferences={};for(const r of complexResults)for(const c of new Set(r.evidence.map(e=>e.concept)))complexReferences[c]=(complexReferences[c]||0)+1;
  for(const c of ['Genitivo absoluto','Acusativo con infinitivo','Participio atributivo','Subordinada de relativo'])if(!complexReferences[c])throw Error('Missing production candidates for '+c);
  if(await searchExternalGrammar(store,catalog,COMPLEX_CONCEPTS,{mode:'any'}).then(x=>x.length))throw Error('External syntax must remain opt-in');
  const semantic={runs:0,labels:0,concepts:{}};
  await store.scanRuns((u,r)=>{
   semantic.runs++;semantic.labels+=r.payload.occurrences.filter(x=>x.sg).length;
   if(r.payload.source.format!=='agdt')throw Error('Unexpected semantic source');
   for(const e of externalGrammarEvidence(u,r,SEMANTIC_CONCEPTS)){
    if(e.ruleRevision!==SEMANTIC_RULE_REVISION||!e.sourceSemantic||e.status!=='external'||e.ranges.some(x=>u.text.slice(x.start,x.end)!==x.text))throw Error('Invalid semantic proposal');
    semantic.concepts[e.concept]=(semantic.concepts[e.concept]||0)+1;
   }
  },{kind:'external-semantics'});
  const semanticHits=await searchExternalGrammar(store,catalog,['Participio temporal','Participio causal'],{mode:'any',includePending:true});
  if(!semantic.runs||!semantic.concepts['Participio temporal']||!semanticHits.length)throw Error('Semantic source not projected');
  if(await searchExternalGrammar(store,catalog,['Participio temporal'],{}).then(x=>x.length))throw Error('Semantic proposals not opt-in');
  // Full-size backup round trip in the isolated audit browser.
  const {makeAnalysisArchive,restoreAnalysisArchive}=await import('/src/analysis-archive.mjs');
  const snapshotAt=1700000000000,parts=await store.exportBackupParts(snapshotAt);
  const archive=await makeAnalysisArchive(parts,snapshotAt);
  store.close();
  await new Promise((resolve,reject)=>{const d=indexedDB.deleteDatabase('kibotos-analysis-v1');d.onsuccess=resolve;d.onerror=()=>reject(d.error);d.onblocked=()=>reject(Error('Audit database deletion blocked'));});
  const restored=await openAnalysisStore();
  let restoredStats,restoredDual,restoredSemantic;
  try{
   const imported=await restoreAnalysisArchive(restored,archive.blob);
   restoredStats=await restored.stats();
   restoredDual=(await searchExternalGrammar(restored,catalog,['Dual'],{includePending:true})).length;
   restoredSemantic=(await searchExternalGrammar(restored,catalog,['Participio temporal','Participio causal'],{mode:'any',includePending:true})).length;
   if(imported.stats.runs!==stats.runs||JSON.stringify(restoredStats)!==JSON.stringify(stats)||restoredDual!==dual.length||restoredSemantic!==semanticHits.length)throw Error('Production backup round trip failed');
  }finally{restored.close();}
  const archiveAudit={parts:archive.manifest.parts.length,jsonBytes:archive.manifest.totalBytes,counts:archive.manifest.counts,restoredStats,restoredDual,restoredSemantic};
  return {alignmentRevision:ALIGNMENT_REVISION,sources:results,comparison:compareAligned(comparison.get('glaux-library'),comparison.get('agdt-library')),production:{stats,grammar,payloadBytes,dualResults:dual.length,complexRuleRevision:GRAMMAR_RULE_REVISION,complexReferences,complex,semantic,semanticHits:semanticHits.length,archive:archiveAudit}};
 },{catalog,manifest});
 await writeFile('audit-annotations/results-'+info.project.name+'.json',JSON.stringify(result,null,2));
 console.log('SUMMARY '+JSON.stringify({alignmentRevision:result.alignmentRevision,sources:result.sources.map(({references,...x})=>x),comparison:result.comparison,production:result.production}));
 expect(result.sources).toHaveLength(4);expect(result.sources.every(s=>s.counts.matched>0)).toBe(true);
 expect(result.sources.find(s=>s.id==='agdt-library').counts.sourceSentences).toBe(51);
 expect(result.sources.find(s=>s.id==='agdt-library').counts.sourceNodes).toBe(1265);
 expect(result.comparison.overlap).toBeGreaterThan(0);
});
