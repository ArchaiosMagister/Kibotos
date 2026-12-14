import test from 'node:test';
import assert from 'node:assert/strict';
import {corpusTokens,createCorpusUnit,sha256Text} from '../src/corpus-units.mjs';
import {alignTokens,alignTreebank,compareAligned,resolveCanonicalSpan} from '../src/annotation-alignment.mjs';
const a=s=>corpusTokens(s),b=(...s)=>s.map(form=>({form}));
test('forced monotone alignments preserve accent and repetitions',()=>{
 assert.deepEqual(alignTokens(a('ὁ λόγος'),b('ὁ','λόγος')).pairs.map(x=>x.kind),['normalized','normalized']);
 assert.equal(alignTokens(a('τίς'),b('τις')).pairs.length,0);
 assert.equal(alignTokens(a('λόγος λόγος'),b('λόγος')).pairs.length,0);
 assert.equal(alignTokens(a('λόγος θεός'),b('θεός','λόγος')).pairs.length,0);
 assert.deepEqual(alignTokens(a('λόγος θεός λόγος'),b('λόγος','θεός','λόγος')).pairs.map(x=>x.localIndex),[0,1,2]);
 assert.equal(alignTokens(a('Οὐρανός'),b('οὐρανός')).pairs[0].kind,'case-variant');
 assert.equal(alignTokens(a('λόγος'),b('λόγος'),{maxCells:1}).status,'limit');
});
test('canonical identities, source offsets and non-projection of editorial layers',async()=>{
 const work={urn:'urn:cts:greekLit:test.work.edition',sha256:'1'.repeat(64)};
 const main=await createCorpusUnit(work,'1.1','main','ὁ λόγος.');
 const ed=await createCorpusUnit(work,'1.2','editorial:deleted:0','ὁ λόγος.');
 assert.notEqual(main.key,ed.key);assert.equal(main.textSha256,await sha256Text(main.text));assert.equal(main.textSha256,ed.textSha256);
 const token=(id,ref,form,headId=null)=>({id,ref,form,lemma:form,postag:'n',relation:'SBJ',head:headId||'0',headId,analysis:'auto',lexical:true,artificial:false});
 const parsed={tokens:[token('1','1.1','ὁ','2'),token('2','1.1','λόγος'),token('3','1.2','λόγος'),token('4','','λόγος'),token('5','2.1','λόγος')],sentences:3,analysisCounts:{auto:3},nodeCounts:{auto:5},missingHeads:0};
 const x=alignTreebank([main,ed],parsed);
 assert.equal(x.summary.matched,2);assert.equal(x.summary.editorialOnly,1);assert.equal(x.summary.unreferenced,1);assert.equal(x.summary.outside,1);
 assert.equal(x.summary.dependencyEndpoints.anchored,1);assert.equal(x.summary.dependencyEndpoints.root,1);
 for(const m of x.matches)assert.equal(main.text.slice(m.start,m.end),m.word);
 assert.deepEqual(compareAligned(x.matches,x.matches),{overlap:2,lemmaEqual:2,postagEqual:2,relationEqual:2,headComparable:2,headEqual:2});
});

test('explicit abbreviated spans, disjoint blocks and exact single-reference constraints',async()=>{
 const ordered=['1.2.1','1.2.2','1.2.3','1.2.4','1.3.1'];
 assert.deepEqual(resolveCanonicalSpan('1.2.2-3',ordered),['1.2.2','1.2.3']);
 assert.deepEqual(resolveCanonicalSpan('1.2.2–1.2.4',ordered),['1.2.2','1.2.3','1.2.4']);
 assert.equal(resolveCanonicalSpan('1.2.3-2',ordered),null);assert.equal(resolveCanonicalSpan('',ordered),null);
 const w={urn:'urn:cts:greekLit:fixture.work.edition',sha256:'2'.repeat(64)};
 const units=await Promise.all([createCorpusUnit(w,'1.2.2','main','ὁ λόγος.'),createCorpusUnit(w,'1.2.3','main','ὁ θεός.')]);
 const tok=(id,ref,form)=>({id,ref,form,lemma:form,postag:'n',relation:'SBJ',head:'0',headId:null,analysis:'original-treebank',lexical:true,artificial:false});
 const parsed={tokens:[tok('1','1.2.2-3','ὁ'),tok('2','1.2.2-3','λόγος'),tok('3','1.2.3','ὁ'),tok('4','1.2.2-3','θεός')],sentences:2,analysisCounts:{},nodeCounts:{},missingHeads:0};
 const x=alignTreebank(units,parsed);
 assert.equal(x.summary.matched,4);assert.equal(x.summary.outside,0);assert.equal(x.summary.referenceCoverage.rangeBlocks,1);assert.equal(x.rows[0].ref,'1.2.2–1.2.3');
 assert.equal(x.matches.find(m=>m.source.id==='3').ref,'1.2.3');
 assert.equal(new Set(x.matches.map(m=>m.unitKey+':'+m.start)).size,4);
 const ed=await createCorpusUnit(w,'1.2.25','editorial:deleted:0','λόγος.');
 const y=alignTreebank([units[0],ed,units[1]],parsed);
 assert.equal(y.summary.outside,3);assert.equal(y.summary.referenceCoverage.rangeBlocks,0);
});
