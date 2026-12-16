// Comparison only. No replacement of Lexicon candidates, and no inferred lemmas.
import {corpusTokens,isGreekWord} from './corpus-units.mjs';
export const ALIGNMENT_REVISION='ref-lcs-forced-v2';
const nfc=s=>s.normalize('NFC');
const punctuation=s=>nfc(s).replace(/[’ʼ᾽']/gu,"'");
const key=s=>punctuation(s).toLowerCase();
function matchKind(a,b){
 return a===b?'literal':punctuation(a)===punctuation(b)?'normalized':'case-variant';
}
// Only edges forced in every optimal monotone alignment are returned. This
// avoids falsely binding repetitions and rearrangements. Accent distinctions
// are retained; case-only equality is explicitly weaker, not a lemma decision.
export function alignTokens(local,remote,{maxCells=2000000}={}){
 const n=local.length,m=remote.length;
 if((n+1)*(m+1)>maxCells)return {pairs:[],unmatchedLocal:n,unmatchedRemote:m,status:'limit'};
 const a=local.map(t=>key(t.word)),b=remote.map(t=>key(t.form));
 const equal=(i,j)=>a[i]===b[j]&&(!remote[j].allowedRefs||remote[j].allowedRefs.includes(local[i].ref));
 const F=Array.from({length:n+1},()=>new Uint32Array(m+1)),B=Array.from({length:n+1},()=>new Uint32Array(m+1));
 for(let i=1;i<=n;i++)for(let j=1;j<=m;j++)F[i][j]=Math.max(F[i-1][j],F[i][j-1],equal(i-1,j-1)?F[i-1][j-1]+1:0);
 for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--)B[i][j]=Math.max(B[i+1][j],B[i][j+1],equal(i,j)?B[i+1][j+1]+1:0);
 const optimum=F[n][m],left=Array.from({length:n},()=>[]),right=Array.from({length:m},()=>[]);
 const skippableL=new Set(),skippableR=new Set();
 for(let i=0;i<n;i++)for(let j=0;j<=m;j++)if(F[i][j]+B[i+1][j]===optimum){skippableL.add(i);break;}
 for(let j=0;j<m;j++)for(let i=0;i<=n;i++)if(F[i][j]+B[i][j+1]===optimum){skippableR.add(j);break;}
 for(let i=0;i<n;i++)for(let j=0;j<m;j++)if(equal(i,j)&&F[i][j]+1+B[i+1][j+1]===optimum){left[i].push(j);right[j].push(i);}
 const pairs=[];
 for(let i=0;i<n;i++)if(!skippableL.has(i)&&left[i].length===1){
  const j=left[i][0];if(!skippableR.has(j)&&right[j].length===1)pairs.push({localIndex:i,remoteIndex:j,kind:matchKind(local[i].word,remote[j].form)});
 }
 return {pairs,unmatchedLocal:n-pairs.length,unmatchedRemote:m-pairs.length,status:pairs.length===n&&n===m?'complete':pairs.length?'partial':'conflict',optimum};
}
const attr=(n,k)=>n.getAttribute(k)||'';
export function parseTreebank(xml,descriptor){
 const doc=new DOMParser().parseFromString(xml,'application/xml');
 if(doc.getElementsByTagName('parsererror').length||doc.documentElement?.localName!=='treebank')throw Error('Treebank XML inválido.');
 if(!['glaux','agdt'].includes(descriptor.format))throw Error('Formato de anotación desconocido.');
 const referenceAttribute=descriptor.referenceAttribute??'div_section';
 if(!['div_section','div_stephanus_section'].includes(referenceAttribute)||descriptor.format==='agdt'&&descriptor.referenceAttribute!==undefined)throw Error('Atributo de referencia no admitido.');
 const sentences=[...doc.getElementsByTagName('sentence')],tokens=[],ids=new Set(),sentenceIds=new Set(),analysisCounts={},nodeCounts={};
 for(const s of sentences){
  if(attr(s,'document_id')!==descriptor.document)throw Error('Documento de anotación incongruente.');
  const sentence=attr(s,'id');
  if(!sentence||sentenceIds.has(sentence))throw Error('Oración sin identidad única.');
  sentenceIds.add(sentence);
  const analysis=descriptor.format==='glaux'?attr(s,'analysis')||'unspecified':'original-treebank';
  analysisCounts[analysis]=(analysisCounts[analysis]||0)+1;
  for(const w of [...s.getElementsByTagName('word')]){
   const id=attr(w,'id'),form=attr(w,'form'),head=attr(w,'head');
   const tokenId=descriptor.format==='glaux'?id:sentence+':'+id;
   if(!id||ids.has(tokenId))throw Error('Nodo duplicado.');
   ids.add(tokenId);nodeCounts[analysis]=(nodeCounts[analysis]||0)+1;
   tokens.push({id:tokenId,sentence,ref:descriptor.format==='glaux'?attr(w,referenceAttribute):attr(s,'subdoc'),form,lemma:attr(w,'lemma'),postag:attr(w,'postag'),relation:attr(w,'relation'),head,headId:head&&head!=='0'?(descriptor.format==='glaux'?head:sentence+':'+head):null,analysis,lexical:isGreekWord(form),artificial:w.hasAttribute('artificial')||w.hasAttribute('insertion_id')});
  }
 }
 if(!tokens.length)throw Error('Treebank vacío.');
 // Structural validation is diagnostic: source heads are never fabricated.
 const missingHeads=tokens.filter(t=>t.headId&&!ids.has(t.headId)).length;
 return {tokens,sentences:sentences.length,analysisCounts,nodeCounts,missingHeads};
}
// Resolve only explicit, edition-grounded inclusive ranges. Abbreviated ends
// inherit the left prefix; no guessing a reference for an unlabelled node.
export function resolveCanonicalSpan(ref,ordered){
 if(ordered.includes(ref))return [ref];
 const m=String(ref).match(/^(\d+(?:\.\d+)*[a-z]?)\s*[-–]\s*(\d+(?:\.\d+)*[a-z]?)$/i);
 if(!m)return null;
 const left=m[1].split('.'),right=m[2].split('.');
 if(right.length>left.length)return null;
 const end=[...left.slice(0,left.length-right.length),...right].join('.');
 const a=ordered.indexOf(m[1]),b=ordered.indexOf(end);
 return a>=0&&b>a&&b-a<128?ordered.slice(a,b+1):null;
}
export function alignTreebank(units,parsed){
 const main=units.filter(u=>u.layer==='main'),canonical=[...new Set(units.map(u=>u.ref))],canonicalSet=new Set(canonical),mainMap=new Map(main.map(u=>[u.ref,u]));
 const parent=new Map(main.map(u=>[u.ref,u.ref]));
 function find(ref){let root=ref;while(parent.get(root)!==root)root=parent.get(root);while(parent.get(ref)!==ref){const next=parent.get(ref);parent.set(ref,root);ref=next;}return root;}
 const unreferenced=[],editorial=[],outside=[],addressed=[];
 const lexical=parsed.tokens.filter(t=>t.lexical&&!t.artificial);
 const spans=new Map();
 for(const t of lexical){
  if(!t.ref){unreferenced.push(t);continue;}
  if(canonicalSet.has(t.ref)&&!mainMap.has(t.ref)){editorial.push(t);continue;}
  if(!spans.has(t.ref)){
   const r=resolveCanonicalSpan(t.ref,canonical);
   spans.set(t.ref,r&&r.every(ref=>mainMap.has(ref))?r:null);
  }
  const refs=spans.get(t.ref);
  if(!refs){outside.push(t);continue;}
  for(const ref of refs.slice(1))parent.set(find(ref),find(refs[0]));
  addressed.push({...t,allowedRefs:refs});
 }
 // Range components are disjoint, preventing duplicate use of a local token
 // even when a multi-section sentence overlaps other explicitly cited nodes.
 const blocks=new Map();
 for(const u of main){const root=find(u.ref);if(!blocks.has(root))blocks.set(root,{units:[],remote:[]});blocks.get(root).units.push(u);}
 for(const t of addressed)blocks.get(find(t.allowedRefs[0])).remote.push(t);
 const rows=[],matches=[];
 for(const block of blocks.values()){
  const refs=block.units.map(u=>u.ref),ref=refs.length===1?refs[0]:refs[0]+'–'+refs.at(-1);
  const tokens=block.units.flatMap(u=>corpusTokens(u.text).map(t=>({...t,ref:u.ref,unit:u}))),remote=block.remote;
  const spanInfo=refs.length>1?{refs,sourceSpans:[...new Set(remote.map(t=>t.ref))]}:{};
  if(!remote.length){rows.push({ref,...spanInfo,local:tokens.length,remote:0,matched:0,literal:0,normalized:0,caseVariant:0,unmatchedLocal:tokens.length,unmatchedRemote:0,status:'absent'});continue;}
  const result=alignTokens(tokens,remote);
  const counts={literal:0,normalized:0,caseVariant:0};
  for(const pair of result.pairs){
   const t=tokens[pair.localIndex],{allowedRefs,...source}=remote[pair.remoteIndex],u=t.unit;
   counts[pair.kind==='case-variant'?'caseVariant':pair.kind]++;
   matches.push({unitKey:u.key,textSha256:u.textSha256,ref:u.ref,start:t.start,end:t.end,word:t.word,kind:pair.kind,source});
  }
  rows.push({ref,...spanInfo,local:tokens.length,remote:remote.length,matched:result.pairs.length,...counts,unmatchedLocal:result.unmatchedLocal,unmatchedRemote:result.unmatchedRemote,status:result.status});
 }
 const counts=rows.reduce((s,r)=>{for(const k of ['local','remote','matched','literal','normalized','caseVariant','unmatchedLocal','unmatchedRemote'])s[k]=(s[k]||0)+r[k];return s;},{});
 const statusCounts={};for(const r of rows)statusCounts[r.status]=(statusCounts[r.status]||0)+1;
 const byAnalysis={};for(const x of matches)byAnalysis[x.source.analysis]=(byAnalysis[x.source.analysis]||0)+1;
 const boundIds=new Map(matches.map(x=>[x.source.id,x]));
 const linkCounts={root:0,anchored:0,unresolved:0,caseVariant:0};
 for(const x of matches){
  if(!x.source.headId){if(x.source.head==='0')linkCounts.root++;else linkCounts.unresolved++;continue;}
  const h=boundIds.get(x.source.headId);
  if(!h)linkCounts.unresolved++;else if(x.kind==='case-variant'||h.kind==='case-variant')linkCounts.caseVariant++;else linkCounts.anchored++;
 }
 return {rows,matches,summary:{...counts,statusCounts,referenceCoverage:{main:main.length,covered:new Set(matches.map(x=>x.ref)).size,sourceAddressed:new Set(addressed.flatMap(x=>x.allowedRefs)).size,rangeBlocks:rows.filter(r=>r.refs?.length>1).length},matchedByAnalysis:byAnalysis,dependencyEndpoints:linkCounts,sourceLexical:lexical.length,unreferenced:unreferenced.length,editorialOnly:editorial.length,outside:outside.length,outsideRefs:[...new Set(outside.map(t=>t.ref))].sort(),sourceNodes:parsed.tokens.length,sourceSentences:parsed.sentences,sourceAnalysisCounts:parsed.analysisCounts,sourceNodeCounts:parsed.nodeCounts,missingSourceHeads:parsed.missingHeads}};
}
export function compareAligned(a,b){
 const occurrence=x=>JSON.stringify([x.unitKey,x.textSha256,x.start,x.end]);
 const right=new Map(b.filter(x=>x.kind!=='case-variant').map(x=>[occurrence(x),x]));
 const res={overlap:0,lemmaEqual:0,postagEqual:0,relationEqual:0,headComparable:0,headEqual:0};
 const ha=new Map(a.filter(x=>x.kind!=='case-variant').map(x=>[x.source.id,occurrence(x)])),hb=new Map(b.filter(x=>x.kind!=='case-variant').map(x=>[x.source.id,occurrence(x)]));
 for(const x of a){
  if(x.kind==='case-variant')continue;const y=right.get(occurrence(x));if(!y)continue;
  res.overlap++;if(nfc(x.source.lemma)===nfc(y.source.lemma))res.lemmaEqual++;
  if(x.source.postag===y.source.postag)res.postagEqual++;
  if(x.source.relation===y.source.relation)res.relationEqual++;
  const h1=x.source.head==='0'?'root':ha.get(x.source.headId),h2=y.source.head==='0'?'root':hb.get(y.source.headId);
  if(h1&&h2){res.headComparable++;if(h1===h2)res.headEqual++;}
 }
 return res;
}
