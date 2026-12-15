import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.mjs';
import * as N from '../src/notebooks-model.mjs';
import {describeAcademic} from '../src/dropbox-plan.mjs';
import {emptyJournal,nextJournal,inspectJournal,syncScope} from '../src/dropbox-journal.mjs';
import {createDropboxSync} from '../src/dropbox-sync.mjs';
const scope=await syncScope('fixture-app','fixture-account'),date='2026-12-15T00:00:00Z';
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const copy=M.clone;
function baseline(){
 const workspace=M.emptyState(),t=M.makeText({id:'a',title:'A',text:'ὁ λόγος.'});workspace.texts=[t];workspace.exam.a=M.passage(t);M.saveVersion(workspace);M.markUsed(workspace,date);
 const n=N.newNotebook('Cuaderno');const r=N.newRevision(n,null,null,date);
 return {workspace,notebooks:[{schema:N.NOTEBOOK_BACKUP,notebookId:n.id,headId:r.id,revisions:[r],uses:[]}]};
}
function advanceBook(b){
 const n=copy(b.revisions.at(-1).content);n.title='Avanzado';const r=N.newRevision(n,b.headId,null,date);
 return {...copy(b),headId:r.id,revisions:[...b.revisions,r]};
}
async function fixture(localInput,remoteInput,base=null){
 let row=emptyJournal(scope),local=copy(localInput),remote=remoteInput?copy(remoteInput):null,revision=remote?'r1':null;
 const counts={uploads:0,notebooks:0,workspace:0},fault={uploadReply:false,notebookReply:false,workspaceReply:false,receipt:false};
 if(base)row.checkpoint={checkpoint:await describeAcademic(base),revision:'r0',completedAt:1};
 const journal={get:async()=>copy(row),change:async(_,generation,action)=>{
  if(action.type==='complete'&&fault.receipt){fault.receipt=false;throw Error('interrupted receipt');}
  row=nextJournal(row,action,generation);return copy(row);
 }};
 const transport={
  read:async()=>remote?{revision,snapshot:copy(remote),checkpoint:await describeAcademic(remote)}:null,
  publish:async(target,expected)=>{
   assert.equal(expected,revision);remote=copy(target);revision='r'+(Number(revision?.slice(1)||0)+1);counts.uploads++;
   if(fault.uploadReply){fault.uploadReply=false;throw Error('interrupted upload reply');}
  }
 };
 const adapter={read:async()=>copy(local),
  applyNotebooks:async(target,expected)=>{assert(same(local.notebooks,expected));local.notebooks=copy(target);counts.notebooks++;if(fault.notebookReply){fault.notebookReply=false;throw Error('interrupted notebook reply');}},
  applyWorkspace:async(target,expected)=>{assert(same(local.workspace,expected));local.workspace=copy(target);counts.workspace++;if(fault.workspaceReply){fault.workspaceReply=false;throw Error('interrupted workspace reply');}}
 };
 return {sync:createDropboxSync({scope,journal,transport,local:adapter,exclusive:work=>work(),now:()=>2}),counts,fault,row:()=>copy(row),local:()=>copy(local),remote:()=>copy(remote),
  mutateLocal:fn=>fn(local),mutateRemote:fn=>{fn(remote);revision='r'+(Number(revision.slice(1))+1);}};
}
test('first upload survives lost response without writing twice; receipt and recovery are exact',async()=>{
 const initial=baseline(),f=await fixture(initial,null);
 const review=await f.sync.preview();assert.equal(review.action,'upload');
 f.fault.uploadReply=true;await assert.rejects(f.sync.start(review),/interrupted upload/);
 assert.equal(f.row().pending.phase,'prepared');assert.equal(f.counts.uploads,1);assert.deepEqual(f.remote(),initial);
 const done=await f.sync.resume();assert.equal(done.action,'upload');assert.equal(f.counts.uploads,1);assert.equal(f.row().pending,null);
 assert.deepEqual(f.row().recovery.before,initial);assert.deepEqual(done.checkpoint.checkpoint,await describeAcademic(initial));
 await inspectJournal(f.row(),scope);assert.equal((await f.sync.preview()).action,'same');
});
test('merged notebook and workspace recover from each interrupted local commit and receipt',async()=>{
 const initial=baseline(),l=copy(initial),r=copy(initial);l.workspace.texts[0].title='Local';r.workspace.exam.title='Remoto';r.notebooks=[advanceBook(r.notebooks[0])];
 const f=await fixture(l,r,initial);const review=await f.sync.preview();assert.equal(review.action,'merge');
 f.fault.notebookReply=true;await assert.rejects(f.sync.start(review),/interrupted notebook/);
 assert.equal(f.row().pending.phase,'remote-confirmed');assert.equal(f.counts.notebooks,1);
 f.fault.workspaceReply=true;await assert.rejects(f.sync.resume(),/interrupted workspace/);
 assert.equal(f.row().pending.phase,'notebooks-applied');assert.equal(f.counts.workspace,1);
 f.fault.receipt=true;await assert.rejects(f.sync.resume(),/interrupted receipt/);
 assert.equal(f.row().pending.phase,'workspace-applied');await f.sync.resume();
 assert.deepEqual(f.counts,{uploads:1,notebooks:1,workspace:1});assert.deepEqual(f.local(),f.remote());assert.deepEqual(f.row().recovery.before,l);
 assert.equal(f.local().workspace.exam.title,'Remoto');assert.equal(f.local().workspace.texts[0].title,'Local');assert.deepEqual(f.local().workspace.versions,initial.workspace.versions);
});
test('stale preview, competing remote change and local edit stop without overwriting',async()=>{
 const initial=baseline(),l=copy(initial),r=copy(initial);l.workspace.texts[0].title='Local';r.workspace.exam.title='Remoto';
 let f=await fixture(l,r,initial),review=await f.sync.preview();
 f.mutateLocal(s=>s.workspace.exam.title='Edición posterior');await assert.rejects(f.sync.start(review),/cambiado|incompatibles/);assert.equal(f.row().pending,null);assert.equal(f.counts.uploads,0);
 f=await fixture(l,r,initial);review=await f.sync.preview();f.fault.uploadReply=true;await assert.rejects(f.sync.start(review));
 f.mutateRemote(s=>s.workspace.exam.title='Nueva revisión de otro dispositivo');
 await assert.rejects(f.sync.resume(),/Dropbox ha cambiado/);assert.equal(f.counts.uploads,1);assert.equal(f.counts.workspace,0);assert.deepEqual(f.local(),l);assert(f.row().pending);
 f=await fixture(l,r,initial);review=await f.sync.preview();f.fault.uploadReply=true;await assert.rejects(f.sync.start(review));
 f.mutateLocal(s=>s.workspace.exam.title='No perder');await assert.rejects(f.sync.resume(),/espacio local ha cambiado/);assert.equal(f.local().workspace.exam.title,'No perder');assert.equal(f.counts.workspace,0);assert(f.row().pending);
});
test('journal generation and phase checks prevent races and false completion',async()=>{
 const initial=baseline(),f=await fixture(initial,null),review=await f.sync.preview();f.fault.uploadReply=true;await assert.rejects(f.sync.start(review));
 const row=f.row(),id=row.pending.id;assert.throws(()=>nextJournal(row,{type:'complete',id,completedAt:3},row.generation),/incompleta/);
 assert.throws(()=>nextJournal(row,{type:'advance',id,phase:'workspace-applied'},row.generation),/Transición/);
 assert.throws(()=>nextJournal(row,{type:'advance',id,phase:'remote-confirmed'},row.generation-1),/cambiado/);
 const corrupt=copy(row);corrupt.pending.before.workspace.exam.title='Alterado';await assert.rejects(inspectJournal(corrupt,scope),/huellas/);
});
