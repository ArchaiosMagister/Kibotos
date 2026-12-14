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
  const {verifyAnnotationBytes,buildExternalComparison}=await import('/src/external-annotations.mjs');
  const {openAnalysisStore}=await import('/src/analysis-store.mjs');
  const {externalGrammarEvidence,searchExternalGrammar}=await import('/src/grammar-search.mjs');
  const {TAGS}=await import('/src/model.mjs');
  const store=await openAnalysisStore();
  const corpus=new Map(),comparison=new Map(),results=[];
  for(const s of manifest){
   let units=corpus.get(s.editionUrn);
   if(!units){units=await corpusUnits(await loadWork(catalog.find(w=>w.urn===s.editionUrn)));corpus.set(s.editionUrn,units);}
   const response=await fetch('/'+s.file);if(!response.ok)throw Error('Source unavailable '+s.id);
   const bytes=await response.arrayBuffer();await verifySourceBytes(s,bytes);
   const tree=parseTreebank(new TextDecoder('utf-8',{fatal:true}).decode(bytes),s);
   const x=alignTreebank(units,tree);
   if(x.matches.some(m=>{const u=units.find(v=>v.key===m.unitKey);return !u||u.text.slice(m.start,m.end)!==m.word||u.textSha256!==m.textSha256;}))throw Error('Invalid anchor');
   if(x.summary.matched+x.summary.unmatchedLocal!==x.summary.local||x.summary.matched+x.summary.unmatchedRemote!==x.summary.remote||x.summary.sourceLexical!==x.summary.remote+x.summary.unreferenced+x.summary.editorialOnly+x.summary.outside)throw Error('Count reconciliation failed');
   if(s.id.endsWith('-library'))comparison.set(s.id,x.matches);
   const provenance=await verifyAnnotationBytes(s,bytes),prepared=buildExternalComparison(units,x,provenance);
   const saved=await store.importExternalComparison(prepared,1);
   const again=await store.importExternalComparison(prepared,2);
   if(saved.runs!==prepared.rows.length||again.runs!==0||again.units!==0||again.jobs!==0||again.reviews!==0)throw Error('Production import not idempotent: '+s.id);
   results.push({id:s.id,sha256:s.sha256,blob:s.blob,bytes:s.bytes,expectedNodes:s.expectedTokens,counts:x.summary,references:x.rows,storedRuns:saved.runs});
  }
  const stats=await store.stats(),grammar={};
  let payloadBytes=0;
  await store.scanRuns((u,r)=>{
   payloadBytes+=new TextEncoder().encode(JSON.stringify(r)).byteLength;
   const source=r.payload.source.id;if(!grammar[source])grammar[source]={units:0,evidences:0,concepts:{}};
   grammar[source].units++;
   const candidates=externalGrammarEvidence(u,r,TAGS);
   for(const e of candidates){
    if(e.status!=='external'||e.ranges.some(x=>u.text.slice(x.start,x.end)!==x.text))throw Error('Projected evidence not literal');
    grammar[source].evidences++;grammar[source].concepts[e.concept]=(grammar[source].concepts[e.concept]||0)+1;
   }
  },{kind:'external-alignment'});
  const dual=await searchExternalGrammar(store,catalog,['Dual'],{includePending:true});
  if(!dual.length||dual.some(r=>r.evidence.some(e=>e.status!=='external')))throw Error('Production search failed');
  const absent=await searchExternalGrammar(store,catalog,['Genitivo absoluto'],{includePending:true});
  if(absent.length)throw Error('Unsupported syntax was inferred');
  // Full-size backup round trip in the isolated audit browser.
  const {makeAnalysisArchive,restoreAnalysisArchive}=await import('/src/analysis-archive.mjs');
  const snapshotAt=1700000000000,parts=await store.exportBackupParts(snapshotAt);
  const archive=await makeAnalysisArchive(parts,snapshotAt);
  store.close();
  await new Promise((resolve,reject)=>{const d=indexedDB.deleteDatabase('kibotos-analysis-v1');d.onsuccess=resolve;d.onerror=()=>reject(d.error);d.onblocked=()=>reject(Error('Audit database deletion blocked'));});
  const restored=await openAnalysisStore();
  let restoredStats,restoredDual;
  try{
   const imported=await restoreAnalysisArchive(restored,archive.blob);
   restoredStats=await restored.stats();
   restoredDual=(await searchExternalGrammar(restored,catalog,['Dual'],{includePending:true})).length;
   if(imported.stats.runs!==stats.runs||JSON.stringify(restoredStats)!==JSON.stringify(stats)||restoredDual!==dual.length)throw Error('Production backup round trip failed');
  }finally{restored.close();}
  const archiveAudit={parts:archive.manifest.parts.length,jsonBytes:archive.manifest.totalBytes,counts:archive.manifest.counts,restoredStats,restoredDual};
  return {alignmentRevision:ALIGNMENT_REVISION,sources:results,comparison:compareAligned(comparison.get('glaux-library'),comparison.get('agdt-library')),production:{stats,grammar,payloadBytes,dualResults:dual.length,unsupportedGenitiveAbsolute:absent.length,archive:archiveAudit}};
 },{catalog,manifest});
 await writeFile('audit-annotations/results-'+info.project.name+'.json',JSON.stringify(result,null,2));
 console.log('SUMMARY '+JSON.stringify({alignmentRevision:result.alignmentRevision,sources:result.sources.map(({references,...x})=>x),comparison:result.comparison,production:result.production}));
 expect(result.sources).toHaveLength(4);expect(result.sources.every(s=>s.counts.matched>0)).toBe(true);
 expect(result.sources.find(s=>s.id==='agdt-library').counts.sourceSentences).toBe(51);
 expect(result.sources.find(s=>s.id==='agdt-library').counts.sourceNodes).toBe(1265);
 expect(result.comparison.overlap).toBeGreaterThan(0);
});
