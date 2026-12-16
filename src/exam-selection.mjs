// Academic question selection from reviewed, literal evidence in the editorial copy.
// No morphology engine, new lemma, answer or solution is generated here.
import {words,exactKey,grammarTagRanges,grammarTagState,isTranslationEligible} from './model.mjs';
import {SELECTABLE_CV_FIELDS,validateCvProfile,cvQuestionLocked} from './pau-cv.mjs';
const nominal=new Set(['Primera declinación','Segunda declinación','Tercera declinación','Adjetivo de dos terminaciones','Adjetivo de tres terminaciones','Declinación contracta','Declinación ática','Adjetivo irregular','Tema en oclusiva','Tema en líquida','Tema en nasal','Tema en sigma','Tema en vocal o diptongo']);
// Article, numerals and pronouns can be analysed but are not automatically
// proposed for the complete singular/plural declension task.
const morph=new Set([...nominal,'Artículo','Pronombres','Comparativo','Superlativo','Dual','Numeral','Pronombre relativo','Pronombre interrogativo','Pronombre indefinido','Pronombre reflexivo','Pronombre demostrativo','Pronombre personal','Presente','Imperfecto','Futuro','Aoristo','Aoristo sigmático','Aoristo temático','Perfecto','Pluscuamperfecto','Verbo contracto','Verbo en -μι','Voz media','Voz medio-pasiva','Voz pasiva','Subjuntivo','Optativo','Imperativo','Aoristo radical atemático','Aoristo de líquidas o nasales','Aoristo en -κ-','Aoristo pasivo en -θη-','Aoristo pasivo en -η-','Futuro contracto','Perfecto medio-pasivo','Participio','Infinitivo','Participio de presente','Participio de aoristo','Participio de futuro','Participio de perfecto','Infinitivo de presente','Infinitivo de aoristo','Infinitivo de futuro','Infinitivo de perfecto']);
const synt=new Set(['Posición atributiva','Posición predicativa','Nominativo sujeto','Nominativo atributo','Vocativo','Acusativo de objeto directo','Acusativo de extensión','Acusativo de relación','Doble acusativo','Genitivo posesivo','Genitivo partitivo','Genitivo de comparación','Genitivo regido','Dativo de objeto indirecto','Dativo de instrumento','Dativo de interés','Dativo de posesión','Complemento agente','Preposición con acusativo','Preposición con genitivo','Preposición con dativo','Predicativo','Aposición','Artículo sustantivador','Participio concertado','Participio atributivo','Participio predicativo','Genitivo absoluto','Infinitivo concertado','Infinitivo no concertado','Infinitivo articular','Participio sustantivado','Participio final','Participio temporal','Participio causal','Participio concesivo','Participio condicional','Participio completivo','Acusativo con infinitivo','Infinitivo complementario','Infinitivo consecutivo','Infinitivo final','Subordinada de relativo','Subordinada completiva','Subordinada temporal','Subordinada causal','Subordinada final','Subordinada consecutiva','Subordinada condicional','Subordinada concesiva','Interrogativa indirecta','Discurso indirecto']);
const check=(ok,message)=>{if(!ok)throw Error(message);};
function uniqueFragment(text,fragment){
 const at=text.indexOf(fragment);
 return at>=0&&text.indexOf(fragment,at+1)<0;
}
function questionPrompt(fragment,n,lang){
 if(n===1)return (lang==='va'?'Indica la funció sintàctica de «':'Indica la función sintáctica de «')+fragment+'».';
 return (lang==='va'?'Analisa sintàcticament el fragment «':'Analiza sintácticamente el fragmento «')+fragment+'».';
}
export function cvQuestionCandidates(e,s,key){
 check(['a','b'].includes(s)&&SELECTABLE_CV_FIELDS.includes(key),'Pregunta vinculada inválida.');
 const p=e[s];if(!p||p.text!==p.source.text||!isTranslationEligible(p.source))return [];
 const tokens=words(p.text),byStart=new Map(tokens.map(w=>[w.start,w])),counts=new Map();
 for(const w of tokens){const k=exactKey(w.word);counts.set(k,(counts.get(k)||0)+1);}
 const isSyntax=key.startsWith('syntax'),allowed=isSyntax?synt:key==='decline'?nominal:morph,out=new Map();
 for(const tag of p.source.tags){
  if(!allowed.has(tag.concept)||!['ratified','audited'].includes(grammarTagState(tag)))continue;
  const ranges=grammarTagRanges(p.text,tag);if(!ranges?.length)continue;
  const start=ranges[0].start,end=ranges.at(-1).end,fragment=p.text.slice(start,end);
  let value;
  if(!isSyntax){
   const w=byStart.get(start);
   if(ranges.length!==1||!w||w.end!==end||counts.get(exactKey(w.word))!==1)continue;
   value=w.word;
  }else{
   const ws=tokens.filter(w=>w.start>=start&&w.end<=end);
   // A bounded contiguous quotation, never splice discontinuous evidence or
   // quote a partial token or cross a sentence boundary.
   if(!ws.length||ws.length>30||ws[0].start!==start||ws.at(-1).end!==end||/[.;·;!?\n]/u.test(fragment)||!uniqueFragment(p.text,fragment))continue;
   if(ws.length===1&&counts.get(exactKey(ws[0].word))!==1)continue;
   value=questionPrompt(fragment,ws.length,e.lang);
  }
  if(!out.has(value))out.set(value,{value,fragment,start,end,concepts:[]});
  const candidate=out.get(value);if(!candidate.concepts.includes(tag.concept))candidate.concepts.push(tag.concept);
 }
 return [...out.values()].sort((a,b)=>a.start-b.start||a.end-b.end||a.value.localeCompare(b.value,'es'));
}
export function regenerateCvQuestion(e,s,key){
 validateCvProfile(e.cvProfile);
 check(['a','b'].includes(s)&&SELECTABLE_CV_FIELDS.includes(key),'Pregunta vinculada inválida.');
 check(!cvQuestionLocked(e,s,key),'Pregunta bloqueada. Desbloquéala antes de regenerarla.');
 const q=e.cvProfile[s],paired=({analysis:'decline',decline:'analysis',syntax1:'syntax2',syntax2:'syntax1'})[key];
 const pool=cvQuestionCandidates(e,s,key).filter(x=>exactKey(x.value)!==exactKey(q[paired]));
 check(pool.length,'No hay evidencias revisadas adecuadas en esta copia. Introduce la pregunta manualmente.');
 const current=pool.findIndex(x=>exactKey(x.value)===exactKey(q[key]));
 const next=pool[(current+1)%pool.length];
 check(exactKey(next.value)!==exactKey(q[key]),'No hay otra alternativa revisada. Se conserva la pregunta actual.');
 q[key]=next.value;
 return next;
}


// Compare copies without editing, merging or rating the source passages.
// Containment is checked on whole Greek tokens, preserving accents and
// punctuation inside tokens. Anchors allow overlap in the same private source.
export function examPassageOverlap(t,other){
 if(!other)return false;
 if(t.id===other.source.id)return true;
 const sequence=text=>' '+words(text).map(w=>exactKey(w.word)).join(' ')+' ';
 const a=sequence(t.text);
 if(words(t.text).length===0)return false;
 for(const text of [other.text,other.source.text]){
  if(!words(text).length)continue;
  const b=sequence(text);
  if(a.includes(b)||b.includes(a))return true;
 }
 const ta=t.teacherReading,oa=other.source.teacherReading,x=ta?.sourceAnchor,y=oa?.sourceAnchor;
 return !!(x&&y&&ta.document.id===oa.document.id&&x.paragraphNumber===y.paragraphNumber&&
  x.sourceSha256===y.sourceSha256&&x.start<y.end&&y.start<x.end);
}
export function examPassageComparison(t,other){
 const length=words(t.text).length,otherLength=other?words(other.text).length:null;
 const grades=['B','M','A'],a=grades.indexOf(t.difficulty),b=grades.indexOf(other?.source.difficulty);
 return {length,otherLength,lengthDelta:other?Math.abs(length-otherLength):null,
  difficultyDelta:a>=0&&b>=0?Math.abs(a-b):null,overlap:examPassageOverlap(t,other)};
}
export function rankExamPassages(texts,other,{excludeOverlap=false,balanced=false}={}){
 const candidates=texts.filter(isTranslationEligible).map((text,index)=>({text,index,...examPassageComparison(text,other)}))
  .filter(x=>!excludeOverlap||!x.overlap);
 if(balanced&&other)candidates.sort((a,b)=>Number(a.overlap)-Number(b.overlap)||
  (a.difficultyDelta??3)-(b.difficultyDelta??3)||a.lengthDelta-b.lengthDelta||a.index-b.index);
 return candidates;
}

// A deliberate selection must still be a literal candidate on the exact
// editorial copy. A stale selection or one duplicating its paired task fails.
export function availableCvQuestionCandidates(e,s,key){
 const paired=({analysis:'decline',decline:'analysis',syntax1:'syntax2',syntax2:'syntax1'})[key];
 return cvQuestionCandidates(e,s,key).filter(x=>exactKey(x.value)!==exactKey(e.cvProfile?.[s]?.[paired]));
}
export function selectCvQuestion(e,s,key,candidate){
 validateCvProfile(e.cvProfile);
 check(['a','b'].includes(s)&&SELECTABLE_CV_FIELDS.includes(key),'Pregunta vinculada inválida.');
 check(!cvQuestionLocked(e,s,key),'Pregunta bloqueada. Desbloquéala antes de cambiarla.');
 const match=availableCvQuestionCandidates(e,s,key).find(x=>x.value===candidate?.value&&x.start===candidate?.start&&x.end===candidate?.end&&x.fragment===candidate?.fragment);
 check(match,'La evidencia seleccionada ya no está disponible.');
 e.cvProfile[s][key]=match.value;return match;
}
