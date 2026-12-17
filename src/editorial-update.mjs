// Explicit refresh of a copied passage; never changes the bank or old uses.
// Exact literal matching only: no inferred lemma, alignment or answer.
import {clone,words,validateText,validatePassage,isTranslationEligible,documentaryIdentity,passage,passageTitle,validateExam} from './model.mjs';
import {SELECTABLE_CV_FIELDS,setCvQuestionLock} from './pau-cv.mjs';
const ensure=(ok,message)=>{if(!ok)throw Error(message);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const boundary=/[\p{L}\p{M}\p{N}’ʼ᾽']/u;
function literalPositions(text,fragment){
 if(!fragment)return [];
 const matches=[];
 for(let from=0;;){
  const at=text.indexOf(fragment,from);if(at<0)break;
  const end=at+fragment.length;
  if(!boundary.test(text[at-1]||'')&&!boundary.test(text[end]||''))matches.push(at);
  from=at+1;
 }
 return matches;
}
const uniqueLiteral=(oldText,newText,fragment)=>literalPositions(oldText,fragment).length===1&&literalPositions(newText,fragment).length===1;
function indexedWords(text){
 const index=new Map();
 words(text).forEach((w,i)=>{if(!index.has(w.word))index.set(w.word,[]);index.get(w.word).push(i);});
 return index;
}
export function planPassageBankUpdate(old,t){
 validatePassage(old);validateText(t);
 ensure(old.source.id===t.id&&old.source.origin===t.origin,'La ficha de origen no coincide.');
 ensure(isTranslationEligible(t),'La ficha ya no es apta para traducción.');
 // A documentary witness cannot be replaced by another edition, reference,
 // option or transcription simply because a copied identifier coincides.
 if(t.origin!=='own'){
  ensure(documentaryIdentity(old.source)===documentaryIdentity(t)&&['text','author','work','reference','source','pau','genre','teacherReading'].every(k=>same(old.source[k],t[k])),'El testimonio original no coincide con la ficha actual.');
 }
 const next=passage(t),changedText=old.text!==next.text;
 next.glossary=clone(old.glossary);
 if(old.editorialTitle!==undefined)next.editorialTitle=old.editorialTitle;
 const retained=[],removed=[];
 if(!changedText){
  next.marks=clone(old.marks);next.syntax=old.syntax;
  const oldWords=words(old.text);for(const i of old.marks)retained.push({word:oldWords[i].word,from:i,to:i});
 }else{
  const oldWords=words(old.text),before=indexedWords(old.text),after=indexedWords(next.text);
  for(const i of old.marks){
   const w=oldWords[i].word,targets=after.get(w)||[];
   if(before.get(w).length===1&&targets.length===1){next.marks.push(targets[0]);retained.push({word:w,from:i,to:targets[0]});}
   else removed.push({word:w,from:i,reason:targets.length?'ocurrencia ambigua':'forma no localizada'});
  }
  next.marks.sort((a,b)=>a-b);
  if(old.syntax&&uniqueLiteral(old.text,next.text,old.syntax))next.syntax=old.syntax;
 }
 for(const key of ['etym','decline','secondRoot'])if(old[key]&&words(next.text).some(w=>w.word===old[key]))next[key]=old[key];
 if(old.syntaxAlt&&next.text.includes(old.syntaxAlt))next.syntaxAlt=old.syntaxAlt;
 validatePassage(next);
 return {passage:next,changedText,changedSource:!same(old.source,t),retained,removed,removedSyntax:old.syntax&&!next.syntax?old.syntax:'',glossaryCount:old.glossary.length};
}
export function approvePassageBankUpdate(old,t,{confirmed=false,discardUnresolved=false}={}){
 const plan=planPassageBankUpdate(old,t);
 ensure(confirmed===true,'Confirma la revisión de la actualización.');
 ensure((!plan.removed.length&&!plan.removedSyntax)||discardUnresolved===true,'Hay marcas o un fragmento sintáctico que requieren revisión expresa.');
 return plan;
}
const CV_LABELS={analysis:'Análisis morfológico',decline:'Declinación',syntax1:'Sintaxis · alternativa 1',syntax2:'Sintaxis · alternativa 2',etym1:'Étimo 1',etym2:'Étimo 2'};
export function planExamBankUpdate(e,slot,t){
 validateExam(e);ensure(['a','b'].includes(slot)&&e[slot],'Opción de examen inválida.');
 const old=e[slot],plan=planPassageBankUpdate(old,t),next=clone(e),clearedQuestions=[],reviewQuestions=[];
 // Preserve the teacher's displayed title separately from the bank witness.
 if(passageTitle(old)!==passageTitle(plan.passage))plan.passage.editorialTitle=passageTitle(old);
 next[slot]=plan.passage;
 if(plan.changedText&&next.cvProfile){
  const questions=next.cvProfile[slot];
  for(const [key,label] of Object.entries(CV_LABELS)){
   const value=questions[key];if(!value.trim())continue;
   let retain;
   if(key.startsWith('syntax')){
    // Neutral generated questions and manually quoted prompts: every literal
    // quotation must remain unique. Unstructured free prompts require review.
    const fragments=[...value.matchAll(/«([^»]+)»/gu)].map(m=>m[1]);
    retain=!fragments.length||fragments.every(v=>uniqueLiteral(old.text,plan.passage.text,v));
   }else retain=uniqueLiteral(old.text,plan.passage.text,value.trim());
   if(retain)reviewQuestions.push({key,label,value});
   else{
    clearedQuestions.push({key,label,value});
    questions[key]='';
    if(SELECTABLE_CV_FIELDS.includes(key))setCvQuestionLock(next,slot,key,false);
   }
  }
 }
 validateExam(next);
 return {...plan,exam:next,clearedQuestions,reviewQuestions,freeQuestionCount:next.cvProfile?0:next.questions.filter(q=>q.body.trim()).length};
}
export function approveExamBankUpdate(e,slot,t,{confirmed=false,discardUnresolved=false}={}){
 const plan=planExamBankUpdate(e,slot,t);
 ensure(confirmed===true,'Confirma que has revisado el texto, las preguntas y el vocabulario.');
 ensure((!plan.removed.length&&!plan.removedSyntax&&!plan.clearedQuestions.length)||discardUnresolved===true,'Confirma la retirada de las marcas y preguntas sin ancla inequívoca.');
 return plan;
}
