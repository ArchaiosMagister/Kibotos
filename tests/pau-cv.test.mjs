import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeCvProfile,cvQuestions,cvProfileErrors,clearCvSlot,cvReadingScope} from '../src/pau-cv.mjs';
test('perfil CV 2027 respeta 5+2+1+2 y referencias privadas no se imprimen',()=>{
 const e={lang:'es',cvProfile:makeCvProfile(),a:{text:'ὁ λόγος ἐστὶ καλός.'},b:{text:'ὁ θεός ἐστιν.'}};
 e.cvProfile.common.commentaryRef='autor secreto';assert.deepEqual(cvQuestions(e).map(q=>q.points),[5,2,1,2]);assert.ok(!JSON.stringify(cvQuestions(e)).includes('autor secreto'));
 assert.ok(cvProfileErrors(e).length);e.cvProfile.b.analysis='θεός';clearCvSlot(e,'a');assert.equal(e.cvProfile.b.analysis,'θεός');
 assert.throws(()=>makeCvProfile('cv-2028-proposed'));
});
test('alcance canónico y propuesta futura sin desglose inventado',async()=>{
 const p=JSON.parse(await readFile(new URL('../data/pau/cv-profiles.json',import.meta.url)));assert.equal(p.profiles[1].enabledForOfficialGeneration,false);assert.equal(p.profiles[1].structure[0].internalPoints,null);assert.equal(p.profiles[1].structure.reduce((a,b)=>a+b.points,0),10);
 assert.equal(cvReadingScope('urn:cts:greekLit:tlg0548.tlg002.perseus-grc2','7.3'),'epitome');assert.equal(cvReadingScope('urn:cts:greekLit:tlg0059.tlg022.perseus-grc2','320c'),'protagoras');assert.equal(cvReadingScope('urn:cts:greekLit:tlg0540.tlg001.perseus-grc2','26'),'lysias-extracts-pending');assert.equal(cvReadingScope('urn:cts:greekLit:tlg0540.tlg001.perseus-grc2','27'),null);
});
test('CV literal forms are not accepted as partial words or accent-folded matches',async()=>{
 const p=makeCvProfile('cv-2027');
 const e={cvProfile:p,a:{text:'ὁ λόγος λέγει.'},b:{text:'ἡ γυνή.'}};
 p.a.analysis='λόγ';p.a.decline='λογος';p.b.analysis='γυνή';p.b.decline='ἡ γυνή';
 p.a.etym1='λόγος';p.a.etym2='λέγ';
 let errors=cvProfileErrors(e);
 assert(errors.some(x=>x.startsWith('Análisis A:')));assert(errors.some(x=>x.startsWith('Declinación A:')));
 assert(errors.some(x=>x.startsWith('Etimología A:')));
 assert(!errors.some(x=>x.startsWith('Análisis B:')||x.startsWith('Declinación B:')));
 p.a.analysis='λέγει';p.a.decline='λόγος'.normalize('NFD');p.a.etym2='λέγει';
 errors=cvProfileErrors(e);assert(!errors.some(x=>/^(Análisis|Declinación|Etimología) [AB]:/.test(x)));
});

test('new CV profile accepts two total roots from A and B, not four; legacy rendering is unchanged',async()=>{
 const {createExamForModel,makeText,passage}=await import('../src/model.mjs');
 const e=createExamForModel('cv-2027');e.a=passage(makeText({title:'A',text:'ὁ λόγος λέγει.'}));e.b=passage(makeText({title:'B',text:'ἡ γυνή.'}));
 const p=e.cvProfile;
 p.a.etym1='λόγος';p.b.etym1='γυνή';
 assert(!cvProfileErrors(e).some(x=>/^(Etimología|Derivación)/.test(x)));
 const body=cvQuestions(e).find(q=>q.kind==='lex').body;
 assert.match(body,/λόγος \(A\) · γυνή \(B\)/);assert(!body.includes('de uno de los textos indicados'));
 p.a.etym2='λέγει';assert(cvProfileErrors(e).some(x=>x.startsWith('Derivación:')));
 p.a.etym2='';p.b.etym1='λόγος';assert(cvProfileErrors(e).some(x=>x.startsWith('Etimología B:')));
 p.b.etym1='';p.a.etym2='λέγει';assert(!cvProfileErrors(e).some(x=>/^(Etimología|Derivación)/.test(x)));
 const legacy=structuredClone(e);delete legacy.cvProfile.derivationFormat;
 assert.match(cvQuestions(legacy).find(q=>q.kind==='lex').body,/de uno de los textos indicados/);
 assert.equal(createExamForModel('').course,'greek2');assert.equal(createExamForModel('teacher-gr2').cvProfile.mode,'teacher-gr2');assert.throws(()=>createExamForModel('cv-2028-proposed'));
});

test('K12 section II has seven topics and 21 contextual short prompts in both languages',async()=>{
 const {cultureChoices}=await import('../src/pau-cv.mjs');
 const {createExamForModel,setLanguage}=await import('../src/model.mjs');
 for(const lang of ['es','va']){
  const topics=cultureChoices(lang,'topic'),short=cultureChoices(lang,'short1');
  assert.equal(topics.length,7);assert.equal(short.length,21);
  assert.deepEqual(short,cultureChoices(lang,'short2'));
  assert.equal(new Set(short.map(x=>x.code)).size,21);
  for(const t of topics)assert.equal(short.filter(s=>s.code.startsWith(t.code+'.')&&s.value.startsWith(t.value+' — ')).length,3);
 }
 const e=createExamForModel('cv-2027'),c=e.cvProfile.common;
 c.topic='La oratoria ática';c.short1=cultureChoices('es','short1').find(x=>x.code==='6.2').value;
 c.short2='Pregunta personalizada';c.commentaryRef='Privada';
 const before=JSON.stringify(c);setLanguage(e,'va');
 assert.equal(c.topic,'L’oratòria àtica');assert.match(c.short1,/Heròdot i la seua obra/);assert.equal(c.short2,'Pregunta personalizada');
 const body=cvQuestions(e).at(-1).body;assert(body.includes(c.short1));assert(!body.includes('Privada'));assert(!body.includes('6.2'));
 setLanguage(e,'es');assert.equal(JSON.stringify(c),before);
});
test('K12 both catalogues match the PAU profile',async()=>{
 const {TOPICS,TOPICS_VA}=await import('../src/pau-cv.mjs');
 const profile=JSON.parse(await readFile(new URL('../data/pau/cv-profiles.json',import.meta.url))).profiles[0];
 for(const [key,expected] of [['cultureTopics',TOPICS],['cultureTopicsVA',TOPICS_VA]])assert.deepEqual(profile[key].map(t=>[t.title,...t.subtopics]),expected);
});
