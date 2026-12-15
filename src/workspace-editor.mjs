// K06b: shared editor facade, one authoritative backend per origin.
// The old Web Lock name is retained; the legacy key is immutable after cutover.
import {KEY,clone,validateState} from './model.mjs';
import {createWorkspaceSession} from './workspace-session.mjs';
import {openWorkspaceStore} from './workspace-store.mjs';
import {AUTHORITY_KEY,AUTHORITY_MARKER,bootstrapWorkspace,createWorkspaceWriteQueue} from './workspace-transition.mjs';
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const legacyMessage='El espacio ya usa IndexedDB. Vuelve a abrir Kibotos; no se modificará el JSON antiguo.';
export function createEditorWorkspace(storage,locks,{indexed=false,openStore=openWorkspaceStore,channel=null,onChange=()=>{}}={}){
 let db=null,view=null,queue=null,conflict=false,rejected=null,closing=false,rawAtRead=null,markerAtRead=null,announced=null,epoch=0,closePromise=null;
 const notify=()=>onChange();
 const lock=createWorkspaceSession(storage,locks,notify);
 const marker=()=>storage.getItem(AUTHORITY_KEY);
 const legacyGuard=()=>ensure(marker()===null,legacyMessage);
 function status(){
  const s=lock.status();
  if(!indexed){
   const cut=marker()!==null;
   return {...s,conflict:s.conflict||cut,editable:s.editable&&!cut,hasRejected:s.hasRejected||rejected!==null,pending:false,failed:false,backend:'localStorage'};
  }
  const q=queue?.status();
  return {supported:s.supported,owned:s.owned,conflict,editable:s.owned&&!!view&&view.writable&&!closing&&!conflict&&!q?.failed,
   pending:!!q?.pending&&!q?.failed,failed:!!q?.failed,hasRejected:rejected!==null||!!q?.hasRejected,backend:'IndexedDB',error:q?.error||null};
 }
 async function acquire(){
  if(closePromise)await closePromise;
  if(!indexed)legacyGuard();
  closing=false;
  return lock.acquire();
 }
 function retainFailure(){
  const attempt=queue?.rejected();
  if(attempt)rejected=JSON.stringify(attempt);
 }
 function guard(){
  ensure(lock.status().owned&&!conflict,'Esta pestaña no tiene permiso de edición. Recupera la edición antes de guardar.');
  view.guard();
 }
 function changed(){
  retainFailure();
  const q=queue?.status();
  if(q?.revision&&q.revision!==announced){
   announced=q.revision;
   try{channel?.postMessage({type:'workspace-committed',revision:announced});}catch{}
  }
  notify();
 }
 async function read(){
  if(!indexed){legacyGuard();return lock.read();}
  ensure(!closing,'El editor está cerrado.');
  if(queue){
   try{await queue.flush();}catch{retainFailure();}
  }
  epoch++;queue=null;view=null;conflict=false;
  try{
   db??=await openStore();
   view=await bootstrapWorkspace(db,storage,{writable:lock.status().owned});
   rawAtRead=storage.getItem(KEY);markerAtRead=marker();announced=view.revision;
   if(view.writable){
    queue=createWorkspaceWriteQueue(db,view,{guard,onChange:changed});
    // A read-only tab which opened during initialization must observe the cutover.
    try{channel?.postMessage({type:'workspace-opened',revision:view.revision});}catch{}
   }
   notify();return clone(view.state);
  }catch(e){view=null;conflict=true;notify();throw e;}
 }
 function assertWritable(){
  if(!indexed){legacyGuard();return lock.assertWritable();}
  ensure(status().editable,'Esta pestaña no tiene permiso de edición. Recupera la edición antes de guardar.');
  try{guard();}catch(e){conflict=true;notify();throw e;}
 }
 function write(value){
  validateState(value);
  try{
   assertWritable();
   if(!indexed)return lock.write(value);
   return queue.submit(value);
  }catch(e){
   if(rejected===null)rejected=JSON.stringify(value);
   notify();throw e;
  }
 }
 async function flush(){
  if(!indexed){
   legacyGuard();const raw=storage.getItem(KEY);
   ensure(raw!==null,'No hay banco guardado.');
   return {revision:raw,state:validateState(JSON.parse(raw))};
  }
  ensure(view,'El espacio no está abierto.');
  if(queue)return queue.flush();
  ensure(view.revision,'No hay banco guardado.');
  return {revision:view.revision,state:clone(view.state)};
 }
 async function assertSnapshot(revision){
  if(!indexed){legacyGuard();ensure(storage.getItem(KEY)===revision,'El banco ha cambiado.');return true;}
  ensure(view&&!conflict&&!status().pending&&!status().failed,'El banco ha cambiado o hay guardados pendientes.');
  const current=queue?.status().revision??view.revision,token=epoch;
  ensure(current===revision&&revision,'El banco ha cambiado.');
  ensure(storage.getItem(KEY)===rawAtRead&&marker()===markerAtRead,'El almacenamiento antiguo ha cambiado.');
  const h=await db.head();
  ensure(epoch===token&&h?.revision===revision&&!status().pending&&!status().failed&&!conflict&&(queue?.status().revision??view?.revision)===revision&&storage.getItem(KEY)===rawAtRead&&marker()===markerAtRead,'El banco ha cambiado.');
  return true;
 }
 async function observe(){
  if(!indexed){lock.observe();notify();return;}
  if(!view||closing)return;
  const token=epoch;
  try{
   if(storage.getItem(KEY)!==rawAtRead||marker()!==markerAtRead){conflict=true;notify();return;}
   if(status().pending)return; // CAS in commit detects competing revisions.
   const h=await db.head();
   if(token!==epoch||closing||status().pending)return;
   if((h?.revision??null)!==(queue?.status().revision??view.revision)){conflict=true;notify();}
  }catch{if(token===epoch){conflict=true;notify();}}
 }
 function close(){
  if(closePromise)return closePromise;
  closing=true;epoch++;
  closePromise=(async()=>{
   try{if(queue)await queue.close();}catch{retainFailure();}
   finally{await lock.close();db?.close();db=null;view=null;queue=null;notify();}
  })().finally(()=>{closePromise=null;});
  return closePromise;
 }
 async function durableRecovery(){
  // An independent handle must not change the active writer's baseline.
  const source=await openStore();try{return (await source.read())?.state??null;}finally{source.close();}
 }
 if(channel)channel.onmessage=()=>{void observe();};
 return {status,acquire,read,write,flush,assertWritable,assertSnapshot,observe,close,durableRecovery,
  rejected:()=>{retainFailure();return rejected??lock.rejected();},
  clearRejected(){rejected=null;lock.clearRejected();notify();}};
}
