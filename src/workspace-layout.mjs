// K06a. Reversible mapping of the existing academic JSON, not a new domain schema.
import {validateState,validateText,grammarTagState,queryTexts,clone} from './model.mjs';
export const RECORD_TABLES=Object.freeze(['texts','versions','uses','collections','pauDocuments']);
export const WORKSPACE_FORMAT='kibotos/workspace-idb/v1';
const ensure=(ok,message)=>{if(!ok)throw Error(message);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const ident=v=>typeof v==='string'&&v.length>0;
const unique=xs=>new Set(xs).size===xs.length;
export function textRecord(t){
 validateText(t);
 return {id:t.id,value:t,author:t.author,work:t.work,origin:t.origin,difficulty:t.difficulty,
  tags:[...new Set(t.tags.filter(x=>grammarTagState(x)!=='pending').map(x=>x.concept))],
  allTags:[...new Set(t.tags.map(x=>x.concept))],
  region:t.pau?.region||'',year:t.pau?.year??0,session:t.pau?.session||''};
}
export function projectWorkspace(input){
 const state=validateState(clone(input)),keys=Object.keys(state);
 const order={},rows={};
 for(const table of RECORD_TABLES){
  const values=Object.hasOwn(state,table)?state[table]:[];
  ensure(Array.isArray(values),'Tabla no válida: '+table);
  const ids=values.map(v=>v.id);
  ensure(ids.every(ident)&&unique(ids),'Identidades ambiguas en '+table+'. Se conserva el original.');
  order[table]=ids;
  rows[table]=values.map(v=>table==='texts'?textRecord(v):{id:v.id,value:v});
 }
 const root=Object.fromEntries(Object.entries(state).filter(([k])=>k!=='exam'&&!RECORD_TABLES.includes(k)));
 return {layout:{keys,root,order},exam:state.exam,rows};
}
export function restoreWorkspace(layout,exam,rows){
 ensure(layout&&Array.isArray(layout.keys)&&layout.keys.every(ident)&&unique(layout.keys)&&layout.root&&layout.order,'Inventario del espacio inválido.');
 ensure(layout.keys.includes('exam')&&['texts','versions','uses','collections'].every(k=>layout.keys.includes(k)),'Inventario incompleto.');
 const rootKeys=layout.keys.filter(k=>k!=='exam'&&!RECORD_TABLES.includes(k));
 ensure(same(Object.keys(layout.root),rootKeys),'Campos originales incongruentes.');
 const arrays={};
 for(const table of RECORD_TABLES){
  const ids=layout.order[table],items=rows[table];
  ensure(Array.isArray(ids)&&ids.every(ident)&&unique(ids)&&Array.isArray(items)&&items.length===ids.length,'Inventario incongruente: '+table);
  ensure(layout.keys.includes(table)||!ids.length,'Tabla fuera del inventario: '+table);
  const map=new Map();
  for(const item of items){
   ensure(item&&ident(item.id)&&item.id===item.value?.id&&!map.has(item.id),'Registro inválido: '+table);
   if(table==='texts')ensure(same(item,textRecord(item.value)),'Índice textual incoherente: '+item.id);
   map.set(item.id,item.value);
  }
  arrays[table]=ids.map(k=>{ensure(map.has(k),'Falta registro '+table+': '+k);return map.get(k);});
 }
 const state=Object.fromEntries(layout.keys.map(k=>[k,k==='exam'?exam:RECORD_TABLES.includes(k)?arrays[k]:layout.root[k]]));
 return validateState(state);
}
// No whole-store replacement: an edit emits puts/deletes only for changed records.
export function planWorkspaceChange(previous,next){
 const changes={};let puts=0,deletes=0;
 for(const table of RECORD_TABLES){
  const before=new Map(previous.rows[table].map(r=>[r.id,r]));
  const after=new Map(next.rows[table].map(r=>[r.id,r]));
  const put=next.rows[table].filter(r=>!same(r,before.get(r.id)));
  const remove=previous.rows[table].filter(r=>!after.has(r.id)).map(r=>r.id);
  changes[table]={put,remove};puts+=put.length;deletes+=remove.length;
 }
 const examChanged=!same(previous.exam,next.exam),layoutChanged=!same(previous.layout,next.layout);
 return {changes,examChanged,layoutChanged,puts,deletes,changed:Boolean(puts||deletes||examChanged||layoutChanged)};
}
export function textMatches(t,filters={}){
 return queryTexts([t],filters).length===1
  &&(!filters.region||t.pau?.region===filters.region)
  &&(!filters.year||String(t.pau?.year)===String(filters.year))
  &&(!filters.session||t.pau?.session===filters.session);
}
// Use a single exact secondary index as a candidate set; remaining filters
// are intersected without altering Greek or certifying pending analyses.
export function chooseTextIndex(filters={}){
 if(filters.tag)return [filters.includePending?'allTags':'tags',filters.tag];
 for(const k of ['author','work','origin','difficulty','region','year','session'])
  if(filters[k])return [k,k==='year'?Number(filters[k]):filters[k]];
 return null;
}
