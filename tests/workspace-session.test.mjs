import test from 'node:test';
import assert from 'node:assert/strict';
import {KEY,emptyState} from '../src/model.mjs';
import {createWorkspaceSession} from '../src/workspace-session.mjs';
const memory=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};};
const lockManager=()=>{let held=false;return {async request(name,options,fn){if(held)return fn(null);held=true;try{return await fn({name});}finally{held=false;}}};};
test('exclusive editor, external conflict, recovery and failed draft',async()=>{
 const storage=memory(),locks=lockManager(),a=createWorkspaceSession(storage,locks),b=createWorkspaceSession(storage,locks);
 assert.equal(await a.acquire(),true);assert.equal(a.read(),null);
 const original=emptyState();a.write(original);
 assert.equal(await b.acquire(),false);assert.deepEqual(b.read(),original);
 const rejected={...original,exam:{...original.exam,title:'Intento B'}};
 assert.throws(()=>b.write(rejected),/permiso de edición/);assert.deepEqual(JSON.parse(b.rejected()),rejected);
 a.write({...original,exam:{...original.exam,title:'Guardado A'}});
 b.observe();assert(b.status().conflict);await a.close();
 assert.equal(await b.acquire(),true);assert.throws(()=>b.write(rejected));const saved=b.read();assert.equal(saved.exam.title,'Guardado A');
 b.write({...saved,exam:{...saved.exam,title:'B actualizado'}});
 const other={...saved,exam:{...saved.exam,title:'Escritura externa'}};storage.setItem(KEY,JSON.stringify(other));
 assert.throws(()=>b.write(rejected),/han cambiado/);assert.deepEqual(JSON.parse(storage.getItem(KEY)),other);
 assert.deepEqual(JSON.parse(b.rejected()),rejected);b.close();
});
test('unsupported locking fails closed, without deleting local data',async()=>{
 const storage=memory(),s=createWorkspaceSession(storage,null);const original=emptyState();storage.setItem(KEY,JSON.stringify(original));
 assert.equal(await s.acquire(),false);assert.deepEqual(s.read(),original);assert.equal(s.status().editable,false);
 assert.throws(()=>s.write(original));assert.equal(storage.getItem(KEY),JSON.stringify(original));
});

test('quota failure preserves the previous raw data and attempted snapshot',async()=>{
 const base=memory(),locks=lockManager(),s=createWorkspaceSession(base,locks),original=emptyState();
 await s.acquire();s.read();s.write(original);
 const write=base.setItem;base.setItem=()=>{throw Error('Cuota agotada');};
 const next={...original,exam:{...original.exam,title:'Cambio docente'}};
 assert.throws(()=>s.write(next),/Cuota agotada/);
 assert.equal(base.getItem(KEY),JSON.stringify(original));assert.equal(s.rejected(),JSON.stringify(next));assert(s.status().editable);
 base.setItem=write;s.write(next);assert.equal(base.getItem(KEY),JSON.stringify(next));await s.close();
});
