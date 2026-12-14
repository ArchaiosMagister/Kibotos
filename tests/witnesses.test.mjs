import test from 'node:test';
import assert from 'node:assert/strict';
import * as m from '../src/model.mjs';
const text='ὁ λόγος ἐστὶ καλός.';
const library=(ref='7.3',greek=text)=>m.makeText({title:'Ficha',author:'Autor',work:'Obra',reference:ref,text:greek,origin:'library',source:{urn:'urn:cts:greekLit:test.work.edition',url:'https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/commit/test.xml',edition:'Edición',license:'https://creativecommons.org/licenses/by-sa/4.0/'}});
const pau=(session)=>m.makeText({title:session,text,origin:'pau',pau:{region:'Comunitat Valenciana',year:2026,session,source:'PDF de prueba'}});
test('testimonios distintos, mismas palabras: no se descarta procedencia',()=>{
 const s=m.emptyState(),a=library(),b=library('7.4'),c=pau('Ordinaria'),d=pau('Extraordinaria');
 for(const t of [a,b,c,d])m.addText(s,t);
 assert.equal(s.texts.length,4);assert.equal(m.witnessGroups(s.texts).related(a).literal.length,3);
 assert.throws(()=>m.addText(s,library()));assert.throws(()=>m.addText(s,pau('Ordinaria')));
 m.updateText(s,{...a,difficulty:'B'});assert.equal(s.texts[0].difficulty,'B');
 assert.throws(()=>m.updateText(s,{...a,text:'ὁ θεός.'}));
});
test('importación bibliográfica repetible y actualización de ámbito sin perder ID',()=>{
 const s=m.emptyState(),a=library(),b=library('7.4');
 m.addText(s,a);const scoped=library();scoped.source.curriculumScope={profile:'cv-2027',scope:'epitome',status:'reference-only'};
 assert.deepEqual(m.importLibraryReferences(s,[scoped,b]),{added:1,existing:1,updatedScope:1});
 assert.equal(s.texts[0].id,a.id);assert.equal(s.texts[0].source.curriculumScope.profile,'cv-2027');
 assert.deepEqual(m.importLibraryReferences(s,[scoped,b]),{added:0,existing:2,updatedScope:0});
 assert.equal(s.texts.length,2);
});
test('variantes ortográficas no se fusionan; evidencia anclada y ambigüedad',()=>{
 const a=library(),b=library('7.3','ὁ λογος ἐστι καλος.'),s=m.emptyState();m.addText(s,a);m.addText(s,b);
 assert.equal(m.witnessGroups(s.texts).related(a).variants.length,1);
 const repeated='ὁ λόγος, ὁ λόγος.';const offsets=m.evidenceLocations(repeated,'λόγος');
 assert.equal(offsets.length,2);const tag=m.anchorEvidence(repeated,'Artículo','λόγος',1);
 assert.equal(repeated.slice(tag.start,tag.end),'λόγος');
 assert.throws(()=>m.anchorEvidence(repeated,'Artículo','λόγος',undefined));
 assert.throws(()=>m.makeText({title:'Prueba',text:repeated,tags:[{...tag,start:0}]}));
 assert.doesNotThrow(()=>m.makeText({title:'Prueba',text:repeated,tags:[tag]}));
});
