// One exclusive editor per browser origin. A Web Lock spans synchronous
// localStorage commits; never pretend a getItem/setItem pair is atomic.
import {KEY,validateState} from './model.mjs';
export const WORKSPACE_LOCK='kibotos:workspace:writer:v1';
export function createWorkspaceSession(storage,locks,onChange=()=>{}){
 let owned=false,release=null,acquiring=null,baseline=null,conflict=false,rejected=null,finished=Promise.resolve();
 const supported=typeof locks?.request==='function';
 const notify=()=>onChange();
 const status=()=>({supported,owned,conflict,editable:owned&&!conflict,hasRejected:rejected!==null});
 function acquire(){
  if(owned)return Promise.resolve(true);
  if(!supported)return Promise.resolve(false);
  if(acquiring)return acquiring;
  let resolveReady,rejectReady;
  acquiring=new Promise((resolve,reject)=>{resolveReady=resolve;rejectReady=reject;});
  const ready=acquiring;
  // The promise returned to the lock manager remains pending until this
  // document releases ownership. Other tabs can continue browsing.
  try{
   finished=locks.request(WORKSPACE_LOCK,{mode:'exclusive',ifAvailable:true},async lock=>{
    if(!lock){acquiring=null;resolveReady(false);notify();return;}
    owned=true;const held=new Promise(resolve=>release=resolve);
    acquiring=null;resolveReady(true);notify();
    await held;
    owned=false;release=null;notify();
   }).catch(error=>{owned=false;release=null;acquiring=null;rejectReady(error);notify();});
  }catch(error){acquiring=null;rejectReady(error);}
  return ready;
 }
 function close(){if(release){owned=false;const done=release;release=null;done();notify();}return finished;}
 function read(){
  const raw=storage.getItem(KEY),value=raw===null?null:validateState(JSON.parse(raw));
  baseline=raw;conflict=false;notify();return value;
 }
 function assertWritable(){
  if(!owned||conflict)throw Error('Esta pestaña no tiene permiso de edición. Recupera la edición antes de guardar.');
  if(storage.getItem(KEY)!==baseline){conflict=true;notify();throw Error('Los datos del banco han cambiado en otra pestaña o versión. No se ha sobrescrito nada.');}
 }
 function write(value){
  validateState(value);
  const raw=JSON.stringify(value);
  // Keep the attempted valid snapshot available for explicit recovery.
  try{
   assertWritable();
   storage.setItem(KEY,raw);
   baseline=raw;notify();
  }catch(e){if(rejected===null)rejected=raw;notify();throw e;}
  return value;
 }
 function observe(){
  if(storage.getItem(KEY)!==baseline){conflict=true;notify();}
 }
 return {status,acquire,close,read,write,observe,assertWritable,rejected:()=>rejected,clearRejected(){rejected=null;notify();}};
}
