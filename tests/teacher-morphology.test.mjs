import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.mjs';
import {sha256Text} from '../src/corpus-units.mjs';
import {buildTeacherInventory} from '../src/teacher-corpus.mjs';
import {buildTeacherMorphology,makeTeacherMorphologyBackup,morphologyCoverage,morphologyStatus,filterMorphologyRows,morphologyReviewByAuthor} from '../src/teacher-morphology.mjs';
import {describeExternalPostag,LEGACY_TEACHER_MORPHOLOGY_RULES,TEACHER_MORPHOLOGY_RULES} from '../src/teacher-morphology-record.mjs';
import {validateAnalysisBackup,planAnalysisMerge} from '../src/analysis-backup.mjs';
import {projectTeacherGrammar,searchTeacherGrammar,TEACHER_GRAMMAR_REVISION,TEACHER_SYNTAX_REVISION,auditTeacherGrammar,readTeacherGrammarAudit,teacherGrammarCapability,TEACHER_MORPH_CONCEPTS,explicitMorphConcepts,TEACHER_ADDITIONAL_PAIR_CONCEPTS,TEACHER_ADDITIONAL_CLOSED_CONCEPTS,TEACHER_ADDITIONAL_RULE_REVISION,TEACHER_CLASS_REVISION,TEACHER_LEMMA_CLASS_CONCEPTS,TEACHER_FORM_CLASS_CONCEPTS,explicitMorphClassProposals} from '../src/grammar-search.mjs';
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
 assert.deepEqual(gen,{concept:'Genitivo absoluto',category:'Formas no personales',rule:'closed-sentence',passages:1,occurrences:1,anchors:1,manual:1,automatic:1,status:'documented'});
 assert.equal(concept(translation,'Subordinada final').status,'no-evidence');assert.equal(concept(translation,'Participio temporal').status,'not-implemented');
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
 assert.equal(teacherGrammarCapability('Genitivo absoluto'),'closed-sentence');assert.equal(teacherGrammarCapability('Nominativo sujeto'),'dependency-pair');assert.equal(teacherGrammarCapability('Aumento'),'not-implemented');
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
 assert.equal(teacherGrammarCapability('Condicional irreal'),'not-implemented');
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
 const types=(lemma,form,postag)=>explicitMorphClassProposals({lemma,form,postag}).filter(x=>TEACHER_FORM_CLASS_CONCEPTS.includes(x.concept)).map(x=>x.concept);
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
 assert.equal(audit.scopes.translation.total.concepts.filter(x=>x.rule!=='not-implemented').length,98);
 const other=M.clone(f.tree);other.tokens[2].lemma='λαμβάνομαι';
 const second=await makeTeacherMorphologyBackup(await buildTeacherMorphology(f.inventory,f.parsed,{...f.source,id:'other',blob:'e'.repeat(40),sha256:'f'.repeat(64)},other),2);
 assert.equal(projectTeacherGrammar(f.s.texts,f.inventory,[...first.runs,...second.runs],['Aoristo temático'],filters).length,0);
 assert.deepEqual(f.s,baseline);
 assert.equal(TEACHER_LEMMA_CLASS_CONCEPTS.length,21);assert.equal(TEACHER_FORM_CLASS_CONCEPTS.length,8);
});
