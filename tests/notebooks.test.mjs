import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../src/notebooks-model.mjs';
import {makeText} from '../src/model.mjs';
import {notebookDocumentXML} from '../src/export-docx.mjs';
const a=()=>makeText({title:'Ficha A',text:'ὁ λόγος.',author:'Autor',tags:[{concept:'Artículo',evidence:'ὁ',start:0,end:1,reviewStatus:'teacher-ratified'}]});
test('notebook copies, ordering, recoverable discards, private notes and export',()=>{
 const t=a(),n=N.newNotebook('Prueba'),x=N.addNotebookEntry(n,t),y=N.addNotebookEntry(n,makeText({title:'Ficha B',text:'ὁ θεός.'}));
 N.reorderEntry(n,y.id,-1);assert.equal(n.entries[0].id,y.id);
 N.discardEntry(n,y.id);assert.equal(n.entries.length,1);assert.equal(n.discarded[0].entry.id,y.id);
 N.recoverEntry(n,y.id);assert.equal(n.entries[0].id,y.id);
 x.notes='NOTA PRIVADA';x.questions.push({id:'q',prompt:'Traduce.'});x.passage.glossary.push({entry:'λόγος',meaning:'palabra'});x.passage.marks=[1];
 n.program=[{concept:'Artículo',role:'excluded'}];assert.deepEqual(N.grammarProgramFindings(n,x).excluded,['Artículo']);
 const xml=notebookDocumentXML(n);assert(xml.includes('Traduce.'));assert(xml.includes('palabra'));assert(!xml.includes('NOTA PRIVADA'));assert(xml.includes('w:u w:val="single"'));
 assert.throws(()=>N.updateEntryFromBank(x,{...t,text:'ὁ θεός.',tags:[]}));
 N.replaceEntryText(x,'ὁ θεός.');assert.equal(x.passage.marks.length,0);assert.equal(t.text,'ὁ λόγος.');assert.equal(x.passage.source.text,t.text);assert.equal(N.grammarProgramFindings(n,x).exact,false);
});
test('one continuous journal; recovery retains earlier and later versions',()=>{
 const n=N.newNotebook('Cuaderno'),r1=N.newRevision(n),r2=N.newRevision({...n,title:'Nueva versión'},r1.id),r3=N.newRevision(r1.content,r2.id,r1.id);
 const b={schema:N.NOTEBOOK_BACKUP,notebookId:n.id,headId:r3.id,revisions:[r1,r2,r3],uses:[]};
 assert.equal(N.validateNotebookBackup(b),b);
 assert.throws(()=>N.validateNotebookBackup({...b,revisions:[r1,r3]}));
 assert.throws(()=>N.validateNotebookBackup({...b,headId:r1.id}));
});

test('registered notebook uses count once per exact revision, by source id or literal copy',()=>{
 const t=a(),n=N.newNotebook('Test');N.addNotebookEntry(n,t);N.addNotebookEntry(n,t);
 const ix=N.notebookUseIndex([{id:'u1',content:n},{id:'u2',content:n}]);
 assert.deepEqual(N.notebookUseIds(ix,t),['u1','u2']);
 assert.deepEqual(N.notebookUseIds(ix,{id:'different',text:t.text}),['u1','u2']);
 assert.equal(N.notebookUseIds(ix,{id:'other',text:'ἡ γῆ.'}).length,0);
});
