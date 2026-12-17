import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as M from '../src/model.mjs';
import {cvProfileErrors} from '../src/pau-cv.mjs';
const texts=JSON.parse(readFileSync(new URL('../data/greek-corpus.json',import.meta.url))).map(({analysis,...t},i)=>M.makeText({...t,id:'kibotos-grc-'+i}));
function sample(i,j,mode){
 const e=M.createExamForModel(mode);
 e.a=M.passage(texts[i]);e.b=M.passage(texts[j]);
 for(const s of ['a','b'])M.suggestQuestions(e,s);
 if(mode)Object.assign(e.cvProfile.common,{topic:'Tema',short1:'a',short2:'b',commentary:'c',commentaryRef:'d'});
 return e;
}
test('43 pasajes con propuestas literales, marcas y dos étimos entre A y B',()=>{
 for(let i=0;i<43;i++){
  const e=sample(i,(i+1)%43,'cv-2027');
  assert.deepEqual(cvProfileErrors(e),[],String(i)+' '+cvProfileErrors(e));
  assert.ok(M.examPass(e,'a').marks.length>=2);
  M.assertExportReady(e);
 }
});
test('Examen libre del docente y sustitución de objetivos PAU',()=>{
 const e=sample(8,20,'');
 assert.equal(e.a.syntax,'ὑπὸ τῶν πνευμάτων');
 assert.equal(e.b.syntax,'ἵνα ταῦτα ποιῇ');
 assert.match(M.examQuestions(e)[1].body,/νομίζοντες .* o ἧκον/);
 assert.match(M.examQuestions(e)[3].body,/αὐτόν .* o ἄνθρωπος/);
 const x=sample(8,20,'cv-2027');
 M.setLanguage(x,'va');
 assert.match(x.cvProfile.a.syntax1,/Analisa/);
 for(const [k,v] of [['syntax1','Todo el texto'],['syntax1',x.a.text],['etym1','λόγος']]){
  const y=M.clone(x);y.cvProfile.a[k]=v;assert.throws(()=>M.assertExportReady(y));
 }
});
