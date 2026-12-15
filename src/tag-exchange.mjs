// An exchange transports proposals, not ratification. The original signed
// partial bank remains immutable; only the proposals array is editable.
import {TAGS,clone,validateText,validateState,grammarTagRanges} from './model.mjs';
import {makeBankPartial,inspectBankPartial,canonicalBankJson,BANK_PARTIAL_MAX} from './bank-partial.mjs';
export const TAG_EXCHANGE='kibotos/tag-exchange/v1';
const MAX_PROPOSALS=20000,known=new Set(TAGS);
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const same=(a,b)=>canonicalBankJson(a)===canonicalBankJson(b);
const size=v=>new TextEncoder().encode(JSON.stringify(v)).byteLength;
const exactKeys=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===keys.slice().sort().join(',');
const withoutTags=t=>Object.fromEntries(Object.entries(t).filter(([k])=>k!=='tags'));
function normalizedTag(text,tag){
 const ranges=grammarTagRanges(text,tag);
 return ranges?canonicalBankJson([tag.concept,ranges.map(r=>[r.start,r.end,r.text])]):null;
}
function proposalTag(t,p){
 ensure(exactKeys(p,['textId','concept','evidence','start','end','ranges'])&&p.textId===t.id&&known.has(p.concept),'Propuesta con campos o concepto no admitidos.');
 ensure(typeof p.evidence==='string'&&p.evidence.trim()&&p.evidence.length<=1000&&Number.isSafeInteger(p.start)&&Number.isSafeInteger(p.end)&&p.start>=0&&p.end>p.start&&p.end<=t.text.length&&t.text.slice(p.start,p.end)===p.evidence,'La propuesta no conserva un ancla principal exacta.');
 ensure(Array.isArray(p.ranges)&&p.ranges.length>=1&&p.ranges.length<=100&&p.ranges.every(r=>exactKeys(r,['start','end','text'])&&typeof r.text==='string'&&r.text.trim()&&r.text.length<=1000),'Rangos de propuesta inválidos.');
 const tag={concept:p.concept,evidence:p.evidence,start:p.start,end:p.end,ranges:clone(p.ranges)};
 ensure(grammarTagRanges(t.text,tag)!==null,'Rangos de propuesta sin correspondencia literal o solapados.');
 return tag;
}
function checkedProposals(bundle){
 const texts=new Map(bundle.base.texts.map(t=>[t.id,t])),keys=new Set();
 ensure(Array.isArray(bundle.proposals)&&bundle.proposals.length<=MAX_PROPOSALS,'Inventario de propuestas inválido o demasiado grande.');
 return bundle.proposals.map(p=>{
  const t=texts.get(p?.textId);ensure(t,'Propuesta para una ficha ajena a la selección original.');
  const tag=proposalTag(t,p),anchor=normalizedTag(t.text,tag),key=JSON.stringify([t.id,anchor]);
  ensure(!keys.has(key),'Propuesta de evidencia repetida.');keys.add(key);
  return {key,textId:t.id,base:t,tag,anchor};
 });
}
export async function makeTagExchange(texts,scope='selected',createdAt=new Date().toISOString()){
 const bundle={schema:TAG_EXCHANGE,base:await makeBankPartial(texts,scope,createdAt),concepts:[...TAGS],proposals:[]};
 ensure(size(bundle)<=BANK_PARTIAL_MAX,'El intercambio supera el tamaño permitido.');
 return bundle;
}
export async function inspectTagExchange(raw){
 ensure(exactKeys(raw,['schema','base','concepts','proposals'])&&raw.schema===TAG_EXCHANGE,'Formato de intercambio gramatical no reconocido.');
 ensure(size(raw)<=BANK_PARTIAL_MAX,'El intercambio supera el tamaño permitido.');
 const bundle=clone(raw);
 ensure(same(bundle.concepts,TAGS),'El repertorio gramatical del intercambio ha cambiado.');
 bundle.base=await inspectBankPartial(bundle.base);
 checkedProposals(bundle);
 return bundle;
}
// No removal of local decisions. Additive tags made after export are safe;
// missing, edited or reclassified baseline tags require a new exchange.
function preservesBaselineTags(base,local){
 const counts=new Map();
 for(const tag of local){const key=canonicalBankJson(tag);counts.set(key,(counts.get(key)||0)+1);}
 for(const tag of base){const key=canonicalBankJson(tag),count=counts.get(key)||0;if(!count)return false;counts.set(key,count-1);}
 return true;
}
export function planTagExchange(local,bundle){
 const proposals=checkedProposals(bundle),byId=new Map(local.map(t=>[t.id,t])),info=new Map(),rows=[];
 for(const p of proposals){
  const t=byId.get(p.textId);let details=info.get(p.textId);
  if(!details){
   details={sameSource:!!t&&same(withoutTags(t),withoutTags(p.base)),preserved:!!t&&preservesBaselineTags(p.base.tags,t.tags),existing:new Set(t?.tags.map(tag=>normalizedTag(t.text,tag)).filter(Boolean)||[])};
   info.set(p.textId,details);
  }
  let status='add',reason='Evidencia nueva; se incorporará pendiente de ratificación.';
  if(!t){status='conflict';reason='La ficha ya no existe.';}
  else if(!details.sameSource){status='conflict';reason='El texto o los metadatos de origen han cambiado.';}
  else if(details.existing.has(p.anchor)){status='existing';reason='La evidencia ya está registrada; no se cambia su revisión.';}
  else if(!details.preserved){status='conflict';reason='Las etiquetas originales han cambiado o se han retirado.';}
  rows.push({...p,status,reason});
 }
 return {rows,added:rows.filter(r=>r.status==='add').length,existing:rows.filter(r=>r.status==='existing').length,conflicts:rows.filter(r=>r.status==='conflict').length};
}
export function applyTagExchange(state,bundle,approvedKeys){
 validateState(state);
 ensure(Array.isArray(approvedKeys)&&approvedKeys.length&&new Set(approvedKeys).size===approvedKeys.length,'Selección de evidencias inválida.');
 const approved=new Set(approvedKeys),plan=planTagExchange(state.texts,bundle),additions=plan.rows.filter(r=>approved.has(r.key)&&r.status==='add');
 ensure(additions.length===approved.size,'Alguna evidencia ya no puede incorporarse. Repite la revisión.');
 const next=clone(state),local=new Map(next.texts.map(t=>[t.id,t])),changed=new Set();
 for(const r of additions){
  const t=local.get(r.textId);
  t.tags.push({...clone(r.tag),reviewStatus:'exchange-pending',provenance:{type:'tag-exchange',baseSha256:bundle.base.sha256,exportedAt:bundle.base.createdAt}});
  changed.add(t.id);
 }
 for(const id of changed)validateText(local.get(id));
 validateState(next);
 return {state:next,added:additions.length,ids:[...changed]};
}
