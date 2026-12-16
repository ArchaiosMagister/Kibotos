// A separate IndexedDB holds only device-local synchronization metadata and
// protected recovery snapshots. Academic data is never read from it as the
// ordinary source of truth; credentials are not stored here.
import {clone} from './model.mjs';
import {sha256Text} from './corpus-units.mjs';
import {inspectCheckpoint,describeAcademic} from './dropbox-plan.mjs';
import {ACADEMIC_MAX} from './academic-backup.mjs';
export const DROPBOX_JOURNAL_DB='kibotos-dropbox-journal-v1';
export const SYNC_OPERATION='kibotos/dropbox-operation/v1';
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const revision=v=>typeof v==='string'&&/^[a-zA-Z0-9]{1,200}$/.test(v);
const ident=v=>typeof v==='string'&&v.length>0&&v.length<=400;
const phases=['prepared','remote-confirmed','notebooks-applied','workspace-applied'];
const bytes=v=>new TextEncoder().encode(JSON.stringify(v)).byteLength;
const time=v=>Number.isSafeInteger(v)&&v>=0;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export async function syncScope(appKey,accountId){
 ensure(ident(appKey)&&ident(accountId),'Identidad de conexión Dropbox inválida.');
 return sha256Text(JSON.stringify(['kibotos-dropbox-v1',appKey,accountId]));
}
function remoteRef(v){
 ensure(v&&revision(v.revision)&&sha(v.sha256),'Revisión remota inválida.');
 return {revision:v.revision,sha256:v.sha256};
}
export function emptyJournal(scope){
 ensure(sha(scope),'Ámbito Dropbox inválido.');
 return {scope,generation:0,checkpoint:null,pending:null,recovery:null};
}
export async function inspectOperation(raw,scope){
 ensure(raw&&raw.schema===SYNC_OPERATION&&sha(scope)&&raw.scope===scope&&ident(raw.id)&&time(raw.createdAt)&&['same','upload','download','merge'].includes(raw.action)&&phases.includes(raw.phase),'Diario Dropbox inválido.');
 ensure(raw.before&&raw.target&&bytes(raw.before)<=ACADEMIC_MAX&&bytes(raw.target)<=ACADEMIC_MAX,'Copia de recuperación demasiado grande.');
 const op=clone(raw),before=await describeAcademic(op.before),target=await describeAcademic(op.target);
 ensure(same(await inspectCheckpoint(op.beforeCheckpoint),before)&&same(await inspectCheckpoint(op.targetCheckpoint),target),'Las copias de recuperación no coinciden con sus huellas.');
 if(op.remoteBefore!==null)remoteRef(op.remoteBefore);
 if(op.action==='same')ensure(op.remoteBefore?.sha256===target.sha256&&before.sha256===target.sha256,'Operación idéntica incongruente.');
 if(op.action==='download')ensure(op.remoteBefore?.sha256===target.sha256&&before.sha256!==target.sha256,'Descarga incongruente.');
 if(op.action==='upload')ensure(before.sha256===target.sha256,'Subida incongruente.');
 if(op.action==='merge')ensure(before.sha256!==target.sha256&&op.remoteBefore&&op.remoteBefore.sha256!==target.sha256,'Fusión incongruente.');
 if(op.phase==='prepared')ensure(op.confirmed===null,'Confirmación remota prematura.');
 else ensure(remoteRef(op.confirmed).sha256===target.sha256,'Confirmación remota no corresponde al objetivo.');
 return op;
}
export async function makeSyncOperation(scope,plan,before,remoteBefore,now=Date.now()){
 ensure(plan?.target&&plan.targetCheckpoint&&plan.local&&plan.action!=='conflict','No se puede preparar una sincronización conflictiva.');
 return inspectOperation({schema:SYNC_OPERATION,scope,id:crypto.randomUUID(),createdAt:now,action:plan.action,phase:'prepared',before:clone(before),beforeCheckpoint:clone(plan.local),remoteBefore:remoteBefore?remoteRef(remoteBefore):null,target:clone(plan.target),targetCheckpoint:clone(plan.targetCheckpoint),confirmed:null},scope);
}
export function nextOperation(op,phase,confirmed=op.confirmed){
 ensure(phases.indexOf(phase)===phases.indexOf(op.phase)+1,'Transición Dropbox no válida.');
 const ref=remoteRef(confirmed);ensure(ref.sha256===op.targetCheckpoint.sha256,'Confirmación de otra copia remota.');
 if(op.confirmed)ensure(same(op.confirmed,ref),'La revisión confirmada no puede cambiar dentro de una operación.');
 return {...op,phase,confirmed:ref};
}
export function nextJournal(row,action,expectedGeneration){
 ensure(row.generation===expectedGeneration,'El diario Dropbox ha cambiado; vuelve a abrirlo.');
 const next={...row,generation:row.generation+1};
 if(action.type==='begin'){
  ensure(row.pending===null&&action.operation.scope===row.scope&&action.operation.phase==='prepared','Hay otra sincronización pendiente.');
  next.pending=clone(action.operation);
 }else if(action.type==='advance'){
  ensure(row.pending?.id===action.id,'La operación pendiente ha cambiado.');
  next.pending=nextOperation(row.pending,action.phase,action.confirmed??row.pending.confirmed);
 }else if(action.type==='complete'){
  const op=row.pending;ensure(op?.id===action.id&&op.phase==='workspace-applied'&&time(action.completedAt),'No se puede confirmar una sincronización incompleta.');
  next.checkpoint={checkpoint:clone(op.targetCheckpoint),revision:op.confirmed.revision,completedAt:action.completedAt};
  // Keep the exact pre-operation local data even after success. No credentials,
  // no source of truth, and at most one successful recovery per connection.
  next.recovery={operationId:op.id,createdAt:op.createdAt,before:clone(op.before),beforeCheckpoint:clone(op.beforeCheckpoint),targetCheckpoint:clone(op.targetCheckpoint),confirmed:clone(op.confirmed)};
  next.pending=null;
 }else throw Error('Acción de diario desconocida.');
 return next;
}
export async function inspectJournal(raw,scope){
 ensure(raw&&raw.scope===scope&&sha(scope)&&Number.isSafeInteger(raw.generation)&&raw.generation>=0,'Registro de sincronización inválido.');
 const row=clone(raw);
 if(row.checkpoint){
  ensure(revision(row.checkpoint.revision)&&time(row.checkpoint.completedAt),'Recibo Dropbox inválido.');
  row.checkpoint.checkpoint=await inspectCheckpoint(row.checkpoint.checkpoint);
 }else ensure(row.checkpoint===null,'Punto de sincronización inválido.');
 if(row.pending)row.pending=await inspectOperation(row.pending,scope);
 else ensure(row.pending===null,'Operación de sincronización inválida.');
 if(row.recovery){
  const r=row.recovery;ensure(ident(r.operationId)&&time(r.createdAt)&&bytes(r.before)<=ACADEMIC_MAX,'Copia de recuperación inválida.');
  ensure(same(await inspectCheckpoint(r.beforeCheckpoint),await describeAcademic(r.before)),'Copia anterior alterada.');
  await inspectCheckpoint(r.targetCheckpoint);ensure(remoteRef(r.confirmed).sha256===r.targetCheckpoint.sha256,'Recibo de recuperación incongruente.');
 }else ensure(row.recovery===null,'Recuperación Dropbox inválida.');
 return row;
}
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
async function transaction(db,mode,fn){
 const tx=db.transaction(['connections'],mode),done=new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Diario Dropbox abortado.'));});done.catch(()=>{});
 try{const value=await fn(tx.objectStore('connections'));await done;return value;}catch(e){try{tx.abort();}catch{}await done.catch(()=>{});throw e;}
}
export async function openDropboxJournal(){
 const opening=indexedDB.open(DROPBOX_JOURNAL_DB,1);
 const db=await new Promise((resolve,reject)=>{
  let blocked=false;
  opening.onupgradeneeded=()=>opening.result.createObjectStore('connections',{keyPath:'scope'});
  opening.onblocked=()=>{blocked=true;reject(Error('Otra pestaña bloquea el diario Dropbox.'));};
  opening.onerror=()=>reject(opening.error);
  opening.onsuccess=()=>{if(blocked)opening.result.close();else resolve(opening.result);};
 });
 db.onversionchange=()=>db.close();
 return {
  close:()=>db.close(),
  async get(scope){ensure(sha(scope),'Ámbito Dropbox inválido.');const row=await transaction(db,'readonly',s=>req(s.get(scope)));return inspectJournal(row||emptyJournal(scope),scope);},
  async change(scope,generation,action){
   ensure(sha(scope)&&Number.isSafeInteger(generation)&&generation>=0,'Cambio de diario inválido.');
   if(action.type==='begin')action={...action,operation:await inspectOperation(action.operation,scope)};
   // Validation of large snapshots is done before the IDB transaction; the
   // generation and operation identity are checked again inside the write.
   return transaction(db,'readwrite',async s=>{
    const current=await req(s.get(scope))||emptyJournal(scope);
    const next=nextJournal(current,action,generation);await req(s.put(next));return clone(next);
   });
  }
 };
}
