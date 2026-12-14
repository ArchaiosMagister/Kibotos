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

async function graph(text,rows){
 const unit=await validateCorpusUnit(await createCorpusUnit(work,'2','main',text));
 assert.equal(unit.tokens.length,rows.length);
 const occurrences=rows.map(([postag,relation,headId,lemma],i)=>{const a=unit.tokens[i];return {anchor:{unitId:unit.id,ref:unit.ref,...a,kind:'literal'},source:{id:String(i+1),sentence:'1',form:a.word,postag,relation,headId:headId?String(headId):null,lemma:lemma||a.word,analysis:'manual',artificial:false},head:{status:'root'}};});
 for(const x of occurrences)if(x.source.headId)x.head={status:'anchored',anchor:{...occurrences[Number(x.source.headId)-1].anchor}};
 return {unit,run:{key:'syntax-fixture',unitId:unit.id,kind:'external-alignment',status:'automatic',payload:{schema:'kibotos/external-comparison/v1',alignmentRevision:ALIGNMENT_REVISION,source:{id:'fixture',url:'https://example.org/',license:'fixture'},occurrences}}};
}
const genitive='Genitivo absoluto',concerted='Participio concertado',attribute='Participio atributivo',substantive='Participio sustantivado',aci='Acusativo con infinitivo';
const project=(g,...concepts)=>externalGrammarEvidence(g.unit,g.run,concepts);
test('genitive absolute needs an explicit agreeing genitive subject and two local links',async()=>{
 const g=await graph('τοῦ στρατηγοῦ ἀφικομένου οἱ στρατιῶται ἔφυγον.',[
 ['l-s---mg-','ATR',2],['n-s---mg-','SBJ',3],['v-sapmmg-','ADV',6],['l-p---mn-','ATR',5],['n-p---mn-','SBJ',6],['v3paia---','PRED',0]]);
 const e=project(g,genitive)[0];assert.equal(e.ranges.length,3);assert.equal(e.primary.text,'ἀφικομένου');assert.equal(e.ruleRevision,'agdt-explicit-2');assert.equal(e.status,'external');
 for(const change of [
  a=>a[1].source.relation='OBJ',
  a=>a[1].source.postag='n-p---mg-',
  a=>a[1].source.sentence='2',
  a=>a[2].source.relation='ATR',
  a=>a[2].head.status='unresolved',
  a=>a[1].head.anchor.word='πατρός',
  a=>a[1].anchor.kind='case-variant',
  a=>a[1].source.artificial=true,
  a=>a.push({...structuredClone(a[1]),source:{...a[1].source,id:'duplicate-position'}})
 ]){const b=structuredClone(g);change(b.run.payload.occurrences);assert.equal(project(b,genitive).length,0);}
});
test('distinguish agreeing participles from nominal and object complements',async()=>{
 const g=await graph('ὁ στρατηγὸς ἐλθὼν ἔφυγεν.',[['l-s---mn-','ATR',2],['n-s---mn-','SBJ',4],['v-sapamn-','ADV',4],['v3saia---','PRED',0]]);
 assert.equal(project(g,concerted).length,1);assert.equal(project(g,genitive,attribute,substantive).length,0);
 const b=structuredClone(g);b.run.payload.occurrences[2].source.relation='ATR';b.run.payload.occurrences[2].source.headId='2';b.run.payload.occurrences[2].head.anchor=b.run.payload.occurrences[1].anchor;assert.equal(project(b,attribute).length,1);assert.equal(project(b,concerted).length,0);
 const c=await graph('οἱ φεύγοντες ἔτρεχον.',[['l-p---mn-','ATR',2],['v-pppamn-','SBJ',3],['v3piia---','PRED',0]]);
 assert.equal(project(c,substantive).length,1);assert.equal(project(c,concerted,attribute).length,0);
 const d=await graph('εἶδε τὸν παῖδα τρέχοντα.',[['v3saia---','PRED',0],['l-s---ma-','ATR',3],['n-s---ma-','OBJ',1],['v-sppama-','OCOMP',1]]);
 assert.equal(project(d,'Participio predicativo','Participio completivo').length,2);assert.equal(project(d,concerted,substantive).length,0);
});
test('explicit accusative subject and article distinguish infinitive constructions',async()=>{
 const g=await graph('λέγει τὸν παῖδα φεύγειν.',[['v3spia---','PRED',0],['l-s---ma-','ATR',3],['n-s---ma-','SBJ',4],['v--pna---','OBJ',1]]);
 assert.equal(project(g,aci,'Infinitivo no concertado').length,2);
 const b=structuredClone(g);b.run.payload.occurrences[2].source.relation='OBJ';assert.equal(project(b,aci).length,0);
 const c=await graph('τὸ φεύγειν αἰσχρόν ἐστιν.',[['l-s---nn-','ATR',2],['v--pna---','SBJ',4],['a-s---nn-','PNOM',4],['v3spia---','PRED',0]]);
 assert.equal(project(c,'Infinitivo articular').length,1);assert.equal(project(c,aci).length,0);
});
test('subordination requires the conjunction link, clause function and (where appropriate) mode',async()=>{
 const g=await graph('φεύγει ἵνα σωθῇ.',[['v3spia---','PRED',0],['c--------','AuxC',1,'ἵνα'],['v3sasp---','ADV',2]]);
 assert.equal(project(g,'Subordinada final').length,1);
 const b=structuredClone(g);b.run.payload.occurrences[2].source.postag='v3saip---';assert.equal(project(b,'Subordinada final').length,0);
 const c=await graph('λέγει ὅτι ἔφυγεν.',[['v3spia---','PRED',0],['c--------','AuxC',1,'ὅτι'],['v3saia---','OBJ',2]]);
 assert.equal(project(c,'Subordinada completiva').length,1);assert.equal(project(c,'Subordinada causal').length,0);
 c.run.payload.occurrences[2].source.relation='ADV';assert.equal(project(c,'Subordinada causal').length,1);
 c.run.payload.occurrences[1].source.lemma='ἐπεί';assert.equal(project(c,'Subordinada causal','Subordinada temporal').length,0);
 c.run.payload.occurrences[1].source.lemma='εἰ';assert.equal(project(c,'Subordinada condicional').length,1);c.run.payload.occurrences[2].source.relation='OBJ';assert.equal(project(c,'Subordinada condicional').length,0);
 const d=await graph('οὕτω λέγει ὥστε πείθειν.',[['d--------','ADV',2],['v3spia---','PRED',0],['c--------','AuxC',2,'ὥστε'],['v--pna---','ADV',3]]);
 assert.equal(project(d,'Subordinada consecutiva','Infinitivo consecutivo').length,2);
 const e=await graph('ὁ παῖς ὃς τρέχει νικᾷ.',[['l-s---mn-','ATR',2],['n-s---mn-','SBJ',5],['p-s---mn-','SBJ',4,'ὅς'],['v3spia---','ATR',2],['v3spia---','PRED',0]]);
 assert.equal(project(e,'Subordinada de relativo').length,1);
 e.run.payload.occurrences[2].source.lemma='τίς';assert.equal(project(e,'Subordinada de relativo').length,0);
});

test('SG semantics come from the original annotation and never from tense or an unanchored head',async()=>{
 const g=await graph('ὁ στρατηγὸς ἐλθὼν ἔφυγεν.',[['l-s---mn-','ATR',2],['n-s---mn-','SBJ',4],['v-sapamn-','ADV',4],['v3saia---','PRED',0]]);
 const {SEMANTIC_REVISION}=await import('../src/external-annotations.mjs');
 const {SEMANTIC_RULE_REVISION}=await import('../src/grammar-search.mjs');
 const c=structuredClone(g);c.run.kind='external-semantics';c.run.payload.schema='kibotos/external-semantics/v1';c.run.payload.semanticRevision=SEMANTIC_REVISION;c.run.payload.source.format='agdt';
 const p=c.run.payload.occurrences[2];p.source.analysis='original-treebank';p.sg='adj crc tmp squ_lct';
 const found=project(c,'Participio temporal','Participio causal','Aoristo','Participio concertado');
 assert.equal(found.length,1);assert.equal(found[0].concept,'Participio temporal');assert.equal(found[0].sourceSemantic,p.sg);assert.equal(found[0].ruleRevision,SEMANTIC_RULE_REVISION);
 assert.equal(ratifiedTag(c.unit.text,found[0]).provenance.sourceSemantic,p.sg);
 for(const [code,concept] of [['cau','Participio causal'],['fnl','Participio final'],['cnc','Participio concesivo'],['cnd','Participio condicional']]){
  p.sg='adj crc '+code;assert.equal(project(c,concept).length,1);assert.equal(project(c,'Participio temporal').length,0);
 }
 p.sg='adj crc idk';assert.equal(project(c,'Participio condicional').length,0);
 p.sg='adj crc cau';p.head.status='unresolved';assert.equal(project(c,'Participio causal').length,0);p.head.status='anchored';
 p.source.analysis='auto';assert.equal(project(c,'Participio causal').length,0);p.source.analysis='original-treebank';
 c.run.payload.source.format='glaux';assert.equal(project(c,'Participio causal').length,0);
 assert.equal(project(g,'Participio temporal').length,0);
});

test('semantic and structural projection of the same source and anchors is not counted twice',async()=>{
 const original=await graph('φεύγει ἵνα σωθῇ.',[['v3spia---','PRED',0],['c--------','AuxC',1,'ἵνα'],['v3sasp---','ADV',2]]);
 original.run.payload.source.format='agdt';
 const {SEMANTIC_REVISION}=await import('../src/external-annotations.mjs'),{mergeGrammarEvidence}=await import('../src/grammar-search.mjs');
 const semantic=structuredClone(original);semantic.run.kind='external-semantics';semantic.run.key='sg-fixture';semantic.run.payload.schema='kibotos/external-semantics/v1';semantic.run.payload.semanticRevision=SEMANTIC_REVISION;
 const x=semantic.run.payload.occurrences[2];x.source.analysis='original-treebank';x.sg='dpn adv_cls fnl not_ind';
 const a=project(original,'Subordinada final'),b=project(semantic,'Subordinada final');assert.equal(a.length,1);assert.equal(b.length,1);
 assert.deepEqual(mergeGrammarEvidence([...a,...b]),b);assert.deepEqual(mergeGrammarEvidence([...b,...a]),b);
 assert.equal(mergeGrammarEvidence([...a,{...b[0],sourceId:'other'}]).length,2);
 const store={scanRuns:async visitor=>{visitor(original.unit,original.run);visitor(semantic.unit,semantic.run);}};
 const results=await searchExternalGrammar(store,[work],['Subordinada final'],{includePending:true});
 assert.equal(results.length,1);assert.equal(results[0].evidence.length,1);assert.equal(results[0].evidence[0].sourceSemantic,x.sg);
});
