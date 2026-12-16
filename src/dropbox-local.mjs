// Real local persistence adapters. The UI caller owns the editor's existing
// Web Lock and freezes academic changes during a reviewed synchronization.
import {clone,validateState} from './model.mjs';
import {openNotebooks} from './notebooks-store.mjs';
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function createAcademicSyncAdapter({workspace,openBooks=openNotebooks,guard=()=>{},writeWorkspace=next=>workspace.write(next)}={}){
 ensure(workspace&&typeof workspace.assertSnapshot==='function','Falta el editor académico.');
 const withBooks=async fn=>{const db=await openBooks();try{return await fn(db);}finally{db.close();}};
 return {
  async read(){
   guard();workspace.assertWritable();const current=await workspace.flush();
   await workspace.assertSnapshot(current.revision);
   const notebooks=await withBooks(db=>db.exportAll());
   guard();await workspace.assertSnapshot(current.revision);
   return {workspace:clone(current.state),notebooks};
  },
  async applyNotebooks(target,expected){
   guard();workspace.assertWritable();
   // This expected-inventory check and the merge are in one IndexedDB
   // transaction, not two potentially racing operations.
   return withBooks(db=>db.importAll(target,{expected}));
  },
  async applyWorkspace(target,expected){
   guard();workspace.assertWritable();validateState(target);
   const current=await workspace.flush();
   ensure(same(current.state,expected),'El banco o los exámenes han cambiado desde la revisión.');
   await workspace.assertSnapshot(current.revision);
   guard();workspace.assertWritable();
   writeWorkspace(clone(target));
   const saved=await workspace.flush();
   ensure(same(saved.state,target),'No se pudo confirmar la copia académica local.');
   return saved;
  }
 };
}
