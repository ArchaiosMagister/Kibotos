import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.mjs';
import * as N from '../src/notebooks-model.mjs';
import {describeAcademic,inspectCheckpoint,planAcademicSync,pristineAcademic} from '../src/dropbox-plan.mjs';
const date='2026-12-15T00:00:00Z';
const text=(id,gr)=>M.makeText({id,title:id,text:gr});
const snapshot=(workspace=M.emptyState(),notebooks=[])=>({workspace,notebooks});
function seeded(){
 const s=M.emptyState();s.texts=[text('a','ὁ λόγος.'),text('b','ἡ γυνή.')];
 s.exam.a=M.passage(s.texts[0]);M.saveVersion(s);M.markUsed(s,date);
 s.collections=[{id:'collection',title:'Clase',members:['a','b']}];
 return snapshot(s);
}
function book(){
 const n=N.newNotebook('Cuaderno');const r=N.newRevision(n,null,null,date);
 return {schema:N.NOTEBOOK_BACKUP,notebookId:n.id,headId:r.id,revisions:[r],uses:[]};
}
function extend(b,title){
 const n=M.clone(b.revisions.at(-1).content);n.title=title;
 const r=N.newRevision(n,b.headId,null,date);
 return {...M.clone(b),headId:r.id,revisions:[...b.revisions,r]};
}
test('first connection is conservative; absent remote after sync is not recreated',async()=>{
 const fresh=snapshot(),remote=seeded();
 assert(pristineAcademic(fresh));assert(!pristineAcademic(remote));
 assert.equal((await planAcademicSync(fresh,null)).action,'upload');
 const pull=await planAcademicSync(fresh,remote);assert.equal(pull.action,'download');assert.deepEqual(pull.target,remote);
 assert.equal((await planAcademicSync(remote,remote)).action,'same');
 const independent=M.clone(remote);independent.workspace.exam.title='Otro';
 assert.equal((await planAcademicSync(independent,remote)).conflicts[0].reason,'first-link-with-independent-data');
 const b=await describeAcademic(remote);assert.deepEqual(await inspectCheckpoint(b),b);
 const lost=await planAcademicSync(remote,null,b);assert.equal(lost.action,'conflict');assert.equal(lost.target,null);
 const tampered=M.clone(b);tampered.tables.texts.pop();await assert.rejects(inspectCheckpoint(tampered),/alterado/);
});
test('three-way row merge, known withdrawals and independent additions preserve historical snapshots',async()=>{
 const initial=seeded(),base=await describeAcademic(initial),l=M.clone(initial),r=M.clone(initial);
 l.workspace.texts[0].title='Local';l.workspace.texts.push(text('c','ὁ θεός.'));
 r.workspace.texts[1].title='Remoto';r.workspace.uses=[];r.workspace.texts.push(text('d','ὁ ἄνθρωπος.'));
 const p=await planAcademicSync(l,r,base);
 assert.equal(p.action,'merge');assert.deepEqual(p.target.workspace.texts.map(t=>t.id),['a','b','c','d']);
 assert.deepEqual(p.target.workspace.texts.map(t=>t.title),['Local','Remoto','c','d']);
 assert.deepEqual(p.target.workspace.uses,[]);assert.deepEqual(p.target.workspace.versions,initial.workspace.versions);
 assert.deepEqual(p.target.workspace.exam,initial.workspace.exam);assert.deepEqual(p.target.workspace.collections,initial.workspace.collections);
 assert.deepEqual(p.targetCheckpoint,await describeAcademic(p.target));
 const reversed=await planAcademicSync(r,l,base);assert.deepEqual(reversed.target,p.target);
 assert.equal((await planAcademicSync(p.target,p.target,p.targetCheckpoint)).action,'same');
 const next=await planAcademicSync(p.target,initial,base);assert.equal(next.action,'upload');assert.deepEqual(next.target,p.target);
});
test('conflicting edits, withdrawal versus edit, incompatible orders and independent duplicates require review',async()=>{
 const initial=seeded(),base=await describeAcademic(initial),l=M.clone(initial),r=M.clone(initial);
 l.workspace.texts[0].title='Local';r.workspace.texts[0].title='Remoto';
 let p=await planAcademicSync(l,r,base);assert.equal(p.action,'conflict');assert.equal(p.target,null);assert(p.conflicts.some(x=>x.reason==='concurrent-edit'));
 r.workspace.texts.shift();p=await planAcademicSync(l,r,base);assert(p.conflicts.some(x=>x.reason==='delete-versus-edit'));
 const a=M.clone(initial),b=M.clone(initial);a.workspace.exam.title='Examen local';b.workspace.exam.title='Examen remoto';
 assert((await planAcademicSync(a,b,base)).conflicts.some(x=>x.reason==='concurrent-exam-edit'));
 const c=M.clone(initial),d=M.clone(initial);c.workspace.texts.reverse();d.workspace.texts[0].title='Cambio';
 assert((await planAcademicSync(c,d,base)).conflicts.some(x=>x.reason==='incompatible-order'));
 const e=M.clone(initial),f=M.clone(initial);e.workspace.texts.push(text('e','ὁ θεός.'));f.workspace.texts.push(text('f','ὁ θεός.'));
 assert((await planAcademicSync(e,f,base)).conflicts.some(x=>x.reason==='duplicate-import-identity'));
});
test('notebook journals only advance along a verified common chain, merging independent uses',async()=>{
 const initial=seeded(),b=book();initial.notebooks=[b];const base=await describeAcademic(initial);
 const l=M.clone(initial),r=M.clone(initial);
 l.notebooks=[extend(b,'Avanzado')];l.workspace.texts[0].title='Local';
 r.notebooks[0].uses.push({id:'use-r',notebookId:b.notebookId,revisionId:b.headId,createdAt:date});
 const p=await planAcademicSync(l,r,base);assert.equal(p.action,'merge');assert.equal(p.target.notebooks[0].headId,l.notebooks[0].headId);
 assert.deepEqual(p.target.notebooks[0].revisions,l.notebooks[0].revisions);assert.deepEqual(p.target.notebooks[0].uses,r.notebooks[0].uses);
 r.notebooks=[extend(b,'Otra rama')];assert((await planAcademicSync(l,r,base)).conflicts.some(x=>x.reason==='divergent-diary'));
 r.notebooks=[];assert((await planAcademicSync(l,r,base)).conflicts.some(x=>x.reason==='missing-or-altered-diary-history'));
});
