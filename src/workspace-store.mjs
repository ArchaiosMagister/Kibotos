// K06a: independently testable storage foundation. The live UI does not
// switch to this database until the migration and async editor are qualified.
import {id,clone,emptyState} from './model.mjs';
import {sha256Text} from './corpus-units.mjs';
import {RECORD_TABLES,WORKSPACE_FORMAT,projectWorkspace,restoreWorkspace,planWorkspaceChange,textMatches,chooseTextIndex} from './workspace-layout.mjs';
export const WORKSPACE_DB='kibotos-workspace-v2';
const stores=['meta','exam',...RECORD_TABLES];
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
async function transaction(db,names,mode,fn){
 const tx=db.transaction(names,mode),done=new Promise((resolve,reject)=>{
  tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error||Error('Transacción abortada.'));
 });
 done.catch(()=>{});
 try{
  const result=await fn(Object.fromEntries(names.map(k=>[k,tx.objectStore(k)])));
  await done;return result;
 }catch(error){try{tx.abort();}catch{}await done.catch(()=>{});throw error;}
}
function validateHead(h){
 ensure(h?.id==='head'&&h.format===WORKSPACE_FORMAT&&typeof h.revision==='string'&&h.revision&&h.layout&&h.migration&&
 (h.migration.sha256===null||/^[a-f0-9]{64}$/.test(h.migration.sha256)),'Cabecera de almacenamiento inválida.');
 return h;
}
async function readAll(s){
 const h=await req(s.meta.get('head'));
 if(!h){
  // A missing head is only an empty DB if there are no orphan records.
  for(const k of stores)ensure(await req(s[k].count())===0,'Almacén incompleto; no se inicializa sobre datos existentes.');
  return null;
 }
 validateHead(h);
 const exam=await req(s.exam.get('active'));
 ensure(exam?.id==='active'&&await req(s.exam.count())===1,'Examen activo incoherente.');
 const rows={};
 for(const table of RECORD_TABLES)rows[table]=await req(s[table].getAll());
 const state=restoreWorkspace(h.layout,exam.value,rows);
 return {head:h,state};
}
async function putInitial(s,projection,migration,legacy){
 const h={id:'head',format:WORKSPACE_FORMAT,revision:id(),layout:projection.layout,migration};
 if(legacy)await req(s.meta.add(legacy));
 await req(s.exam.add({id:'active',value:projection.exam}));
 for(const table of RECORD_TABLES)for(const record of projection.rows[table])await req(s[table].add(record));
 await req(s.meta.add(h));
 // Verify the exact reconstructed document inside this same transaction.
 const result=await readAll(s);
 const expected=restoreWorkspace(projection.layout,projection.exam,projection.rows);
 ensure(same(result.state,expected),'La reconstrucción no coincide con el original.');
 return result;
}
function scanPage(source,range,filters,offset,limit){
 return new Promise((resolve,reject)=>{
  let total=0;const rows=[];
  const request=source.openCursor(range);
  request.onerror=()=>reject(request.error);
  request.onsuccess=()=>{
   try{
    const c=request.result;
    if(!c){resolve({rows,total,offset,nextOffset:offset+rows.length<total?offset+rows.length:null});return;}
    const t=c.value.value;
    if((!filters.work||t.work===filters.work)&&textMatches(t,filters)){
     if(total>=offset&&rows.length<limit)rows.push(t);
     total++;
    }
    c.continue();
   }catch(e){reject(e);}
  };
 });
}
export async function openWorkspaceStore(){
 const opening=indexedDB.open(WORKSPACE_DB,1);
 opening.onupgradeneeded=()=>{
  const db=opening.result;
  for(const k of stores){
   const store=db.createObjectStore(k,{keyPath:'id'});
   if(k==='texts'){
    for(const field of ['author','work','origin','difficulty','region','year','session'])store.createIndex(field,field);
    for(const field of ['tags','allTags'])store.createIndex(field,field,{multiEntry:true});
   }
  }
 };
 const db=await new Promise((resolve,reject)=>{
  let blocked=false;
  opening.onblocked=()=>{blocked=true;reject(Error('Otra pestaña impide abrir el almacenamiento. No se han modificado los datos.'));};
  opening.onerror=()=>reject(opening.error);
  opening.onsuccess=()=>{if(blocked)opening.result.close();else resolve(opening.result);};
 });
 db.onversionchange=()=>db.close();
 const tx=(names,mode,fn)=>transaction(db,names,mode,fn);
 let baseline=null;
 function remember(result){
  baseline=result?{revision:result.head.revision,projection:projectWorkspace(result.state)}:null;
  return result?{revision:result.head.revision,state:clone(result.state),migration:clone(result.head.migration)}:null;
 }
 return {
  close:()=>db.close(),
  async read(){return remember(await tx(stores,'readonly',readAll));},
  async head(){return tx(['meta'],'readonly',async(s)=>{const h=await req(s.meta.get('head'));return h?clone(validateHead(h)):null;});},
  // Exactly one initial commit. Never silently replace a migrated workspace.
  async initialize(state=emptyState()){
   const projection=projectWorkspace(state);
   const result=await tx(stores,'readwrite',async(s)=>{
    ensure(await readAll(s)===null,'El espacio ya existe. No se ha sustituido.');
    return putInitial(s,projection,{sha256:null},null);
   });
   return remember(result);
  },
  async migrateLegacy(raw){
   ensure(typeof raw==='string'&&raw.length>0,'No hay JSON antiguo para migrar.');
   const original=JSON.parse(raw),projection=projectWorkspace(original);
   ensure(same(restoreWorkspace(projection.layout,projection.exam,projection.rows),original),'El JSON no se puede conservar exactamente.');
   const sha256=await sha256Text(raw);
   const result=await tx(stores,'readwrite',async(s)=>{
    const existing=await readAll(s);
    if(existing){
     const legacy=await req(s.meta.get('legacy'));
     ensure(existing.head.migration.sha256===sha256&&legacy?.sha256===sha256&&legacy.raw===raw,
      'El JSON antiguo ha cambiado o el espacio ya existía. No se sobrescribe IndexedDB.');
     return {created:false,result:existing};
    }
    const created=await putInitial(s,projection,{sha256},{id:'legacy',sha256,raw});
    return {created:true,result:created};
   });
   return {...remember(result.result),created:result.created};
  },
  // Recovery retains the original UTF-8 bytes and checks the hash again.
  async legacyRecovery(){
   const data=await tx(['meta'],'readonly',async(s)=>({head:await req(s.meta.get('head')),legacy:await req(s.meta.get('legacy'))}));
   if(!data.head){ensure(!data.legacy,'Copia antigua sin cabecera.');return null;}
   const h=validateHead(data.head);
   if(h.migration.sha256===null){ensure(!data.legacy,'Copia antigua inesperada.');return null;}
   const l=data.legacy;
   ensure(l&&typeof l.raw==='string'&&l.sha256===h.migration.sha256&&await sha256Text(l.raw)===l.sha256,'Copia antigua alterada.');
   return {raw:l.raw,sha256:l.sha256};
  },
  async assertLegacyUnchanged(raw){
   const h=await this.head();ensure(h,'Espacio sin inicializar.');
   const copy=await this.legacyRecovery();
   ensure(copy?raw===copy.raw:raw===null,'El almacenamiento antiguo ha cambiado. Requiere recuperación explícita.');
   return true;
  },
  // A handle must have read its exact baseline. The revision is checked within
  // the write transaction, not in a separate get/set pair.
  async commit(expectedRevision,nextState){
   ensure(baseline&&baseline.revision===expectedRevision,'Lee de nuevo el espacio antes de guardar.');
   const next=projectWorkspace(nextState),delta=planWorkspaceChange(baseline.projection,next);
   const result=await tx(stores,'readwrite',async(s)=>{
    const current=validateHead(await req(s.meta.get('head')));
    ensure(current.revision===expectedRevision,'El espacio ha cambiado en otra pestaña. No se ha sobrescrito.');
    if(!delta.changed)return current;
    for(const table of RECORD_TABLES){
     for(const key of delta.changes[table].remove)await req(s[table].delete(key));
     for(const row of delta.changes[table].put)await req(s[table].put(row));
    }
    if(delta.examChanged)await req(s.exam.put({id:'active',value:next.exam}));
    const h={...current,revision:id(),layout:next.layout};
    await req(s.meta.put(h));return h;
   });
   baseline={revision:result.revision,projection:next};
   return {revision:result.revision,puts:delta.puts,deletes:delta.deletes,examChanged:delta.examChanged,layoutChanged:delta.layoutChanged,changed:delta.changed};
  },
  async readText(key){return tx(['texts'],'readonly',async(s)=>(await req(s.texts.get(key)))?.value||null);},
  async listTextPage(filters={},offset=0,limit=80){
   ensure(Number.isSafeInteger(offset)&&offset>=0&&Number.isSafeInteger(limit)&&limit>=1&&limit<=200,'Página inválida.');
   return tx(['meta','texts'],'readonly',async(s)=>{
    const h=validateHead(await req(s.meta.get('head'))),index=chooseTextIndex(filters);
    if(index)ensure(typeof index[1]!=='number'||Number.isFinite(index[1]),'Filtro de año inválido.');
    const result=await scanPage(index?s.texts.index(index[0]):s.texts,index?IDBKeyRange.only(index[1]):null,filters,offset,limit);
    return {...result,revision:h.revision};
   });
  }
 };
}
