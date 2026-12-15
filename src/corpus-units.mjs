// Identity and offsets for the already validated TEI reader; no linguistic engine.
import {words} from './model.mjs';
export const TOKENIZER_REVISION='kibotos-words-v1';
export async function sha256Text(text){
 const bytes=new TextEncoder().encode(text);
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
}
export const isGreekWord=s=>typeof s==='string'&&[...s].some(c=>/\p{Script=Greek}/u.test(c)&&/\p{L}/u.test(c));
export const corpusTokens=text=>words(text).filter(w=>isGreekWord(w.word));
export function unitKey(urn,editionSha256,ref,layer){
 if(typeof urn!=='string'||!urn.startsWith('urn:cts:greekLit:')||!/^[a-f0-9]{64}$/.test(editionSha256)||typeof ref!=='string'||!ref||!/^(?:main|teacher:original|editorial:(?:quotation|deleted):\d+)$/.test(layer))throw Error('Identidad canónica inválida.');
 return JSON.stringify([urn,editionSha256,ref,layer]);
}
export async function createCorpusUnit(work,ref,layer,text){
 if(typeof text!=='string'||!corpusTokens(text).length)throw Error('Unidad sin texto griego.');
 const key=unitKey(work.urn,work.sha256,ref,layer),textSha256=await sha256Text(text);
 return {key,urn:work.urn,editionSha256:work.sha256,ref,layer,text,textSha256,tokenizer:TOKENIZER_REVISION,tokens:corpusTokens(text)};
}
export async function corpusUnits(parsed){
 const w=parsed.source;
 if(!parsed.canonical)throw Error('Edición sin inventario canónico validado.');
 const jobs=[];
 for(const u of parsed.canonical.units){
  if(u.primaryIndex!==null)jobs.push(createCorpusUnit(w,u.ref,'main',parsed.parts[u.primaryIndex].text));
  u.editorial.forEach((e,i)=>jobs.push(createCorpusUnit(w,u.ref,'editorial:'+e.kind+':'+i,e.text)));
 }
 return Promise.all(jobs);
}
