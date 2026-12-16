// Explicit, resumable synchronization. The caller must implement conditional
// local writes (same academic writer lock; notebook transaction compares its
// full expected journal set). The network may succeed before its reply fails;
// a fresh verified download disambiguates that case.
import {describeAcademic,planAcademicSync} from './dropbox-plan.mjs';
import {makeSyncOperation,inspectJournal} from './dropbox-journal.mjs';
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const stamp=d=>d?.sha256??null;
const refOf=r=>r?{revision:r.revision,sha256:r.checkpoint.sha256}:null;
const workspacePart=d=>[d.root,d.exam,d.tables];
const matchesWorkspace=(a,b)=>same(workspacePart(a),workspacePart(b));
const matchesNotebooks=(a,b)=>same(a.notebooks,b.notebooks);
const needsUpload=a=>a==='upload'||a==='merge';
function reviewed(plan,remote,base){
 return {action:plan.action,local:plan.local.sha256,remote:refOf(remote),base:base?.checkpoint.sha256??null,target:stamp(plan.targetCheckpoint),conflicts:plan.conflicts};
}
function allowedLocal(current,op){
 const before=op.beforeCheckpoint,target=op.targetCheckpoint;
 ensure((matchesWorkspace(current,before)||matchesWorkspace(current,target))&&(matchesNotebooks(current,before)||matchesNotebooks(current,target)),'El espacio local ha cambiado fuera de la sincronización. Se conservan las copias de recuperación.');
}
// No lock fallback: a second tab must not resume the same operation.
export async function withDropboxLock(scope,work,locks=globalThis.navigator?.locks){
 ensure(typeof locks?.request==='function','Este navegador no dispone de bloqueo seguro para Dropbox.');
 return locks.request('kibotos:dropbox:'+scope,{mode:'exclusive',ifAvailable:true},lock=>{
  ensure(lock,'Hay una sincronización Dropbox en otra pestaña.');return work();
 });
}
export function createDropboxSync({scope,journal,transport,local,exclusive=work=>withDropboxLock(scope,work),onProgress=()=>{},now=Date.now}){
 ensure(typeof scope==='string'&&/^[a-f0-9]{64}$/.test(scope)&&journal&&transport&&local,'Sincronización sin conexión o adaptador local.');
 const readLocal=async()=>{const snapshot=await local.read();return {snapshot,checkpoint:await describeAcademic(snapshot)};};
 const get=async()=>inspectJournal(await journal.get(scope),scope);
 async function freshPlan(row){
  ensure(!row.pending,'Hay una sincronización anterior pendiente. Reanúdala antes de preparar otra.');
  const current=await readLocal(),remote=await transport.read(),plan=await planAcademicSync(current.snapshot,remote?.snapshot??null,row.checkpoint?.checkpoint??null);
  if(remote)ensure(remote.checkpoint.sha256===plan.remote.sha256,'La descripción remota no coincide.');
  return {current,remote,plan,review:reviewed(plan,remote,row.checkpoint)};
 }
 async function advance(row,phase,confirmed){
  return journal.change(scope,row.generation,{type:'advance',id:row.pending.id,phase,confirmed});
 }
 async function resumeInternal(row){
  ensure(row.pending,'No hay sincronización pendiente.');
  const target=row.pending.targetCheckpoint.sha256;
  let op=row.pending,current=await readLocal(),remote=await transport.read();
  allowedLocal(current.checkpoint,op);
  if(remote?.checkpoint.sha256!==target){
   // If a write was interrupted before acknowledgement, it is safe to retry
   // only when the reviewed remote revision is still present (or still absent).
   ensure(op.phase==='prepared'&&needsUpload(op.action)&&same(refOf(remote),op.remoteBefore),'Dropbox ha cambiado desde la revisión. No se realizará otra subida ni restauración.');
   onProgress('upload');
   // The remote API additionally compares rev at commit time.
   await transport.publish(op.target,op.remoteBefore?.revision??null);
   remote=await transport.read();
   ensure(remote?.checkpoint.sha256===target,'No se pudo confirmar la copia remota después de la subida.');
  }
  if(op.phase==='prepared'){
   row=await advance(row,'remote-confirmed',refOf(remote));op=row.pending;
  }else ensure(remote?.revision===op.confirmed.revision,'La revisión remota confirmada ha cambiado. Conserva las copias y revisa la operación.');
  current=await readLocal();allowedLocal(current.checkpoint,op);
  if(op.phase==='remote-confirmed'){
   if(!matchesNotebooks(current.checkpoint,op.targetCheckpoint)){
    onProgress('notebooks');
    await local.applyNotebooks(op.target.notebooks,current.snapshot.notebooks);
   }
   current=await readLocal();allowedLocal(current.checkpoint,op);
   ensure(matchesNotebooks(current.checkpoint,op.targetCheckpoint),'No se ha confirmado el diario de cuadernos.');
   row=await advance(row,'notebooks-applied');op=row.pending;
  }
  current=await readLocal();allowedLocal(current.checkpoint,op);
  ensure(matchesNotebooks(current.checkpoint,op.targetCheckpoint),'Los cuadernos han cambiado durante la operación.');
  if(op.phase==='notebooks-applied'){
   if(!matchesWorkspace(current.checkpoint,op.targetCheckpoint)){
    onProgress('workspace');
    await local.applyWorkspace(op.target.workspace,current.snapshot.workspace);
   }
   current=await readLocal();ensure(current.checkpoint.sha256===target,'El espacio académico no coincide con la copia reconciliada.');
   row=await advance(row,'workspace-applied');op=row.pending;
  }
  // An interruption before this receipt is harmless: resume sees both copies
  // already equal to target and does not repeat either durable write.
  onProgress('verify');
  remote=await transport.read();current=await readLocal();
  ensure(remote?.checkpoint.sha256===target&&remote.revision===op.confirmed.revision&&current.checkpoint.sha256===target,'Los datos han cambiado antes de confirmar la sincronización. No se adelanta el punto de sincronización.');
  row=await journal.change(scope,row.generation,{type:'complete',id:op.id,completedAt:now()});
  return {action:op.action,checkpoint:row.checkpoint,operationId:op.id};
 }
 return {
  status:()=>get(),
  preview:()=>exclusive(async()=>{const row=await get();return (await freshPlan(row)).review;}),
  start:review=>exclusive(async()=>{
   let row=await get();const {current,remote,plan,review:latest}=await freshPlan(row);
   ensure(latest.action!=='conflict','Hay cambios incompatibles que requieren revisión manual.');
   ensure(same(latest,review),'El banco, los cuadernos o Dropbox han cambiado; revisa de nuevo la sincronización.');
   onProgress('prepare');
   const operation=await makeSyncOperation(scope,plan,current.snapshot,refOf(remote),now());
   row=await journal.change(scope,row.generation,{type:'begin',operation});
   return resumeInternal(row);
  }),
  resume:()=>exclusive(async()=>resumeInternal(await get()))
 };
}
