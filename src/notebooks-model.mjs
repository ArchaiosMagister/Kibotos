// An editorial copy never changes its bank witness.
import {clone,id,passage,validatePassage,isTranslationEligible,grammarTagState,grammarTagRanges,TAGS,words,exactKey} from './model.mjs';
export const NOTEBOOK_SCHEMA='kibotos/notebook/v1',NOTEBOOK_BACKUP='kibotos/notebook-backup/v1';
const ensure=(ok,m)=>{if(!ok)throw Error(m);};
const string=(v,n)=>typeof v==='string'&&v.length<=n;
const ident=v=>string(v,400)&&v.trim().length>0;
const date=v=>string(v,40)&&Number.isFinite(Date.parse(v));
const roles=['background','progressive','excluded'];
const BACKGROUND='background';
const validYear=v=>typeof v==='string'&&/^\d{4}-\d{4}$/.test(v)&&Number(v.slice(5))===Number(v.slice(0,4))+1&&Number(v.slice(0,4))>=2000;
const quota=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000;
const validProgram=p=>Array.isArray(p)&&p.length<=TAGS.length&&p.every(x=>x&&TAGS.includes(x.concept)&&roles.includes(x.role)&&(x.target===undefined||quota(x.target)))&&new Set(p.map(x=>x.concept)).size===p.length;
function reviewScope(n){return {course:n.course,academicYear:n.planning?.academicYear||'',program:n.program.map(({concept,role})=>({concept,role}))};}
const scopeKey=s=>JSON.stringify([s.course,s.academicYear,s.program.map(x=>[x.concept,x.role])]);
function stageKeys(p){return [...(p.some(x=>x.role==='background')?[BACKGROUND]:[]),...p.filter(x=>x.role==='progressive').map(x=>x.concept)];}
function validateProgramReview(r){
 ensure(r&&r.schema==='kibotos/program-review/v1'&&r.scope&&['greek1','greek2'].includes(r.scope.course)&&validYear(r.scope.academicYear)&&validProgram(r.scope.program)&&stageKeys(r.scope.program).includes(r.stage)&&string(r.text,200000)&&words(r.text).length&&date(r.checkedAt),'Revisión de programación inválida.');
}
export function setNotebookPlanningYear(n,year){
 ensure(year===''||validYear(year),'Indica un curso académico como 2026-2027.');
 n.planning={backgroundTarget:0,...n.planning,academicYear:year};
}
export function setNotebookStageTarget(n,stage,value){
 ensure(quota(value),'Indica un número entero entre 0 y 1000.');
 if(stage===BACKGROUND){ensure(n.program.some(x=>x.role==='background'),'No hay conceptos de fondo.');n.planning={academicYear:'',...n.planning,backgroundTarget:value};}
 else{const x=n.program.find(x=>x.concept===stage&&x.role==='progressive');ensure(x,'Objetivo no encontrado.');x.target=value;}
}
export function notebookStages(n){
 return stageKeys(n.program).map((key,i)=>({key,index:i,label:key===BACKGROUND?'Fondo':key,target:key===BACKGROUND?n.planning?.backgroundTarget||0:n.program.find(x=>x.concept===key)?.target||0}));
}
// Only explicit assignments are permitted: unassigned is not equivalent to background.
export function inspectProgramStage(n,t,stage,text=t.text){
 const stages=notebookStages(n),index=stages.findIndex(x=>x.key===stage);
 ensure(index>=0,'Selecciona una etapa válida.');
 const permitted=new Set([...n.program.filter(x=>x.role==='background').map(x=>x.concept),...stages.slice(0,index+1).filter(x=>x.key!==BACKGROUND).map(x=>x.key)]);
 const exact=text===t.text, tags=exact?t.tags:[];
 const known=tags.filter(x=>grammarTagState(x)!=='pending'),uncertain=tags.filter(x=>grammarTagState(x)==='pending');
 const distinct=xs=>[...new Set(xs)];
 const focusEvidence=known.filter(x=>x.concept===stage&&grammarTagRanges(text,x)!==null).map(x=>({text:x.evidence,status:grammarTagState(x)}));
 return {exact,blocked:distinct(known.filter(x=>!permitted.has(x.concept)).map(x=>x.concept)),pending:distinct(uncertain.map(x=>x.concept)),focus:stage===BACKGROUND||focusEvidence.length>0,focusEvidence};
}
export function reviewNotebookEntry(n,e,stage,confirmed,now=new Date().toISOString()){
 ensure(confirmed===true&&validYear(n.planning?.academicYear)&&date(now),'Se requiere revisión docente expresa y curso académico.');
 const findings=inspectProgramStage(n,e.passage.source,stage,e.passage.text);
 ensure(!findings.blocked.length,'Hay conceptos fuera de la etapa: '+findings.blocked.join(' · '));
 // The teacher confirms the entire editorial text and, if applicable, the focus.
 // This is a scope review, not ratification of individual grammatical annotations.
 e.programReview={schema:'kibotos/program-review/v1',scope:reviewScope(n),stage,text:e.passage.text,checkedAt:now};
 return e;
}
export function notebookReviewState(n,e){
 const r=e.programReview;if(!r)return 'unreviewed';
 if(!validYear(n.planning?.academicYear)||r.text!==e.passage.text||scopeKey(r.scope)!==scopeKey(reviewScope(n))||!notebookStages(n).some(s=>s.key===r.stage))return 'stale';
 return inspectProgramStage(n,e.passage.source,r.stage,e.passage.text).blocked.length?'stale':'valid';
}
export function notebookProgramProgress(n){
 const stages=notebookStages(n).map(s=>({...s,count:0})),byStage=new Map(stages.map(s=>[s.key,s]));
 let unreviewed=0,stale=0,outOfOrder=0,previous=-1;
 for(const e of n.entries){
  const status=notebookReviewState(n,e);
  if(status==='unreviewed'){unreviewed++;continue;}if(status==='stale'){stale++;continue;}
  const s=byStage.get(e.programReview.stage);s.count++;if(s.index<previous)outOfOrder++;previous=Math.max(previous,s.index);
 }
 return {stages,unreviewed,stale,outOfOrder};
}
function notebookAlreadyContains(n,t){
 return [...n.entries,...n.discarded.map(d=>d.entry)].some(e=>e.passage.source.id===t.id||exactKey(e.passage.source.text)===exactKey(t.text)||exactKey(e.passage.text)===exactKey(t.text));
}
export function notebookProgramCandidates(n,texts,stage){
 ensure(validYear(n.planning?.academicYear),'Selecciona el curso académico.');
 ensure(notebookStages(n).some(s=>s.key===stage),'Selecciona una etapa válida.');
 return texts.filter(t=>isTranslationEligible(t)&&!notebookAlreadyContains(n,t)).map(t=>({t,findings:inspectProgramStage(n,t,stage)})).filter(x=>x.findings.focus&&!x.findings.blocked.length);
}
export function addReviewedNotebookEntry(n,t,stage,confirmed){
 const progress=notebookProgramProgress(n);
 ensure(!progress.unreviewed&&!progress.stale&&!progress.outOfOrder,'Revisa y ordena primero las tarjetas existentes.');
 ensure(notebookProgramCandidates(n,[t],stage).length===1,'La ficha ya existe, está descartada, carece de evidencia del objetivo o contiene conceptos fuera de etapa.');
 const e=notebookEntry(t);reviewNotebookEntry(n,e,stage,confirmed);
 const index=progress.stages.findIndex(s=>s.key===stage),later=n.entries.findIndex(a=>progress.stages.findIndex(s=>s.key===a.programReview.stage)>index);
 const entries=[...n.entries];entries.splice(later<0?entries.length:later,0,e);validateNotebook({...n,entries});n.entries=entries;return e;
}
export function newNotebook(title,course='greek2',lang='es'){
 return validateNotebook({schema:NOTEBOOK_SCHEMA,id:id(),title:String(title).trim(),course,lang,subtitle:'',introduction:'',entries:[],discarded:[],program:[]});
}
export function validateNotebook(n){
 ensure(n?.schema===NOTEBOOK_SCHEMA&&ident(n.id)&&string(n.title,400)&&n.title.trim()&&['greek1','greek2'].includes(n.course)&&['es','va'].includes(n.lang)&&string(n.subtitle,500)&&string(n.introduction,20000),'Cuaderno inválido.');
 ensure(Array.isArray(n.entries)&&Array.isArray(n.discarded)&&n.entries.length+n.discarded.length<=1000,'Demasiadas tarjetas o estructura inválida.');
 const entries=[...n.entries,...n.discarded.map(d=>{ensure(d&&Number.isSafeInteger(d.index)&&d.index>=0&&date(d.discardedAt),'Descarte inválido.');return d.entry;})];
 ensure(new Set(entries.map(e=>e?.id)).size===entries.length,'Tarjeta duplicada.');
 for(const e of entries){
  ensure(e&&ident(e.id)&&string(e.title,500)&&e.title.trim()&&e.passage&&typeof e.passage==='object','Tarjeta inválida.');
  validatePassage(e.passage);
  ensure(Array.isArray(e.questions)&&e.questions.length<=50&&e.questions.every(q=>q&&ident(q.id)&&string(q.prompt,20000)&&q.prompt.trim())&&new Set(e.questions.map(q=>q.id)).size===e.questions.length,'Preguntas inválidas.');
  ensure(string(e.notes,20000),'Notas docentes inválidas.');
  if(e.programReview!==undefined)validateProgramReview(e.programReview);
 }
 ensure(validProgram(n.program),'Programación inválida.');
 if(n.planning!==undefined)ensure(n.planning&&(n.planning.academicYear===''||validYear(n.planning.academicYear))&&quota(n.planning.backgroundTarget),'Curso académico o cuota inválidos.');
 return n;
}
export function notebookEntry(t){
 ensure(isTranslationEligible(t),'Selecciona una ficha de traducción o crea una adaptación propia.');
 return {id:id(),title:t.title,passage:passage(t),questions:[],notes:''};
}
export function addNotebookEntry(n,t){
 const e=notebookEntry(t);validateNotebook({...n,entries:[...n.entries,e]});n.entries.push(e);return e;
}
export function reorderEntry(n,entryId,delta){
 const i=n.entries.findIndex(e=>e.id===entryId);ensure(i>=0&&[-1,1].includes(delta),'Tarjeta no encontrada.');
 const j=i+delta;if(j<0||j>=n.entries.length)return false;
 [n.entries[i],n.entries[j]]=[n.entries[j],n.entries[i]];return true;
}
export function discardEntry(n,entryId,now=new Date().toISOString()){
 const i=n.entries.findIndex(e=>e.id===entryId);ensure(i>=0&&date(now),'Tarjeta no encontrada.');
 const [entry]=n.entries.splice(i,1);n.discarded.push({entry,index:i,discardedAt:now});return entry;
}
export function recoverEntry(n,entryId){
 const i=n.discarded.findIndex(d=>d.entry.id===entryId);ensure(i>=0,'Descarte no encontrado.');
 const [d]=n.discarded.splice(i,1);n.entries.splice(Math.min(d.index,n.entries.length),0,d.entry);return d.entry;
}
export function replaceEntryText(e,text){
 ensure(string(text,200000)&&words(text).length,'El texto debe contener griego.');
 if(e.passage.text===text)return false;
 e.passage.text=text;e.passage.marks=[];e.passage.syntax='';
 // A changed text must not retain automatically assigned lexical evidence.
 // Keep teacher-authored questions/glossary, with explicit UI warning.
 validatePassage(e.passage);return true;
}
export function updateEntryFromBank(e,t){
 ensure(e.passage.source.id===t.id,'La ficha de origen no coincide.');
 const old=e.passage,newPass=passage(t);
 if(old.text!==newPass.text){
  ensure(!old.marks.length&&!old.syntax,'Hay marcas o un fragmento sintáctico que requieren revisión; quítalos antes de actualizar desde el banco.');
 }else{newPass.marks=clone(old.marks);newPass.syntax=old.syntax;}
 newPass.glossary=clone(old.glossary);e.passage=newPass;return e;
}
export function grammarProgramFindings(n,e){
 const same=e.passage.text===e.passage.source.text,found=new Set(same?e.passage.source.tags.filter(t=>grammarTagState(t)!=='pending').map(t=>t.concept):[]);
 return {exact:same,excluded:n.program.filter(x=>x.role==='excluded'&&found.has(x.concept)).map(x=>x.concept),progressive:n.program.filter(x=>x.role==='progressive'&&found.has(x.concept)).map(x=>x.concept)};
}
export function newRevision(n,parentId=null,restoredFrom=null,now=new Date().toISOString()){
 validateNotebook(n);ensure((parentId===null||ident(parentId))&&(restoredFrom===null||ident(restoredFrom))&&date(now),'Revisión inválida.');
 return {id:id(),notebookId:n.id,parentId,restoredFrom,createdAt:now,content:clone(n)};
}
export function validateRevision(r){
 ensure(r&&ident(r.id)&&ident(r.notebookId)&&(r.parentId===null||ident(r.parentId))&&(r.restoredFrom===null||ident(r.restoredFrom))&&date(r.createdAt),'Revisión inválida.');
 validateNotebook(r.content);ensure(r.content.id===r.notebookId,'Revisión de otro cuaderno.');return r;
}
export const notebookHead=r=>({id:r.notebookId,revisionId:r.id,title:r.content.title,course:r.content.course,updatedAt:r.createdAt});
export function validateNotebookBackup(b){
 ensure(b?.schema===NOTEBOOK_BACKUP&&ident(b.notebookId)&&ident(b.headId)&&Array.isArray(b.revisions)&&b.revisions.length>0&&b.revisions.length<=5000&&Array.isArray(b.uses)&&b.uses.length<=5000,'Copia de cuaderno inválida.');
 const seen=new Set();let parent=null;
 for(const r of b.revisions){
  validateRevision(r);ensure(r.notebookId===b.notebookId&&r.parentId===parent&&!seen.has(r.id)&&(r.restoredFrom===null||seen.has(r.restoredFrom)),'Diario incompleto, divergente o alterado.');
  seen.add(r.id);parent=r.id;
 }
 ensure(parent===b.headId,'Cabecera de diario inválida.');
 const uses=new Set();
 for(const u of b.uses){
  ensure(u&&ident(u.id)&&u.notebookId===b.notebookId&&seen.has(u.revisionId)&&date(u.createdAt)&&!uses.has(u.id),'Registro de uso inválido.');uses.add(u.id);
 }
 return b;
}

export function notebookUseIndex(rows){
 const byId=new Map(),byText=new Map();
 const put=(map,key,id)=>{if(!key)return;if(!map.has(key))map.set(key,new Set());map.get(key).add(id);};
 for(const u of rows)for(const e of u.content.entries){
  put(byId,e.passage.source.id,u.id);put(byText,exactKey(e.passage.text),u.id);
 }
 return {byId,byText};
}
export function notebookUseIds(index,t){
 return [...new Set([...(index.byId.get(t.id)||[]),...(index.byText.get(exactKey(t.text))||[])])];
}
