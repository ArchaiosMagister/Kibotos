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


test('K11 ranks by reviewed difficulty and Greek word count, identifies original overlap and preserves input',async()=>{
 const {rankExamPassages,examPassageOverlap}=await import('../src/exam-selection.mjs');
 const e=fixture();e.a.source.difficulty='M';
 const t=(title,text,difficulty='M',genre='prose')=>M.makeText({title,text,difficulty,genre});
 const shorter=t('Short','ἄνδρες φεύγουσι.');
 const similar=t('Similar','ὁ παῖς ἐστὶ σοφός. ἡ μήτηρ μένει.');
 const unknown=t('Unknown',similar.text,'?');
 const overlap=t('Overlap','ὁ λόγος ἐστὶ καλός.');
 const poetry=t('Poetry',similar.text,'M','poetry');
 const texts=[shorter,unknown,overlap,poetry,similar],before=M.clone(texts),saved=M.clone(e);
 assert.deepEqual(rankExamPassages(texts,e.a,{balanced:true,excludeOverlap:true}).map(r=>r.text.title),['Similar','Short','Unknown']);
 assert.deepEqual(rankExamPassages(texts,e.a).map(r=>r.text.title),['Short','Unknown','Overlap','Similar']);
 assert.equal(rankExamPassages([unknown],e.a)[0].difficultyDelta,null);
 assert(examPassageOverlap(overlap,e.a));assert(!examPassageOverlap(t('Partial token','λόγ'),e.a));
 M.replacePassageText(e.a,'ἄνδρες φεύγουσι.');
 assert(examPassageOverlap(overlap,e.a));assert(examPassageOverlap(shorter,e.a));
 assert.deepEqual(texts,before);assert.equal(saved.a.text,saved.a.source.text);
});
test('K11 explicit question choice validates literal anchors, respects locks, and leaves other fields untouched',async()=>{
 const {availableCvQuestionCandidates,selectCvQuestion}=await import('../src/exam-selection.mjs');
 const e=fixture();e.cvProfile.a.decline='καλός';e.cvProfile.b.analysis='γυνή';e.cvProfile.common.topic='Tema';
 const pool=availableCvQuestionCandidates(e,'a','analysis');
 assert(!pool.some(x=>x.value==='καλός'));
 const candidate=pool.find(x=>x.value==='θεὸς'),before=M.clone(e);
 assert.throws(()=>selectCvQuestion(e,'a','analysis',{...candidate,start:candidate.start+1}));
 assert.deepEqual(e,before);
 selectCvQuestion(e,'a','analysis',candidate);before.cvProfile.a.analysis=candidate.value;
 assert.deepEqual(e,before);
 setCvQuestionLock(e,'a','analysis',true);
 assert.throws(()=>selectCvQuestion(e,'a','analysis',candidate),/bloqueada/);
 setCvQuestionLock(e,'a','analysis',false);
 M.replacePassageText(e.a,'ὁ λόγος ἐστὶν καλός.');assert.throws(()=>selectCvQuestion(e,'a','analysis',candidate),/ya no está/);
});
test('K12b literary copies, private attribution, bilingual counts and academic boundaries',async()=>{
 const e=fixture(),t=M.makeText({title:'Ficha',author:'Autor privado',text:'ἡ γυνή.\nὁ λόγος.',genre:'poetry'});
 const original=M.clone(t),before=M.clone(e);
 M.setLiteraryPassage(e,t);assert.deepEqual(t,original);assert.equal(e.cvProfile.common.commentary,t.text);
 assert.equal(e.cvProfile.common.commentaryRef,t.author);assert(!JSON.stringify(cvQuestions(e)).includes(t.author));
 assert.deepEqual(e.a,before.a);assert.deepEqual(e.b,before.b);
 assert.throws(()=>M.setLiteraryPassage(e,before.a.source));
 const {cultureChoices}=await import('../src/pau-cv.mjs');
 const c=e.cvProfile.common;c.topic='Homero';c.short1=c.short2=cultureChoices('es','short1')[0].value;
 const first={exam:M.clone(e),date:'2026-08-31T12:00:00Z'};
 M.setLanguage(e,'va');c.short2='Personalizada';
 const second={exam:e,date:'2026-09-01T12:00:00Z'};
 const rows=[first,second];const stats=M.cultureCoverage(rows,'2026-2027');
 assert.equal(stats.total,1);assert.equal(stats.counts.get('4'),1);assert.equal(stats.custom,1);
 assert.equal(stats.comments.get(M.exactKey(t.text)),1);
 assert.equal(M.cultureCoverage(rows,'2025-2026').counts.get('1.1'),1);
 first.academic={date:'2027-08-31'};assert.equal(M.cultureCoverage(rows,'2026-2027').counts.get('4'),2);
});
