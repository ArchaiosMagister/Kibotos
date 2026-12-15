import test from 'node:test';
import assert from 'node:assert/strict';
import {KEY,emptyState,clone} from '../src/model.mjs';
import {AUTHORITY_KEY,AUTHORITY_MARKER,bootstrapWorkspace,createWorkspaceWriteQueue} from '../src/workspace-transition.mjs';
const memory=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};};
function fakeStore(){
 let current=null,raw=null,migrations=0;
 return {
  head:async()=>current?{revision:current.revision}:null,
  read:async()=>current?clone(current):null,
  initialize:async state=>{assert.equal(current,null);current={revision:'fresh',state:clone(state)};return clone(current);},
  migrateLegacy:async source=>{migrations++;raw=source;current={revision:'migrated',state:JSON.parse(source)};return clone(current);},
  assertLegacyUnchanged:async source=>{if(source!==raw)throw Error('Legacy divergence');},
  migrations:()=>migrations
 };
}
test('K06 authority: readonly before migration, one cutover, unchanged legacy, no fallback after loss',async()=>{
 const storage=memory(),store=fakeStore(),original=emptyState();original.exam.title='Original';const raw=JSON.stringify(original);
 storage.setItem(KEY,raw);
 const reader=await bootstrapWorkspace(store,storage);
 assert.equal(reader.mode,'legacy-readonly');assert.deepEqual(reader.state,original);
 assert.equal(storage.getItem(AUTHORITY_KEY),null);assert.equal(store.migrations(),0);
 const first=await bootstrapWorkspace(store,storage,{writable:true});
 assert.equal(first.mode,'indexeddb');assert.equal(storage.getItem(AUTHORITY_KEY),AUTHORITY_MARKER);
 assert.equal(storage.getItem(KEY),raw);first.guard();assert.equal(store.migrations(),1);
 const again=await bootstrapWorkspace(store,storage,{writable:true});assert.equal(again.revision,first.revision);assert.equal(store.migrations(),1);
 storage.setItem(KEY,JSON.stringify({...original,extra:true}));assert.throws(first.guard,/antiguo ha cambiado/);
 await assert.rejects(bootstrapWorkspace(store,storage,{writable:true}),/Legacy divergence/);
 await assert.rejects(bootstrapWorkspace(fakeStore(),storage,{writable:true}),/Falta IndexedDB/);
});
test('K06 authority: interrupted marker write can resume; no active cutover claimed',async()=>{
 const storage=memory(),store=fakeStore(),original=emptyState(),raw=JSON.stringify(original);storage.setItem(KEY,raw);
 const set=storage.setItem;storage.setItem=(k,v)=>{if(k===AUTHORITY_KEY)throw Error('Quota');set(k,v);};
 await assert.rejects(bootstrapWorkspace(store,storage,{writable:true}),/Quota/);
 assert.equal(storage.getItem(AUTHORITY_KEY),null);assert.equal(storage.getItem(KEY),raw);assert.equal(store.migrations(),1);
 storage.setItem=set;
 const resumed=await bootstrapWorkspace(store,storage,{writable:true});resumed.guard();assert.equal(store.migrations(),1);
});
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};};
const title=(state,value)=>({...clone(state),exam:{...clone(state.exam),title:value}});
test('K06 queue serializes, coalesces, reports pending until durable, and keeps snapshots isolated',async()=>{
 const original=emptyState(),gate=deferred(),started=deferred(),calls=[];
 const store={async commit(rev,state){calls.push([rev,state.exam.title]);if(calls.length===1){started.resolve();await gate.promise;}return {revision:'r'+(calls.length+1)};}};
 const q=createWorkspaceWriteQueue(store,{revision:'r1',state:original});
 q.submit(title(original,'A'));await started.promise;
 q.submit(title(original,'B'));const c=title(original,'C');q.submit(c);c.exam.title='Outside mutation';
 assert(q.status().pending);assert.equal(q.committed().state.exam.title,original.exam.title);
 gate.resolve();const saved=await q.flush();
 assert.deepEqual(calls,[['r1','A'],['r2','C']]);assert.equal(saved.state.exam.title,'C');assert.equal(saved.revision,'r3');assert(!q.status().pending);
 await q.close();assert.throws(()=>q.submit(original),/cerrado/);
});
test('K06 failed commit retains newest attempted snapshot and blocks writes; guard failure does not write',async()=>{
 const original=emptyState(),gate=deferred(),started=deferred();let calls=0;
 const q=createWorkspaceWriteQueue({async commit(){calls++;started.resolve();return gate.promise;}},{revision:'r1',state:original});
 q.submit(title(original,'A'));await started.promise;q.submit(title(original,'B'));
 gate.reject(Error('Quota'));await assert.rejects(q.flush(),/Quota/);
 assert(q.status().failed);assert(q.status().hasRejected);assert.equal(q.rejected().exam.title,'B');assert.equal(q.committed().state.exam.title,original.exam.title);assert.equal(calls,1);
 assert.throws(()=>q.submit(title(original,'C')),/fallido/);
 const second=createWorkspaceWriteQueue({commit(){throw Error('must not write');}},{revision:'r1',state:original},{guard(){throw Error('Conflict');}});
 second.submit(title(original,'Cambio'));await assert.rejects(second.flush(),/Conflict/);assert.equal(second.rejected().exam.title,'Cambio');
});
