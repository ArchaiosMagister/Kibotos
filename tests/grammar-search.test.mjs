import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createCorpusUnit} from '../src/corpus-units.mjs';
import {validateCorpusUnit} from '../src/analysis-records.mjs';
import {ALIGNMENT_REVISION} from '../src/annotation-alignment.mjs';
import {makeText,grammarTagState,grammarTagRanges,queryTexts,validateText} from '../src/model.mjs';
import {validateTaxonomy,filterConcepts,explicitMorphConcepts,externalGrammarEvidence,bankGrammarEvidence,searchBankGrammar,searchExternalGrammar,ratifiedTag} from '../src/grammar-search.mjs';
const taxonomy=validateTaxonomy(JSON.parse(await readFile(new URL('../data/grammar-taxonomy.json',import.meta.url))));
test('search terms may be reordered and accentless; generic labels are not subtypes',()=>{
 const found=filterConcepts(taxonomy,'absoluto genitivo').flatMap(g=>g.concepts);assert.deepEqual(found,['Genitivo absoluto']);
 assert(filterConcepts(taxonomy,'morfologia verbal').flatMap(g=>g.concepts).includes('Aoristo'));
 assert.deepEqual(explicitMorphConcepts('v-sapamn-'),['Aoristo','Participio','Participio de aoristo']);
 assert.deepEqual(explicitMorphConcepts('v3prie---'),['Perfecto','Voz medio-pasiva','Perfecto medio-pasivo']);
 assert(!explicitMorphConcepts('v-sapamg-').includes('Genitivo absoluto'));
 assert(!explicitMorphConcepts('v3saia---').includes('Aoristo sigmático'));
 assert.deepEqual(explicitMorphConcepts('foo'),[]);
});
const work={urn:'urn:cts:greekLit:fixture.work.edition',sha256:'c'.repeat(64),author:'Autor',work:'Obra',canonical:{},genre:'prose'};
async function fixture(){
 const unit=await validateCorpusUnit(await createCorpusUnit(work,'1','main','ὁ λόγος ἔλυσε.'));
 const [a,b,c]=unit.tokens;
 const occ=(t,id,postag,relation,headId)=>({anchor:{unitId:unit.id,ref:unit.ref,...t,kind:'literal'},source:{id,sentence:'1',form:t.word,postag,relation,analysis:'auto',headId},head:{status:'root'}});
 const root=occ(c,'3','v3saia---','PRED',null),art=occ(a,'1','l-s---mn-','ATR','2'),sub=occ(b,'2','n-s---mn-','SBJ','3');
 art.head={status:'anchored',anchor:sub.anchor};sub.head={status:'anchored',anchor:root.anchor};
 const run={key:'fixture-run',unitId:unit.id,kind:'external-alignment',status:'automatic',payload:{schema:'kibotos/external-comparison/v1',alignmentRevision:ALIGNMENT_REVISION,source:{id:'fixture',url:'https://example.org/',license:'fixture'},occurrences:[art,sub,root]}};
 return {unit,run};
}
test('candidate links anchored to both words, not inferred from case alone',async()=>{
 const {unit,run}=await fixture(),found=externalGrammarEvidence(unit,run,['Artículo','Nominativo sujeto','Aoristo','Genitivo absoluto']);
 assert.equal(found.length,3);const syntax=found.find(e=>e.concept==='Nominativo sujeto');assert.equal(syntax.ranges.length,2);
 for(const r of syntax.ranges)assert.equal(unit.text.slice(r.start,r.end),r.text);
 const tag=ratifiedTag(unit.text,syntax),t=makeText({title:'Ficha',text:unit.text,tags:[tag]});
 assert.equal(grammarTagState(tag),'ratified');assert.equal(grammarTagRanges(t.text,tag).length,2);
 assert.throws(()=>validateText({...t,tags:[{...tag,ranges:[{start:0,end:1,text:'ἡ'}]}]}));
 const bad=structuredClone(run);bad.payload.occurrences[1].head.anchor.start=0;
 assert.equal(externalGrammarEvidence(unit,bad,['Nominativo sujeto']).length,0);
 const caseOnly=structuredClone(run);caseOnly.payload.occurrences[0].anchor.kind='case-variant';
 assert.equal(externalGrammarEvidence(unit,caseOnly,['Artículo']).length,0);
});
test('pending documentary evidence and external units are opt-in, not bank ratifications',async()=>{
 const {unit,run}=await fixture(),t=makeText({title:'Ficha',text:'ὁ λόγος λόγος.',tags:[{concept:'Artículo',evidence:'ὁ',start:0,end:1},{concept:'Aoristo',evidence:'λόγος',reviewStatus:'manual-first-pass'}]});
 assert.equal(bankGrammarEvidence(t,['Aoristo']).length,0);
 assert.equal(bankGrammarEvidence(t,['Aoristo'],{includePending:true})[0].ranges.length,0);
 assert.equal(queryTexts([t],{tag:'Aoristo'}).length,0);
 assert.equal(searchBankGrammar([t],['Artículo','Aoristo'],{includePending:true,mode:'all'}).length,1);
 assert.equal(searchBankGrammar([t],['Artículo','Aoristo'],{mode:'any'}).length,1);
 const store={scanRuns:async visitor=>visitor(unit,run)};
 assert.equal((await searchExternalGrammar(store,[work],['Artículo'],{})).length,0);
 assert.equal((await searchExternalGrammar(store,[work],['Artículo'],{includePending:true})).length,1);
 assert.equal((await searchExternalGrammar(store,[work],['Artículo'],{includePending:true,region:'CV'})).length,0);
});
