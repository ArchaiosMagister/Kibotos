import {decodeGreekTag} from '../lexicon-core/lexicon-greek-tags.mjs';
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

const features=[
 ['partsOfSpeech',{r:'preposition',d:'adverb',c:'conjunction',g:'particle',i:'interjection',m:'numeral'}],
 ['persons',{'1':1,'2':2,'3':3}],
 ['numbers',{s:'singular',p:'plural',d:'dual'}],
 ['tenses',{p:'present',i:'imperfect',f:'future',a:'aorist',r:'perfect',l:'pluperfect'}],
 ['moods',{i:'indicative',s:'subjunctive',o:'optative',m:'imperative',n:'infinitive',p:'participle'}],
 ['voices',{a:'active',m:'middle',p:'passive',e:'medio-passive'}],
 ['genders',{m:'masculine',f:'feminine',n:'neuter',c:'common'}],
 ['grammaticalCases',{n:'nominative',g:'genitive',d:'dative',a:'accusative',v:'vocative'}],
 ['degrees',{c:'comparative',s:'superlative'}]
];
const lemmaKey=s=>s.normalize('NFD').replace(/\u0300/gu,'\u0301').normalize('NFC');
function matches(values,wanted){
 if(values.includes(wanted))return true;
 if(wanted==='common')return values.some(v=>v==='masculine'||v==='feminine');
 if(wanted==='medio-passive')return values.some(v=>v==='middle'||v==='passive');
 return (wanted==='middle'||wanted==='passive')&&values.includes('medio-passive');
}
// Never combine features from separate analyses of a syncretic form.
export function compareTag(tag,postag){
 if(!tag||!postag||postag.length!==9)return 'partial';
 const decoded=decodeGreekTag(tag);
 const verbal=decoded.moods.length||decoded.tenses.length||decoded.voices.length;
 if(verbal&&postag[0]!=='v')return 'different';
 if(decoded.partsOfSpeech.length&&!features[0][1][postag[0]]&&postag[0]!=='v')return 'partial';
 if(postag[0]==='v'&&!verbal)return 'partial';
 let checked=0,missing=false;
 for(const [index,[field,map]] of features.entries()){
  const wanted=map[postag[index]];
  if(!wanted)continue;
  const values=decoded[field];
  if(!values.length){missing=true;continue;}
  // A particle can be tagged as a conjunction in a different treebank.
  if(index===0&&['conjunction','particle'].includes(wanted)&&!values.includes(wanted)&&
     values.some(x=>x==='conjunction'||x==='particle')){missing=true;continue;}
  if(!matches(values,wanted))return 'different';
  checked++;
 }
 return checked&&!missing&&!decoded.unknownTagTokens.length?'compatible':'partial';
}
const rank={compatible:3,partial:2,different:1,other:0};
export function contrast(candidates,readings){
 return candidates.map(c=>{
  const same=readings.filter(r=>lemmaKey(r.lemma)===lemmaKey(c.lemma));
  const forms=(c.readings||[]).map(r=>{
   const outcomes=same.map(x=>compareTag(r.tag,x.postag));
   const match=outcomes.includes('compatible')?'compatible':outcomes.includes('partial')?'partial':same.length?'different':'other';
   return {...r,match};
  }).sort((a,b)=>Number(b.exact)-Number(a.exact)||rank[b.match]-rank[a.match]);
  return {...c,shared:!!same.length,readings:forms,score:rank[forms[0]?.match]||0};
 }).sort((a,b)=>Number(b.exact)-Number(a.exact)||b.score-a.score||Number(b.shared)-Number(a.shared));
}
