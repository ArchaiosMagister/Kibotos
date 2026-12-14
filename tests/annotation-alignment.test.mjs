import test from 'node:test';
import assert from 'node:assert/strict';
import {corpusTokens,createCorpusUnit,sha256Text} from '../src/corpus-units.mjs';
import {alignTokens,alignTreebank,compareAligned} from '../src/annotation-alignment.mjs';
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
