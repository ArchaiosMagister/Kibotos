import {test,expect} from '@playwright/test';
import {readFile,writeFile} from 'node:fs/promises';
test('reference-local comparison of fixed external annotations',async({page},info)=>{
 test.setTimeout(300000);
 const catalog=JSON.parse(await readFile('data/catalog.json','utf8')),manifest=JSON.parse(await readFile('audit-annotations/manifest.json','utf8'));
 await page.goto('/');
 const result=await page.evaluate(async({catalog,manifest})=>{
  const {loadWork}=await import('/src/library.mjs');
  const {corpusUnits}=await import('/src/corpus-units.mjs');
  const {parseTreebank,alignTreebank,compareAligned,ALIGNMENT_REVISION}=await import('/src/annotation-alignment.mjs');
  const {verifySourceBytes}=await import('/src/library-source.mjs');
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
   results.push({id:s.id,sha256:s.sha256,blob:s.blob,bytes:s.bytes,expectedNodes:s.expectedTokens,counts:x.summary,references:x.rows});
  }
  return {alignmentRevision:ALIGNMENT_REVISION,sources:results,comparison:compareAligned(comparison.get('glaux-library'),comparison.get('agdt-library'))};
 },{catalog,manifest});
 await writeFile('audit-annotations/results-'+info.project.name+'.json',JSON.stringify(result,null,2));
 console.log('SUMMARY '+JSON.stringify({alignmentRevision:result.alignmentRevision,sources:result.sources.map(({references,...x})=>x),comparison:result.comparison}));
 expect(result.sources).toHaveLength(4);expect(result.sources.every(s=>s.counts.matched>0)).toBe(true);
 expect(result.sources.find(s=>s.id==='agdt-library').counts.sourceSentences).toBe(51);
 expect(result.sources.find(s=>s.id==='agdt-library').counts.sourceNodes).toBe(1265);
 expect(result.comparison.overlap).toBeGreaterThan(0);
});
