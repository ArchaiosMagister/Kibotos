import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.mjs';
import {makeCvProfile,setCvQuestionLock,cvQuestionLocked,clearCvSlot,cvQuestions} from '../src/pau-cv.mjs';
import {cvQuestionCandidates,regenerateCvQuestion} from '../src/exam-selection.mjs';
function fixture(){
 const text='ὁ λόγος ἐστὶ καλός. ὁ θεὸς λέγει.';
 const tag=(concept,evidence,reviewStatus='teacher-ratified')=>({concept,evidence,start:text.indexOf(evidence),end:text.indexOf(evidence)+evidence.length,reviewStatus});
 const t=M.makeText({title:'Ficha',text,tags:[tag('Segunda declinación','λόγος'),tag('Presente','ἐστὶ'),tag('Adjetivo de tres terminaciones','καλός'),tag('Segunda declinación','θεὸς','audited'),tag('Presente','λέγει','manual-first-pass'),tag('Artículo','ὁ'),tag('Nominativo sujeto','λόγος'),tag('Nominativo atributo','καλός')]});
 const e=M.blankExam();e.cvProfile=makeCvProfile();e.a=M.passage(t);e.b=M.passage(M.makeText({title:'B',text:'ἡ γυνή.'}));return e;
}
test('isolated regeneration cycles unique reviewed literal forms and preserves B/common',()=>{
 const e=fixture();e.cvProfile.b.analysis='γυνή';e.cvProfile.common.topic='Tema';e.cvProfile.a.decline='καλός';e.cvProfile.a.etym1='λόγος';e.a.glossary=[{entry:'λόγος',meaning:'palabra'}];const before=M.clone(e);
 assert.deepEqual(cvQuestionCandidates(e,'a','analysis').map(x=>x.value),['λόγος','ἐστὶ','καλός','θεὸς']);
 assert.deepEqual(cvQuestionCandidates(e,'a','decline').map(x=>x.value),['λόγος','καλός','θεὸς']);
 assert.equal(regenerateCvQuestion(e,'a','analysis').value,'λόγος');
 assert.equal(regenerateCvQuestion(e,'a','analysis').value,'ἐστὶ');
 assert.equal(regenerateCvQuestion(e,'a','analysis').value,'θεὸς');
 assert.equal(regenerateCvQuestion(e,'a','analysis').value,'λόγος');
 before.cvProfile.a.analysis='λόγος';assert.deepEqual(e,before);
 setCvQuestionLock(e,'a','analysis',true);assert(cvQuestionLocked(e,'a','analysis'));
 assert.throws(()=>regenerateCvQuestion(e,'a','analysis'),/bloqueada/);
 M.validateExam(e);assert(!JSON.stringify(cvQuestions(e)).includes('locks'));
 setCvQuestionLock(e,'a','analysis',false);regenerateCvQuestion(e,'a','analysis');
 clearCvSlot(e,'a');assert.equal(e.cvProfile.a.analysis,'');assert(!cvQuestionLocked(e,'a','analysis'));assert.equal(e.cvProfile.b.analysis,'γυνή');assert.equal(e.cvProfile.common.topic,'Tema');
});
test('syntax choices are neutral and preserve exact fragments; no selection on edited text',()=>{
 const e=fixture();
 assert.equal(regenerateCvQuestion(e,'a','syntax1').value,'Indica la función sintáctica de «λόγος».');
 assert.equal(regenerateCvQuestion(e,'a','syntax2').value,'Indica la función sintáctica de «καλός».');
 assert.throws(()=>regenerateCvQuestion(e,'a','syntax1'),/otra alternativa/);
 assert(!JSON.stringify(cvQuestions(e)).includes('Nominativo sujeto'));
 M.replacePassageText(e.a,'ὁ λόγος ἐστὶν καλός.');assert.equal(cvQuestionCandidates(e,'a','analysis').length,0);assert.throws(()=>regenerateCvQuestion(e,'a','analysis'),/No hay evidencias/);
});
test('locks from old files are optional and malformed locks fail validation',()=>{
 const e=fixture();assert.doesNotThrow(()=>M.validateExam(e));
 e.cvProfile.locks={a:{unknown:true}};assert.throws(()=>M.validateExam(e));
 e.cvProfile.locks={a:{analysis:false}};assert.throws(()=>M.validateExam(e));
});
