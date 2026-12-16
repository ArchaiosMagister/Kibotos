// Private, additive partial bank exchange, inspired by Scrinium.
// No exams, diaries, user history, or automatically accepted linguistic proposals.
import {validateText,validateState,clone,exactKey,documentaryIdentity} from './model.mjs';
import {sha256Text} from './corpus-units.mjs';
export const BANK_PARTIAL='kibotos/bank-partial/v1',BANK_PARTIAL_MAX=64*1024*1024,BANK_PARTIAL_RECORDS=10000;
const ensure=(ok,message)=>{if(!ok)throw Error(message);};
const stable=value=>Array.isArray(value)?value.map(stable):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])])):value;
export const canonicalBankJson=value=>JSON.stringify(stable(value));
const digest=value=>sha256Text(canonicalBankJson(value));
const bytes=value=>new TextEncoder().encode(JSON.stringify(value)).byteLength;
const scopes=['all','filtered','selected'];
function checkedTexts(texts){
 ensure(Array.isArray(texts)&&texts.length>=1&&texts.length<=BANK_PARTIAL_RECORDS,'Número de fichas de copia parcial inválido.');
 const seen=new Set();
 for(const t of texts){validateText(t);ensure(!seen.has(t.id),'Identificador repetido en la copia parcial.');seen.add(t.id);}
 return texts;
}
function signed(bundle){return {schema:bundle.schema,scope:bundle.scope,createdAt:bundle.createdAt,texts:bundle.texts,textHashes:bundle.textHashes};}
export async function makeBankPartial(texts,scope='selected',createdAt=new Date().toISOString()){
 const rows=checkedTexts(clone(texts));
 ensure(scopes.includes(scope)&&typeof createdAt==='string'&&Number.isFinite(Date.parse(createdAt)),'Alcance o fecha inválidos.');
 ensure(bytes(rows)<=BANK_PARTIAL_MAX,'La copia parcial es demasiado grande; divide la selección.');
 const textHashes=[];
 for(const t of rows)textHashes.push({id:t.id,sha256:await sha256Text(t.text)});
 const payload={schema:BANK_PARTIAL,scope,createdAt,texts:rows,textHashes};
 const bundle={...payload,sha256:await digest(payload)};
 ensure(bytes(bundle)<=BANK_PARTIAL_MAX,'La copia parcial es demasiado grande; divide la selección.');
 return bundle;
}
export async function inspectBankPartial(raw){
 ensure(raw&&typeof raw==='object'&&Object.keys(raw).sort().join(',')==='createdAt,schema,scope,sha256,textHashes,texts'&&raw.schema===BANK_PARTIAL&&scopes.includes(raw.scope)&&typeof raw.createdAt==='string'&&Number.isFinite(Date.parse(raw.createdAt))&&/^[a-f0-9]{64}$/.test(raw.sha256),'Formato de copia parcial no reconocido.');
 ensure(bytes(raw)<=BANK_PARTIAL_MAX,'La copia parcial es demasiado grande.');
 const bundle=clone(raw),texts=checkedTexts(bundle.texts);
 ensure(Array.isArray(bundle.textHashes)&&bundle.textHashes.length===texts.length,'Inventario de huellas incompleto.');
 for(const [i,t] of texts.entries()){
  const h=bundle.textHashes[i];
  ensure(h&&h.id===t.id&&h.sha256===await sha256Text(t.text),'Texto alterado: '+t.title);
 }
 ensure(await digest(signed(bundle))===bundle.sha256,'La huella de la copia parcial no coincide.');
 return bundle;
}
// Plan with the same identity rules as the existing bank. Literal matches
// are not automatically merged when they are different documentary witnesses.
export function planBankPartial(local,imported){
 checkedTexts(imported);
 const ids=new Map(),literals=new Map(),documents=new Map(),rows=[];
 const remember=t=>{
  ids.set(t.id,t);const literal=exactKey(t.text),document=documentaryIdentity(t);
  if(!literals.has(literal))literals.set(literal,t);
  if(document&&!documents.has(document))documents.set(document,t);
 };
 for(const t of local){validateText(t);ensure(!ids.has(t.id),'Identificador local repetido.');remember(t);}
 for(const t of imported){
  const old=ids.get(t.id);
  if(old){rows.push({text:t,status:canonicalBankJson(old)===canonicalBankJson(t)?'existing':'conflict',reason:canonicalBankJson(old)===canonicalBankJson(t)?'Ficha idéntica':'Identificador con contenido diferente',local:old});continue;}
  const document=documentaryIdentity(t),match=document?documents.get(document):literals.get(exactKey(t.text));
  if(match){rows.push({text:t,status:'conflict',reason:document?'Testimonio documental ya presente con otro identificador':'Texto literal ya presente con otro identificador',local:match});continue;}
  rows.push({text:t,status:'add',reason:'Nueva ficha',local:null});remember(t);
 }
 return {rows,added:rows.filter(r=>r.status==='add').length,existing:rows.filter(r=>r.status==='existing').length,conflicts:rows.filter(r=>r.status==='conflict').length};
}
// Call only with an inspected bundle. Recompute the plan on the current
// state and append the approved rows atomically; never overwrite a local row.
export function applyBankPartial(state,bundle,approvedIds){
 validateState(state);ensure(Array.isArray(approvedIds)&&approvedIds.length&&new Set(approvedIds).size===approvedIds.length,'Selección de altas inválida.');
 const plan=planBankPartial(state.texts,bundle.texts),selected=new Set(approvedIds),additions=plan.rows.filter(r=>selected.has(r.text.id)&&r.status==='add');
 ensure(additions.length===selected.size,'Alguna ficha seleccionada ya no puede añadirse sin conflicto. Repite la revisión.');
 const next=clone(state);next.texts.push(...additions.map(r=>clone(r.text)));validateState(next);
 return {state:next,added:additions.length,ids:additions.map(r=>r.text.id)};
}
