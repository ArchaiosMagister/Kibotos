import {clone,id} from './model.mjs';
import {newRevision,validateNotebook,validateRevision,notebookHead,validateNotebookBackup,NOTEBOOK_BACKUP,notebookUseIndex} from './notebooks-model.mjs';
export const NOTEBOOK_DB='kibotos-notebooks-v1';
const ensure=(v,m)=>{if(!v)throw Error(m);},req=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const normalizedBackups=rows=>clone(rows).sort((a,b)=>cmp(a.notebookId,b.notebookId)).map(b=>({...b,uses:b.uses.sort((a,b)=>cmp(a.id,b.id))}));
async function run(db,names,mode,fn){
 const t=db.transaction(names,mode),done=new Promise((resolve,reject)=>{t.oncomplete=resolve;t.onabort=()=>reject(t.error||Error('Transacción abortada.'));});done.catch(()=>{});
 try{const value=await fn(Object.fromEntries(names.map(k=>[k,t.objectStore(k)])));await done;return value;}catch(e){try{t.abort();}catch{}await done.catch(()=>{});throw e;}
}
export async function openNotebooks(){
 const opening=indexedDB.open(NOTEBOOK_DB,1);
 opening.onupgradeneeded=()=>{
  const db=opening.result;db.createObjectStore('heads',{keyPath:'id'});
  db.createObjectStore('revisions',{keyPath:'id'}).createIndex('byNotebook','notebookId');
  db.createObjectStore('uses',{keyPath:'id'}).createIndex('byNotebook','notebookId');
 };
 const db=await req(opening);db.onversionchange=()=>db.close();const tx=(names,mode,fn)=>run(db,names,mode,fn);
 const read=(name,key)=>tx([name],'readonly',s=>req(s[name].get(key)));
 async function chain(s,head){
  const found=[];let key=head.revisionId;const seen=new Set();
  while(key){ensure(!seen.has(key),'Ciclo del diario.');seen.add(key);const r=await req(s.revisions.get(key));ensure(r?.notebookId===head.id,'Diario incompleto.');found.push(r);key=r.parentId;}
  return found.reverse();
 }
 async function exportOne(s,head){
  return validateNotebookBackup({schema:NOTEBOOK_BACKUP,notebookId:head.id,headId:head.revisionId,revisions:await chain(s,head),uses:await req(s.uses.index('byNotebook').getAll(head.id))});
 }
 async function mergeOne(s,b){
    const head=await req(s.heads.get(b.notebookId));
    if(head){
     const local=await chain(s,head),n=Math.min(local.length,b.revisions.length);
     ensure(local.slice(0,n).every((r,i)=>same(r,b.revisions[i])),'Los diarios divergen; no se ha sobrescrito ningún cuaderno.');
    }
    let added=0,uses=0;
    for(const r of b.revisions){const old=await req(s.revisions.get(r.id));if(old)ensure(same(old,r),'Identidad de revisión en conflicto.');else{await req(s.revisions.add(r));added++;}}
    for(const u of b.uses){const old=await req(s.uses.get(u.id));if(old)ensure(same(old,u),'Identidad de uso en conflicto.');else{await req(s.uses.add(u));uses++;}}
    const last=b.revisions.at(-1),advance=!head||b.revisions.some(r=>r.id===head.revisionId)&&head.revisionId!==last.id;
    if(advance)await req(s.heads.put(notebookHead(last)));
    return {added,uses,advanced:advance};
 }
 return {
  close:()=>db.close(),
  async list(){return tx(['heads'],'readonly',async({heads})=>(await req(heads.getAll())).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)||a.title.localeCompare(b.title,'es')));},
  revision:key=>read('revisions',key),
  async get(notebookId){return tx(['heads','revisions'],'readonly',async(s)=>{const head=await req(s.heads.get(notebookId));return head?validateRevision(await req(s.revisions.get(head.revisionId))):null;});},
  async save(n,expected=null){
   validateNotebook(n);ensure(n.course==='greek2','El cuaderno histórico sólo se puede consultar o exportar.');const r=newRevision(n,expected);
   return tx(['heads','revisions'],'readwrite',async(s)=>{
    const old=await req(s.heads.get(n.id));
    ensure(!old||old.course==='greek2','El cuaderno histórico no puede convertirse en otro curso.');
    ensure((old?.revisionId||null)===expected,'El cuaderno ha cambiado en otra pestaña. Conserva tu borrador y vuelve a abrir la versión guardada.');
    if(old){const previous=await req(s.revisions.get(expected));if(same(previous.content,n))return previous;}
    await req(s.revisions.add(r));await req(s.heads.put(notebookHead(r)));return r;
   });
  },
  async history(notebookId){return tx(['heads','revisions'],'readonly',async(s)=>{const head=await req(s.heads.get(notebookId));return head?chain(s,head):[];});},
  async restore(notebookId,revisionId,expected){
   return tx(['heads','revisions'],'readwrite',async(s)=>{
    const head=await req(s.heads.get(notebookId));ensure(head&&head.revisionId===expected,'El cuaderno ha cambiado.');
    const past=(await chain(s,head)).find(r=>r.id===revisionId);ensure(past,'Versión no encontrada en este diario.');
    ensure(head.course==='greek2'&&past.content.course==='greek2','La revisión histórica sólo se puede consultar.');
    const r=newRevision(past.content,expected,revisionId);await req(s.revisions.add(r));await req(s.heads.put(notebookHead(r)));return r;
   });
  },
  async registerUse(notebookId,revisionId){
   return tx(['heads','revisions','uses'],'readwrite',async(s)=>{
    const head=await req(s.heads.get(notebookId));ensure(head?.revisionId===revisionId,'Guarda o recupera la versión actual antes de registrar.');
    const r=await req(s.revisions.get(revisionId));ensure(r.content.course==='greek2','El cuaderno histórico no admite nuevos usos.');ensure(r.content.entries.length,'El cuaderno está vacío.');
    const u={id:id(),notebookId,revisionId,createdAt:new Date().toISOString()};await req(s.uses.add(u));return u;
   });
  },
  async useIndex(){return tx(['uses','revisions'],'readonly',async(s)=>{
   const rows=[];for(const u of await req(s.uses.getAll())){const r=await req(s.revisions.get(u.revisionId));if(r)rows.push({id:u.id,content:{entries:r.content.entries.map(e=>({passage:{source:{id:e.passage.source.id,text:e.passage.source.text},text:e.passage.text}}))}});}
   return notebookUseIndex(rows);
  });},
  async uses(){return tx(['uses','revisions'],'readonly',async(s)=>{
   const rows=[];for(const u of await req(s.uses.getAll())){const r=await req(s.revisions.get(u.revisionId));if(r)rows.push({...u,content:r.content});}
   return rows.sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  });},
  async export(notebookId){return tx(['heads','revisions','uses'],'readonly',async(s)=>{
   const head=await req(s.heads.get(notebookId));ensure(head,'Cuaderno no encontrado.');
   return validateNotebookBackup({schema:NOTEBOOK_BACKUP,notebookId,headId:head.revisionId,revisions:await chain(s,head),uses:await req(s.uses.index('byNotebook').getAll(notebookId))});
  });},
  async exportAll(){
   return tx(['heads','revisions','uses'],'readonly',async(s)=>{
    const heads=await req(s.heads.getAll());ensure(heads.length<=1000,'Demasiados cuadernos para una copia conjunta.');
    const backups=[];for(const head of heads.sort((a,b)=>a.id.localeCompare(b.id)))backups.push(await exportOne(s,head));
    return backups;
   });
  },
  async import(raw){
   const b=validateNotebookBackup(clone(raw));
   return tx(['heads','revisions','uses'],'readwrite',s=>mergeOne(s,b));
  },
  async importAll(raw,{expected}={}){
   ensure(Array.isArray(raw)&&raw.length<=1000,'Inventario de cuadernos inválido.');
   const backups=raw.map(x=>validateNotebookBackup(clone(x))),notebooks=new Set(),revisions=new Set(),uses=new Set();
   for(const b of backups){
    ensure(!notebooks.has(b.notebookId),'Cuaderno repetido en la copia.');notebooks.add(b.notebookId);
    for(const r of b.revisions){ensure(!revisions.has(r.id),'Identidad de revisión repetida en la copia.');revisions.add(r.id);}
    for(const u of b.uses){ensure(!uses.has(u.id),'Identidad de uso repetida en la copia.');uses.add(u.id);}
   }
   const expectedRows=expected===undefined?null:normalizedBackups(expected.map(x=>validateNotebookBackup(clone(x))));
   return tx(['heads','revisions','uses'],'readwrite',async(s)=>{
    if(expectedRows!==null){
     const local=[];for(const head of await req(s.heads.getAll()))local.push(await exportOne(s,head));
     ensure(same(normalizedBackups(local),expectedRows),'Los diarios locales han cambiado desde la revisión. No se ha aplicado ninguna fusión.');
    }
    const report={notebooks:backups.length,added:0,uses:0,advanced:0};
    for(const b of backups){const result=await mergeOne(s,b);report.added+=result.added;report.uses+=result.uses;report.advanced+=Number(result.advanced);}
    return report;
   });
  }
 };
}
