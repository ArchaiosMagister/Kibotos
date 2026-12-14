import test from 'node:test';
import assert from 'node:assert/strict';
import {blankExam,makeText,passage,setLanguage,etymologyCandidates} from '../src/model.mjs';
import {packageParts} from '../src/export-docx.mjs';
test('OpenXML package, Greek, marks, A4 margins and escaped XML',()=>{let e=blankExam();e.title='A & B';e.a=passage(makeText({title:'Ficha',text:'ὁ λόγος.'}));e.a.marks=[1];const p=packageParts(e);assert.equal(Object.keys(p).length,3);assert.match(p['word/document.xml'],/A &amp; B/);assert.match(p['word/document.xml'],/λόγος/);assert.match(p['word/document.xml'],/w:u w:val="single"/);assert.match(p['word/document.xml'],/w:left="1701"/);});
test('translation of unchanged defaults only and etymology cutoff',()=>{let e=blankExam('greek1');e.questions[1].prompt='Pregunta propia';setLanguage(e,'va');assert.equal(e.questions[0].prompt,'Traducció del text');assert.equal(e.questions[1].prompt,'Pregunta propia');assert.deepEqual(etymologyCandidates([[['λόγος','logopedia, filología']],[['θεός','teología, teocracia']]],'UD1'),['λόγος']);});
test('export preserves visible exam type',()=>{const e=blankExam();e.a=passage(makeText({title:'Ficha',text:'ὁ λόγος.'}));e.type='review';assert.match(packageParts(e)['word/document.xml'],/Repaso/);});
