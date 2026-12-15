// Academic reconciliation for Dropbox. No network, UI or credentials here.
// A checkpoint records identities AND hashes, so absence of a known row is
// distinguishable from an independent addition. Nothing is written by a plan.
import {clone,blankExam,documentaryIdentity,exactKey} from './model.mjs';
import {projectWorkspace,RECORD_TABLES} from './workspace-layout.mjs';
import {validateNotebookBackup} from './notebooks-model.mjs';
import {sha256Text} from './corpus-units.mjs';
export const SYNC_CHECKPOINT='kibotos/dropbox-checkpoint/v1';
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const hash=v=>sha256Text(JSON.stringify(v));
const sha=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const ident=v=>typeof v==='string'&&v.length>0&&v.length<=400;
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const keyset=o=>Object.keys(o).sort().join(',');
const rowsMap=rows=>new Map(rows.map(r=>[r.id,r]));
const notebookMap=rows=>new Map(rows.map(r=>[r.notebookId,r]));
const rootOf=s=>({fields:Object.fromEntries(Object.entries(s).filter(([k])=>k!=='exam'&&!RECORD_TABLES.includes(k))),hasPauDocuments:Object.hasOwn(s,'pauDocuments')});
function normalizeAcademic(raw){
 ensure(raw&&raw.workspace&&Array.isArray(raw.notebooks)&&raw.notebooks.length<=1000,'Espacio académico inválido.');
 const workspace=clone(raw.workspace);projectWorkspace(workspace);
 const notebooks=clone(raw.notebooks).sort((a,b)=>cmp(a.notebookId,b.notebookId)),ids=new Set(),revisions=new Set(),uses=new Set();
 for(const b of notebooks){
  validateNotebookBackup(b);ensure(!ids.has(b.notebookId),'Cuaderno repetido.');ids.add(b.notebookId);
  for(const r of b.revisions){ensure(!revisions.has(r.id),'Identidad de revisión repetida.');revisions.add(r.id);}
  for(const u of b.uses){ensure(!uses.has(u.id),'Identidad de uso de cuaderno repetida.');uses.add(u.id);}
  b.uses.sort((a,b)=>cmp(a.id,b.id));
 }
 return {workspace,notebooks};
}
async function hashRows(rows){
 const out=[];
 for(let i=0;i<rows.length;i+=32)out.push(...await Promise.all(rows.slice(i,i+32).map(async r=>({id:r.id,sha256:await hash(r)}))));
 return out;
}
async function describeNormalized({workspace,notebooks}){
 const tables={};
 for(const k of RECORD_TABLES)tables[k]=await hashRows(workspace[k]||[]);
 const books=[];
 for(const b of notebooks)books.push({id:b.notebookId,headId:b.headId,revisions:await hashRows(b.revisions),uses:await hashRows(b.uses)});
 const payload={schema:SYNC_CHECKPOINT,root:await hash(rootOf(workspace)),exam:await hash(workspace.exam),tables,notebooks:books};
 return {...payload,sha256:await hash(payload)};
}
export async function describeAcademic(raw){return describeNormalized(normalizeAcademic(raw));}
function validateHashRows(rows,max=100000){
 ensure(Array.isArray(rows)&&rows.length<=max,'Inventario de sincronización inválido.');
 const ids=new Set();
 for(const r of rows){ensure(r&&keyset(r)==='id,sha256'&&ident(r.id)&&sha(r.sha256)&&!ids.has(r.id),'Identidad o huella de sincronización inválida.');ids.add(r.id);}
}
export async function inspectCheckpoint(raw){
 ensure(raw&&keyset(raw)==='exam,notebooks,root,schema,sha256,tables'&&raw.schema===SYNC_CHECKPOINT&&sha(raw.sha256)&&sha(raw.exam)&&sha(raw.root)&&raw.tables&&keyset(raw.tables)===[...RECORD_TABLES].sort().join(',')&&Array.isArray(raw.notebooks)&&raw.notebooks.length<=1000,'Punto de sincronización inválido.');
 const b=clone(raw),{sha256,...payload}=b;for(const k of RECORD_TABLES)validateHashRows(b.tables[k]);
 const ids=new Set(),revisions=new Set(),uses=new Set();
 for(const n of b.notebooks){
  ensure(n&&keyset(n)==='headId,id,revisions,uses'&&ident(n.id)&&!ids.has(n.id),'Cuaderno inválido en el punto de sincronización.');ids.add(n.id);
  validateHashRows(n.revisions,5000);validateHashRows(n.uses,5000);ensure(n.revisions.length&&n.revisions.at(-1).id===n.headId,'Cabecera de diario inválida.');
  for(const r of n.revisions){ensure(!revisions.has(r.id),'Revisión repetida en el punto de sincronización.');revisions.add(r.id);}
  for(const u of n.uses){ensure(!uses.has(u.id),'Uso repetido en el punto de sincronización.');uses.add(u.id);}
 }
 ensure(await hash(payload)===sha256,'Punto de sincronización alterado.');
 return b;
}
export function pristineAcademic(raw){
 const {workspace:s,notebooks}=normalizeAcademic(raw);
 if(notebooks.length||RECORD_TABLES.some(k=>s[k]?.length)||Object.keys(rootOf(s).fields).some(k=>k!=='schema'))return false;
 const omit=e=>Object.fromEntries(Object.entries(e).filter(([k])=>k!=='id'&&k!=='createdAt'));
 return s.exam.course==='greek2'&&same(omit(s.exam),omit(blankExam('greek2',s.exam.lang)));
}
const fingerprint=row=>row?.sha256??null;
function choose(l,r,b){
 if(l===r)return 'local';
 if(l===b)return 'remote';
 if(r===b)return 'local';
 return null;
}
// Preserve all relative orders from the two devices. If they cannot coexist,
// do not silently sort an editorial collection into a new order.
function mergeOrder(left,right,kept){
 const nodes=[...kept].sort(cmp),next=new Map(nodes.map(id=>[id,new Set()])),degree=new Map(nodes.map(id=>[id,0]));
 for(const order of [left,right]){
  const ids=order.filter(id=>kept.has(id));
  for(let i=1;i<ids.length;i++){
   const a=ids[i-1],b=ids[i];if(!next.get(a).has(b)){next.get(a).add(b);degree.set(b,degree.get(b)+1);}
  }
 }
 const ready=nodes.filter(id=>degree.get(id)===0),out=[];
 for(let i=0;i<ready.length;i++){
  const id=ready[i];out.push(id);
  for(const child of [...next.get(id)].sort(cmp)){degree.set(child,degree.get(child)-1);if(degree.get(child)===0)ready.push(child);}
 }
 return out.length===nodes.length?out:null;
}
function mergeRows(table,local,remote,ld,rd,bd,conflicts){
 const lm=rowsMap(local),rm=rowsMap(remote),lh=rowsMap(ld),rh=rowsMap(rd),bh=rowsMap(bd),chosen=new Map();
 for(const id of new Set([...lm.keys(),...rm.keys(),...bh.keys()])){
  const l=fingerprint(lh.get(id)),r=fingerprint(rh.get(id)),b=fingerprint(bh.get(id)),side=choose(l,r,b);
  if(!side){conflicts.push({section:table,id,reason:l===null||r===null?'delete-versus-edit':'concurrent-edit'});continue;}
  const value=(side==='local'?lm:rm).get(id);if(value)chosen.set(id,value);
 }
 const kept=new Set(chosen.keys()),lOrder=local.map(x=>x.id).filter(x=>kept.has(x)),rOrder=remote.map(x=>x.id).filter(x=>kept.has(x));
 // When one side did not change this table, accept the edited side's
 // complete order, including intentional reordering.
 let order;
 if(same(ld,bd))order=rOrder;
 else if(same(rd,bd))order=lOrder;
 else order=mergeOrder(lOrder,rOrder,kept);
 if(!order||order.length!==kept.size){conflicts.push({section:table,id:null,reason:'incompatible-order'});return [];}
 return order.map(id=>clone(chosen.get(id)));
}
const prefix=(small,big)=>small.length<=big.length&&small.every((x,i)=>same(x,big[i]));
function preservesDiary(base,current){
 if(!base)return true;
 if(!current||!prefix(base.revisions,current.revisions))return false;
 const uses=rowsMap(current.uses);
 return base.uses.every(u=>same(uses.get(u.id),u));
}
function mergeNotebooks(local,remote,ld,rd,bd,conflicts){
 const lm=notebookMap(local),rm=notebookMap(remote),lh=rowsMap(ld),rh=rowsMap(rd),bh=rowsMap(bd),out=[];
 for(const id of [...new Set([...lm.keys(),...rm.keys(),...bh.keys()])].sort(cmp)){
  const l=lm.get(id),r=rm.get(id),base=bh.get(id);
  if(!preservesDiary(base,lh.get(id))||!preservesDiary(base,rh.get(id))){
   conflicts.push({section:'notebooks',id,reason:'missing-or-altered-diary-history'});continue;
  }
  if(!l||!r){if(l||r)out.push(clone(l||r));continue;}
  const small=l.revisions.length<=r.revisions.length?l:r,big=small===l?r:l;
  if(!prefix(small.revisions,big.revisions)){conflicts.push({section:'notebooks',id,reason:'divergent-diary'});continue;}
  const uses=rowsMap(l.uses);let conflict=false;
  for(const u of r.uses){
   if(uses.has(u.id)&&!same(uses.get(u.id),u)){conflicts.push({section:'notebooks',id,recordId:u.id,reason:'different-notebook-use'});conflict=true;break;}
   uses.set(u.id,u);
  }
  if(!conflict)out.push(validateNotebookBackup({...clone(big),uses:[...uses.values()].sort((a,b)=>cmp(a.id,b.id)).map(clone)}));
 }
 return out;
}
// Do not turn two independently imported copies of the same original into
// a silent duplicate; preserve genuinely distinct documentary witnesses.
function newIdentityCollisions(merged,local,remote,conflicts){
 const l=rowsMap(local),r=rowsMap(remote),groups=new Map();
 const put=(key,t)=>{if(!groups.has(key))groups.set(key,[]);groups.get(key).push(t);};
 for(const t of merged){
  const doc=documentaryIdentity(t);if(doc)put('doc:'+doc,t);
  put('text:'+exactKey(t.text),t);
 }
 const member=(map,id,key)=>{
  const t=map.get(id);if(!t)return false;
  return key.startsWith('doc:')?'doc:'+documentaryIdentity(t)===key:'text:'+exactKey(t.text)===key;
 };
 for(const [key,items] of groups){
  if(items.length<2)continue;
  const leftOnly=[],rightOnly=[],neither=[];
  for(const t of items){
   const a=member(l,t.id,key),b=member(r,t.id,key);
   if(a&&!b)leftOnly.push(t);else if(b&&!a)rightOnly.push(t);else if(!a&&!b)neither.push(t);
  }
  const eligible=(a,b)=>key.startsWith('doc:')||!documentaryIdentity(a)||!documentaryIdentity(b);
  let pair=null;
  if(leftOnly.length&&rightOnly.length){
   const a=leftOnly.find(t=>!documentaryIdentity(t)),b=rightOnly.find(t=>!documentaryIdentity(t));
   if(key.startsWith('doc:'))pair=[leftOnly[0],rightOnly[0]];
   else if(a)pair=[a,rightOnly[0]];else if(b)pair=[leftOnly[0],b];
  }
  if(!pair)for(const a of neither){const b=items.find(t=>t.id!==a.id&&eligible(a,t));if(b){pair=[a,b];break;}}
  if(pair)conflicts.push({section:'texts',id:pair[0].id,otherId:pair[1].id,reason:'duplicate-import-identity'});
 }
}
function result(action,local,remote,base,conflicts=[],target=null,targetCheckpoint=null){
 return {action,local,remote,base,conflicts,target,targetCheckpoint};
}
export async function planAcademicSync(localRaw,remoteRaw,checkpoint=null){
 const local=normalizeAcademic(localRaw),ld=await describeNormalized(local),base=checkpoint?await inspectCheckpoint(checkpoint):null;
 if(remoteRaw===null){
  if(base)return result('conflict',ld,null,base,[{section:'remote',id:null,reason:'remote-missing-after-sync'}]);
  return result('upload',ld,null,null,[],local,ld);
 }
 const remote=normalizeAcademic(remoteRaw),rd=await describeNormalized(remote);
 if(ld.sha256===rd.sha256)return result('same',ld,rd,base,[],local,ld);
 if(!base){
  if(pristineAcademic(local))return result('download',ld,rd,null,[],remote,rd);
  return result('conflict',ld,rd,null,[{section:'workspace',id:null,reason:'first-link-with-independent-data'}]);
 }
 const conflicts=[],workspace={};
 const rootSide=choose(ld.root,rd.root,base.root),examSide=choose(ld.exam,rd.exam,base.exam);
 if(!rootSide)conflicts.push({section:'workspace',id:null,reason:'concurrent-root-edit'});
 if(!examSide)conflicts.push({section:'exam',id:null,reason:'concurrent-exam-edit'});
 const rootSource=rootSide==='remote'?remote.workspace:local.workspace;
 for(const [k,v] of Object.entries(rootSource))if(!RECORD_TABLES.includes(k)&&k!=='exam')Object.defineProperty(workspace,k,{value:clone(v),enumerable:true,writable:true,configurable:true});
 workspace.exam=clone(examSide==='remote'?remote.workspace.exam:local.workspace.exam);
 for(const k of RECORD_TABLES){
  const rows=mergeRows(k,local.workspace[k]||[],remote.workspace[k]||[],ld.tables[k],rd.tables[k],base.tables[k],conflicts);
  if(k!=='pauDocuments'||Object.hasOwn(rootSource,k))workspace[k]=rows;
  else if(rows.length)conflicts.push({section:k,id:null,reason:'table-removed-with-records'});
 }
 newIdentityCollisions(workspace.texts,local.workspace.texts,remote.workspace.texts,conflicts);
 const notebooks=mergeNotebooks(local.notebooks,remote.notebooks,ld.notebooks,rd.notebooks,base.notebooks,conflicts);
 if(conflicts.length)return result('conflict',ld,rd,base,conflicts);
 // Preserve property order for exact document snapshots and avoid recording
 // a spurious change just because the workspace was reconstructed.
 const ordered=Object.fromEntries(Object.keys(rootSource).map(k=>[k,workspace[k]]));
 const target=normalizeAcademic({workspace:ordered,notebooks}),td=await describeNormalized(target);
 const action=td.sha256===ld.sha256?'upload':td.sha256===rd.sha256?'download':'merge';
 return result(action,ld,rd,base,[],target,td);
}
