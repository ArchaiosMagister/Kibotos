import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.mjs';
import {projectWorkspace,restoreWorkspace,planWorkspaceChange,chooseTextIndex,textMatches} from '../src/workspace-layout.mjs';
const fixture=()=>{
 const s=M.emptyState(),a=M.makeText({id:'a',title:'A',text:'ὁ λόγος.',tags:[{concept:'Artículo',evidence:'ὁ',start:0,end:1,reviewStatus:'teacher-ratified'}]}),b=M.makeText({id:'b',title:'B',text:'ἡ γυνή.',tags:[{concept:'Artículo',evidence:'ἡ',reviewStatus:'documentary-pending'}]});
 M.addText(s,b);M.addText(s,a);s.exam.a=M.passage(a);s.exam.a.marks=[1];s.exam.a.glossary=[{entry:'λόγος',meaning:'palabra'}];M.saveVersion(s);M.markUsed(s);s.collections.push({id:'c',title:'Colección',members:['a','b']});
 s.futureField={nested:['ἄνθρωπος',null]};delete s.pauDocuments;
 return s;
};
test('K06 exact reversible projection: all IDs, order, optional and future fields',()=>{
 const s=fixture(),p=projectWorkspace(s);
 p.rows.texts.reverse();
 assert.equal(JSON.stringify(restoreWorkspace(p.layout,p.exam,p.rows)),JSON.stringify(s));
 assert.deepEqual(p.layout.order.texts,['b','a']);
 assert.deepEqual(p.rows.texts.find(x=>x.id==='a').tags,['Artículo']);
 assert.deepEqual(p.rows.texts.find(x=>x.id==='b').tags,[]);
 assert.deepEqual(p.rows.texts.find(x=>x.id==='b').allTags,['Artículo']);
 assert.equal(chooseTextIndex({tag:'Artículo'})[0],'tags');
 assert.equal(chooseTextIndex({tag:'Artículo',includePending:true})[0],'allTags');
 assert(!textMatches(s.texts[0],{tag:'Artículo'}));
 assert(textMatches(s.texts[0],{tag:'Artículo',includePending:true}));
});
test('K06 reject ambiguous inventory, missing or tampered records, no silent repair',()=>{
 const s=fixture(),p=projectWorkspace(s);
 s.collections.push({...s.collections[0]});
 assert.throws(()=>projectWorkspace(s),/Identidades ambiguas/);
 p.rows.uses=[];
 assert.throws(()=>restoreWorkspace(p.layout,p.exam,p.rows),/Inventario incongruente/);
 const q=projectWorkspace(fixture());q.rows.texts[0].tags=['Artículo'];
 assert.throws(()=>restoreWorkspace(q.layout,q.exam,q.rows),/Índice textual incoherente/);
});
test('K06 write only changed rows, independent exam and order',()=>{
 const s=fixture(),before=projectWorkspace(s);
 s.texts[0].title='B revisado';
 let delta=planWorkspaceChange(before,projectWorkspace(s));
 assert.equal(delta.puts,1);assert.equal(delta.deletes,0);
 assert.equal(delta.examChanged,false);assert.equal(delta.layoutChanged,false);
 assert.equal(delta.changes.texts.put[0].id,'b');
 for(const k of ['versions','uses','collections','pauDocuments'])assert.deepEqual(delta.changes[k],{put:[],remove:[]});
 const after=projectWorkspace(s);s.exam.title='Nuevo título';
 delta=planWorkspaceChange(after,projectWorkspace(s));assert.equal(delta.puts,0);assert.equal(delta.examChanged,true);
 const previous=projectWorkspace(s);s.texts.reverse();
 delta=planWorkspaceChange(previous,projectWorkspace(s));assert.equal(delta.puts,0);assert.equal(delta.layoutChanged,true);
 assert.equal(planWorkspaceChange(previous,previous).changed,false);
});
