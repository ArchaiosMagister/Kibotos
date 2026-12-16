import {EULEXIS_PACK_PIN} from '../lexicon-core/eulexis-pack-pin.mjs';
let worker,serial=0;
const pending=new Map();
export function consult(method,args={}){
 if(method==='import'&&args.file?.size!==EULEXIS_PACK_PIN.size)
  return Promise.reject(Error('Selecciona el paquete morfológico Eulexis de Lexicon Classicum (28.770.984 bytes).'));
 if(!worker){
  worker=new Worker(new URL('../lexicon-core/eulexis-worker.mjs',import.meta.url),{type:'module'});
  worker.onmessage=({data:{id,result,error}})=>{
   const task=pending.get(id);
   if(!task)return;
   pending.delete(id);
   if(error)task.reject(Error(error));else task.resolve(result);
  };
  worker.onerror=worker.onmessageerror=()=>{
   worker.terminate();worker=null;
   for(const task of pending.values())task.reject(Error('No se pudo iniciar Eulexis.'));
   pending.clear();
  };
 }
 return new Promise((resolve,reject)=>{
  const id=++serial;
  worker.postMessage({id,method,args});
  pending.set(id,{resolve,reject});
 });
}
export function contrast(candidates,readings){
 const lemmas=new Set(readings.map(r=>r.lemma.normalize('NFC')));
 return candidates.map(c=>({...c,shared:lemmas.has(c.lemma.normalize('NFC'))}))
  .sort((a,b)=>Number(b.exact)-Number(a.exact)||Number(b.shared)-Number(a.shared));
}
