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
