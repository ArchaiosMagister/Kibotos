import './vendor/eulexis/greek-tagged.js';
import {prepareEulexisData} from './eulexis-data.mjs';
import {storageName} from './lexicon-storage.mjs';
const DB=storageName('lexicon-classicum-eulexis-v1',self.location.href);
let engine=null,tail=Promise.resolve();
function open(){return new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>req.result.createObjectStore('data');req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Cierra otras pestañas.'));
  req.onsuccess=()=>{req.result.onversionchange=()=>req.result.close();resolve(req.result);};
});}
async function read(key){
  const db=await open();
  try{return await new Promise((resolve,reject)=>{const req=db.transaction('data','readonly').objectStore('data').get(key);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}finally{db.close();}
}
async function install(file){
  if(!(file instanceof Blob))throw Error('Selecciona un archivo Eulexis local.');
  const prepared=await prepareEulexisData(await file.arrayBuffer());
  const db=await open();
  try{await new Promise((resolve,reject)=>{
    const tx=db.transaction('data','readwrite');tx.oncomplete=resolve;tx.onabort=()=>reject(tx.error??Error('No se pudo guardar Eulexis.'));
    const store=tx.objectStore('data');
    try{store.clear();for(const f of prepared.files)store.put(f.text,f.path);store.put({revision:prepared.revision,lemmas:prepared.lemmas},'metadata');}catch(error){tx.abort();reject(error);}
  });}finally{db.close();}
  engine=null;return {installed:true,lemmas:prepared.lemmas,revision:prepared.revision};
}
async function localEngine(){
  if(!engine){
    const meta=await read('metadata');if(!meta)throw Error('Importa primero el paquete morfológico Eulexis.');
    engine=new globalThis.GreekCore(async path=>{
      const text=await read(path);if(typeof text!=='string')throw Error('Recurso local Eulexis incompleto: '+path);return text;
    }).init().catch(error=>{engine=null;throw error;});
  }
  return engine;
}
async function analyzeWord(value){
    const query=String(value??'').normalize('NFC').trim();
    if(!query||query.length>120||/\s/u.test(query))return [];
    const readings=await (await localEngine()).analyse(query.replaceAll('ϐ','β').replaceAll('ϲ','σ'));
    return readings.map(c=>({lemma:c.lemme,base:c.base,sourceId:c.lid,homograph:c.homonyme,exact:c.exact,caseMatch:c.cm,prefixes:c.preverbes,readings:c.formes,source:'Eulexis'}));
}
async function handle(method,args){
  if(method==='status'){const meta=await read('metadata');return meta?{installed:true,...meta}:{installed:false};}
  if(method==='import')return install(args.file);
  if(method==='analyze')return analyzeWord(args.query);
  if(method==='analyzeMany'){
    if(!Array.isArray(args.queries)||args.queries.length>64)throw Error('Invalid batch');
    await localEngine();const out=[];
    for(const q of args.queries){try{out.push({result:await analyzeWord(q)});}catch(e){engine=null;out.push({error:String(e.message??e)});}}
    return out;
  }
  throw Error('Operación no reconocida.');
}
self.addEventListener('message',({data:{id,method,args={}}})=>{
  tail=tail.then(async()=>{try{self.postMessage({id,result:await handle(method,args)});}catch(error){if(method==='analyze')engine=null;self.postMessage({id,error:String(error.message??error)});}});
});
