import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as m from '../src/model.mjs';
const t=()=>m.makeText({title:'Ficha',text:'ὁ λόγος ἐστὶ καλός.',tags:[]});
test('búsqueda sin diacríticos, texto original intacto',()=>{let a=t();assert.equal(m.queryTexts([a],{query:'λογος'}).length,1);assert.equal(a.text,'ὁ λόγος ἐστὶ καλός.');});
test('palabras, índices, duplicados exactos y evidencia',()=>{let s=m.emptyState(),a=t();m.addText(s,a);assert.equal(m.words(a.text).length,4);assert.throws(()=>m.addText(s,t()));assert.throws(()=>m.makeText({...a,tags:[{concept:'Genitivo absoluto',evidence:'inexistente'}]}));});
test('copia de examen independiente, borradores e historial',()=>{let s=m.emptyState(),a=t();m.addText(s,a);s.exam.a=m.passage(a);s.exam.a.marks=[1];let v=m.saveVersion(s);m.markUsed(s);m.updateText(s,{...a,text:'ὁ λόγος.'});assert.equal(s.exam.a.text,a.text);m.replacePassageText(s.exam.a,'ὁ θεός.');assert.equal(s.exam.a.marks.length,0);m.restoreVersion(s,v.id);assert.equal(s.exam.a.text,a.text);assert.equal(s.uses[0].exam.a.text,a.text);assert.equal(s.versions.length,2);m.validateState(s);});
test('PAU original inmutable',()=>{let s=m.emptyState(),a=m.makeText({title:'PAU',text:'ὁ λόγος.',origin:'pau',pau:{region:'Comunitat Valenciana',year:2026,session:'Ordinaria',source:'documento de prueba'}});m.addText(s,a);assert.throws(()=>m.updateText(s,{...a,text:'ὁ θεός.'}));});
test('listas exigibles explícitas, acumulatividad por última unidad',async()=>{const v=JSON.parse(await readFile(new URL('../data/lexicon.json',import.meta.url)));assert.ok(v.general.length>100);assert.ok(v.required.length>100);assert.equal(v.provenance.revision,'2026-12-11');assert.equal(m.requiredAt([{unit:'UDs 1–4'}],'UD3').length,0);assert.equal(m.requiredAt([{unit:'UDs 1–4'}],'UD4').length,1);assert.equal(m.requiredAt([{unit:'UDs 1–4'}],'').length,0);});
test('puntos editables y registro de uso bloqueado si no suma 10',()=>{let s=m.emptyState();s.exam.a=m.passage(t());assert.equal(m.total(s.exam),10);s.exam.questions[0].points=4;assert.throws(()=>m.markUsed(s));});

test('history separates exact delivered document, draft controls and academic metadata',()=>{
 const s=m.emptyState();s.exam.a=m.passage(t());s.exam.b=m.passage(m.makeText({title:'Otro',text:'ἡ γυνή.'}));
 s.exam.date='2026-12-14';const first=m.saveVersion(s);
 assert.equal(m.saveVersion(s).id,first.id);assert.equal(s.versions.length,1);
 const u=m.markUsed(s,'2026-12-14T10:00:00Z'),original=m.clone(u.exam);
 assert.equal(m.markUsed(s,'2026-12-14T11:00:00Z').id,u.id);assert.equal(s.uses.length,1);
 assert(m.isDocumentUsed(s,first.exam));
 m.updateUseMetadata(s,u.id,{title:'Uso corregido',date:'2026-12-13',type:'review',unit:'UD2'});
 assert.deepEqual(u.exam,original);assert.equal(m.useMetadata(u).title,'Uso corregido');assert(m.isDocumentUsed(s,first.exam));
 assert.equal(m.filterExamHistory(s.uses,{query:'γυνη',academic:true,type:'review',dateFrom:'2026-12-13',dateTo:'2026-12-13'}).length,1);
 assert.equal(m.filterExamHistory(s.uses,{academic:true,type:'partial'}).length,0);
 assert.throws(()=>m.updateUseMetadata(s,u.id,{...m.useMetadata(u),date:'2026-02-31'}));
 m.restoreVersion(s,first.id);assert.equal(s.versions.length,1);assert.notEqual(s.exam.id,original.id);assert(m.isDocumentUsed(s,s.exam));
 s.exam.a.glossary.push({entry:'λόγος',meaning:'palabra'});assert(!m.isDocumentUsed(s,s.exam));
 m.validateState(s);
});
test('source witnesses remain detectable when a delivered passage has been edited',()=>{
 const s=m.emptyState(),a=t();s.exam.a=m.passage(a);m.replacePassageText(s.exam.a,'ὁ λόγος.');
 m.markUsed(s);const witness=m.makeText({title:'Otro testimonio',text:a.text});
 assert.equal(m.usesOf(s,witness).length,1);assert.equal(m.usesOf(s,m.makeText({title:'Adaptación',text:'ὁ λόγος.'})).length,1);
});
