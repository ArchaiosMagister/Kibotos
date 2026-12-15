// TEI reader. Preserve the source XML; only whitespace is collapsed in the display.
import {words,makeText} from './model.mjs';
import {sourceProvider,providerLabel,verifySourceBytes} from './library-source.mjs';
import {cvReadingScope} from './pau-cv.mjs';
const NS='http://www.tei-c.org/ns/1.0';
const XML='http://www.w3.org/XML/1998/namespace';
const all=(n,name)=>Array.from(n.getElementsByTagNameNS(NS,name));
const skipped=new Set(['note','bibl','cit','head','speaker','stage','figure','fw','pb','lb','milestone','gap','rdg','del']);
function extract(n,editorial=false){
 if(n.nodeType===3||n.nodeType===4)return n.nodeValue;
 if(n.nodeType!==1||(skipped.has(n.localName)&&!(editorial&&['cit','del'].includes(n.localName))))return '';
 if(n.getAttributeNS(XML,'lang')&& !/^grc(?:-|$)/.test(n.getAttributeNS(XML,'lang')))return '';
 if(n.localName==='choice'){const a=Array.from(n.children);return extract(a.find(x=>['orig','sic','abbr'].includes(x.localName))||a[0]||n.firstChild||{nodeType:0},editorial);}
 if(n.localName==='app'){const a=Array.from(n.children).find(x=>x.localName==='lem');return a?extract(a,editorial):'';}
 return Array.from(n.childNodes).map(c=>{const value=extract(c,editorial);return c.nodeType===1&&['p','div','l','lg','said'].includes(c.localName)?' '+value+' ':value;}).join('');
}
// Preserve Stephanus subdivisions within page-sized TEI divisions.
function stephanusSegments(el){
 const marks=all(el,'milestone').filter(n=>n.getAttribute('unit')==='section'&&n.getAttribute('resp')==='Stephanus'&&/^\d+[a-e]$/i.test(n.getAttribute('n')||''));
 if(!marks.length)return null;
 const out=[];let ref='',buffer='';
 const flush=()=>{const text=buffer.replace(/\s+/gu,' ').trim();if(words(text).length)out.push({ref,text});buffer='';};
 function walk(n){
  if(n.nodeType===3||n.nodeType===4){buffer+=n.nodeValue;return;}
  if(n.nodeType!==1)return;
  if(marks.includes(n)){flush();ref=n.getAttribute('n');return;}
  if(skipped.has(n.localName))return;
  if(n.getAttributeNS(XML,'lang')&&!/^grc(?:-|$)/.test(n.getAttributeNS(XML,'lang')))return;
  if(['choice','app'].includes(n.localName)){buffer+=extract(n);return;}
  if(['p','said','div','label'].includes(n.localName))buffer+=' ';
  for(const c of n.childNodes)walk(c);
  if(['p','said','div','label'].includes(n.localName))buffer+=' ';
 }
 walk(el);flush();return out.length?out:null;
}
function cite(el,root){
 const ns=[];
 for(let n=el;n&&n!==root;n=n.parentElement){
  const v=n.getAttribute('n');if(v&&/^[\d\w.-]+$/u.test(v)&&!v.startsWith('urn:'))ns.unshift(v);
 }
 return ns.join('.');
}
// The same TEI extraction feeds both the ordinary reader and the complete
// canonical index. Editorial quotations and deletions never enter main text.
function canonicalIndex(root,elements,parts,config){
 const primary=new Map(parts.map((p,i)=>[p.ref,i])),groups=new Map(),seen=new Set(),units=[];
 const counts=Object.fromEntries(config.levels.map(k=>[k,0]));
 for(const el of elements){
  const path=[];
  for(let n=el;n&&n!==root;n=n.parentElement){
   if(n.localName==='div'&&n.getAttribute('n'))path.unshift({kind:n.getAttribute('subtype'),n:n.getAttribute('n')});
  }
  if(path.map(x=>x.kind).join('|')!==config.levels.join('|')||path.some(x=>!/^\d+[a-z]?$/i.test(x.n)))throw Error('Jerarquía canónica inesperada.');
  const ref=path.map(x=>x.n).join('.');
  if(seen.has(ref)||ref!==cite(el,root))throw Error('Referencia canónica repetida o incongruente: '+ref);
  seen.add(ref);counts.section++;
  for(let i=0;i<path.length-1;i++){
   const k=path.slice(0,i+1).map(x=>x.n).join('.');
   if(!groups.has(k)){groups.set(k,{ref:k,path:path.slice(0,i+1),count:0});counts[path[i].kind]++;}
   groups.get(k).count++;
  }
  const editorial=all(el,'*').filter(n=>{
   if(!['cit','del'].includes(n.localName))return false;
   for(let p=n.parentElement;p&&p!==el;p=p.parentElement)if(skipped.has(p.localName))return false;
   return true;
  }).map(n=>({kind:n.localName==='cit'?'quotation':'deleted',text:extract(n,true).replace(/\s+/gu,' ').trim()})).filter(x=>words(x.text).length);
  const primaryIndex=primary.get(ref)??null,ordinal=units.length;
  if(primaryIndex!==null)parts[primaryIndex].canonicalOrdinal=ordinal;
  units.push({ref,path,primaryIndex,status:primaryIndex!==null?'main':editorial.length?'editorial-only':'empty',editorial});
 }
 if(parts.some(p=>p.canonicalOrdinal===undefined)||parts.length!==config.expectedMain||config.levels.some(k=>counts[k]!==config.expected[k]))throw Error('Cobertura canónica inesperada.');
 const excluded=units.filter(u=>u.status!=='main');
 if(excluded.some(u=>u.status==='empty')||JSON.stringify(excluded.map(u=>u.ref))!==JSON.stringify(config.editorialOnly))throw Error('Referencias excluidas no inventariadas.');
 return {levels:config.levels,counts,groups:[...groups.values()],units};
}
export function parseTEI(xml,work){
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 if(doc.getElementsByTagName('parsererror').length)throw Error('El XML no se ha podido interpretar.');
 const body=all(doc,'body')[0];if(!body)throw Error('No hay cuerpo TEI.');
 const license=all(doc,'licence').find(n=>/creativecommons\.org\/licenses\/by-sa\/4\.0/i.test(n.getAttribute('target')||''));
 if(!license)throw Error('Esta edición requiere comprobar manualmente su licencia.');
 const editions=all(body,'div').filter(n=>n.getAttribute('type')==='edition'&&n.getAttributeNS(XML,'lang')==='grc');
 const root=editions.find(n=>n.getAttribute('n')===work.urn);
 if(!root)throw Error('La edición TEI no coincide con el URN solicitado.');
 if(work.genre==='poetry'){const parts=[];for(const line of all(root,'l')){const n=line.getAttribute('n');const text=extract(line).replace(/\s+/gu,' ').trim();if(!n||!words(text).length)continue;let book='';if(work.citation==='book-line')for(let k=line.parentElement;k&&k!==root;k=k.parentElement)if(k.getAttribute('subtype')==='book'){book=k.getAttribute('n');break;}if(work.citation==='book-line'&&!book)throw Error('Verso sin referencia de libro.');const ref=book?book+'.'+n:n;parts.push({ref,label:ref,text});}if(!parts.length)throw Error('Edición poética sin versos citables.');return {parts,license:license.getAttribute('target'),source:work};}
 const divs=all(root,'div').filter(n=>n.hasAttribute('n')&&!all(n,'div').some(d=>d.hasAttribute('n')));
 const elements=divs.length?divs:all(root,'p');
 const parts=[];const counts=new Map();
 const stephanus=stephanusSegments(root);
 if(stephanus){for(const {ref,text} of stephanus)parts.push({ref:ref||'sin referencia CTS',label:ref||'Preliminar sin referencia',text});return {parts,license:license.getAttribute('target'),source:work};}
 for(const el of elements){
  const fragments=[{ref:cite(el,root),text:extract(el).replace(/\s+/gu,' ').trim()}];
  for(const {ref,text} of fragments){
   if(!words(text).length)continue;
   const c=(counts.get(ref)||0)+1;counts.set(ref,c);
   parts.push({ref:ref||'sin referencia CTS',label:(ref||'Párrafo')+(c>1?' · fragmento '+c:''),text});
  }
 }
 if(!parts.length)throw Error('No se han extraído pasajes griegos.');
 const canonical=work.canonical?canonicalIndex(root,elements,parts,work.canonical):null;
 return {parts,license:license.getAttribute('target'),source:work,...(canonical?{canonical}:{})};
}
export async function loadWork(work,{remember=true}={}){
 if(!sourceProvider(work))throw Error('Proveedor o edición no autorizado.');
 const cache='caches' in globalThis?await caches.open('kibotos-library-v1'):null;
 const read=async r=>{
  if(!r.ok)throw Error(providerLabel(work)+' respondió HTTP '+r.status);
  const bytes=await r.arrayBuffer();
  if(bytes.byteLength>12000000)throw Error('Obra demasiado grande.');
  await verifySourceBytes(work,bytes);
  return {bytes,result:parseTEI(new TextDecoder('utf-8',{fatal:true}).decode(bytes),work)};
 };
 const key=work.local?new URL(work.local,new URL('../',import.meta.url)).href:work.url;
 const cached=cache&&await cache.match(key);
 if(cached){
  try{return (await read(cached)).result;}
  catch{await cache.delete(key);}
 }
 let response;try{response=await fetch(key,{signal:AbortSignal.timeout(60000)});}catch{throw Error('Esta edición aún no está disponible sin conexión. Conéctate para descargarla.');}
 const {bytes,result}=await read(response);
 if(cache&&remember)try{await cache.put(key,new Response(bytes,{headers:{'Content-Type':'application/xml'}}));}catch{}
 return result;
}
export function libraryPassage(work,parts,license){
 if(!parts.length)throw Error('Selecciona uno o varios pasajes consecutivos.');
 if(work.canonical&&parts.some((p,i)=>!Number.isSafeInteger(p.canonicalOrdinal)||(i>0&&p.canonicalOrdinal!==parts[i-1].canonicalOrdinal+1)))throw Error('La selección salta referencias editoriales. Acota un tramo consecutivo del texto principal.');
 const reference=parts[0].ref+(parts.length>1?'–'+parts.at(-1).ref:'');
 return makeText({title:work.author+' · '+work.work+' '+reference,text:parts.map(p=>p.text).join('\n'),author:work.author,work:work.work,reference,origin:'library',genre:work.genre||'prose',source:{urn:work.urn,url:work.url,edition:work.edition,license,provider:sourceProvider(work),...(work.sha256?{sha256:work.sha256}:{}),...(work.canonical?{canonicalRefs:parts.map(p=>p.ref),layer:'main'}:{}),attribution:providerLabel(work)+'. Extracción del texto; espacios normalizados.'}});
}

 // Retained documentary importer for future PAU work; no ordinary UI button.
export async function cvReferencePassages(catalog){
 const urns=['urn:cts:greekLit:tlg0548.tlg002.perseus-grc2','urn:cts:greekLit:tlg0059.tlg022.perseus-grc2','urn:cts:greekLit:tlg0540.tlg001.perseus-grc2'];
 const expected=[15,12,21],items=[];
 for(const [i,urn] of urns.entries()){
  const work=catalog.find(w=>w.urn===urn);if(!work)throw Error('Edición no encontrada: '+urn);
  const data=await loadWork(work),parts=data.parts.filter(p=>cvReadingScope(urn,p.ref));
  if(parts.length!==expected[i]||new Set(parts.map(p=>p.ref)).size!==expected[i])throw Error('Revisar referencias CTS: '+work.work);
  for(const part of parts){const t=libraryPassage(work,[part],data.license);t.source.curriculumScope={profile:'cv-2027',scope:cvReadingScope(urn,part.ref),status:'reference-only'};items.push(t);}
 }
 return items;
}
