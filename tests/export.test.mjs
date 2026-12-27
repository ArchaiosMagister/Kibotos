import test from 'node:test';
import assert from 'node:assert/strict';
import {blankExam,makeText,passage,setLanguage,etymologyCandidates} from '../src/model.mjs';
import {packageParts} from '../src/export-docx.mjs';
test('OpenXML package, Greek, marks, A4 margins and escaped XML',()=>{let e=blankExam();e.title='A & B';e.a=passage(makeText({title:'Ficha',text:'ὁ λόγος.'}));e.a.marks=[1];const p=packageParts(e);assert.equal(Object.keys(p).length,3);assert.match(p['word/document.xml'],/A &amp; B/);assert.match(p['word/document.xml'],/λόγος/);assert.match(p['word/document.xml'],/w:u w:val="single"/);assert.match(p['word/document.xml'],/w:left="1701"/);});
test('translation of unchanged Greek II defaults only; historical helper remains compatible',()=>{let e=blankExam('greek2');e.questions[1].prompt='Pregunta propia';setLanguage(e,'va');assert.equal(e.questions[0].prompt,'Traducció del text');assert.equal(e.questions[1].prompt,'Pregunta propia');assert.deepEqual(etymologyCandidates([[['λόγος','logopedia, filología']],[['θεός','teología, teocracia']]],'UD1'),['λόγος']);});
test('export preserves visible exam type',()=>{const e=blankExam();e.a=passage(makeText({title:'Ficha',text:'ὁ λόγος.'}));e.type='review';assert.match(packageParts(e)['word/document.xml'],/Repaso/);});

test('document headings remain with the following content without forcing entire passages onto one page',()=>{
 const e=blankExam();e.a=passage(makeText({title:'Ficha A',text:'ὁ λόγος.'}));e.b=passage(makeText({title:'Ficha B',text:'ἡ γυνή.'}));e.questions[1].body='Pregunta de prueba.';
 const document=packageParts(e)['word/document.xml'];
 const paragraphs=[...document.matchAll(/<w:p>.*?<\/w:p>/gs)].map(x=>x[0]);
 for(const text of ['Examen parcial Griego II','Texto A · Ficha A','Texto B · Ficha B',e.questions[1].prompt]){
  const p=paragraphs.find(x=>x.includes(text));assert(p,text);assert.match(p,/<w:keepNext\/>/);
 }
 assert(!paragraphs.find(x=>x.includes('λόγος')).includes('<w:keepNext/>'));
});

test('multiline question has explicit line breaks within one paragraph, without extra paragraph spacing',()=>{
 const e=blankExam();e.a=passage(makeText({title:'Ficha',text:'ὁ λόγος.'}));e.questions[1].body='Primera línea.\nSegunda línea.\nTercera línea.';
 const xml=packageParts(e)['word/document.xml'],paragraphs=[...xml.matchAll(/<w:p>.*?<\/w:p>/gs)].map(x=>x[0]);
 const p=paragraphs.find(x=>x.includes('Primera línea.'));assert(p.includes('Segunda línea.'));assert(p.includes('Tercera línea.'));
 assert.equal((p.match(/<w:br\/>/g)||[]).length,2);assert.equal(paragraphs.filter(x=>x.includes('Segunda línea.')).length,1);
});

test('export of historical Greek I document preserves the visible course and questions',()=>{
 const e={...blankExam(),course:'greek1',title:'Histórico'};
 e.a=passage(makeText({title:'Ficha',text:'ὁ λόγος.'}));e.questions[1].prompt='Pregunta histórica intacta';
 const xml=packageParts(e)['word/document.xml'];
 assert.match(xml,/Griego I · Examen parcial<\/w:t>/);assert.match(xml,/Pregunta histórica intacta/);
});

test('Exam follows the A4 Greek II template and retains a custom heading',()=>{
 const e=blankExam();
 e.type='final';e.title='Control de lectura';e.unit='3ª evaluación';
 e.a=passage(makeText({title:'Ficha',text:'ὁ λόγος.',author:'Lisias',work:'Discurso'}));
 const xml=packageParts(e)['word/document.xml'];
 assert.match(xml,/Control de lectura/);
 assert.match(xml,/3ª evaluación/);
 assert.match(xml,/w:top="1417" w:right="1701" w:bottom="1417" w:left="1701"/);
 assert.equal(xml.match(/<w:pBdr>/g).length,2);
 assert.match(xml,/w:ascii="Palatino Linotype"/);
 assert.doesNotMatch(xml,/<w:sz w:val="(?!21")/);
 assert.match(xml,/<w:i\/>[^<]*<w:sz w:val="21"\/><\/w:rPr><w:t xml:space="preserve">Discurso/);
});
