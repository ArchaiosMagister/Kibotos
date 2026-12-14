// Explicit source policy. Existing Perseus snapshots need no migration.
const providers=Object.freeze({
 perseus:{prefix:'https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/',label:'Perseus Digital Library, Tufts University'},
 first1k:{prefix:'https://raw.githubusercontent.com/OpenGreekAndLatin/First1KGreek/',label:'Open Greek and Latin · First1KGreek'}
});
export function sourceProvider(source){
 if(!source||typeof source.url!=='string')return null;
 const entry=Object.entries(providers).find(([,v])=>source.url.startsWith(v.prefix));
 if(!entry)return null;
 const [key,p]=entry;if(source.provider&&source.provider!==key)return null;
 if(key==='first1k'){
  const slug=String(source.urn||'').split(':').at(-1),match=slug.match(/^([a-z0-9]+)\.([a-z0-9]+)\.([a-zA-Z0-9-]+)$/);
  if(!match)return null;
  const path=source.url.slice(p.prefix.length),pin=path.split('/')[0];
  if(!/^[a-f0-9]{40}$/.test(pin)||path!==pin+'/data/'+match[1]+'/'+match[2]+'/'+slug+'.xml')return null;
 }
 return key;
}
export function providerLabel(source){return providers[sourceProvider(source)]?.label||'Fuente TEI';}
export function sourceAttribution(source){return source.attribution||providerLabel(source)+'. Extracción del texto; espacios normalizados.';}
export async function verifySourceBytes(source,bytes){
 if(source.sha256!==undefined){
  if(!/^[a-f0-9]{64}$/.test(source.sha256))throw Error('Huella de edición inválida.');
  const digest=Array.from(new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
  if(digest!==source.sha256)throw Error('La edición no coincide con su huella SHA-256.');
 }
 return bytes;
}
