// K06b preparation. Authority and queued persistence are separate from DOM.
// All callers which may write must hold the existing WORKSPACE_LOCK.
import {KEY,clone,emptyState,validateState} from './model.mjs';
export const AUTHORITY_KEY='kibotos:v2:workspace-authority';
export const AUTHORITY_MARKER='indexeddb:kibotos-workspace-v2:v1';
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const legacyState=raw=>raw===null?null:validateState(JSON.parse(raw));

// Marker is a small, independent flag, not a second copy of active data.
// A missing DB after cutover must never become an empty bank automatically.
export async function bootstrapWorkspace(store,storage,{writable=false}={}){
 const raw=storage.getItem(KEY),marker=storage.getItem(AUTHORITY_KEY);
 ensure(marker===null||marker===AUTHORITY_MARKER,'Marcador de almacenamiento desconocido; no se cambia la autoridad.');
 const head=await store.head();
 let snapshot;
 if(!head){
  ensure(marker===null,'Falta IndexedDB después del cambio de almacenamiento. Recupera una copia; no se crea un banco vacío.');
  if(!writable)return {mode:'legacy-readonly',writable:false,state:clone(legacyState(raw)||emptyState()),revision:null};
  snapshot=raw===null?await store.initialize(emptyState()):await store.migrateLegacy(raw);
 }else snapshot=await store.read();
 ensure(snapshot?.revision&&snapshot.state,'Espacio IndexedDB incompleto.');
 await store.assertLegacyUnchanged(raw);
 ensure(storage.getItem(KEY)===raw,'El JSON antiguo cambió durante la apertura. No se activa el nuevo almacenamiento.');
 ensure(storage.getItem(AUTHORITY_KEY)===marker,'La autoridad cambió durante la apertura. Vuelve a abrir la aplicación.');
 if(writable&&marker===null){
  // If quota or policy prevents writing the marker, the verified DB remains
  // intact but the caller must not activate it. A retry is idempotent.
  storage.setItem(AUTHORITY_KEY,AUTHORITY_MARKER);
  ensure(storage.getItem(AUTHORITY_KEY)===AUTHORITY_MARKER,'No se pudo verificar el marcador de autoridad.');
 }
 const guard=()=>{
  ensure(writable,'Esta pestaña no tiene permiso de edición.');
  ensure(storage.getItem(AUTHORITY_KEY)===AUTHORITY_MARKER,'Ha cambiado el marcador de autoridad; no se guarda.');
  ensure(storage.getItem(KEY)===raw,'El almacenamiento antiguo ha cambiado. Conserva ambos estados y revisa la recuperación.');
 };
 return {mode:'indexeddb',writable,revision:snapshot.revision,state:clone(snapshot.state),guard};
}

// The compatibility editor still calculates a complete next state in memory.
// Queue/coalesce changes, but never announce persistence before commit resolves.
// If a commit fails, retain the newest validated attempted snapshot; no
// automatic retry or fallback to localStorage. A caller must recover explicitly.
export function createWorkspaceWriteQueue(store,initial,{guard=()=>{},onChange=()=>{}}={}){
 ensure(initial?.revision,'Falta la revisión inicial del editor.');
 let revision=initial.revision,committed=clone(validateState(initial.state)),desired=clone(committed);
 let wanted=0,saved=0,pump=null,error=null,closed=false,rejected=null;
 const status=()=>({revision,pending:wanted!==saved,writing:pump!==null,failed:error!==null,
  hasRejected:rejected!==null,closed,error:error?.message||null});
 const notify=()=>{try{onChange(status());}catch(e){console.error('Aviso de guardado',e);}};
 async function run(){
  try{
   while(wanted!==saved&&!error){
    const target=wanted,snapshot=clone(desired);
    await guard();
    const result=await store.commit(revision,snapshot);
    ensure(result?.revision,'El almacén no confirmó la revisión guardada.');
    committed=snapshot;revision=result.revision;saved=target;notify();
   }
  }catch(e){error=e instanceof Error?e:Error(String(e));rejected=clone(desired);notify();}
 }
 function schedule(){
  if(pump||error||wanted===saved)return;
  // Defer start so pump is installed before any synchronous guard can fail.
  pump=Promise.resolve().then(run).finally(()=>{
   pump=null;notify();
   if(wanted!==saved&&!error)schedule();
  });
  notify();
 }
 function submit(value){
  ensure(!closed,'El editor está cerrado.');
  ensure(!error,'Hay un guardado fallido pendiente de recuperación.');
  const snapshot=clone(validateState(value));
  desired=snapshot;wanted++;schedule();return clone(desired);
 }
 async function flush(){
  while(pump)await pump;
  if(error)throw error;
  ensure(wanted===saved,'Quedan cambios sin guardar.');
  return {revision,state:clone(committed)};
 }
 return {status,submit,flush,committed:()=>({revision,state:clone(committed)}),
  desired:()=>clone(desired),rejected:()=>rejected===null?null:clone(rejected),
  // Closing disallows new edits but does not cancel writes already queued.
  async close(){closed=true;notify();return flush();}
 };
}
