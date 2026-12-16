import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.mjs';
import {sha256Text} from '../src/corpus-units.mjs';
import {buildTeacherInventory} from '../src/teacher-corpus.mjs';
import {buildTeacherMorphology,makeTeacherMorphologyBackup,morphologyCoverage,morphologyStatus,filterMorphologyRows,morphologyReviewByAuthor,buildTeacherLemmaIndex,searchTeacherLemmas,teacherLemmaConcordance,readTeacherLemmaIndex,teacherLemmaFeatureGroups,teacherLemmaFrequencies,TEACHER_LEMMA_INDEX} from '../src/teacher-morphology.mjs';
import {describeExternalPostag,LEGACY_TEACHER_MORPHOLOGY_RULES,TEACHER_MORPHOLOGY_RULES} from '../src/teacher-morphology-record.mjs';
import {validateAnalysisBackup,planAnalysisMerge} from '../src/analysis-backup.mjs';
import {projectTeacherGrammar,searchTeacherGrammar,TEACHER_GRAMMAR_REVISION,TEACHER_SYNTAX_REVISION,auditTeacherGrammar,readTeacherGrammarAudit,teacherGrammarCapability,TEACHER_MORPH_CONCEPTS,explicitMorphConcepts,TEACHER_ADDITIONAL_PAIR_CONCEPTS,TEACHER_ADDITIONAL_CLOSED_CONCEPTS,TEACHER_ADDITIONAL_RULE_REVISION,TEACHER_CLASS_REVISION,TEACHER_LEMMA_CLASS_CONCEPTS,TEACHER_FORM_CLASS_CONCEPTS,explicitMorphClassProposals,TEACHER_CONTEXT_CONCEPTS,TEACHER_CONTEXT_RULE_REVISION,TEACHER_ORTHOGRAPHIC_CONCEPTS,TEACHER_ORTHOGRAPHIC_REVISION,explicitOrthographicProposals,TEACHER_RATIFIED_REVISION} from '../src/grammar-search.mjs';
import {readFile} from 'node:fs/promises';
const urn='urn:cts:greekLit:tlg0540.tlg001.perseus-grc2',sha='a'.repeat(64),git='b'.repeat(40);
async function fixture(){
 const common={author:'Lisias',work:'Discurso',genre:'prose',canonicalUrn:urn,group:'Docente',heading:'Pasaje',literalMarkers:true};
 async function original(key,ref,paragraphNumber,text,title,scope){
  const hash=await sha256Text(text);return {...common,key,canonicalRef:ref,canonicalRefs:[ref],reference:ref,title,text,scope,paragraphIndex:paragraphNumber-1,sourceAnchor:{kind:'original',paragraphNumber,start:0,end:text.length,sourceLength:text.length,sourceSha256:hash,textSha256:hash}};
 }
 const mixed=await original('lysias:16','16',881,'[16] [ὁ λόγος.] ἡ γυνή.','Mixto','mixed-context-and-reading');
 const start=mixed.text.indexOf('ἡ'),text=mixed.text.slice(start),extract={...M.clone(mixed),key:'lysias:16:translation',title:'Extracto',text,scope:'translation-candidate',sourceAnchor:{...mixed.sourceAnchor,kind:'extract',start,parentKey:mixed.key,textSha256:await sha256Text(text)}};
 const other=await original('lysias:17','17',883,'[17] ὁ θεός.','Lectura','translation-candidate');
 const b={schema:'kibotos/teacher-readings/v1',document:{id:'sha256:'+sha,sha256:sha,filename:'fixture.docx',bytes:100,profile:'cv-2027',redistribution:'local-only'},readings:[mixed,extract,other]};
 const s=M.emptyState();M.importTeacherReadings(s,b);
 const parsed={source:{urn,sha256:'c'.repeat(64),edition:'Fixture',url:'https://example.invalid/fixture.xml'},license:'CC BY-SA 4.0',parts:[{ref:'16',text:'ὁ λόγος. ἡ γυνή.'},{ref:'17',text:'ὁ θεός.'}]};
 const source={id:'fixture',format:'glaux',repo:'fixture/treebank',ref:git,path:'xml/0540-001.xml',url:'https://raw.githubusercontent.com/fixture/treebank/'+git+'/xml/0540-001.xml',blob:git,sha256:'d'.repeat(64),bytes:100,document:'0540-001',editionUrn:urn,license:'CC BY-SA 4.0',attribution:'Fixture',annotationLayer:'manual',referenceAttribute:'div_section',redistribution:'private-comparison-only'};
 const words=[['16','ὁ','ὁ','l-s---mn-'],['16','λόγος','λόγος','n-s---mn-'],['16','ἡ','ὁ','l-s---fn-'],['16','γυνή','γυνή','n-s---fn-'],['17','ὁ','ὁ','l-s---mn-'],['17','θεός','θεός','n-s---mn-']];
 const tree={tokens:words.map(([ref,form,lemma,postag],i)=>({id:String(i+1),sentence:ref,ref,form:form.normalize('NFD'),lemma:lemma.normalize('NFD'),postag,relation:'ATR',head:'0',headId:null,analysis:'manual',lexical:true,artificial:false})),sentences:2,analysisCounts:{manual:2},nodeCounts:{manual:6},missingHeads:0};
 return {s,inventory:await buildTeacherInventory(s.texts),parsed,source,tree};
}
test('morphology composes two verified alignments, keeps source tags, and never duplicates extract tokens',async()=>{
 const {inventory,parsed,source,tree}=await fixture(),c=await buildTeacherMorphology(inventory,parsed,source,tree);
 assert.deepEqual(c.summary,{units:2,comparedUnits:2,occurrences:6,proposed:6,unproposed:0,translation:4,translationProposed:4,translationUnproposed:0,manual:6,automatic:0,sourceLexical:6,libraryAligned:6,rejected:{caseVariant:0,missingTreebank:0,invalidSource:0},issues:[]});
 const b=await validateAnalysisBackup(await makeTeacherMorphologyBackup(c,1));
 assert.equal(b.units.length,2);assert.equal(b.jobs.length,2);assert.equal(b.runs.length,2);assert.deepEqual(b.reviews,[]);
 assert(b.runs.every(r=>r.kind==='external-morphology'&&r.status==='automatic'&&r.versions.selector==='none'));
 const proposal=b.runs[0].payload.occurrences[1];assert.equal(proposal.anchor.word,'λόγος');assert.equal(proposal.node.lemma,'λόγος'.normalize('NFD'));assert.equal(proposal.node.postag,'n-s---mn-');assert.equal(proposal.status,'external-proposal');
 const coverage=morphologyCoverage(inventory,[...b.runs,...b.runs]);assert.deepEqual(coverage.summary,{total:6,proposed:6,translation:4,translationProposed:4,divergent:0});
 assert(coverage.rows.every(r=>r.proposals.length===1));assert.equal(coverage.rows.find(r=>r.word==='γυνή').translation,true);
 assert.deepEqual(describeExternalPostag(proposal.node.postag),['Sustantivo','Singular','Masculino','Nominativo']);
 const p=planAnalysisMerge({units:[],jobs:[],runs:[],reviews:[]},b);assert.equal(p.stats.runs,2);
});
test('ambiguous repeats, different case and missing source morphology remain pending; tampered anchors cannot restore',async()=>{
 const {inventory,parsed,source,tree}=await fixture();
 const altered=M.clone(tree);altered.tokens.splice(0,0,{...altered.tokens[0],id:'repeat'});altered.tokens.at(-1).form='Θεός';altered.tokens[3].postag='bad';
 const c=await buildTeacherMorphology(inventory,parsed,source,altered);
 assert(c.summary.proposed<6);assert(c.summary.translationProposed<4);assert(c.summary.rejected.caseVariant>0);
 const b=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,source,tree),1);
 for(const change of [
  b=>b.runs[0].payload.occurrences[0].anchor.start++,
  b=>b.runs[0].payload.occurrences[0].node.postag='bad',
  b=>b.runs[0].payload.occurrences[0].status='teacher-ratified',
  b=>b.runs[0].payload.occurrences[0].library.word='θεός',
  b=>b.runs[0].payload.sourceRefs[0].textSha256='f'.repeat(64)
 ]){
  const bad=M.clone(b);change(bad);await assert.rejects(validateAnalysisBackup(bad));
 }
});

test('review counts unique occurrences, distinguishes divergence from multiple agreeing sources and filters translation independently',async()=>{
 const {inventory,parsed,source,tree}=await fixture();
 const first=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,source,tree),1);
 const secondTree=M.clone(tree);secondTree.tokens.forEach(n=>{n.analysis='auto';n.lemma=n.lemma.normalize('NFC');});
 secondTree.tokens[3].postag='a-s---fn-';
 const secondSource={...source,id:'fixture-auto',annotationLayer:'auto',blob:'e'.repeat(40),sha256:'f'.repeat(64)};
 const second=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,secondSource,secondTree),2);
 const coverage=morphologyCoverage(inventory,[...first.runs,...second.runs,...first.runs]);
 assert.equal(coverage.summary.proposed,6);assert.equal(coverage.summary.divergent,1);
 const conflict=filterMorphologyRows(coverage.rows,{status:'divergent'});assert.equal(conflict.length,1);assert.equal(conflict[0].word,'γυνή');assert.equal(morphologyStatus(conflict[0]),'divergent');
 assert.equal(filterMorphologyRows(coverage.rows,{status:'proposed'}).length,4);
 assert.equal(filterMorphologyRows(coverage.rows,{status:'pending'}).length,0);
 assert.equal(filterMorphologyRows(coverage.rows,{query:'λόγος'}).length,0);
 assert.equal(filterMorphologyRows(coverage.rows,{translationOnly:false,query:'λόγος'.normalize('NFD')}).length,1);
 assert.equal(filterMorphologyRows(coverage.rows,{author:'Otro'}).length,0);
 assert.deepEqual(morphologyReviewByAuthor(coverage.rows),[{author:'Lisias',all:{total:6,proposed:6,pending:0,divergent:1,manual:6,automatic:6},translation:{total:4,proposed:4,pending:0,divergent:1,manual:4,automatic:4}}]);
 const partial=morphologyCoverage(inventory,first.runs.slice(0,1));
 assert.equal(filterMorphologyRows(partial.rows,{status:'pending'}).length,2);
});

test('teacher grammar search projects exact anchors to translation extracts, excludes context and unresolved syntax',async()=>{
 const {s,inventory,parsed,source,tree}=await fixture(),backup=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,source,tree),1);
 const baseline=M.clone(s),filters={includePending:true,translationOnly:true};
 const store={scanRuns:async (visitor,options)=>{assert.deepEqual(options,{kind:'external-morphology'});for(const r of backup.runs)visitor(backup.units.find(u=>u.id===r.unitId),r);}};
 assert.deepEqual(await searchTeacherGrammar(store,s.texts,['Artículo'],{}),[]);
 const rows=await searchTeacherGrammar(store,s.texts,['Artículo'],filters);
 assert.deepEqual(rows.map(r=>r.title).sort(),['Extracto','Lectura']);
 const extract=rows.find(r=>r.title==='Extracto'),e=extract.evidence[0];
 assert.equal(extract.evidence.length,1);assert.deepEqual(e.primary,{start:0,end:1,text:'ἡ'});assert.equal(e.originalOccurrenceId,inventory.records[0].occurrences[2].id);
 assert.equal(e.status,'external');assert.equal(e.ruleRevision,TEACHER_GRAMMAR_REVISION);assert.equal(e.sourceNode,'3');assert.equal(e.runKey,backup.runs[0].key);
 assert.deepEqual(rows.flatMap(r=>r.evidence).map(e=>e.primary.text).sort(),['ἡ','ὁ'].sort());
 const full=projectTeacherGrammar(s.texts,inventory,[...backup.runs,...backup.runs],['Artículo'],{includePending:true});
 assert.deepEqual(full.map(r=>r.title).sort(),['Lectura','Mixto']);assert.equal(full.flatMap(r=>r.evidence).length,3);
 assert.deepEqual(projectTeacherGrammar(s.texts,inventory,backup.runs,['Artículo','Genitivo absoluto'],filters),[]);
 assert.equal(projectTeacherGrammar(s.texts,inventory,backup.runs,['Artículo','Genitivo absoluto'],{...filters,mode:'any'}).length,2);
 assert.deepEqual(projectTeacherGrammar(s.texts,inventory,backup.runs,['Artículo'],{...filters,author:'Platón'}),[]);
 assert.deepEqual(projectTeacherGrammar(s.texts,inventory,backup.runs,['Artículo'],{...filters,origin:'library'}),[]);
 assert.deepEqual(s,baseline);
 const changed=M.clone(s.texts);changed.find(t=>t.id===extract.id).text='ὁ γυνή.';
 assert.equal(projectTeacherGrammar(changed,inventory,backup.runs,['Artículo'],filters).length,1);
});
test('teacher grammar keeps disagreements in morphology review rather than combining incompatible readings',async()=>{
 const {s,inventory,parsed,source,tree}=await fixture();
 const first=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,source,tree),1);
 const other=M.clone(tree);other.tokens[2].postag='p-s---fn-';
 const secondSource={...source,id:'fixture-other',blob:'e'.repeat(40),sha256:'f'.repeat(64)};
 const second=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,secondSource,other),2);
 const rows=projectTeacherGrammar(s.texts,inventory,[...first.runs,...second.runs],['Artículo'],{includePending:true,translationOnly:true});
 assert.deepEqual(rows.map(r=>r.title),['Lectura']);
 assert.equal(rows[0].evidence.length,2);
 assert.deepEqual(projectTeacherGrammar(s.texts,inventory,[...first.runs,...second.runs],['Pronombres'],{includePending:true,translationOnly:true}),[]);
});

async function syntaxFixture({cut=false}={}){
 const {source,parsed}=await fixture(),full='[16] [ὁ λόγος.] τοῦ παιδὸς φεύγοντος ἔμεινε.',start=full.indexOf(cut?'φεύγοντος':'τοῦ'),text=full.slice(start),hash=await sha256Text(full);
 const original={key:'lysias:16',title:'Mixto sintáctico',author:'Lisias',work:'Discurso',genre:'prose',canonicalUrn:urn,canonicalRef:'16',canonicalRefs:['16'],reference:'16',scope:'mixed-context-and-reading',paragraphIndex:0,group:'Docente',heading:'Pasaje',literalMarkers:true,text:full,sourceAnchor:{kind:'original',paragraphNumber:1,start:0,end:full.length,sourceLength:full.length,sourceSha256:hash,textSha256:hash}};
 const extract={...M.clone(original),key:'lysias:16:translation',title:'Extracto sintáctico',text,scope:'translation-candidate',sourceAnchor:{...original.sourceAnchor,kind:'extract',start,parentKey:original.key,textSha256:await sha256Text(text)}};
 const s=M.emptyState();M.importTeacherReadings(s,{schema:'kibotos/teacher-readings/v1',document:{id:'sha256:'+sha,sha256:sha,filename:'fixture.docx',bytes:100,profile:'cv-2027',redistribution:'local-only'},readings:[original,extract]});
 const words=[['1','1','ὁ','ὁ','l-s---mn-','ATR','2'],['2','1','λόγος','λόγος','n-s---mn-','PRED','0'],['3','2','τοῦ','ὁ','l-s---mg-','ATR','4'],['4','2','παιδὸς','παῖς','n-s---mg-','SBJ','5'],['5','2','φεύγοντος','φεύγω','v-sppamg-','ADV','6'],['6','2','ἔμεινε','μένω','v3saia---','PRED','0']];
 const tree={tokens:words.map(([id,sentence,form,lemma,postag,relation,head])=>({id,sentence,ref:'16',form,lemma,postag,relation,head,headId:head==='0'?null:head,analysis:'manual',lexical:true,artificial:false})),sentences:2};
 tree.tokens.push({id:'punctuation',sentence:'2',ref:'16',form:'.',lemma:'.',postag:'u--------',relation:'AuxK',head:'6',headId:'6',analysis:'manual',lexical:false,artificial:false});
 return {s,inventory:await buildTeacherInventory(s.texts),parsed:{...parsed,parts:[{ref:'16',text:'ὁ λόγος. τοῦ παιδὸς φεύγοντος ἔμεινε.'}]},source,tree};
}
test('closed source sentences project complex dependency evidence into exact selectable extracts',async()=>{
 const {s,inventory,parsed,source,tree}=await syntaxFixture(),comparison=await buildTeacherMorphology(inventory,parsed,source,tree);
 assert.equal(comparison.records[0].payload.rules,TEACHER_MORPHOLOGY_RULES);
 assert.deepEqual(comparison.records[0].payload.closedSentences,[{sentence:'1',nodeIds:['1','2']},{sentence:'2',nodeIds:['3','4','5','6']}]);
 const backup=await validateAnalysisBackup(await makeTeacherMorphologyBackup(comparison,1)),filters={includePending:true,translationOnly:true};
 const rows=projectTeacherGrammar(s.texts,inventory,backup.runs,['Genitivo absoluto'],filters);
 assert.equal(rows.length,1);assert.equal(rows[0].title,'Extracto sintáctico');assert.equal(rows[0].evidence.length,1);
 const e=rows[0].evidence[0];
 assert.equal(e.ruleRevision,TEACHER_SYNTAX_REVISION);assert.equal(e.status,'external');assert.deepEqual(e.sourceNodes,['5','4','6']);
 assert.deepEqual(e.ranges.map(r=>r.text),['παιδὸς','φεύγοντος','ἔμεινε']);
 assert(e.ranges.every(r=>rows[0].text.slice(r.start,r.end)===r.text));
 assert.equal(e.originalOccurrenceIds.length,3);
 assert.deepEqual(projectTeacherGrammar(s.texts,inventory,backup.runs,['Participio temporal'],filters),[]);
 const cut=await syntaxFixture({cut:true});
 assert.equal(projectTeacherGrammar(cut.s.texts,cut.inventory,backup.runs,['Genitivo absoluto'],filters).length,0);
 assert.equal(projectTeacherGrammar(cut.s.texts,cut.inventory,backup.runs,['Genitivo absoluto'],{includePending:true}).length,1);
 const legacy=M.clone(comparison);legacy.records[0].payload.rules=LEGACY_TEACHER_MORPHOLOGY_RULES;delete legacy.records[0].payload.closedSentences;
 const old=await validateAnalysisBackup(await makeTeacherMorphologyBackup(legacy,2));
 assert.equal(projectTeacherGrammar(s.texts,inventory,old.runs,['Genitivo absoluto'],filters).length,0);
 assert.equal(projectTeacherGrammar(s.texts,inventory,old.runs,['Participio'],filters).length,1);
 const bad=M.clone(backup);bad.runs[0].payload.closedSentences[1].nodeIds.pop();await assert.rejects(validateAnalysisBackup(bad));
});
test('incomplete source graphs, divergent morphology, and cycles cannot supply complex construction evidence',async()=>{
 const {s,inventory,parsed,source,tree}=await syntaxFixture(),filters={includePending:true,translationOnly:true};
 const clean=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,source,tree),1);
 for(const mutate of [
  tr=>tr.tokens.push({...tr.tokens[3],id:'7',ref:'17',form:'ἀνήρ'}),
  tr=>tr.tokens.push({...tr.tokens[3],id:'7',artificial:true}),
  tr=>{tr.tokens[3].head='5';tr.tokens[3].headId='5';tr.tokens[4].head='4';tr.tokens[4].headId='4';}
 ]){
  const altered=M.clone(tree);mutate(altered);
  const c=await buildTeacherMorphology(inventory,parsed,source,altered);
  assert(!c.records[0].payload.closedSentences.some(s=>s.sentence==='2'));
  const b=await makeTeacherMorphologyBackup(c,2);
  assert.equal(projectTeacherGrammar(s.texts,inventory,b.runs,['Genitivo absoluto'],filters).length,0);
 }
 const conflict=M.clone(tree);conflict.tokens[3].postag='a-s---mg-';
 const src={...source,id:'other',blob:'e'.repeat(40),sha256:'f'.repeat(64)};
 const second=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,src,conflict),2);
 assert.equal(projectTeacherGrammar(s.texts,inventory,[...clean.runs,...second.runs],['Genitivo absoluto'],filters).length,0);
});

test('positive pair rules accept partial anchored sentences but not self cycles or cross-sentence heads',async()=>{
 const {s,inventory,parsed,source,tree}=await syntaxFixture(),filters={includePending:true,translationOnly:true};
 const subject=tree.tokens[3];subject.postag='n-s---mn-';subject.head='6';subject.headId='6';
 tree.tokens.push({...subject,id:'outside',ref:'17',form:'ἀνήρ'});
 async function rows(tr){const b=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,source,tr),1);assert(!b.runs[0].payload.closedSentences.some(s=>s.sentence==='2'));return projectTeacherGrammar(s.texts,inventory,b.runs,['Nominativo sujeto'],filters);}
 const found=await rows(tree);assert.equal(found.length,1);assert.equal(found[0].evidence.length,1);assert.deepEqual(found[0].evidence[0].ranges.map(r=>r.text),['παιδὸς','ἔμεινε']);
 const cycle=M.clone(tree);cycle.tokens[5].head='6';cycle.tokens[5].headId='6';assert.deepEqual(await rows(cycle),[]);
 const cross=M.clone(tree);cross.tokens[5].sentence='3';assert.deepEqual(await rows(cross),[]);
});

test('grammar audit uses the real search rules, counts originals once and exports only aggregates',async()=>{
 const {s,inventory,parsed,source,tree}=await syntaxFixture(),comparison=await buildTeacherMorphology(inventory,parsed,source,tree);
 const first=await makeTeacherMorphologyBackup(comparison,1);
 const autoTree=M.clone(tree);autoTree.tokens.forEach(n=>{n.analysis='auto';});
 const autoSource={...source,id:'fixture-auto',blob:'e'.repeat(40),sha256:'f'.repeat(64),annotationLayer:'auto'};
 const second=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,autoSource,autoTree),2);
 const taxonomy=JSON.parse(await readFile(new URL('../data/grammar-taxonomy.json',import.meta.url))),before=M.clone(s),runs=[...first.runs,...second.runs,...first.runs];
 const report=auditTeacherGrammar(s.texts,inventory,runs,taxonomy),all=report.scopes.all.total,translation=report.scopes.translation.total;
 assert.equal(report.originals,1);assert.equal(all.passages,1);assert.equal(all.occurrences,6);assert.equal(translation.passages,1);assert.equal(translation.occurrences,4);
 assert.equal(all.closedSpans,2);assert.equal(all.closedTokens,6);assert.equal(translation.closedSpans,1);assert.equal(translation.closedTokens,4);
 assert.equal(translation.documented,4);assert.equal(translation.pending,0);assert.equal(translation.divergent,0);
 const concept=(scope,name)=>scope.concepts.find(c=>c.concept===name);
 assert.equal(all.concepts.length,taxonomy.categories.flatMap(c=>c.concepts).length);
 assert.equal(concept(all,'Artículo').occurrences,2);assert.equal(concept(translation,'Artículo').occurrences,1);
 const gen=concept(translation,'Genitivo absoluto');
 assert.deepEqual(gen,{concept:'Genitivo absoluto',category:'Formas no personales',rule:'closed-sentence',passages:1,occurrences:1,anchors:1,manual:1,automatic:1,ratifiedAnchors:0,ratifiedPassages:0,status:'documented'});
 assert.equal(concept(translation,'Subordinada final').status,'no-evidence');assert.equal(concept(translation,'Participio temporal').status,'no-evidence');
 assert.equal(report.sources.length,2);
 assert(!JSON.stringify(report).includes('φεύγοντος'));assert(!JSON.stringify(report).includes('fixture.docx'));assert(!JSON.stringify(report).includes(inventory.records[0].unitId));
 assert.deepEqual(s,before);
 const store={scanRuns:async (visit,options)=>{assert.deepEqual(options,{kind:'external-morphology'});for(const r of runs)visit(first.units[0],r);}};
 assert.deepEqual(await readTeacherGrammarAudit(store,s.texts,taxonomy),report);
 const empty=auditTeacherGrammar(s.texts,inventory,[],taxonomy).scopes.translation.total;
 assert.equal(empty.pending,4);assert.equal(empty.closedSpans,0);assert.equal(concept(empty,'Artículo').status,'no-evidence');
 const cut=await syntaxFixture({cut:true}),cutReport=auditTeacherGrammar(cut.s.texts,cut.inventory,runs,taxonomy).scopes.translation.total;
 assert.equal(cutReport.closedSpans,0);assert.equal(concept(cutReport,'Genitivo absoluto').status,'no-evidence');
});
test('capability inventory covers every emitted morphology concept and separates unknown ones',()=>{
 const found=new Set();
 for(const pos of 'nplmadv')for(const number of 'spd-')for(const tense of 'pifarl-')for(const mood of 'isompn-')for(const voice of 'ampe-')for(const casus of 'v-')for(const degree of 'cs-'){
  for(const concept of explicitMorphConcepts(pos+'-'+number+tense+mood+voice+'m'+casus+degree))found.add(concept);
 }
 assert.deepEqual([...found].sort(),[...TEACHER_MORPH_CONCEPTS].sort());
 assert.equal(teacherGrammarCapability('Genitivo absoluto'),'closed-sentence');assert.equal(teacherGrammarCapability('Nominativo sujeto'),'dependency-pair');assert.equal(teacherGrammarCapability('Elipsis'),'not-implemented');
});

async function additionalFixture(text,rows){
 const {source,parsed}=await fixture(),hash=await sha256Text(text),original={key:'lysias:16',title:'Fixture sintáctica K09d',author:'Lisias',work:'Discurso',genre:'prose',canonicalUrn:urn,canonicalRef:'16',canonicalRefs:['16'],reference:'16',scope:'translation-candidate',paragraphIndex:0,group:'Docente',heading:'Pasaje',literalMarkers:false,text,sourceAnchor:{kind:'original',paragraphNumber:1,start:0,end:text.length,sourceLength:text.length,sourceSha256:hash,textSha256:hash}};
 const s=M.emptyState();M.importTeacherReadings(s,{schema:'kibotos/teacher-readings/v1',document:{id:'sha256:'+sha,sha256:sha,filename:'fixture.docx',bytes:100,profile:'cv-2027',redistribution:'local-only'},readings:[original]});
 const inventory=await buildTeacherInventory(s.texts),tokens=inventory.units[0].tokens;
 assert.equal(tokens.length,rows.length);
 const tree={tokens:rows.map(([postag,relation,head,lemma],i)=>({id:String(i+1),sentence:'1',ref:'16',form:tokens[i].word,lemma:lemma||tokens[i].word,postag,relation,head:String(head),headId:head?String(head):null,analysis:'manual',lexical:true,artificial:false})),sentences:1};
 return {s,inventory,parsed:{...parsed,parts:[{ref:'16',text}]},source,tree};
}
async function additionalResults(f,concepts,mutate=null){
 const tr=M.clone(f.tree);if(mutate)mutate(tr.tokens);
 const c=await buildTeacherMorphology(f.inventory,f.parsed,f.source,tr),b=await validateAnalysisBackup(await makeTeacherMorphologyBackup(c,1));
 const found=projectTeacherGrammar(f.s.texts,f.inventory,b.runs,concepts,{includePending:true,translationOnly:true,mode:'any'}).flatMap(r=>r.evidence);
 for(const e of found){assert.equal(e.sourceRuleRevision,TEACHER_ADDITIONAL_RULE_REVISION);assert.equal(e.ruleRevision,TEACHER_SYNTAX_REVISION);assert(e.ranges.every(r=>f.s.texts[0].text.slice(r.start,r.end)===r.text));}
 return found;
}
test('additional pair rules require an actual governed genitive or verbal particle dependency',async()=>{
 const g=await additionalFixture('συγγνώμης ἔτυχεν.',[['n-s---fg-','OBJ',2,'συγγνώμη'],['v3saia---','PRED',0,'τυγχάνω']]);
 assert.equal((await additionalResults(g,['Genitivo regido'])).length,1);
 assert.deepEqual(await additionalResults(g,['Genitivo regido'],a=>a[0].relation='ATR'),[]);
 const p=await additionalFixture('ἄν λέγοι.',[['g--------','AuxY',2,'ἄν'],['v3spoa---','PRED',0,'λέγω']]);
 assert.equal((await additionalResults(p,['Construcción con ἄν','Optativo potencial'])).length,2);
 assert.deepEqual(await additionalResults(p,['Construcción con ἄν','Optativo potencial'],a=>a[0].relation='ATR'),[]);
 assert.deepEqual(await additionalResults(p,['Optativo potencial'],a=>a[1].postag='v3spia---'),[]);
});
test('closed coordination, modal infinitives and conditional subtypes use explicit dependencies',async()=>{
 const co=await additionalFixture('λέγει καὶ γράφει.',[['v3spia---','PRED_CO',2,'λέγω'],['b--------','COORD',0,'καί'],['v3spia---','PRED_CO',2,'γράφω']]);
 assert.equal((await additionalResults(co,['Coordinación copulativa'])).length,1);
 assert.deepEqual(await additionalResults(co,['Coordinación copulativa'],a=>a[2].relation='OBJ_CO'),[]);
 const ad=await additionalFixture('λέγει ἀλλὰ ψεύδεται.',[['v3spia---','PRED_CO',2,'λέγω'],['b--------','COORD',0,'ἀλλά'],['v3spim---','PRED_CO',2,'ψεύδομαι']]);
 assert.equal((await additionalResults(ad,['Coordinación adversativa'])).length,1);
 const inf=await additionalFixture('ὁ παῖς δύναται φεύγειν.',[['l-s---mn-','ATR',2,'ὁ'],['n-s---mn-','SBJ',3,'παῖς'],['v3spim---','PRED',0,'δύναμαι'],['v--pna---','OBJ',3,'φεύγω']]);
 assert.equal((await additionalResults(inf,['Infinitivo complementario','Infinitivo concertado'])).length,2);
 assert.deepEqual(await additionalResults(inf,['Infinitivo complementario','Infinitivo concertado'],a=>Object.assign(a[1],{head:'4',headId:'4'})),[]);
 const ev=await additionalFixture('ἐὰν ἔλθῃ, φεύξεται.',[['c--------','AuxC',3,'ἐάν'],['v3sasa---','ADV',1,'ἔρχομαι'],['v3sfim---','PRED',0,'φεύγω']]);
 assert.equal((await additionalResults(ev,['Condicional eventual'])).length,1);
 assert.deepEqual(await additionalResults(ev,['Condicional eventual'],a=>a[1].postag='v3saia---'),[]);
 const pot=await additionalFixture('εἰ ἔλθοι, ἂν φύγοι.',[['c--------','AuxC',4,'εἰ'],['v3saoa---','ADV',1,'ἔρχομαι'],['g--------','AuxY',4,'ἄν'],['v3saoa---','PRED',0,'φεύγω']]);
 assert.equal((await additionalResults(pot,['Condicional potencial'])).length,1);
 assert.deepEqual(await additionalResults(pot,['Condicional potencial'],a=>a[2].relation='AuxG'),[]);
});
test('nominal syntax distinguishes lexical valency, secondary predicates and article positions',async()=>{
 const transfer=await additionalFixture('δίδωσι τῷ παιδὶ βιβλίον.',[['v3spia---','PRED',0,'δίδωμι'],['l-s---md-','ATR',3,'ὁ'],['n-s---md-','OBJ',1,'παῖς'],['n-s---na-','OBJ',1,'βιβλίον']]);
 assert.equal((await additionalResults(transfer,['Dativo de objeto indirecto'])).length,1);
 assert.deepEqual(await additionalResults(transfer,['Dativo de objeto indirecto'],a=>a[3].relation='ADV'),[]);
 const da=await additionalFixture('διδάσκει με γράμματα.',[['v3spia---','PRED',0,'διδάσκω'],['p1s---ca-','OBJ',1,'ἐγώ'],['n-p---na-','OBJ',1,'γράμμα']]);
 assert.equal((await additionalResults(da,['Doble acusativo'])).length,1);
 assert.deepEqual(await additionalResults(da,['Doble acusativo'],a=>a[0].lemma='βλέπω'),[]);
 const pred=await additionalFixture('νομίζει τὸν παῖδα σοφόν.',[['v3spia---','PRED',0,'νομίζω'],['l-s---ma-','ATR',3,'ὁ'],['n-s---ma-','OBJ',1,'παῖς'],['a-s---ma-','OCOMP',1,'σοφός']]);
 assert.equal((await additionalResults(pred,['Predicativo','Posición predicativa'])).length,2);
 assert.deepEqual(await additionalResults(pred,['Predicativo','Posición predicativa'],a=>a[3].postag='a-p---ma-'),[]);
 const first=await additionalFixture('ὁ σοφὸς παῖς λέγει.',[['l-s---mn-','ATR',3,'ὁ'],['a-s---mn-','ATR',3,'σοφός'],['n-s---mn-','SBJ',4,'παῖς'],['v3spia---','PRED',0,'λέγω']]);
 assert.equal((await additionalResults(first,['Posición atributiva'])).length,1);
 assert.deepEqual(await additionalResults(first,['Posición atributiva'],a=>a[0].relation='ADV'),[]);
 const second=await additionalFixture('ὁ παῖς ὁ σοφὸς λέγει.',[['l-s---mn-','ATR',2,'ὁ'],['n-s---mn-','SBJ',5,'παῖς'],['l-s---mn-','ATR',4,'ὁ'],['a-s---mn-','ATR',2,'σοφός'],['v3spia---','PRED',0,'λέγω']]);
 assert.equal((await additionalResults(second,['Posición atributiva'])).length,1);
 const art=await additionalFixture('ὁ σοφὸς λέγει.',[['l-s---mn-','ATR',2,'ὁ'],['a-s---mn-','SBJ',3,'σοφός'],['v3spia---','PRED',0,'λέγω']]);
 assert.equal((await additionalResults(art,['Artículo sustantivador'])).length,1);
 assert.deepEqual(await additionalResults(art,['Artículo sustantivador'],a=>a[0].postag='l-p---mn-'),[]);
});
test('additional rule catalogue is represented in the audit and does not infer unavailable constructions',()=>{
 assert.equal(TEACHER_ADDITIONAL_PAIR_CONCEPTS.length,2);
 assert.equal(TEACHER_ADDITIONAL_CLOSED_CONCEPTS.length,13);
 for(const c of TEACHER_ADDITIONAL_PAIR_CONCEPTS)assert.equal(teacherGrammarCapability(c),'dependency-pair');
 for(const c of TEACHER_ADDITIONAL_CLOSED_CONCEPTS)assert.equal(teacherGrammarCapability(c),'closed-sentence');
 assert.equal(teacherGrammarCapability('Condicional irreal'),'contextual-pattern');
});

test('class proposals depend on exact documented lemma, POS and features, not word ending or folded accent',()=>{
 const get=(lemma,form,postag)=>explicitMorphClassProposals({lemma,form,postag}).map(r=>r.concept);
 const cases=[
  ['οἰκία','οἰκίας','n-p---fa-',['Primera declinación']],
  ['πολίτης','πολίτου','n-s---mg-',['Primera declinación']],
  ['λόγος','λόγων','n-p---mg-',['Segunda declinación']],
  ['ὁδός','ὁδόν','n-s---fa-',['Segunda declinación']],
  ['νοῦς','νοῦ','n-s---mg-',['Segunda declinación','Declinación contracta']],
  ['νεώς','νεώ','n-s---mg-',['Segunda declinación','Declinación ática']],
  ['πρᾶγμα','πράγματα','n-p---na-',['Tercera declinación','Tema en oclusiva']],
  ['παῖς','παῖδα','n-s---fa-',['Tercera declinación','Tema en oclusiva']],
  ['ἀνήρ','ἀνδρός','n-s---mg-',['Tercera declinación','Tema en líquida']],
  ['ἀγών','ἀγῶνος','n-s---mg-',['Tercera declinación','Tema en nasal']],
  ['γένος','γένους','n-s---ng-',['Tercera declinación','Tema en sigma']],
  ['πόλις','πόλεως','n-s---fg-',['Tercera declinación','Tema en vocal o diptongo']],
  ['ἀληθής','ἀληθεῖς','a-p---mn-',['Adjetivo de dos terminaciones']],
  ['δίκαιος','δικαία','a-s---fn-',['Adjetivo de tres terminaciones']],
  ['πολύς','πολλοῦ','a-s---mg-',['Adjetivo irregular']],
  ['ὅς','ἥν','p-s---fa-',['Pronombre relativo']],
  ['τίς','τί','p-s---na-',['Pronombre interrogativo']],
  ['τις','τι','p-s---na-',['Pronombre indefinido']],
  ['ἑαυτοῦ','ἑαυτῶν','p-p---mg-',['Pronombre reflexivo']],
  ['οὗτος','τούτου','p-s---mg-',['Pronombre demostrativo']],
  ['ἐγώ','ἐμοί','p1s---cd-',['Pronombre personal']],
  ['ποιέω','ποιεῖ','v3spia---',['Verbo contracto']],
  ['δίδωμι','δίδωσι','v3spia---',['Verbo en -μι']]
 ];
 for(const [lemma,form,postag,expected] of cases){
  assert.deepEqual(get(lemma,form,postag),expected,lemma);
  assert.deepEqual(get(lemma.normalize('NFD'),form.normalize('NFD'),postag),expected,lemma+' NFD');
 }
 for(const args of [
  ['ξένος','ξένου','n-s---mg-'],['λόγος','λόγου','n-s---fg-'],['λόγος','λόγου','a-s---mg-'],
  ['δίκαιος','δικαιότερος','a-s---mnc'],['δίκαιος','δικαιότατος','a-s---mns'],['αὐτός','αὐτοῦ','p-s---mg-'],
  ['τις','τι','d--------'],['τιμαω','τιμῶ','v1spia---'],['ἄγνωστομι','ἄγνωστομι','v1spia---'],
  ['πόλις','πόλις','n--------']
 ])assert.deepEqual(get(...args),[],args[0]);
 assert.notDeepEqual(get('τίς','τί','p-s---na-'),get('τις','τι','p-s---na-'));
});
test('aorist subtype is an exact lemma and form combination with compatible tense and voice',()=>{
 const types=(lemma,form,postag)=>explicitMorphClassProposals({lemma,form,postag}).filter(x=>TEACHER_FORM_CLASS_CONCEPTS.includes(x.concept)&&!['Aumento','Reduplicación'].includes(x.concept)).map(x=>x.concept);
 const examples=[
  ['ἵστημι','ἔστησα','v1saia---','Aoristo sigmático'],['ἵστημι','ἔστη','v3saia---','Aoristo radical atemático'],
  ['λαμβάνω','λαβών','v-sapamn-','Aoristo temático'],
  ['κτείνω','κτεῖναι','v--ana---','Aoristo de líquidas o nasales'],
  ['δίδωμι','ἔδωκεν','v3saia---','Aoristo en -κ-'],['δίδωμι','δούς','v-sapamn-','Aoristo radical atemático'],
  ['δίδωμι','δοθεῖσαν','v-sappfa-','Aoristo pasivo en -θη-'],
  ['φαίνω','φανείσης','v-sappfg-','Aoristo pasivo en -η-'],
  ['κτείνω','κτενῶν','v-sfpamn-','Futuro contracto'],
  ['μένω','ἔμεινε','v3saia---','Aoristo de líquidas o nasales'],['αἱρέω','ἑλέσθαι','v--anm---','Aoristo temático'],['τίθημι','ἔθετο','v3saim---','Aoristo radical atemático']
 ];
 for(const [lemma,form,tag,concept] of examples)assert.deepEqual(types(lemma,form,tag),[concept],lemma+' '+form);
 for(const args of [
  ['ἵστημι','ἔστη','v3siia---'],['ἵστημι','ἱστάναι','v--pna---'],['δίδωμι','ἔδωκε','v3saip---'],
  ['φαίνω','φανείσης','v-sapafg-'],['λαμβάνω','λαβών','v-sppamn-'],['λαμβάνω','ἔστη','v3saia---'],
  ['λύω','ψευδής','v3saia---'],['ἄγνωστος','ἔλυσα','v1saia---'],['κτείνω','κτενῶν','v-sapamn-'],['λύω','ἔλυσα','v1saim---'],['αἱρέω','ἑλέσθαι','v--ana---'],['τίθημι','ἔθετο','v3saia---']
 ])assert.deepEqual(types(...args),[],args[0]+' '+args[1]);
});
test('lemma and form classes participate in the real search and audit without changing analysis or resolving divergent readings',async()=>{
 const f=await additionalFixture('ὁ παῖς ἔλαβε δῶρον.',[
  ['l-s---mn-','ATR',2,'ὁ'],['n-s---mn-','SBJ',3,'παῖς'],['v3saia---','PRED',0,'λαμβάνω'],['n-s---na-','OBJ',3,'δῶρον']]);
 const first=await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,f.source,f.tree),1);
 const baseline=M.clone(f.s),filters={includePending:true,translationOnly:true,mode:'all'};
 const concepts=['Tercera declinación','Tema en oclusiva','Aoristo temático','Segunda declinación'];
 const found=projectTeacherGrammar(f.s.texts,f.inventory,first.runs,concepts,filters);
 assert.equal(found.length,1);assert.equal(found[0].evidence.length,4);
 assert(found[0].evidence.every(e=>e.status==='external'&&e.ruleRevision===TEACHER_CLASS_REVISION&&e.ranges.length===1));
 assert.equal(found[0].evidence.find(e=>e.concept==='Aoristo temático').primary.text,'ἔλαβε');
 assert.equal(projectTeacherGrammar(f.s.texts,f.inventory,first.runs,concepts,{...filters,includePending:false}).length,0);
 const taxonomy=JSON.parse(await readFile(new URL('../data/grammar-taxonomy.json',import.meta.url)));
 const audit=auditTeacherGrammar(f.s.texts,f.inventory,first.runs,taxonomy);
 assert.equal(audit.revisions.classes,TEACHER_CLASS_REVISION);
 assert.equal(audit.scopes.translation.total.concepts.find(x=>x.concept==='Aoristo temático').rule,'form-class');
 assert.equal(audit.scopes.translation.total.concepts.find(x=>x.concept==='Tercera declinación').occurrences,1);
 assert.equal(audit.scopes.translation.total.concepts.filter(x=>x.rule!=='not-implemented').length,125);
 const other=M.clone(f.tree);other.tokens[2].lemma='λαμβάνομαι';
 const second=await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,{...f.source,id:'other',blob:'e'.repeat(40),sha256:'f'.repeat(64)},other),2);
 assert.equal(projectTeacherGrammar(f.s.texts,f.inventory,[...first.runs,...second.runs],['Aoristo temático'],filters).length,0);
 assert.deepEqual(f.s,baseline);
 assert.equal(TEACHER_LEMMA_CLASS_CONCEPTS.length,21);assert.equal(TEACHER_FORM_CLASS_CONCEPTS.length,10);
});

test('visible augment and reduplication require exact compatible forms, not a prefix guess',()=>{
 const has=(lemma,form,postag,c)=>explicitMorphClassProposals({lemma,form,postag}).some(x=>x.concept===c);
 assert(has('λύω','ἔλυσα','v1saia---','Aumento'));
 assert(has('ἀδικέω','ἠδίκουν','v1siia---','Aumento'));
 assert(has('γράφω','γέγραφα','v1sria---','Reduplicación'));
 assert(!has('λύω','ἔλυσα','v-sapamn-','Aumento'));
 assert(!has('λύω','λύσας','v-sapamn-','Aumento'));
 assert(!has('γράφω','γράφω','v1spia---','Reduplicación'));
 assert(!has('γιγνώσκω','ἔγνωκα','v1sria---','Reduplicación'));
});
async function contextResults(text,rows,concepts,mutate=null){
 const f=await additionalFixture(text,rows),tr=M.clone(f.tree);
 if(mutate)mutate(tr.tokens);
 const backup=await validateAnalysisBackup(await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,f.source,tr),1));
 const evidence=projectTeacherGrammar(f.s.texts,f.inventory,backup.runs,concepts,{includePending:true,translationOnly:true,mode:'any'}).flatMap(r=>r.evidence);
 for(const e of evidence){assert.equal(e.sourceRuleRevision,TEACHER_CONTEXT_RULE_REVISION);assert.equal(e.status,'external');assert.equal(e.contextual,true);assert(e.ranges.every(r=>f.s.texts[0].text.slice(r.start,r.end)===r.text));}
 return evidence.map(e=>e.concept).sort();
}
test('positive contextual nominal patterns and counterexamples',async()=>{
 const duration=['τρεῖς ἡμέρας ἔμεινε.',[['m-p---fa-','ATR',2,'τρεῖς'],['n-p---fa-','ADV',3,'ἡμέρα'],['v3saia---','PRED',0,'μένω']],['Acusativo de extensión']];
 const poss=['ἡ οἰκία μου μένει.',[['l-s---fn-','ATR',2,'ὁ'],['n-s---fn-','SBJ',4,'οἰκία'],['p1s---cg-','ATR',2,'ἐγώ'],['v3spia---','PRED',0,'μένω']],['Genitivo posesivo']];
 const part=['οὐδεὶς ἀνθρώπων φεύγει.',[['p-s---mn-','SBJ',3,'οὐδείς'],['n-p---mg-','ATR',1,'ἄνθρωπος'],['v3spia---','PRED',0,'φεύγω']],['Genitivo partitivo']];
 const comp=['μείζων τούτου ἐστίν.',[['a-s---mnc','PNOM',3,'μέγας'],['p-s---mg-','ADV',1,'οὗτος'],['v3spia---','PRED',0,'εἰμί']],['Genitivo de comparación']];
 const dat=['ἐμοὶ ἔστιν οἰκία.',[['p1s---cd-','ADV',2,'ἐγώ'],['v3spia---','PRED',0,'εἰμί'],['n-s---fn-','SBJ',2,'οἰκία']],['Dativo de posesión']];
 const agent=['ὑπὸ στρατιώτου ἐλύθη.',[['r--------','AuxP',3,'ὑπό'],['n-s---mg-','OBJ',1,'στρατιώτης'],['v3saip---','PRED',0,'λύω']],['Complemento agente']];
 for(const args of [duration,poss,part,comp,dat,agent])assert.deepEqual(await contextResults(...args),args[2]);
 assert.deepEqual(await contextResults(...duration,a=>a[1].relation='OBJ'),[]);
 assert.deepEqual(await contextResults(...poss,a=>a[2].lemma='οὗτος'),[]);
 assert.deepEqual(await contextResults(...part,a=>a[1].postag='n-s---mg-'),[]);
 assert.deepEqual(await contextResults(...comp,a=>a[0].postag='a-s---mn-'),[]);
 assert.deepEqual(await contextResults(...dat,a=>a[2].lemma='χρόνος'),[]);
 assert.deepEqual(await contextResults(...agent,a=>a[2].postag='v3saia---'),[]);
});
test('marked participial values and motion purpose require explicit construction evidence',async()=>{
 for(const [marker,concept] of [['ἅτε','Participio causal'],['καίπερ','Participio concesivo'],['ἅμα','Participio temporal']]){
  const args=[marker+' φεύγων ἔγραψε.',[['g--------','AuxY',2,marker],['v-sppamn-','ADV',3,'φεύγω'],['v3saia---','PRED',0,'γράφω']],[concept]];
  assert.deepEqual(await contextResults(...args),[concept]);
  assert.deepEqual(await contextResults(...args,a=>Object.assign(a[0],{head:'3',headId:'3'})),[]);
 }
 const p=['ὁ παῖς ἦλθεν γράψων.',[['l-s---mn-','ATR',2,'ὁ'],['n-s---mn-','SBJ',3,'παῖς'],['v3saia---','PRED',0,'ἔρχομαι'],['v-sfpamn-','ADV',3,'γράφω']],['Participio final']];
 assert.deepEqual(await contextResults(...p),p[2]);
 assert.deepEqual(await contextResults(...p,a=>a[3].postag='v-sppamn-'),[]);
 const i=['ὁ παῖς ἦλθεν γράψαι.',[['l-s---mn-','ATR',2,'ὁ'],['n-s---mn-','SBJ',3,'παῖς'],['v3saia---','PRED',0,'ἔρχομαι'],['v--ana---','ADV',3,'γράφω']],['Infinitivo final']];
 assert.deepEqual(await contextResults(...i),i[2]);
 assert.deepEqual(await contextResults(...i,a=>a[2].lemma='μένω'),[]);
});
test('conditional subtypes, indirect question, reported speech and correlation use a closed graph',async()=>{
 const real=['εἰ λέγει, γράφει.',[['c--------','AuxC',3,'εἰ'],['v3spia---','ADV',1,'λέγω'],['v3spia---','PRED',0,'γράφω']],['Condicional real']];
 assert.deepEqual(await contextResults(...real),real[2]);
 assert.deepEqual(await contextResults(...real,a=>a[1].postag='v3spoa---'),[]);
 const unreal=['εἰ ἔλεγεν, ἂν ἔγραφεν.',[['c--------','AuxC',4,'εἰ'],['v3siia---','ADV',1,'λέγω'],['g--------','AuxY',4,'ἄν'],['v3siia---','PRED',0,'γράφω']],['Condicional irreal']];
 assert.deepEqual(await contextResults(...unreal),unreal[2]);
 assert.deepEqual(await contextResults(...unreal,a=>a[2].relation='ATR'),[]);
 const eventual=['ἐὰν ἔλθῃ, φεύξεται.',[['c--------','AuxC',3,'ἐάν'],['v3sasa---','ADV',1,'ἔρχομαι'],['v3sfim---','PRED',0,'φεύγω']],['Subjuntivo eventual']];
 assert.deepEqual(await contextResults(...eventual),eventual[2]);
 const concessive=['εἰ καὶ λέγει, γράφει.',[['c--------','AuxC',4,'εἰ'],['b--------','AuxY',1,'καί'],['v3spia---','ADV',1,'λέγω'],['v3spia---','PRED',0,'γράφω']],['Subordinada concesiva','Condicional real']];
 assert.deepEqual(await contextResults(...concessive),['Subordinada concesiva']);
 const q=['ἠρώτησε τί γράφοι.',[['v3saia---','PRED',0,'ἐρωτάω'],['p-s---na-','OBJ',3,'τίς'],['v3spoa---','OBJ',1,'γράφω']],['Interrogativa indirecta','Optativo oblicuo']];
 assert.deepEqual(await contextResults(...q),q[2]);
 assert.deepEqual(await contextResults(...q,a=>a[1].lemma='τις'),[]);
 const speech=['φησὶ τὸν παῖδα γράφειν.',[['v3spia---','PRED',0,'φημί'],['l-s---ma-','ATR',3,'ὁ'],['n-s---ma-','SBJ',4,'παῖς'],['v--pna---','OBJ',1,'γράφω']],['Discurso indirecto']];
 assert.deepEqual(await contextResults(...speech),speech[2]);
 assert.deepEqual(await contextResults(...speech,a=>a[0].lemma='δύναμαι'),[]);
 const finiteSpeech=['λέγει ὅτι γράφει.',[['v3spia---','PRED',0,'λέγω'],['c--------','AuxC',1,'ὅτι'],['v3spia---','OBJ',2,'γράφω']],['Discurso indirecto']];
 assert.deepEqual(await contextResults(...finiteSpeech),finiteSpeech[2]);
 const corr=['ὁ μὲν λέγει, ὁ δὲ γράφει.',[['l-s---mn-','SBJ',3,'ὁ'],['g--------','AuxY',5,'μέν'],['v3spia---','PRED_CO',5,'λέγω'],['l-s---mn-','SBJ',6,'ὁ'],['b--------','COORD',0,'δέ'],['v3spia---','PRED_CO',5,'γράφω']],['Correlación μέν… δέ']];
 assert.deepEqual(await contextResults(...corr),corr[2]);
 assert.deepEqual(await contextResults(...corr,a=>a[1].relation='ATR'),[]);
 assert.equal(TEACHER_CONTEXT_CONCEPTS.length,23);
 for(const c of TEACHER_CONTEXT_CONCEPTS)assert.equal(teacherGrammarCapability(c),'contextual-pattern');
});

test('remaining narrow contextual patterns exclude bare accusative, dative and subjunctive',async()=>{
 const acc=['ὁ παῖς τὸν πόδα χωλός ἐστιν.',[['l-s---mn-','ATR',2,'ὁ'],['n-s---mn-','SBJ',6,'παῖς'],['l-s---ma-','ATR',4,'ὁ'],['n-s---ma-','ADV',5,'πούς'],['a-s---mn-','PNOM',6,'χωλός'],['v3spia---','PRED',0,'εἰμί']],['Acusativo de relación']];
 assert.deepEqual(await contextResults(...acc),acc[2]);
 assert.deepEqual(await contextResults(...acc,a=>a[3].relation='OBJ'),[]);
 const inst=['ξίφει ἔπληξε.',[['n-s---nd-','ADV',2,'ξίφος'],['v3saia---','PRED',0,'πλήσσω']],['Dativo de instrumento']];
 assert.deepEqual(await contextResults(...inst),inst[2]);
 assert.deepEqual(await contextResults(...inst,a=>a[0].lemma='χρόνος'),[]);
 const interest=['ὁ παῖς μοι γράφει ἐπιστολήν.',[['l-s---mn-','ATR',2,'ὁ'],['n-s---mn-','SBJ',4,'παῖς'],['p1s---cd-','ADV',4,'ἐγώ'],['v3spia---','PRED',0,'γράφω'],['n-s---fa-','OBJ',4,'ἐπιστολή']],['Dativo de interés']];
 assert.deepEqual(await contextResults(...interest),interest[2]);
 assert.deepEqual(await contextResults(...interest,a=>a[2].relation='OBJ'),[]);
 const ex=['ἄγε γράψωμεν.',[['g--------','AuxY',2,'ἄγε'],['v1pasa---','PRED',0,'γράφω']],['Subjuntivo exhortativo']];
 assert.deepEqual(await contextResults(...ex),ex[2]);
 assert.deepEqual(await contextResults(...ex,a=>a[0].lemma='ἄν'),[]);
 assert.deepEqual(await contextResults('ἄγε γράψωμεν;',ex[1],ex[2]),[]);
 assert.deepEqual(await contextResults('γράψωμεν.',[['v1pasa---','PRED',0,'γράφω']],ex[2]),[]);
});
test('orthographic evidence is exact, distinguishes elision from apostrophes and requires the following vowel in scope',async()=>{
 const n=(lemma,form,postag)=>({lemma,form,postag});
 const p=n('παρά','παρ’','r--------');
 assert.equal(explicitOrthographicProposals(p,"παρ'",'ἐμοί',' ')[0].concept,'Elisión');
 assert.deepEqual(explicitOrthographicProposals(p,'παρ’','λόγῳ',' '),[]);
 assert.deepEqual(explicitOrthographicProposals(p,'παρ’','ἐμοί',', '),[]);
 assert.deepEqual(explicitOrthographicProposals(p,'παρά','ἐμοί',' '),[]);
 assert.deepEqual(explicitOrthographicProposals(n('λόγος','λόγ’','n-s---mn-'),'λόγ’','ἐμοί',' '),[]);
 const c=n('ἐγώ','κἀγώ','p1s---cn-');
 assert.equal(explicitOrthographicProposals(c,'κἀγώ')[0].concept,'Crasis');
 assert.deepEqual(explicitOrthographicProposals({...c,lemma:'ἄλλος'},'κἀγώ'),[]);
 const f=await additionalFixture('κἀγὼ παρ’ ἐκείνῳ μένω.',[['p1s---cn-','SBJ',4,'ἐγώ'],['r--------','AuxP',4,'παρά'],['p-s---md-','ADV',2,'ἐκεῖνος'],['v1spia---','PRED',0,'μένω']]);
 const b=await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,f.source,f.tree),1);
 const results=projectTeacherGrammar(f.s.texts,f.inventory,b.runs,['Crasis','Elisión'],{includePending:true,translationOnly:true,mode:'all'});
 assert.equal(results.length,1);const e=results[0].evidence;
 assert.equal(e.length,2);assert(e.every(x=>x.ruleRevision===TEACHER_ORTHOGRAPHIC_REVISION));
 assert.deepEqual(e.find(x=>x.concept==='Elisión').ranges.map(x=>x.text),['παρ’','ἐκείνῳ']);
 assert.equal(e.find(x=>x.concept==='Crasis').primary.text,'κἀγὼ');
 for(const c of TEACHER_ORTHOGRAPHIC_CONCEPTS)assert.equal(teacherGrammarCapability(c),'literal-phenomenon');
 assert.equal(teacherGrammarCapability('Participio condicional'),'not-implemented');
 assert.equal(teacherGrammarCapability('Elipsis'),'not-implemented');
});

test('explicit teacher tags remain searchable independently of pending analyses, across exact original/extract projections',async()=>{
 const f=await syntaxFixture(),baseline=M.clone(f.s),original=f.s.texts.find(x=>x.title==='Mixto sintáctico'),extract=f.s.texts.find(x=>x.title==='Extracto sintáctico');
 const tag=(text,concept,word,status='teacher-ratified')=>({...M.anchorEvidence(text,concept,word,0),reviewStatus:status});
 original.tags.push(tag(original.text,'Participio condicional','φεύγοντος'),tag(original.text,'Elipsis','ὁ λόγος'),tag(original.text,'Artículo','τοῦ','manual-first-pass'));
 extract.tags.push(tag(extract.text,'Participio condicional','φεύγοντος'),tag(extract.text,'Elipsis','ἔμεινε'),tag(extract.text,'Participio temporal','φεύγοντος','audited'));
 const saved=M.clone(f.s),inventory=await buildTeacherInventory(f.s.texts);
 const full=projectTeacherGrammar(f.s.texts,inventory,[],['Participio condicional','Elipsis'],{includePending:false,mode:'all'});
 assert.equal(full.length,1);assert.equal(full[0].title,'Mixto sintáctico');assert.equal(full[0].evidence.length,3);
 assert(full[0].evidence.every(e=>e.status==='ratified'&&e.ruleRevision===TEACHER_RATIFIED_REVISION&&e.ranges.every(r=>full[0].text.slice(r.start,r.end)===r.text)));
 const tr=await searchTeacherGrammar(null,f.s.texts,['Participio condicional','Elipsis'],{translationOnly:true,mode:'all',includePending:false});
 assert.equal(tr.length,1);assert.equal(tr[0].title,'Extracto sintáctico');assert.equal(tr[0].evidence.length,2);
 assert.deepEqual(tr[0].evidence.map(e=>e.primary.text).sort(),['φεύγοντος','ἔμεινε'].sort());
 assert.equal(projectTeacherGrammar(f.s.texts,inventory,[],['Artículo','Participio temporal'],{includePending:false,mode:'any'}).length,0);
 const taxonomy=JSON.parse(await readFile(new URL('../data/grammar-taxonomy.json',import.meta.url)));
 const audit=auditTeacherGrammar(f.s.texts,inventory,[],taxonomy);
 const c=(s,n)=>audit.scopes[s].total.concepts.find(x=>x.concept===n);
 assert.equal(c('all','Participio condicional').ratifiedAnchors,1);assert.equal(c('translation','Participio condicional').ratifiedAnchors,1);
 assert.equal(c('all','Elipsis').ratifiedAnchors,2);assert.equal(c('translation','Elipsis').ratifiedAnchors,1);
 assert.equal(c('all','Elipsis').occurrences,0);assert.equal(c('all','Elipsis').manual,0);assert.equal(c('all','Elipsis').status,'documented');assert.equal(c('all','Elipsis').rule,'not-implemented');
 assert.equal(audit.revisions.ratified,TEACHER_RATIFIED_REVISION);assert(!JSON.stringify(audit).includes('φεύγοντος'));assert.deepEqual(f.s,saved);
 const empty=auditTeacherGrammar(baseline.texts,await buildTeacherInventory(baseline.texts),[],taxonomy);
 assert.equal(empty.scopes.all.total.concepts.find(x=>x.concept==='Elipsis').status,'not-implemented');
});


test('K10a groups exact source lemmas by POS and counts original occurrences rather than extracts or source votes',async()=>{
 const {s,inventory,parsed,source,tree}=await fixture(),backup=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,source,tree),1);
 const baseline=M.clone(s),runs=[...backup.runs,...backup.runs],index=buildTeacherLemmaIndex(inventory,runs);
 assert.equal(index.schema,TEACHER_LEMMA_INDEX);
 const full=searchTeacherLemmas(index,{translationOnly:false}),tr=searchTeacherLemmas(index);
 assert.deepEqual(full.counts,{total:6,documented:6,divergent:0,pending:0});
 assert.deepEqual(tr.counts,{total:4,documented:4,divergent:0,pending:0});
 const article=full.rows.find(g=>g.lemma==='ὁ');assert.equal(article.documented,3);assert.equal(tr.rows.find(g=>g.key===article.key).documented,2);
 const concordance=teacherLemmaConcordance(inventory,index,article.key);
 assert.equal(concordance.entries.length,2);assert.equal(concordance.forms.length,2);
 assert(concordance.entries.every(r=>r.text.slice(r.start,r.end)===r.word&&r.matching.length===1));
 assert.equal(concordance.forms.find(f=>f.form==='ἡ').postag,'l-s---fn-');
 assert.deepEqual(concordance.authors,[{author:'Lisias',documented:2,divergent:0}]);
 assert.equal(searchTeacherLemmas(index,{query:'ἡ'}).rows[0].lemma,'ὁ');
 assert.equal(searchTeacherLemmas(index,{query:'γυνή'.normalize('NFD')}).total,1);
 assert.equal(searchTeacherLemmas(index,{query:'γυνη'}).total,0);
 assert.equal(searchTeacherLemmas(index,{author:'Platón'}).total,0);
 assert.equal(searchTeacherLemmas(index,{limit:1}).nextOffset,1);
 assert.equal(teacherLemmaConcordance(inventory,index,'unknown'),null);
 const store={scanRuns:async (visit,options)=>{assert.deepEqual(options,{kind:'external-morphology'});for(const r of runs)visit(backup.units.find(u=>u.id===r.unitId),r);}};
 assert.deepEqual(await readTeacherLemmaIndex(store,inventory),index);
 assert.deepEqual(s,baseline);
});
test('K10a separates ambiguous lemma/POS and tag readings without inflating documented frequencies',async()=>{
 const {inventory,parsed,source,tree}=await fixture(),first=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,source,tree),1);
 const other=M.clone(tree);other.tokens[2].postag='p-s---fn-';other.tokens[5].lemma='θεά';other.tokens[5].postag='n-s---fn-';
 const second=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,{...source,id:'other',blob:'e'.repeat(40),sha256:'f'.repeat(64)},other),2);
 const index=buildTeacherLemmaIndex(inventory,[...first.runs,...second.runs,...second.runs]),found=searchTeacherLemmas(index);
 assert.deepEqual(found.counts,{total:4,documented:2,divergent:2,pending:0});
 assert.equal(found.rows.filter(g=>g.lemma==='ὁ').length,1);assert.equal(found.rows.find(g=>g.lemma==='ὁ').documented,1);
 assert(!found.rows.some(g=>g.lemma==='θεός'||g.lemma==='θεά'));
 const including=searchTeacherLemmas(index,{includeDivergent:true});
 const article=including.rows.find(g=>g.lemma==='ὁ'&&g.pos==='l'),pronoun=including.rows.find(g=>g.lemma==='ὁ'&&g.pos==='p');
 assert.deepEqual([article.documented,article.divergent],[1,1]);assert.deepEqual([pronoun.documented,pronoun.divergent],[0,1]);
 assert.equal(teacherLemmaConcordance(inventory,index,pronoun.key,{includeDivergent:true}).entries[0].proposals.length,2);
 const deity=including.rows.find(g=>g.lemma==='θεός');assert.deepEqual([deity.documented,deity.divergent],[0,1]);
 const empty=searchTeacherLemmas(buildTeacherLemmaIndex(inventory,[]));assert.equal(empty.total,0);assert.equal(empty.counts.pending,4);
});
test('K10a retains distinct feature readings of one lemma and one spelling as alternatives, never synthetic paradigm cells',async()=>{
 const f=await additionalFixture('ὁ παῖς λέγει.',[['l-s---mn-','ATR',2,'ὁ'],['n-s---mn-','SBJ',3,'παῖς'],['v3spia---','PRED',0,'λέγω']]);
 const a=await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,f.source,f.tree),1);
 const other=M.clone(f.tree);other.tokens[1].postag='n-s---mv-';
 const b=await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,{...f.source,id:'other',blob:'e'.repeat(40),sha256:'f'.repeat(64)},other),2);
 const index=buildTeacherLemmaIndex(f.inventory,[...a.runs,...b.runs]);
 const row=searchTeacherLemmas(index,{includeDivergent:true,query:'παῖς'}).rows[0],detail=teacherLemmaConcordance(f.inventory,index,row.key,{includeDivergent:true});
 assert.equal(detail.entries.length,1);assert.equal(detail.documented,0);assert.equal(detail.divergent,1);
 assert.deepEqual(detail.forms.map(f=>[f.postag,f.documented,f.divergent]).sort(),[['n-s---mn-',0,1],['n-s---mv-',0,1]]);
 assert.equal(teacherLemmaConcordance(f.inventory,index,row.key).entries.length,0);
});

test('K10b filters source POS, orders lexically and groups only attested tags with exact source occurrences',async()=>{
 const {inventory,parsed,source,tree}=await fixture(),backup=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,source,tree),1);
 const index=buildTeacherLemmaIndex(inventory,[...backup.runs,...backup.runs]);
 const filtered=searchTeacherLemmas(index,{pos:'n',translationOnly:false,sort:'alphabetical'});
 assert.equal(filtered.total,3);assert(filtered.rows.every(r=>r.pos==='n'));
 assert.deepEqual(filtered.rows.map(x=>x.lemma),['γυνή','θεός','λόγος']);
 const ranked=searchTeacherLemmas(index,{sort:'forms',translationOnly:false});
 assert.equal(ranked.rows[0].lemma,'ὁ');assert.equal(ranked.rows[0].forms,2);
 assert.equal(searchTeacherLemmas(index,{pos:'v'}).total,0);
 assert.throws(()=>searchTeacherLemmas(index,{sort:'unknown'}),/Orden léxico/);
 const article=ranked.rows[0],detail=teacherLemmaConcordance(inventory,index,article.key,{translationOnly:false});
 const groups=teacherLemmaFeatureGroups(detail);
 assert.deepEqual(groups.map(g=>[g.postag,g.documented,g.divergent,g.forms.map(f=>f.form)]),[['l-s---mn-',2,0,['ὁ']],['l-s---fn-',1,0,['ἡ']]]);
 assert.equal(teacherLemmaFeatureGroups(teacherLemmaConcordance(inventory,index,article.key)).reduce((n,g)=>n+g.documented,0),2);
});
test('K10c uses whole scope denominators and reports incomplete and absent author data without counting alternatives',async()=>{
 const {inventory,parsed,source,tree}=await fixture(),first=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,source,tree),1);
 const other=M.clone(tree);other.tokens[2].postag='p-s---fn-';
 const second=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,{...source,id:'other',blob:'e'.repeat(40),sha256:'f'.repeat(64)},other),2);
 // Add an unannotated comparison author to the synthetic read-only coverage,
 // with separate occurrence identities (not another copy of a passage).
 const index=buildTeacherLemmaIndex(inventory,[...first.runs,...second.runs,...first.runs]);
 const article=searchTeacherLemmas(index).rows.find(r=>r.lemma==='ὁ');
 const otherRows=index.rows.slice(0,2).map((r,i)=>({...r,id:'another-'+i,author:'Otro',translation:i===1,proposals:[]}));
 const combined={...index,authors:[...index.authors,'Otro'],rows:[...index.rows,...otherRows]};
 const stats=teacherLemmaFrequencies(combined,article.key);
 assert.equal(stats.all.total,8);assert.equal(stats.all.documented,2);assert.equal(stats.all.divergent,1);assert.equal(stats.all.covered,6);assert.equal(stats.all.pending,2);assert.equal(stats.all.unresolved,1);assert.equal(stats.all.perThousand,250);
 assert.equal(stats.translation.total,5);assert.equal(stats.translation.documented,1);assert.equal(stats.translation.divergent,1);assert.equal(stats.translation.perThousand,200);
 const lysias=stats.authors.find(a=>a.author==='Lisias');assert.equal(lysias.all.total,6);assert.equal(lysias.translation.total,4);assert.equal(lysias.translation.perThousand,250);
 const unknown=stats.authors.find(a=>a.author==='Otro');assert.equal(unknown.all.perThousand,null);assert.equal(unknown.translation.perThousand,null);assert.equal(unknown.all.pending,2);
 const noTranslation={...combined,rows:combined.rows.map(r=>({...r,translation:false}))};
 assert.equal(teacherLemmaFrequencies(noTranslation,article.key).translation.perThousand,null);
 assert.equal(teacherLemmaFrequencies(index,'unknown'),null);
 const detail=teacherLemmaConcordance(inventory,index,article.key,{includeDivergent:true});
 const group=teacherLemmaFeatureGroups(detail).find(g=>g.postag==='l-s---fn-');assert.equal(group.divergent,1);assert.equal(group.documented,0);
});


test('K10d private examples preserve accents, reject malformed pairs and link only unambiguous translation occurrences',async()=>{
 const {parseTeacherEtymology,searchTeacherEtymology}=await import('../src/teacher-morphology.mjs');
 const row={lemma:'γυνή',es:['uno','dos'],va:['un','dos'],page:7,witness:{file:'test.pdf',page:2,index:1}};
 const data={schema:'kibotos/etymology/v1',source:'Fixture',rows:[row,{lemma:'λόγος',es:['tres','cuatro'],va:['tres','quatre'],page:1}]};
 const bank=parseTeacherEtymology(data),before=M.clone(bank);
 for(const change of [{page:0},{lemma:'γυνa'},{es:['UNO','uno']},{va:['un']},{witness:null},{lemma:'<script>'}]){
  assert.throws(()=>parseTeacherEtymology({...data,rows:[{...row,...change}]}));
 }
 assert.throws(()=>parseTeacherEtymology({...data,rows:[row,{...row,lemma:row.lemma.normalize('NFD')}]}));
 assert.equal(searchTeacherEtymology(bank,null,{query:'γυνη'}).length,0);
 assert.equal(searchTeacherEtymology(bank,null,{query:'QUATRE',language:'es'}).length,0);
 assert.equal(searchTeacherEtymology(bank,null,{query:'QUATRE',language:'va'}).length,1);
 const {inventory,parsed,source,tree}=await fixture(),b=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,source,tree),1);
 const index=buildTeacherLemmaIndex(inventory,[...b.runs,...b.runs]);
 const matches=searchTeacherEtymology(bank,index,{attested:true});
 assert.equal(matches.length,1);assert.equal(matches[0].lemma,'γυνή');assert.equal(matches[0].links[0].count,1);
 assert.equal(teacherLemmaConcordance(inventory,index,matches[0].links[0].key).entries[0].word,'γυνή');
 const other=M.clone(tree);other.tokens[3].postag='a-s---fn-';
 const alt=await makeTeacherMorphologyBackup(await buildTeacherMorphology(inventory,parsed,{...source,id:'other',blob:'e'.repeat(40),sha256:'f'.repeat(64)},other),2);
 assert.equal(searchTeacherEtymology(bank,buildTeacherLemmaIndex(inventory,[...b.runs,...alt.runs]),{attested:true}).length,0);
 assert.deepEqual(bank,before);
});

test('word reader anchors extracts and separates contextual annotations from surface alternatives',async()=>{
 const {makeWordReader}=await import('../src/grammar-search.mjs');
 const f=await fixture(),b=await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,f.source,f.tree),1);
 const t=f.s.texts.find(t=>t.title==='Extracto'),before=M.clone(f.s);
 const read=makeWordReader(f.s.texts,t,f.inventory,b.runs);
 const article=read(M.words(t.text)[0]);
 assert.equal(article.status,'documented');assert.equal(article.readings[0].lemma,'ὁ');assert.equal(article.readings[0].postag,'l-s---fn-');
 assert(article.evidence.some(e=>e.concept==='Artículo'));
 const own=M.makeText({title:'Otro',text:'ἡ γυνή.'});
 const external=makeWordReader(f.s.texts,own,f.inventory,b.runs)(M.words(own.text)[0]);
 assert.equal(external.status,'pending');assert.equal(external.readings.length,0);assert.equal(external.alternatives.length,1);
 assert.throws(()=>read({word:'ἡ',start:1,end:2}));assert.deepEqual(f.s,before);
});
test('word reader distinguishes repeated literals and only cites documented genitive',async()=>{
 const {makeWordReader}=await import('../src/grammar-search.mjs');
 const f=await additionalFixture('παῖς παιδός παῖς.',[['n-s---mn-','SBJ',0,'παῖς'],['n-s---mg-','ATR',1,'παῖς'],['n-s---mv-','ExD',1,'παῖς']]);
 const b=await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,f.source,f.tree),1);
 const t=f.s.texts[0],read=makeWordReader(f.s.texts,t,f.inventory,b.runs),tokens=M.words(t.text);
 assert.equal(read(tokens[1]).links[0].target.start,tokens[0].start);
 assert.equal(read(tokens[1]).links[0].relation,'ATR');
 assert.equal(read(tokens[0]).links.length,0);
 assert.equal(read(tokens[0]).readings[0].citation,'παῖς, παιδός (ὁ)');
 assert.equal(read(tokens[0]).alternatives[0].postag,'n-s---mv-');
 assert.equal(read(tokens[2]).readings[0].postag,'n-s---mv-');
 const other=M.clone(b.runs);other[0].payload.occurrences[0].node.postag='n-s---mv-';
 const conflict=makeWordReader(f.s.texts,t,f.inventory,[...b.runs,...other])(tokens[0]);
 assert.equal(conflict.status,'divergent');assert.equal(conflict.readings.length,2);
});

test('source disagreement on syntax suspends dependent rules while preserving morphology',async()=>{
 const {makeWordReader}=await import('../src/grammar-search.mjs');
 const f=await additionalFixture('συγγνώμης ἔτυχεν πάλιν.',[['n-s---fg-','OBJ',2,'συγγνώμη'],['v3saia---','PRED',0,'τυγχάνω'],['d--------','ADV',2,'πάλιν']]);
 const first=await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,f.source,f.tree),1);
 const t=f.s.texts[0],tokens=M.words(t.text);
 for(const variant of ['agree','relation','head','root']){
  const tree=M.clone(f.tree);
  for(const n of tree.tokens){n.analysis='auto';n.id='x'+n.id;if(n.headId)n.head=n.headId='x'+n.head;}
  const n=tree.tokens[0];
  if(variant==='relation')n.relation='ATR';
  if(variant==='head')n.head=n.headId='x3';
  if(variant==='root'){n.head='0';n.headId=null;n.relation='PRED';}
  const source={...f.source,id:'fixture-auto',annotationLayer:'auto',blob:'e'.repeat(40),sha256:'f'.repeat(64)};
  const second=await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,source,tree),2);
  for(const runs of [[...first.runs,...second.runs],[...second.runs,...first.runs]]){
   const read=makeWordReader(f.s.texts,t,f.inventory,runs),r=read(tokens[0]);
   assert.equal(r.status,'documented');assert.equal(r.readings.length,1);
   assert.equal(r.syntaxConflict,variant!=='agree');assert.equal(r.links.length,variant==='agree'?1:0);
   const children=read(tokens[1]).dependents;
   assert.deepEqual(children.map(x=>x.target.start),variant==='agree'?[0,tokens[2].start]:[tokens[2].start]);
   assert.deepEqual(read(tokens[2]).dependents,[]);
   if(variant==='agree'){
    assert.equal(r.links[0].sources.length,2);
    assert.deepEqual(children[0].sources,r.links[0].sources);
   }
   assert.equal(read(tokens[2]).links.length,1);
   const found=projectTeacherGrammar(f.s.texts,f.inventory,runs,['Genitivo regido'],{includePending:true,mode:'any'});
   assert.equal(found.length,variant==='agree'?1:0);
  }
 }
});
test('citation normalizes contextual grave without changing the source and rejects stale or partial selections',async()=>{
 const {makeWordReader}=await import('../src/grammar-search.mjs');
 const f=await additionalFixture('παιδὸς παιδός.',[['n-s---mg-','ATR',2,'παῖς'],['n-s---mg-','PRED',0,'παῖς']]);
 const b=await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,f.source,f.tree),1);
 const t=f.s.texts[0],read=makeWordReader(f.s.texts,t,f.inventory,b.runs),token=M.words(t.text)[0];
 assert.equal(read(token).readings[0].citation,'παῖς, παιδός (ὁ)');
 assert.equal(read(token).word,'παιδὸς');
 assert.throws(()=>read({word:'παι',start:0,end:3}));
 t.text+=' ἐστίν.';
 assert.throws(()=>read(token));
 assert.throws(()=>makeWordReader(f.s.texts,t,f.inventory,b.runs));
});

test('private proposals fill only matching gaps and reject duplicate or stale anchors',async()=>{
 const {makeWordReader,readerProposals}=await import('../src/grammar-search.mjs');
 const f=await fixture(),t=f.s.texts.find(t=>t.title==='Extracto'),token=M.words(t.text)[0];
 const id=f.inventory.projections.find(p=>p.textId===t.id).tokens[0].occurrenceId;
 const x={id,word:token.word,lemma:'ὁ',postag:'l-s---fn-',note:''};
 const load=items=>readerProposals({schema:'kibotos/reader-proposals/v1',items},f.inventory);
 const overlay=load([x]),read=runs=>makeWordReader(f.s.texts,t,f.inventory,runs,overlay)(token);
 assert.equal(read([]).supplement.lemma,'ὁ');assert.equal(read([]).status,'pending');
 for(const bad of [[x,x],[{...x,id:id+'1'}],[{...x,word:'ἥ'}],[{...x,postag:'x'}]])assert.throws(()=>load(bad));
 const b=await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,f.source,f.tree),1);
 assert.equal(read(b.runs).supplement,null);
});

test('private reader survives reopening, isolates app paths and rejects stale or failed replacements',async()=>{
 const {privateReaderStore}=await import('../src/grammar-search.mjs');
 const {inventory}=await fixture(),rows=new Map();
 const storage={getItem:k=>rows.get(k)??null,setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
 const open=()=>privateReaderStore(storage,'/Kibotos/');
 const {occurrenceId:id,word}=inventory.projections.find(p=>p.translation).tokens[0];
 const data={schema:'kibotos/reader-proposals/v1',items:[{id,word,lemma:'ὁ',postag:'l-s---fn-',note:'prueba'}]};
 assert.equal(open().save(data,inventory),1);
 assert.equal(open().load(inventory).get(id).note,'prueba');
 assert.equal(privateReaderStore(storage,'/otra/').load(inventory).size,0);
 assert.throws(()=>open().load({projections:[]}));
 assert.throws(()=>open().save({...data,items:[]},inventory));
 storage.setItem=()=>{throw Error('quota');};
 assert.throws(()=>open().save(data,inventory));
 assert.equal(open().load(inventory).size,1);
 open().clear();assert.equal(open().load(inventory).size,0);
});

test('nonfinite recipients require explicit dependencies and stay distinct from instrumental or competing objects',async()=>{
 const concept=['Dativo de objeto indirecto'];
 const active=await additionalFixture('ταῦτά μοι ἐπιδεῖξαι.',[['p-p---na-','OBJ',3,'οὗτος'],['p1s---cd-','OBJ',3,'ἐγώ'],['v--ana---','PRED',0,'ἐπιδείκνυμι']]);
 const passive=await additionalFixture('αὐτῷ δοθέντα.',[['p-s---md-','OBJ',2,'αὐτός'],['v-sappma-','PRED',0,'δίδωμι']]);
 for(const f of [active,passive]){
  assert.equal((await additionalResults(f,concept)).length,1);
  assert.deepEqual(await additionalResults(f,concept,a=>a.at(-1).lemma='βάλλω'),[]);
  assert.deepEqual(await additionalResults(f,concept,a=>a.at(-2).relation='ADV'),[]);
  assert.deepEqual(await additionalResults(f,concept,a=>a.at(-2).postag='n-s---fd-'),[]);
 }
 assert.deepEqual(await additionalResults(active,concept,a=>a[0].relation='OBJ_CO'),[]);
 assert.deepEqual(await additionalResults(passive,concept,a=>a[1].postag='v-sapama-'),[]);
});

test('school citations respect source POS and gender and remain separate from the selected form',async()=>{
 const {makeWordReader}=await import('../src/grammar-search.mjs');
 const f=await additionalFixture('γυναῖκα ἔλαβον μέγα.',[['n-s---fa-','OBJ',2,'γυνή'],['v1saia---','PRED',0,'λαμβάνω'],['a-s---na-','ADV',2,'μέγας']]);
 const b=await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,f.source,f.tree),1);
 const t=f.s.texts[0],read=makeWordReader(f.s.texts,t,f.inventory,b.runs),tokens=M.words(t.text);
 assert.equal(read(tokens[0]).readings[0].school,'γυνή, γυναικός (ἡ)');
 assert.equal(read(tokens[1]).readings[0].school,'λαμβάνω, λήψομαι, ἔλαβον, εἴληφα');
 assert.equal(read(tokens[2]).readings[0].school,'μέγας, μεγάλη, μέγα');
 const other=M.clone(b.runs);
 other[0].payload.occurrences[0].node.postag='n-s---ma-';
 other[0].payload.occurrences[1].node.postag='a-s---ma-';
 for(const token of tokens.slice(0,2))assert.equal(makeWordReader(f.s.texts,t,f.inventory,other)(token).readings[0].school,null);
});
test('nested modal infinitive requires a real OBJ and paired agents flag uncertain attachment',async()=>{
 const {makeWordReader}=await import('../src/grammar-search.mjs');
 const f=await additionalFixture('δύνασθαι σώζειν.',[['v--pnm---','PRED',0,'δύναμαι'],['v--pna---','OBJ',1,'σῴζω']]);
 assert.equal((await additionalResults(f,['Infinitivo complementario'])).length,1);
 assert.deepEqual(await additionalResults(f,['Infinitivo complementario'],a=>a[1].relation='ADV'),[]);
 const g=await additionalFixture('εἰρημένον ὑπὸ ἀνδρὸς τυφλωθῆναι ὑπὸ Ὀδυσσέως.',[['v-srpmnn-','ATR',4,'λέγω'],['r--------','AuxP',4,'ὑπό'],['n-s---mg-','OBJ',2,'ἀνήρ'],['v--anp---','PRED',0,'τυφλόω'],['r--------','AuxP',4,'ὑπό'],['n-s---mg-','OBJ',5,'Ὀδυσσεύς']]);
 const b=await makeTeacherMorphologyBackup(await buildTeacherMorphology(g.inventory,g.parsed,g.source,g.tree),1);
 const t=g.s.texts[0],read=makeWordReader(g.s.texts,t,g.inventory,b.runs),tokens=M.words(t.text);
 assert(read(tokens[1]).uncertainAgent);assert.equal(read(tokens[1]).links.length,0);
 assert.equal(read(tokens[4]).links[0].target.word,'τυφλωθῆναι');
 const found=projectTeacherGrammar(g.s.texts,g.inventory,b.runs,['Complemento agente'],{includePending:true,mode:'any'});
 assert.equal(found[0].evidence.length,1);
 assert(found[0].evidence[0].ranges.some(x=>x.text==='Ὀδυσσέως'));
});

test('historic vocabulary preserves variants and distinguishes accents, gender, POS and missing frequencies',async()=>{
 const {historicalVocabulary}=await import('../src/grammar-search.mjs');
 const item={row:2,entry:'παῖς, ιδός, ὁ / ἡ',refs:['4','',''],forms:'παιδός',category:'sust',frequency:null};
 const parse=items=>historicalVocabulary({schema:'kibotos/vocabulary-2020-21/v1',items});
 const book=parse([item,{...item,row:3,category:'prep',entry:'ἐκ / ἐξ'},{...item,row:4,category:'pron',entry:'τίς'}]);
 for(const g of ['m','f'])assert.equal(book.lookup('παῖς'.normalize('NFD'),'n-s---'+g+'n-')[0].frequency,null);
 assert.deepEqual(book.lookup('παῖς','n-s---nn-'),[]);
 assert.deepEqual(book.lookup('παῖς','a-s---mn-'),[]);
 assert.deepEqual(book.lookup('παιδός','n-s---mg-'),[]);
 assert.equal(book.lookup('ἐξ','r--------')[0].row,3);
 assert.deepEqual(book.lookup('τις','p-s---mn-'),[]);
 assert.throws(()=>parse([item,item]));
 assert.throws(()=>parse([{...item,refs:[]}]));
});

test('CV installer verifies package integrity and requires complementary private coverage',async()=>{
 const {verifyCVPackage,inspectCVPackage}=await import('../src/grammar-search.mjs');
 await assert.rejects(verifyCVPackage({schema:'kibotos/cv-2027/v1',readings:{}}));
 const f=await fixture(),tree=M.clone(f.tree);
 tree.tokens.forEach(t=>t.postag='bad');
 const analysis=await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,f.source,tree),1);
 const items=f.inventory.projections.filter(t=>t.translation).flatMap(t=>t.tokens.map(x=>({id:x.occurrenceId,word:x.word,lemma:'ὁ',postag:'l-s---mn-',note:''})));
 const data={analysis,proposals:{schema:'kibotos/reader-proposals/v1',items},vocabulary:{schema:'kibotos/vocabulary-2020-21/v1',items:[{row:2,entry:'γυνή, αικός, ἡ',refs:['','',''],forms:'',category:'sust',frequency:null}]}};
 assert.equal((await inspectCVPackage(data,f.inventory)).total,items.length);
 items.pop();await assert.rejects(inspectCVPackage(data,f.inventory));
 data.analysis=await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,f.source,f.tree),1);
 await assert.rejects(inspectCVPackage(data,f.inventory));
});
test('reader distinguishes roots, partial functions, chains and cycles without inventing targets',async()=>{
 const {makeWordReader}=await import('../src/grammar-search.mjs');
 const f=await additionalFixture('ὁ παῖς λέγει.',[['l-s---mn-','ATR',2,'ὁ'],['n-s---mn-','SBJ',3,'παῖς'],['v3spia---','PRED',0,'λέγω']]);
 const b=await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,f.source,f.tree),1);
 const t=f.s.texts[0],tokens=M.words(t.text);
 const get=runs=>tokens.map(makeWordReader(f.s.texts,t,f.inventory,runs));
 const [article,noun,verb]=get(b.runs);
 assert.equal(verb.syntax,'root');assert.equal(verb.boundary.relation,'PRED');
 assert.deepEqual(article.chain.map(e=>e.target.word),['παῖς','λέγει']);
 assert.equal(noun.dependents[0].target.word,'ὁ');
 const missing=M.clone(b.runs),n=missing[0].payload.occurrences[1].node;
 n.head=n.headId='999';
 const partial=get(missing)[1];
 assert.equal(partial.syntax,'partial');assert.equal(partial.boundary.relation,'SBJ');
 assert.equal(partial.links.length,0);assert.equal(partial.chain.length,0);
 assert.equal(get([...b.runs,...missing])[1].syntax,'conflict');
 n.head=n.headId='1';
 for(const item of get(missing).slice(0,2)){
  assert.equal(item.syntax,'unresolved');assert.equal(item.boundary,null);
  assert.deepEqual(item.chain,[]);assert.deepEqual(item.dependents,[]);
 }
});
