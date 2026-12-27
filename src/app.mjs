import {consult,contrast} from './eulexis.mjs';
import {openAnalysisStore} from './analysis-store.mjs';
import {BACKUP_LIMIT} from './analysis-backup.mjs';
import {makeAnalysisArchive,restoreAnalysisArchive} from './analysis-archive.mjs';
import {annotationUrl,prepareExternalComparison,downloadAnnotationBytes,EXTERNAL_LIMIT} from './external-annotations.mjs';
import {createCorpusUnit,corpusTokens} from './corpus-units.mjs';
import {buildTeacherInventory,searchTeacherForms,teacherConcordance} from './teacher-corpus.mjs';
import {collateTeacherInventory} from './teacher-collation.mjs';
import {teacherBoundaryCandidates} from './teacher-boundary-collation.mjs';
import {prepareTeacherMorphology,morphologyCoverage,morphologyStatus,filterMorphologyRows,morphologyReviewByAuthor,readTeacherLemmaIndex,searchTeacherLemmas,teacherLemmaConcordance,teacherLemmaFeatureGroups,teacherLemmaFrequencies,parseTeacherEtymology,searchTeacherEtymology} from './teacher-morphology.mjs';
import {describeExternalPostag,connectSchoolRules} from './teacher-morphology-record.mjs';
import {unitVersionKey} from './analysis-records.mjs';
import {sha256Text} from './corpus-units.mjs';
import {lookupGlosses,addGlossaryRows,schoolEntry,inspectCVPackage,verifyCVPackage,historicalVocabulary,privateReaderStore,readBankWords,validateTaxonomy,filterConcepts,stateLabel,searchBankGrammar,searchExternalGrammar,searchTeacherGrammar,readTeacherGrammarAudit,ratifiedTag} from './grammar-search.mjs';
import {teacherScopeLabel,verifyTeacherBundle,teacherCorpusGroups,teacherCorpusKey} from './teacher-readings.mjs';
import {cultureDefaults,clearCvSlot,cvProfileErrors,cultureChoices,cvQuestionLocked,setCvQuestionLock,PROFILES} from './pau-cv.mjs';
import {cvQuestionCandidates,regenerateCvQuestion,availableCvQuestionCandidates,selectCvQuestion,rankExamPassages,examPassageComparison,examPassageOverlap} from './exam-selection.mjs';
import {planPassageBankUpdate,planExamBankUpdate,approveExamBankUpdate} from './editorial-update.mjs';
import {createEditorWorkspace} from './workspace-editor.mjs';
import {AUTHORITY_KEY} from './workspace-transition.mjs';
import {makeAcademicArchive,inspectAcademicArchive,ACADEMIC_MAX} from './academic-backup.mjs';
import {makeBankPartial,inspectBankPartial,planBankPartial,applyBankPartial} from './bank-partial.mjs';
import {makeTagExchange,inspectTagExchange,planTagExchange,applyTagExchange} from './tag-exchange.mjs';
import {readTeacherDocx,selectDocxPassage,makeDocxReading} from './teacher-docx.mjs';
import {createDropboxAuth} from './dropbox-auth.mjs';
import {createDropboxTransport} from './dropbox-transport.mjs';
import {openDropboxJournal,syncScope} from './dropbox-journal.mjs';
import {createDropboxSync} from './dropbox-sync.mjs';
import {createAcademicSyncAdapter} from './dropbox-local.mjs';
import * as M from './model.mjs';
import {isIOS,generatePdf,deliverPdf} from './exam-pdf.mjs';
import {examHeader,referenceParts,documentCourse,documentTitle,makeDocx,makeNotebookDocx} from './export-docx.mjs';
import * as N from './notebooks-model.mjs';
import {openNotebooks} from './notebooks-store.mjs';
import {loadWork,libraryPassage} from './library.mjs';
import {providerLabel,sourceAttribution} from './library-source.mjs';
import {normalizeCollectionTitle,changeCollectionMembership} from './collections-model.mjs';
const $=id=>document.getElementById(id);
const app=$('app'),status=$('status');
let state,catalog,page='bank',selected='',filters={query:'',author:'',origin:'',tag:'',difficulty:'',region:'',year:'',session:'',collection:'',teacherCorpus:'',teacherScope:''},workIndex=0,workData=null,range=[0,0],libQuery='',libGroup='',libLimit=120,libEditorial=null,libRangeMode=false,notebookProgramOpen=false,activePass='a',installPrompt=null;
const el=(tag,attrs={},...children)=>{const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(v===null||v===undefined)continue;if(k==='class')n.className=v;else if(k==='text')n.textContent=v;else if(k.startsWith('on'))n.addEventListener(k.slice(2),v);else if(k==='checked'||k==='disabled'||k==='hidden')n[k]=v;else if(k==='value')n.value=v;else n.setAttribute(k,String(v));}for(const c of children.flat(Infinity))if(c!==null&&c!==undefined)n.append(c instanceof Node?c:document.createTextNode(String(c)));return n;};
const div=(cl,...c)=>el('div',{class:cl},...(cl==='meta'?c.flat(Infinity).filter(x=>x!==''&&x!==null&&x!==undefined).map(x=>typeof x==='string'||typeof x==='number'?el('span',{},x):x):c)),panel=(...c)=>div('panel stack',...c),row=(...c)=>div('row',...c);
const h=(n,t)=>el('h'+n,{text:t}),p=(t,cl='')=>el('p',{class:cl,text:t});
const btn=(t,fn,cl='',attrs={})=>el('button',{type:'button',class:cl,onclick:()=>safe(fn),...attrs},t);
const chip=t=>el('span',{class:'chip'},t);
const disclosure=(label,...children)=>el('details',{class:'disclosure'},el('summary',{},label),div('stack',...children));
const field=(label,node,extra='')=>{
 if(node.matches?.('input,textarea,select')&&!node.hasAttribute('aria-label')&&!node.hasAttribute('aria-labelledby'))node.setAttribute('aria-label',label);
 return el('label',{class:'field'+(extra?' '+extra:'')},el('span',{},label),node);
};
const input=(v,fn,attrs={})=>el('input',{...attrs,value:v??'',onchange:e=>safe(()=>fn(e.target.value))});
const textarea=(v,fn,attrs={})=>el('textarea',{...attrs,onchange:e=>safe(()=>fn(e.target.value))},v??'');
const select=(options,v,fn)=>{const n=el('select',{onchange:e=>safe(()=>fn(e.target.value))},options.map(x=>el('option',{value:x[0]},x[1])));n.value=v??'';return n;};
const tagLabel={own:'Propio',library:'Biblioteca',pau:'PAU',teacher:'Lectura docente'};
const typeLabel={partial:'Examen parcial',final:'Examen final',review:'Repaso'};
let delayedStatus=null;
const say=(t,error=false)=>{
 if(!error&&workspace.status().failed){delayedStatus=null;status.textContent='No se ha confirmado el guardado: '+(workspace.status().error||'error de almacenamiento');status.className='status-error';return;}
 if(!error&&workspace.status().pending){delayedStatus=t;status.textContent='Guardando cambios…';status.className='';return;}
 delayedStatus=null;status.textContent=t;status.className=error?'status-error':'';
};
async function safe(fn){try{await fn();if(workspace.status().pending)await workspace.flush();}catch(e){say(e.message||String(e),true);}}
// K06c: IndexedDB is the only writable academic store. The old JSON
// is a migration source and a recovery copy, never a fallback writer.
const workspaceChannel=typeof BroadcastChannel==='function'?new BroadcastChannel('kibotos-workspace-revisions-v2'):null;
const workspace=createEditorWorkspace(localStorage,navigator.locks,{channel:workspaceChannel,onChange:renderWorkspaceStatus});
function renderWorkspaceStatus(){
 const target=$('workspace-status');if(!target)return;
 const s=workspace.status();target.replaceChildren();target.hidden=s.editable&&!s.hasRejected&&!s.pending;
 target.classList.toggle('saving-only',!!s.pending&&!s.failed&&!s.hasRejected&&!s.conflict);
 if(s.failed){delayedStatus=null;status.textContent='No se ha confirmado el guardado: '+(s.error||'error de almacenamiento');status.className='status-error';}
 else if(!s.pending&&delayedStatus!==null&&!s.conflict){const done=delayedStatus;delayedStatus=null;status.textContent=done;status.className='';}
 if(target.hidden)return;
 const message=s.failed?'Hay un guardado fallido. Descarga el intento antes de recuperar la edición.':s.pending?'Guardando cambios en IndexedDB…':!s.supported?'Este navegador no dispone de bloqueo seguro de escritura. Banco y exámenes en sólo lectura.':s.conflict?'Los datos locales han cambiado. No se sobrescribirán desde esta pestaña.':s.owned?'Hay un intento de guardado pendiente de recuperar.':'Banco y exámenes en sólo lectura: otra pestaña puede estar editando.';
 target.append(p(message),row(s.supported&&!s.editable&&!s.pending?btn('Recuperar edición',recoverWorkspaceEdition,'primary'):null,s.hasRejected?btn('Descargar intento no guardado',()=>download('Kibotos-intento-no-guardado.json',workspace.rejected())):null,s.hasRejected&&!s.failed?btn('Descartar intento',()=>{if(confirm('¿Descartar sólo la copia del intento de guardado?'))workspace.clearRejected();}):null,s.conflict?btn('Descargar datos guardados en IndexedDB',downloadDurableRecovery):null));
}
async function downloadDurableRecovery(){
 const saved=await workspace.durableRecovery();
 if(!saved)throw Error('No hay un espacio IndexedDB que recuperar.');
 download('Kibotos-IndexedDB-recuperacion.json',JSON.stringify(saved,null,2));
}
let recoveringEdition=false;
async function recoverWorkspaceEdition(){
 if(recoveringEdition)return;
 if(!confirm('¿Recargar el banco y los exámenes guardados en el dispositivo? Los campos aún sin guardar de esta pestaña no se incorporarán automáticamente. Descarga antes el intento no guardado, si lo necesitas.'))return;
 recoveringEdition=true;
 try{
 // WebKit can release the previous tab’s Web Lock shortly after page close.
 let acquired=false;
 for(const delay of [0,50,100,200,400,800]){
  if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
  acquired=await workspace.acquire();
  if(acquired)break;
 }
 if(!acquired){say('Cierra la otra pestaña de edición y vuelve a intentarlo.',true);return;}
 const current=await workspace.read();
 if(current)state=current;
 else if(state&&state.texts.length){throw Error('No hay banco guardado. Recarga Kibotos para iniciar un espacio nuevo.');}
 else {location.reload();return;}
 bankDraft=null;selected='';render();say('Edición recuperada.');
 }finally{recoveringEdition=false;}
}
window.addEventListener('storage',e=>{if(e.key===M.KEY||e.key===AUTHORITY_KEY||e.key===null)void workspace.observe();});
window.addEventListener('focus',()=>void workspace.observe());
window.addEventListener('pagehide',()=>{void workspace.close();});
window.addEventListener('pageshow',e=>{if(e.persisted){workspace.observe();renderWorkspaceStatus();}});
function store(next){state=workspace.write(next);}
function mutate(fn,redraw=true){if(academicOperation)throw Error('Termina la operación académica antes de editar el banco.');const next=M.clone(state);fn(next);store(next);if(redraw)render();else if(page==='exam')refreshPreview();say('Guardado en este dispositivo.');}
function nav(p){page=p;location.hash=p;render();if(p==='bank')safe(async()=>{await refreshNotebookUsed();if(page==='bank'&&bankList?.isConnected)renderBankList();});}
function render(){if(!state)return;for(const b of document.querySelectorAll('nav button')){if(b.dataset.page===page)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}app.replaceChildren();({bank:renderBank,library:renderLibrary,exam:renderExam,notebooks:renderNotebooks,lexicon:renderLexicon,history:renderHistory}[page]||renderBank)();app.setAttribute('aria-busy','false');}
function download(name,data,type='application/json'){const url=URL.createObjectURL(new Blob([data],{type})),a=el('a',{href:url,download:name});document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function pickFile(handler){const i=el('input',{type:'file',accept:'.json,.examen,application/json',onchange:()=>safe(async()=>{if(i.files[0]){if(i.files[0].size>BACKUP_LIMIT)throw Error('Archivo demasiado grande.');await handler(JSON.parse(await i.files[0].text()));}})});i.click();}
let notebookUsed=N.notebookUseIndex([]);
async function refreshNotebookUsed(){notebookUsed=await withNotebooks(s=>s.useIndex());return notebookUsed;}
function academicUseCount(t){return M.usesOf(state,t).length+N.notebookUseIds(notebookUsed,t).length;}
const unique=a=>[...new Set(a.filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b),'es'));
function setFilter(k,v){filters[k]=v;bankOffset=0;bankReveal=false;renderBankList();}
let bankList,bankDetail,bankWitnesses,bankDraft=null,bankOffset=0,bankReveal=false;
const BANK_PAGE_SIZE=80;
function bankDraftDirty(){return !!bankDraft&&JSON.stringify(bankDraft.value)!==bankDraft.initial;}
function selectBank(id){
 if(bankDraft&&bankDraft.key!==id){
  if(bankDraftDirty()&&!confirm('Hay cambios sin guardar en la ficha. ¿Descartarlos y cambiar de ficha?'))return false;
  bankDraft=null;
 }
 selected=id;bankReveal=true;return true;
}
function bankInput(value,fn,attrs={}){return input(value,fn,{...attrs,oninput:e=>fn(e.target.value)});}
function bankArea(value,fn,attrs={}){return textarea(value,fn,{...attrs,oninput:e=>fn(e.target.value)});}
const relations={attr:'Atributo',root:'Núcleo de la oración',det:'Determinante',nsubj:'Sujeto',obj:'Objeto directo',iobj:'Objeto indirecto',case:'Marca de caso',obl:'Complemento oblicuo',nmod:'Modificador nominal',advmod:'Modificador adverbial',advcl:'Subordinada adverbial',conj:'Miembro coordinado',cc:'Nexo coordinante',mark:'Nexo subordinante',xcomp:'Complemento predicativo o no personal',cop:'Cópula',nummod:'Modificador numeral',discourse:'Partícula discursiva',dep:'Dependencia sin clasificar',vocative:'Vocativo',acl:'Subordinada adjetiva',amod:'Adyacente adjetival',appos:'Aposición',ccomp:'Subordinada completiva',csubj:'Sujeto oracional',aux:'Auxiliar',parataxis:'Yuxtaposición'};
let publicReadings,publicIndex=0;
const lastReadingByAuthor=new Map();
async function openGreekCorpus(source=null,position=0,host=null){
 if(!publicReadings){
  const res=await fetch('data/greek-corpus.json');
  if(!res.ok)throw Error('No se pudo cargar el corpus griego.');
  const data=await res.json();
  if(data.length!==43)throw Error('Corpus incompleto.');
  publicReadings=data.map(({analysis,...values},i)=>({text:M.makeText({...values,id:'kibotos-grc-'+i}),analysis}));
 }
 const all=publicReadings;
 let index=source?all.findIndex(x=>x.text.text===source.text):-1;
 if(source&&index<0)return openWordReader(source,corpusTokens(source.text),position);
 if(index<0)index=publicIndex;
 const dialog=el(host?'section':'dialog',{class:'panel corpus-view','aria-label':'Corpus griego'}),body=div('stack');
 let syncIndex=()=>{};
 const groups=new Map();
 all.forEach(({text:t},i)=>{
  if(!groups.has(t.author))groups.set(t.author,[]);
  groups.get(t.author).push(i);
 });
 const last=host?lastReadingByAuthor:new Map(lastReadingByAuthor);
 const authors=el('div',{class:'corpus-authors',role:'group','aria-label':'Autor del pasaje'});
 for(const [name,ids] of groups){
  authors.append(btn(name,()=>draw(last.get(name)??ids[0],0),'',{'data-author':name}));
 }
 const menu=select([],null,v=>draw(Number(v),0));
 const work=el('span',{class:'muted'});
 dialog.append(row(h(2,'Corpus griego · 43 pasajes'),host?null:btn('Cerrar',()=>dialog.close())),authors,work,field('Pasaje',menu),body);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 function draw(i,start){
  const {author}=all[i].text,ids=groups.get(author),at=ids.indexOf(i);
  if(!menu.options.length||author!==all[index].text.author){
   for(const b of authors.children)b.setAttribute('aria-pressed',String(b.dataset.author===author));
   menu.replaceChildren(...ids.map(id=>{
    const {reference,text}=all[id].text;
    return el('option',{value:String(id)},reference+' · '+text.split(/\s+/u).slice(0,5).join(' ')+'…');
   }));
  }
  work.textContent=all[i].text.work+' · '+(at+1)+' de '+ids.length;
  last.set(author,i);
  index=i;menu.value=String(i);
  if(host){
   publicIndex=i;
   syncIndex(i);
  }
  const {text:t,analysis:a}=all[i],tokens=M.words(t.text),detail=div('stack'),line=el('p',{lang:'grc',class:'greek bank-greek corpus-line'});
  const renderWeight=n=>n<.005?'<1 %':n>=.995?'>99 %':Math.round(n*100)+' %';
  const jump=j=>btn(tokens[j].word+' · '+(j+1),()=>focus(j),'', {lang:'grc'});
  const buttons=tokens.map((w,j)=>btn(w.word,()=>focus(j),'word',{'aria-label':w.word+' · '+(j+1)}));
  let end=0;
  tokens.forEach((w,j)=>{line.append(t.text.slice(end,w.start),buttons[j]);end=w.end;});
  line.append(t.text.slice(end));
  function focus(j){
   const r=a[j],children=[];
   buttons.forEach((b,k)=>{
    b.setAttribute('aria-pressed',String(k===j));
    b.classList.toggle('governor',k===r.h);
    if(a[k].h===j)children.push(row(jump(k),relations[a[k].r]||a[k].r));
   });
   const reading=([lemma,tag,weight])=>div('item',row(el('strong',{lang:'grc',class:'greek'},lemma),r.m.length>1?chip(renderWeight(weight)):null),p(describeExternalPostag(tag).join(' · ')));
   detail.replaceChildren(row(btn('Anterior',()=>focus(j-1),'',{disabled:!j}),el('strong',{class:'greek',lang:'grc'},tokens[j].word),chip((j+1)+' / '+a.length),btn('Siguiente',()=>focus(j+1),'',{disabled:j===a.length-1})),
    h(3,r.contextual?'Morfología · lectura contextual':r.editorial?'Morfología · propuesta editorial':'Morfología · Eulexis'),reading(r.m[0]),lexiconPanel(tokens[j].word,t.text,tokens[j].start),
    ...(r.m.length>1?[disclosure('Otras lecturas ('+(r.m.length-1)+')',...r.m.slice(1).map(reading))]:[]),
    h(3,r.contextual?'Sintaxis · lectura contextual':'Sintaxis probable'),row(relations[r.r]||r.r,r.contextual?null:chip(renderWeight(r.p)),r.h>=0?['Depende de',jump(r.h)]:null),
    ...(r.other?.length?[disclosure('Otras hipótesis sintácticas',...r.other.map(([head,rel,weight])=>row(relations[rel]||rel,chip(renderWeight(weight)),head>=0?jump(head):null)))]:[]),
    ...(children.length?[disclosure('Dependientes ('+children.length+')',...children)]:[]),
    r.contextual?p(r.r==='amod'?'Concuerda en género, número y caso con '+tokens[r.h].word+'.':'Lectura editorial de este pasaje.','muted'):p('Pesos relativos del modelo, sin calibrar. Las propuestas requieren revisión.','muted'));
   const node=buttons[j];
   if(node.offsetTop<line.scrollTop||node.offsetTop+node.offsetHeight>line.scrollTop+line.clientHeight)line.scrollTop=node.offsetTop-line.clientHeight/3;
  }
  const action=fn=>async()=>{if(bankDraftDirty())throw Error('Guarda primero los cambios de la ficha.');if(!host)dialog.close();await fn();};
  const save=items=>action(()=>{
   requireSavedAcademic();
   let id;
   mutate(s=>{for(const entry of items){
    const x=entry.text,prior=M.findImportDuplicate(s.texts,x);
    const item=prior||M.addText(s,M.makeText({...x,id:M.id()}));
    if(x===t)id=item.id;
   }},false);
   for(const k of Object.keys(filters))filters[k]='';
   bankDraft=null;selected=id;bankReveal=true;render();
  });
  body.replaceChildren(row(btn('Pasaje anterior',()=>draw(ids[at-1],0),'',{disabled:at===0}),btn('Pasaje siguiente',()=>draw(ids[at+1],0),'',{disabled:at===ids.length-1})),
   line,detail,row(btn('Usar como A',action(()=>toExam(t,'a')),'primary'),btn('Usar como B',action(()=>toExam(t,'b'))),btn('Añadir a cuaderno',action(()=>addToNotebook(t))),btn('Abrir en mi banco',save([all[i]]))),
   disclosure('Corpus y fuentes',btn('Añadir los 43 a mi banco',save(all)),p(t.source.edition+' · '+t.source.attribution),row(el('a',{href:t.source.url,target:'_blank',rel:'noopener'},'Edición TEI'),el('a',{href:t.source.license,target:'_blank',rel:'noopener'},'CC BY-SA 4.0')),p('Análisis precalculado con Eulexis y estadísticas de UD Ancient Greek Perseus (CC BY-NC-SA 2.5).'),el('a',{href:'docs/FUENTES-Y-PRIVACIDAD.md',target:'_blank',rel:'noopener'},'Método y atribuciones')));
  focus(start);dialog.scrollTop=0;
 }
 if(host){
  if(!host.isConnected)return;
  host.replaceChildren(dialog);
  if(!state.texts.length){
   const list=host.closest('.bank-layout').querySelector('.list');
   const entries=all.map(({text:t},i)=>{
    const start=t.text.split(/\s+/u).slice(0,4).join(' ')+'…';
    const button=btn(t.reference,()=>{
     draw(i,0);
     if(matchMedia('(max-width:719px)').matches)dialog.scrollIntoView({block:'start'});
    },'',{'data-reading':i,'aria-label':t.title+' · '+start});
    button.append(el('span',{lang:'grc',class:'greek'},start));
    return button;
   });
   const sections=[...groups].map(([author,ids])=>{
    const section=el('details',{class:'reading-group'},el('summary',{},author),div('reading-items',...ids.map(id=>entries[id])));
    return {section,ids,author};
   });
   const count=p('43 de 43 pasajes','muted');
   const search=el('input',{type:'search',placeholder:'Autor, pasaje…'});
   const filtered=()=>Boolean(search.value.trim());
   const expand=author=>{
    for(const g of sections)g.section.open=g.author===author;
   };
   for(const g of sections)g.section.addEventListener('toggle',()=>{
    if(g.section.open&&!filtered())expand(g.author);
   });
   syncIndex=i=>{
    entries.forEach((b,j)=>b.setAttribute('aria-current',String(j===i)));
    if(!filtered())expand(all[i].text.author);
    const active=entries[i];
    if(active.offsetParent){
     const pane=active.parentElement,r=active.getBoundingClientRect(),box=pane.getBoundingClientRect();
     if(r.top<box.top||r.bottom>box.bottom)pane.scrollTop+=r.top-box.top-pane.clientHeight/2;
    }
   };
   search.oninput=()=>{
    const found=new Set(M.queryTexts(all.map(x=>x.text),{query:search.value}).map(t=>t.id));
    entries.forEach((b,i)=>b.hidden=!found.has(all[i].text.id));
    for(const g of sections){
     g.section.hidden=g.ids.every(id=>entries[id].hidden);
     g.section.open=!g.section.hidden;
    }
    if(!filtered())expand(all[index].text.author);
    count.textContent=found.size+' de 43 pasajes';
    list.scrollTop=0;
   };
   list.classList.add('reading-index');
   list.replaceChildren(field('Buscar en el corpus',search),count,...sections.map(g=>g.section));
  }
 }else{document.body.append(dialog);dialog.showModal();}
 draw(index,position);
}

function renderBank(){
 const search=field('Buscar',el('input',{type:'search',placeholder:'Autor, griego, título…',value:filters.query,oninput:e=>{filters.query=e.target.value;bankOffset=0;bankReveal=false;renderBankList();}}));
 const fields=[field('Autor',select([['','Todos'],...unique(state.texts.map(t=>t.author)).map(x=>[x,x])],filters.author,v=>setFilter('author',v))),field('Procedencia',select([['','Todas'],...Object.entries(tagLabel).filter(([k])=>state.texts.some(t=>t.origin===k))],filters.origin,v=>{filters.origin=v;if(v!=='teacher'){filters.teacherCorpus='';filters.teacherScope='';}bankOffset=0;bankReveal=false;render();})),field('Gramática',select([['','Todas'],...M.TAGS.map(t=>[t,t])],filters.tag,v=>setFilter('tag',v)),'wide-select'),field('Dificultad',select([['','Todas'],['?','Sin revisar'],['B','Básica'],['M','Media'],['A','Alta']],filters.difficulty,v=>setFilter('difficulty',v))),field('Colección',select([['','Todas'],...state.collections.map(c=>[c.id,c.title])],filters.collection,v=>setFilter('collection',v)))];
 bankList=div('list');bankDetail=div('stack');
 const groups=teacherCorpusGroups(state.texts);
 if(groups.length){
  fields.push(field('Corpus docente',select([['','Todos'],...groups.map(g=>[g.key,g.author+' · '+g.work])],filters.teacherCorpus,v=>{filters.teacherCorpus=v;if(v)filters.origin='teacher';else filters.teacherScope='';bankOffset=0;bankReveal=false;render();})));
  fields.push(field('Ámbito docente',select([['','Todos'],['translation-candidate','Traducción'],['context-with-translation','Contexto traducido'],['mixed-context-and-reading','Original mixto']],filters.teacherScope,v=>setFilter('teacherScope',v))));
 }
 const importReadings=()=>pickFile(async data=>{if(/^kibotos\/cv-2027\/v/.test(data?.schema))return showTeacherCorpusImport(await verifyCVPackage(data),data);return showTeacherCorpusImport(data);});
 const more=disclosure('Más opciones del banco',row(...(groups.length?[btn('Cotejar convocatorias',showPauInventory)]:[]),btn('Crear colección',newCollection),btn('Copias parciales',showBankPartial),btn('Importar Word',pickTeacherDocx),btn('Importar lecturas docentes',importReadings),!state.texts.length?btn('Abrir Biblioteca',()=>nav('library')):null,state.texts.some(t=>t.origin==='library'&&!t.tags.length&&t.difficulty==='?')?btn('Retirar fichas iniciales',showLegacyExamples):null));
 app.append(div('section-heading',h(1,'Banco de textos'),row(selected?btn('Corpus griego · 43',()=>{if(selectBank(''))render();}):null,btn('Nuevo texto',()=>{if(selectBank('new'))render();},'primary'),btn('Buscador gramatical',()=>showGrammarSearch()))),
  div('split bank-layout'+(!state.texts.length&&selected==='new'?' bank-empty-new':''),panel(groups.length?teacherCorpusPanel(groups):null,state.texts.length?search:null,state.texts.length?disclosure('Filtros',div('filters',fields),btn('Limpiar filtros',()=>{for(const k of Object.keys(filters))filters[k]='';bankOffset=0;bankReveal=false;render();})):null,bankList,more),bankDetail));
 renderBankList();renderBankDetail();
}
function teacherCorpusPanel(groups){
 const totals=groups.reduce((a,g)=>({originals:a.originals+g.originals,candidates:a.candidates+g.candidates,extracts:a.extracts+g.extracts}),{originals:0,candidates:0,extracts:0});
 const selectCorpus=(key,scope)=>{
  for(const k of Object.keys(filters))filters[k]='';
  filters.origin='teacher';filters.teacherCorpus=key;filters.teacherScope=scope;
  bankOffset=0;bankReveal=false;render();
 };
 return div('stack',row(el('strong',{},'Corpus docente · CV 2027'),chip(totals.originals+' originales'),chip(totals.candidates+' candidatos')),
  row(btn('Corpus completo',()=>selectCorpus('',''),filters.origin==='teacher'&&!filters.teacherScope?'primary':''),btn('Sólo traducción',()=>selectCorpus('','translation-candidate'),filters.teacherScope==='translation-candidate'&&!filters.teacherCorpus?'primary':'')),
  disclosure('Obras del corpus',...groups.map(g=>div('item',row(btn(g.author+' · '+g.work,()=>selectCorpus(g.key,'')),btn('Traducción ('+g.candidates+')',()=>selectCorpus(g.key,'translation-candidate'))),p(g.originals+' originales · '+g.context+' contextos · '+g.mixed+' mixtos · '+g.extracts+' extractos','muted'),g.unanchored?p(g.unanchored+' fichas sin ancla de párrafo; conserva el testimonio de origen.','muted'):null))),
  p('Selección de tu edición docente. No es una certificación independiente del repertorio oficial.','muted'));
}
async function showTeacherCorpusImport(raw,pack=null){
 if(bankDraftDirty())throw Error('Guarda o descarta los cambios de la ficha antes de importar.');
 requireSavedAcademic();workspace.assertWritable();
 const bundle=await verifyTeacherBundle(raw),snapshot=await workspace.flush();
 requireSavedAcademic();await workspace.assertSnapshot(snapshot.revision);
 const initial=state,draft=M.clone(snapshot.state),report=M.importTeacherReadings(draft,bundle),groups=teacherCorpusGroups(draft.texts.filter(t=>t.teacherReading?.document.id===bundle.document.id));
 const inventory=pack?await buildTeacherInventory(draft.texts.filter(t=>t.teacherReading?.document.id===bundle.document.id)):null;
 const stats=pack?await inspectCVPackage(pack,inventory):null;
 const progress=p('','notice');
 const replace=pack&&(localStorage.getItem(vocabularyKey)!==null||readerOverlay.present());
 const include=el('input',{type:'checkbox'});
 const d=el('dialog',{class:'panel',style:'width:min(760px,95vw);max-height:90vh;overflow:auto'});
 let busy=false;
 const cancel=btn('Cancelar',()=>{if(!busy)d.close();});
 const apply=btn(pack?'Instalar corpus':'Incorporar lecturas',async()=>{
  if(busy)return;requireSavedAcademic();workspace.assertWritable();busy=true;apply.disabled=true;cancel.disabled=true;
  try{
   await workspace.assertSnapshot(snapshot.revision);
   if(state!==initial)throw Error('El banco ha cambiado; repite la revisión.');
   const extras=pack&&include.checked;
   if(pack){
    progress.textContent='Verificando y fusionando análisis…';
    const db=await openAnalysisStore();
    try{await db.importBackup(pack.analysis,{acceptReviews:false});}finally{db.close();}
    progress.textContent='Análisis guardados. Si se interrumpe la carga, puedes repetirla sin duplicar fichas.';
    await workspace.assertSnapshot(snapshot.revision);
    if(state!==initial||bankDraftDirty())throw Error('Ha cambiado el banco. Repite la importación.');
   }
   if(report.added){store(draft);await workspace.flush();}
   let warning='';
   if(pack){
    try{
     if(extras||!readerOverlay.present())readerOverlay.save(pack.proposals,inventory);
     if(extras||localStorage.getItem(vocabularyKey)===null)localStorage.setItem(vocabularyKey,JSON.stringify(pack.vocabulary));
    }catch{warning=' No se completó el guardado de propuestas y vocabulario. Comprueba el espacio disponible y repite la carga.';}
   }

   for(const k of Object.keys(filters))filters[k]='';filters.origin='teacher';selected='';bankDraft=null;bankOffset=0;bankReveal=false;
   d.close();nav('bank');say(report.added+' lecturas añadidas; '+report.existing+' ya presentes.'+(pack?(replace&&!extras?' Se conservaron los datos privados previos.':' Corpus instalado.')+warning:' Originales intactos.'),!!warning);
  }finally{busy=false;apply.disabled=false;cancel.disabled=false;}
 },'primary',{disabled:!pack&&!report.added});
 d.append(row(h(2,'Revisar corpus docente'),cancel),p(bundle.document.filename+' · '+bundle.document.profile,'muted'),p(report.added+' nuevas · '+report.existing+' existentes · '+report.candidates+' candidatas de traducción'),
  ...(pack?[p('Paquete PAU CV 2027 · '+stats.total+' apariciones de traducción · '+stats.external+' anotaciones externas · '+stats.privateCount+' propuestas de IA · '+stats.vocabularyCount+' entradas históricas.'),
   ...(replace?[el('label',{},include,' Sustituir las propuestas privadas y el vocabulario de 2020–2021 por los del paquete')]:[]),progress]:[]),
  ...groups.map(g=>panel(h(3,g.author+' · '+g.work),p(g.originals+' originales · '+g.candidates+' candidatos · '+g.context+' contextos · '+g.mixed+' mixtos · '+g.extracts+' extractos'))),
  p('Los originales y las referencias se conservan íntegros. Los contextos traducidos y los originales mixtos no son seleccionables como traducción; los extractos se verifican contra su párrafo original. El archivo se importa sólo al dispositivo.','notice'),
  apply);
 d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
}
async function showLegacyExamples(){
 requireSavedAcademic();workspace.assertWritable();
 const initial=state,examples=[];
 for(const w of catalog.filter(x=>x.local&&x.seed!==false)){
  const data=await loadWork(w,{remember:false});for(const part of data.parts.slice(0,2))examples.push(libraryPassage(w,[part],data.license));
 }
 const current=await captureAcademic();
 if(state!==initial||JSON.stringify(current.saved)!==JSON.stringify(initial))throw Error('El banco ha cambiado; repite la operación.');
 const candidates=M.legacyExampleCandidates(current.saved,examples,current.notebooks);
 const d=el('dialog',{class:'panel',style:'width:min(650px,95vw)'});
 let prior=false;const picked=new Set(),apply=btn('Retirar seleccionadas',async()=>{
  requireSavedAcademic();workspace.assertWritable();
  if(!prior||!picked.size||state!==initial)throw Error('La selección o el banco han cambiado.');
  await workspace.assertSnapshot(current.revision);
  const latest=await withNotebooks(db=>db.exportAll());
  await workspace.assertSnapshot(current.revision);
  if(state!==initial)throw Error('El banco ha cambiado.');
  const allowed=new Set(M.legacyExampleCandidates(state,examples,latest).map(t=>t.id));
  if([...picked].some(id=>!allowed.has(id)))throw Error('Alguna ficha ya no puede retirarse. Vuelve a revisar la selección.');
  if(!confirm('¿Retirar únicamente las '+picked.size+' fichas seleccionadas del banco?'))return;
  mutate(s=>{s.texts=s.texts.filter(t=>!picked.has(t.id));},false);
  if(picked.has(selected)){selected='';bankDraft=null;}d.close();render();say('Fichas retiradas. Exámenes y cuadernos conservados.');
 },'danger',{disabled:true});
 const update=()=>apply.disabled=!prior||!picked.size;
 d.append(row(h(2,'Retirar fichas iniciales'),btn('Cerrar',()=>d.close())),p('Sólo se muestran coincidencias exactas con las antiguas fichas de muestra, sin cambios ni vínculos a documentos o colecciones. No se puede distinguir una incorporación manual idéntica. Elige expresamente qué retirar.','muted'));
 if(candidates.length)d.append(...candidates.map(t=>el('label',{class:'row'},el('input',{type:'checkbox',style:'width:auto',onchange:e=>{if(e.target.checked)picked.add(t.id);else picked.delete(t.id);update();}}),t.title)),btn('Descargar copia académica previa',()=>{download('Kibotos-antes-de-retirar.zip',current.blob,'application/zip');prior=true;update();}),apply);
 else d.append(p('No hay fichas iniciales que puedan retirarse con seguridad.'));
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
}
function filteredBank(s=state){
 const members=filters.collection?new Set(s.collections.find(c=>c.id===filters.collection)?.members||[]):null;
 return M.queryTexts(s.texts,filters).filter(t=>(!filters.region||t.pau?.region===filters.region)&&(!filters.year||String(t.pau?.year)===filters.year)&&(!filters.session||t.pau?.session===filters.session)&&(!members||members.has(t.id))&&(!filters.teacherCorpus||teacherCorpusKey(t)===filters.teacherCorpus)&&(!filters.teacherScope||t.teacherReading?.scope===filters.teacherScope));
}
function renderBankList(){
 if(!state.texts.length)return;
 const found=filteredBank();
 bankWitnesses=M.witnessGroups(state.texts);
 if(bankReveal){const index=found.findIndex(t=>t.id===selected);if(index>=0)bankOffset=Math.floor(index/BANK_PAGE_SIZE)*BANK_PAGE_SIZE;bankReveal=false;}
 bankOffset=Math.min(bankOffset,Math.max(0,Math.floor((found.length-1)/BANK_PAGE_SIZE)*BANK_PAGE_SIZE));
 bankList.replaceChildren(p(found.length+' de '+state.texts.length+' fichas','muted'));
 if(found.length>BANK_PAGE_SIZE)bankList.append(row(btn('Página anterior',()=>{bankOffset=Math.max(0,bankOffset-BANK_PAGE_SIZE);renderBankList();},'',{disabled:bankOffset===0}),chip((bankOffset+1)+'–'+Math.min(bankOffset+BANK_PAGE_SIZE,found.length)+' de '+found.length),btn('Página siguiente',()=>{bankOffset+=BANK_PAGE_SIZE;renderBankList();},'',{disabled:bankOffset+BANK_PAGE_SIZE>=found.length})));
 const savedGroups=new Map();
 for(const t of found.slice(bankOffset,bankOffset+BANK_PAGE_SIZE)){const related=bankWitnesses.related(t);const n=div('item'+(selected===t.id?' selected':''),btn(t.title,()=>{if(selectBank(t.id))render();}),div('meta',chip(tagLabel[t.origin]),t.author,t.reference,chip(t.difficulty==='?'?'Sin revisar':t.difficulty),t.teacherReading?chip(teacherScopeLabel(t.teacherReading.scope)):null,related.literal.length?chip('Coincidencia literal'):null,related.variants.length?chip('Variante posible'):null,academicUseCount(t)?chip('Utilizado'):null),p(t.text,'greek'));
  if(t.origin!=='library'||!t.source?.attribution?.includes('Selección y cortes de Kibōtos')){bankList.append(n);continue;}
  if(!savedGroups.has(t.author)){
   const group=el('details',{class:'reading-group saved-readings',name:'saved-corpus'},el('summary',{},t.author),div('reading-items'));
   savedGroups.set(t.author,group);bankList.append(group);
  }
  const group=savedGroups.get(t.author);
  if(selected===t.id||(!selected&&savedGroups.size===1))group.open=true;
  group.lastElementChild.append(n);
 }
 if(!found.length)bankList.append(p('No hay coincidencias.','muted'));
}
async function exportBankPartial(scope,ids,exchange=false){
 requireSavedAcademic();const snapshot=await workspace.flush();await workspace.assertSnapshot(snapshot.revision);
 const wanted=new Set(ids),rows=snapshot.state.texts.filter(t=>wanted.has(t.id));
 if(!rows.length||rows.length!==wanted.size)throw Error('La selección ha cambiado o está vacía.');
 const bundle=exchange?await makeTagExchange(rows,scope):await makeBankPartial(rows,scope);
 requireSavedAcademic();await workspace.assertSnapshot(snapshot.revision);
 download('Kibotos-'+(exchange?'etiquetas':'banco')+'-'+scope+'-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(bundle,null,2));
 say(rows.length+' fichas exportadas.');
}
function showBankPartial(){
 requireSavedAcademic();
 const initial=state,all=initial.texts,found=filteredBank(initial),picked=new Set(found.some(t=>t.id===selected)?[selected]:[]);
 let offset=0;
 const d=el('dialog',{class:'panel',style:'width:min(720px,95vw);max-height:90vh;overflow:auto'}),list=div('list'),counter=p('','muted');
 const exportRows=async(scope,rows,exchange=false)=>{
  if(state!==initial)throw Error('El banco ha cambiado; abre de nuevo las copias parciales.');
  await exportBankPartial(scope,rows.map(t=>t.id),exchange);
 };
 const selectedButton=btn('Exportar selección',()=>exportRows('selected',all.filter(t=>picked.has(t.id))),'primary');
 const exchangeButton=btn('Intercambio de etiquetas · selección',()=>exportRows('selected',all.filter(t=>picked.has(t.id)),true));
 function update(){counter.textContent=picked.size+' seleccionadas · '+found.length+' filtradas';selectedButton.disabled=!picked.size;exchangeButton.disabled=!picked.size;}
 function draw(){
  list.replaceChildren(...found.slice(offset,offset+BANK_PAGE_SIZE).map(t=>el('label',{class:'item'},row(el('input',{type:'checkbox',style:'width:auto',checked:picked.has(t.id),onchange:e=>{if(e.target.checked)picked.add(t.id);else picked.delete(t.id);update();}}),t.title),div('meta',t.author,t.reference,tagLabel[t.origin]))));
  if(found.length>BANK_PAGE_SIZE)list.append(row(btn('Anterior',()=>{offset=Math.max(0,offset-BANK_PAGE_SIZE);draw();},'',{disabled:offset===0}),chip((offset+1)+'–'+Math.min(offset+BANK_PAGE_SIZE,found.length)+' de '+found.length),btn('Siguiente',()=>{offset+=BANK_PAGE_SIZE;draw();},'',{disabled:offset+BANK_PAGE_SIZE>=found.length})));
  update();
 }
 d.append(row(h(2,'Copias parciales del banco'),btn('Cerrar',()=>d.close())),p('Sólo fichas y etiquetas, sin exámenes ni cuadernos. Se conservan los identificadores y las huellas del texto.','muted'),
  row(btn('Exportar todo el banco',()=>exportRows('all',all),'',{disabled:!all.length}),btn('Exportar filtrados',()=>exportRows('filtered',found),'',{disabled:!found.length}),
   btn('Importar copia parcial',()=>{d.close();pickFile(showBankPartialImport);},'primary')),
  h(3,'Selección de fichas'),row(btn('Seleccionar filtradas',()=>{for(const t of found)picked.add(t.id);draw();},'',{disabled:!found.length}),btn('Quitar selección',()=>{picked.clear();draw();})),counter,list,selectedButton,
  disclosure('Intercambio para revisión gramatical',p('Exporta una base inmutable y un array de propuestas editable. Las etiquetas nuevas entran como pendientes, sin borrar ni ratificar las anteriores.','muted'),row(btn('Intercambio de etiquetas · filtradas',()=>exportRows('filtered',found,true),'',{disabled:!found.length}),exchangeButton,btn('Importar propuestas gramaticales',()=>{d.close();pickFile(showTagExchangeImport);},'primary'))));
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);draw();d.showModal();
}
async function showBankPartialImport(raw){
 requireSavedAcademic();workspace.assertWritable();
 const bundle=await inspectBankPartial(raw),snapshot=await workspace.flush();
 requireSavedAcademic();await workspace.assertSnapshot(snapshot.revision);
 const initial=state,plan=planBankPartial(snapshot.state.texts,bundle.texts),safeRows=plan.rows.filter(r=>r.status==='add'),picked=new Set(safeRows.map(r=>r.text.id));
 const d=el('dialog',{class:'panel',style:'width:min(780px,95vw);max-height:90vh;overflow:auto'}),list=div('list'),info=p('','muted');let offset=0,busy=false;
 const cancel=btn('Cancelar',()=>{if(!busy)d.close();});
 const apply=btn('Incorporar seleccionadas',async()=>{
  if(busy)return;requireSavedAcademic();workspace.assertWritable();
  const approved=[...picked];
  busy=true;cancel.disabled=true;apply.disabled=true;
  try{
   await workspace.assertSnapshot(snapshot.revision);
   if(state!==initial||approved.length!==picked.size||approved.some(id=>!picked.has(id)))throw Error('El banco o la selección ha cambiado; repite la revisión.');
   const result=applyBankPartial(state,bundle,approved);
   store(result.state);await workspace.flush();
   if(result.ids.length){selected=result.ids[0];bankReveal=true;bankDraft=null;}
   d.close();render();say(result.added+' fichas incorporadas. Las existentes y los documentos académicos no se han modificado.');
  }finally{busy=false;cancel.disabled=false;update();}
 },'primary');
 function update(){info.textContent=picked.size+' fichas nuevas seleccionadas';apply.disabled=busy||!picked.size;}
 function draw(){
  list.replaceChildren(...plan.rows.slice(offset,offset+BANK_PAGE_SIZE).map(r=>div('item',row(
   r.status==='add'?el('input',{type:'checkbox',style:'width:auto',checked:picked.has(r.text.id),'aria-label':r.text.title,onchange:e=>{if(e.target.checked)picked.add(r.text.id);else picked.delete(r.text.id);update();}}):null,el('strong',{},r.text.title),chip(({add:'Nueva',existing:'Idéntica',conflict:'Conflicto'})[r.status])),
   p(r.reason+(r.local?' · '+r.local.title:''),'muted'),p(r.text.text,'greek'))));
  if(plan.rows.length>BANK_PAGE_SIZE)list.append(row(btn('Anterior',()=>{offset=Math.max(0,offset-BANK_PAGE_SIZE);draw();},'',{disabled:offset===0}),chip((offset+1)+'–'+Math.min(offset+BANK_PAGE_SIZE,plan.rows.length)+' de '+plan.rows.length),btn('Siguiente',()=>{offset+=BANK_PAGE_SIZE;draw();},'',{disabled:offset+BANK_PAGE_SIZE>=plan.rows.length})));
  update();
 }
 d.append(row(h(2,'Revisar copia parcial'),cancel),p(plan.added+' nuevas · '+plan.existing+' idénticas · '+plan.conflicts+' conflictos'),p('Los conflictos se excluyen. No se modifica ni se sustituye ninguna ficha local.','notice'),
 row(btn('Seleccionar nuevas',()=>{for(const r of safeRows)picked.add(r.text.id);draw();}),btn('Quitar selección',()=>{picked.clear();draw();})),info,list,apply);
 d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);draw();d.showModal();
}
async function showTagExchangeImport(raw){
 requireSavedAcademic();workspace.assertWritable();
 const bundle=await inspectTagExchange(raw),snapshot=await workspace.flush();
 requireSavedAcademic();await workspace.assertSnapshot(snapshot.revision);
 const initial=state,plan=planTagExchange(snapshot.state.texts,bundle),picked=new Set();
 const d=el('dialog',{class:'panel',style:'width:min(820px,95vw);max-height:90vh;overflow:auto'}),list=div('list'),counter=p('','muted');let offset=0,busy=false;
 const cancel=btn('Cancelar',()=>{if(!busy)d.close();});
 const apply=btn('Incorporar como pendientes',async()=>{
  if(busy)return;requireSavedAcademic();workspace.assertWritable();const approved=[...picked];
  busy=true;cancel.disabled=true;update();
  try{
   await workspace.assertSnapshot(snapshot.revision);
   if(state!==initial||approved.length!==picked.size||approved.some(k=>!picked.has(k)))throw Error('El banco o la selección ha cambiado.');
   const result=applyTagExchange(state,bundle,approved);store(result.state);await workspace.flush();
   if(result.ids.length){selected=result.ids[0];bankReveal=true;bankDraft=null;}
   d.close();render();say(result.added+' evidencias incorporadas como pendientes. Ratifica las que procedan en la ficha.');
  }finally{busy=false;cancel.disabled=false;update();}
 },'primary');
 function update(){counter.textContent=picked.size+' evidencias nuevas seleccionadas';apply.disabled=busy||!picked.size;}
 function draw(){
  list.replaceChildren(...plan.rows.slice(offset,offset+BANK_PAGE_SIZE).map(r=>div('item',row(
   r.status==='add'?el('input',{type:'checkbox',style:'width:auto',checked:picked.has(r.key),'aria-label':r.base.title+' · '+r.tag.concept+' · '+(r.tag.start+1)+'–'+r.tag.end,onchange:e=>{if(e.target.checked)picked.add(r.key);else picked.delete(r.key);update();}}):null,
   el('strong',{},r.base.title),chip(r.tag.concept),chip(({add:'Nueva',existing:'Registrada',conflict:'Conflicto'})[r.status])),
   p(r.reason,'muted'),grammarMarkedText(r.base.text,[r.tag]),p(r.tag.ranges.map(x=>(x.start+1)+'–'+x.end).join(' · '),'muted'))));
  if(plan.rows.length>BANK_PAGE_SIZE)list.append(row(btn('Anterior',()=>{offset=Math.max(0,offset-BANK_PAGE_SIZE);draw();},'',{disabled:offset===0}),chip((offset+1)+'–'+Math.min(offset+BANK_PAGE_SIZE,plan.rows.length)+' de '+plan.rows.length),btn('Siguiente',()=>{offset+=BANK_PAGE_SIZE;draw();},'',{disabled:offset+BANK_PAGE_SIZE>=plan.rows.length})));
  update();
 }
 d.append(row(h(2,'Revisar propuestas gramaticales'),cancel),p(plan.added+' nuevas · '+plan.existing+' registradas · '+plan.conflicts+' conflictos'),p('Las propuestas necesitan ratificación expresa posterior. No se modifican las etiquetas existentes ni los documentos académicos.','notice'),
 row(btn('Seleccionar nuevas',()=>{for(const r of plan.rows)if(r.status==='add')picked.add(r.key);draw();}),btn('Quitar selección',()=>{picked.clear();draw();})),counter,list,apply);
 d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);draw();d.showModal();
}
// Word is read locally; each passage has explicit paragraph selections and
// a separate staging step. No source or question is added silently.
function pickTeacherDocx(){
 requireSavedAcademic();workspace.assertWritable();
 const picker=el('input',{type:'file',accept:'.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',onchange:()=>safe(async()=>{
  if(!picker.files[0])return;
  say('Leyendo Word localmente…');const parsed=await readTeacherDocx(picker.files[0]);await showTeacherDocx(parsed);
 })});picker.click();
}
function docxUnderlinedText(text,ranges){
 const node=el('p',{lang:'grc',class:'greek'});let end=0;
 for(const r of ranges){node.append(text.slice(end,r.start),el('u',{},text.slice(r.start,r.end)));end=r.end;}
 node.append(text.slice(end));return node;
}
function docxReadingInfo(t){
 const m=t?.docxImport;if(!m)return null;
 return disclosure('Original Word · datos docentes',p(m.document.filename+' · párrafos '+m.paragraphs[0]+'–'+m.paragraphs.at(-1),'muted'),
  p('Testimonio local; no es una delimitación oficial. Las preguntas originales son referencia docente, no se incorporan automáticamente al examen.','muted'),
  p(m.marks.length+' palabras subrayadas · '+m.glossary.length+' glosas · '+m.questionParagraphs.length+' párrafos de preguntas','muted'),
  m.glossary.length?div('stack',h(3,'Glosas originales'),...m.glossary.map(g=>p(g.entry+': '+g.meaning))):null,
  m.ignoredGlosses.length?div('stack',h(3,'Vocabulario pendiente'),...m.ignoredGlosses.map(g=>p('Párrafo '+g.number+': '+g.text))):null,
  m.questionParagraphs.length?div('stack',h(3,'Preguntas originales'),...m.questionParagraphs.map(q=>p(q.text))):null);
}
async function showTeacherDocx(parsed){
 requireSavedAcademic();workspace.assertWritable();const snapshot=await workspace.flush();await workspace.assertSnapshot(snapshot.revision);
 const initial=state,first=parsed.paragraphs.find(p=>p.greekWords>=3)||parsed.paragraphs.find(p=>p.greekWords>0),staged=[];
 const draft={textSelection:String(first.number),glossSelection:'',questionSelection:'',title:parsed.document.filename.replace(/\.docx$/iu,'')+' · '+first.number,author:'',work:'',reference:'',genre:'unknown',syntax:''};
 const d=el('dialog',{class:'panel',style:'width:min(980px,95vw);max-height:90vh;overflow:auto'}),preview=div('stack'),staging=div('stack'),list=div('list'),counter=p('','muted'),message=p('','muted');
 let busy=false,offset=Math.floor((first.number-1)/40)*40,valid=false;
 const cancel=btn('Cancelar',()=>{if(!busy&&(!staged.length||confirm('¿Descartar los pasajes preparados sin incorporarlos?')))d.close();});
 const apply=btn('Incorporar fichas',async()=>{
  if(busy||!staged.length)return;
  requireSavedAcademic();workspace.assertWritable();busy=true;drawStaged();cancel.disabled=true;
  const approved=staged.slice();
  try{
   await workspace.assertSnapshot(snapshot.revision);
   if(state!==initial||staged.length!==approved.length||staged.some((t,i)=>t!==approved[i]))throw Error('El banco o la selección ha cambiado. Repite la importación.');
   const next=M.clone(state);for(const t of approved)M.addText(next,t);
   store(next);await workspace.flush();
   selected=approved[0].id;bankReveal=true;bankDraft=null;d.close();nav('bank');say(approved.length+' fichas de Word incorporadas.');
  }finally{busy=false;cancel.disabled=false;drawStaged();}
 },'primary');
 const stage=btn('Añadir pasaje a la selección',async()=>{
  if(busy||!valid)return;busy=true;stage.disabled=true;cancel.disabled=true;
  const chosen={...draft};
  try{
   if(staged.length>=100)throw Error('Máximo de 100 pasajes por importación.');
   const t=await makeDocxReading(parsed,chosen,chosen);
   const other=M.findImportDuplicate([...initial.texts,...staged],t);
   if(other)throw Error('Este testimonio Word ya está presente: '+other.title);
   staged.push(t);message.textContent='Pasaje preparado. Puedes seleccionar otro tramo del mismo Word.';drawStaged();
  }finally{busy=false;cancel.disabled=false;drawStaged();refresh();}
 },'primary');
 function textControl(key,attrs={}){
  return el('input',{value:draft[key],...attrs,oninput:e=>{draft[key]=e.target.value;refresh();}});
 }
 const textSelector=textControl('textSelection',{placeholder:'4–6'}),titleInput=textControl('title');
 function refresh(){
  preview.replaceChildren();valid=false;
  try{
   const p0=selectDocxPassage(parsed,draft);
   if(!draft.title.trim())throw Error('Escribe un título.');
   if(draft.syntax&&!p0.text.includes(draft.syntax))throw Error('El fragmento sintáctico debe aparecer literalmente en el pasaje.');
   valid=true;
   preview.append(...[h(3,'Vista previa del pasaje'),docxUnderlinedText(p0.text,p0.underlines),
    p(p0.marks.length+' palabras subrayadas completas · '+p0.glossary.length+' glosas · '+p0.questionParagraphs.length+' párrafos de preguntas','muted'),
    p0.glossary.length?div('stack',...p0.glossary.map(g=>p(g.entry+': '+g.meaning))):null,
    p0.ignoredGlosses.length?disclosure('Glosas pendientes de revisión',...p0.ignoredGlosses.map(r=>p('Párrafo '+r.number+': '+r.text))):null,
    p0.questionParagraphs.length?disclosure('Preguntas seleccionadas',...p0.questionParagraphs.map(r=>p('Párrafo '+r.number+': '+r.text))):null,
    p0.warnings.length?div('stack',...p0.warnings.map(x=>p(x,'notice'))):null].filter(Boolean));
  }catch(e){preview.append(p(e.message||String(e),'muted'));}
  stage.disabled=busy||!valid;
 }
 function drawParagraphs(){
  list.replaceChildren(...parsed.paragraphs.slice(offset,offset+40).map(r=>div('item',row(chip(String(r.number)),chip(r.greekWords+' formas griegas'),r.greekWords?btn('Elegir párrafo '+r.number,()=>{
   draft.textSelection=String(r.number);textSelector.value=draft.textSelection;
   draft.title=parsed.document.filename.replace(/\.docx$/iu,'')+' · '+r.number;titleInput.value=draft.title;refresh();
  }):null),r.text?docxUnderlinedText(r.text,r.underlines):p('(Párrafo vacío)','muted'))));
  if(parsed.paragraphs.length>40)list.append(row(btn('Anterior',()=>{offset=Math.max(0,offset-40);drawParagraphs();},'',{disabled:offset===0}),chip((offset+1)+'–'+Math.min(offset+40,parsed.paragraphs.length)+' de '+parsed.paragraphs.length),btn('Siguiente',()=>{offset+=40;drawParagraphs();},'',{disabled:offset+40>=parsed.paragraphs.length})));
 }
 function drawStaged(){
  staging.replaceChildren(...staged.map((t,i)=>div('item',row(el('strong',{},t.title),chip(t.docxImport.paragraphs.join(', ')),btn('Retirar',()=>{if(!busy){staged.splice(i,1);drawStaged();}},'danger',{disabled:busy})),p(t.text,'greek'))));
  counter.textContent=staged.length+' pasajes preparados';apply.disabled=busy||!staged.length;apply.textContent='Incorporar '+staged.length+' fichas';
 }
 d.append(row(h(2,'Importar Word docente'),cancel),p(parsed.document.filename+' · '+parsed.paragraphs.length+' párrafos','muted'),
  p('Selecciona el tramo continuo de griego y, si procede, sus glosas y preguntas. Los números corresponden a los párrafos del Word. No se asigna automáticamente a la PAU.','notice'),
  disclosure('Párrafos del documento',list),
  row(field('Párrafos del texto',textSelector),field('Párrafos del vocabulario',textControl('glossSelection',{placeholder:'8, 10–12'})),field('Párrafos de preguntas',textControl('questionSelection',{placeholder:'13–15'}))),
  field('Título del pasaje',titleInput),
  disclosure('Referencia y fragmento sintáctico',row(field('Autor',textControl('author')),field('Obra',textControl('work')),field('Referencia',textControl('reference'))),
   field('Género',select([['unknown','Sin clasificar'],['prose','Prosa'],['poetry','Poesía']],draft.genre,v=>{draft.genre=v;refresh();})),
   field('Fragmento sintáctico literal',textControl('syntax',{lang:'grc'}))),
  preview,stage,message,h(3,'Pasajes preparados'),counter,staging,apply);
 d.addEventListener('cancel',e=>{if(busy||staged.length&&!confirm('¿Descartar los pasajes preparados sin incorporarlos?'))e.preventDefault();});
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);drawParagraphs();drawStaged();refresh();d.showModal();say('Word leído; revisa los pasajes antes de incorporarlos.');
}
function newCollection(){const title=prompt('Nombre de la colección');if(title===null)return;const normalized=normalizeCollectionTitle(title);if(state.collections.some(c=>M.searchKey(c.title)===M.searchKey(normalized)))throw Error('Ya existe una colección con ese nombre.');mutate(s=>s.collections.push({id:M.id(),title:normalized,members:[],recordedAt:new Date().toISOString()}));}
const readerOverlay=privateReaderStore(localStorage,new URL('.',location.href).pathname);
function bankGreek(t){
 const node=el('p',{lang:'grc',class:'greek bank-greek'}),tokens=corpusTokens(t.text);
 let end=0;
 tokens.forEach((token,i)=>{
  node.append(t.text.slice(end,token.start),btn(token.word,()=>t.source?.attribution?.includes('Selección y cortes de Kibōtos')?openGreekCorpus(t,i):openWordReader(t,tokens,i),'word',{'aria-haspopup':'dialog',title:'Consultar morfosintaxis'}));
  end=token.end;
 });
 node.append(t.text.slice(end));
 return node;
}
function eulexisPanel(){
 const info=p('','muted');
 const file=el('input',{type:'file',accept:'.json,application/json','aria-label':'Paquete local Eulexis'});
 async function status(source){
  file.disabled=true;
  info.textContent=source?'Verificando el paquete…':'Consultando instalación…';
  try{
   const result=await consult(source?'import':'status',{file:source});
   info.textContent=result.installed?'Instalado · '+result.lemmas.toLocaleString('es-ES')+' lemas':'Importa el paquete morfológico privado de Lexicon Classicum para consultar formas en el lector.';
  }catch(e){info.textContent=e.message;}
  finally{file.disabled=false;file.value='';}
 }
 file.onchange=()=>{if(file.files[0])status(file.files[0]);};
 const box=disclosure('Eulexis · Lexicon Classicum',info,file);
 box.ontoggle=()=>{if(box.open&&!file.disabled)status();};
 return box;
}
function relationLabel(code){
 const labels={SBJ:'Sujeto',OBJ:'Objeto',ATR:'Atributivo',ADV:'Modificador adverbial',PNOM:'Predicado nominal',APOS:'Aposición',PRED:'Predicado',COORD:'Coordinación',CO:'Miembro coordinado',AuxY:'Conector',AuxZ:'Partícula',AuxP:'Preposición',AuxC:'Subordinante',MWE:'Expresión pluriverbal',ExD:'Dependencia externa',OCOMP:'Complemento del objeto'};
 const base=code.replace(/_CO$/u,'');
 return (Object.hasOwn(labels,base)?labels[base]:base)+(base===code?'':' · coordinación');
}
function eulexisReadings(word,readings,privateReading,lemmaOnly=false,text='',start=-1){
 const verdict={compatible:'Rasgos compatibles',partial:'Comparación parcial',different:'Otros rasgos',other:''};
 const out=div('stack');
 const box=disclosure(lemmaOnly?'Consultar el lema · '+word:'Eulexis · Análisis posibles',out);
 box.ontoggle=async()=>{
  if(!box.open||out.childElementCount)return;
  out.replaceChildren(p('Consultando…','muted'));
  try{
   const candidates=contrast(await consult('analyze',{query:word}),readings);
   const fallback=lemmaOnly?[]:[...new Set(readings.map(x=>x.lemma.normalize('NFC')))]
    .filter(lemma=>lemma!==word.normalize('NFC')&&!candidates.some(c=>c.shared&&c.lemma.normalize('NFC')===lemma));
   const note=lemmaOnly?'Resultados para el lema aislado '+word+'.':
    privateReading?'Contraste con la propuesta de IA pendiente de revisión.':
    readings.length>1?'Se comparan las distintas lecturas del pasaje. Ninguna queda seleccionada.':
    readings.length?'Se comparan el lema y los rasgos de cada análisis por separado.':'Sin lectura contextual para contrastar.';
   out.replaceChildren(p(note,'muted'),
    ...(!candidates.length?[p('Eulexis no ofrece análisis para «'+word+'».')]:[]),
    ...fallback.map(lemma=>eulexisReadings(lemma,[],false,true)),
    ...candidates.map(c=>div('item',row(el('strong',{lang:'grc'},c.lemma),
     ...(c.homograph?[chip('Homónimo '+c.homograph)]:[]),...(c.shared?[chip('Mismo lema')]:[])),
     ...c.readings.map(r=>p([!r.exact?'Variante':'',verdict[r.match],r.forme,r.morpho||r.tag,r.dial].filter(Boolean).join(' · '))))));
  }catch(e){out.replaceChildren(p(e.message+' Consulta Léxico → Eulexis.','notice'));}
  await showLexiconSchool(word,out,text,start);
 };
 return box;
}
async function openWordReader(t,tokens,index){
 const d=el('dialog',{class:'panel word-reader','aria-label':'Morfosintaxis del pasaje'});
 const body=div('stack'),counter=chip(''),title=el('h2',{lang:'grc'});
 const previous=btn('‹',()=>move(-1),'',{'aria-label':'Palabra anterior'}),next=btn('›',()=>move(1),'',{'aria-label':'Palabra siguiente'});
 let read=null,book=null;
 const trail=[];
 const back=btn('Volver',()=>jump(trail.pop(),false));
 const review=div('stack');
 function jump(pos,remember=true){
  if(!Number.isInteger(pos)||pos<0||pos>=tokens.length||pos===index)return;
  if(remember)trail.push(index);
  index=pos;draw();(next.disabled?previous:next).focus();
 }
 function reviewPassage(){
  const groups=new Map();
  tokens.forEach((token,i)=>{
   const r=read(token);
   const reason=r.supplement?'Propuesta de IA':r.status==='pending'?'Sin lectura':r.status==='divergent'?'Lecturas en conflicto':
    r.syntaxConflict?'Discrepancia sintáctica':r.uncertainAgent?'Agente dudoso':r.syntax==='partial'?'Núcleo sin localizar':r.syntax==='unresolved'?'Sin enlace verificable':null;
   if(!reason)return;
   if(!groups.has(reason))groups.set(reason,[]);
   groups.get(reason).push(btn(token.word+' ('+(i+1)+')',()=>jump(i)));
  });
  const count=[...groups.values()].reduce((n,g)=>n+g.length,0);
  if(count)review.append(disclosure('Por revisar en el pasaje · '+count,...[...groups].map(([reason,buttons])=>div('item',p(reason),row(...buttons)))));
 }
 try{book=savedVocabulary();}catch{say('Revisa el vocabulario guardado en Léxico.',true);}
 function move(delta){if(index+delta>=0&&index+delta<tokens.length){index+=delta;draw();}}
 function draw(){
  back.hidden=!trail.length;
  const token=tokens[index];title.textContent=token.word;counter.textContent=(index+1)+' / '+tokens.length;
  previous.disabled=index===0;next.disabled=index===tokens.length-1;
  if(!read){body.replaceChildren(p('Consultando el corpus local…','muted'));return;}
  const result=read(token),first=tokens[Math.max(0,index-5)];
  const context=el('p',{class:'greek word-context bank-greek',lang:'grc'});
  let cursor=first.start;
  for(let i=Math.max(0,index-5);i<=Math.min(tokens.length-1,index+5);i++){
   const x=tokens[i];
   context.append(t.text.slice(cursor,x.start),i===index?el('mark',{},x.word):btn(x.word,()=>jump(i),'word',{'aria-label':x.word+' · '+(i+1)}));
   cursor=x.end;
  }
  function navigate(link,head){
    const pos=tokens.findIndex(t=>t.start===link.target.start&&t.end===link.target.end);
    return row(chip(relationLabel(link.relation)),btn((head?'Ir al núcleo · ':'Ir a · ')+link.target.word,()=>jump(pos)),chip('N.º '+(pos+1)),p(link.sources.join(', ')+' · '+link.relation,'muted'));
  }
  const boundary=result.boundary;
  const explanation=boundary&&({root:'Raíz de la oración',outside:'Núcleo fuera del fragmento · '+boundary.word,partial:'Función según la fuente · núcleo sin localizar'})[result.syntax];
  const traits=x=>describeExternalPostag(x.postag).join(' · ')||x.postag;
  const history=x=>{
   const items=book?.lookup(x.lemma,x.postag)||[];
   return items.length?[disclosure(items[0].supplement?'Glosa escolar · suplemento':'Vocabulario PAU 2020–2021',...items.map(historicalEntry))]:[];
  };
  const school=x=>x.school?[disclosure(x.postag[0]==='v'?'Presente · futuro · aoristo · perfecto':'Enunciado escolar',el('p',{lang:'grc',class:'greek'},x.school))]:[];
  const label={ratified:'Ratificada',audited:'Auditada',registered:'Registrada',pending:'Pendiente',external:'Propuesta'};
  body.replaceChildren(context,...(review.childElementCount?[review]:[]),h(3,result.supplement?'Propuesta contextual pendiente':result.status==='documented'?'Lectura en este pasaje':result.status==='divergent'?'Lecturas en conflicto':'Sin lectura contextual'),
   ...result.readings.map(x=>div('item',el('strong',{lang:'grc',class:'greek'},x.school?x.lemma:x.citation||x.lemma),
    ...school(x),...history(x),p(!x.school&&x.citation?'Enunciado orientativo · genitivo documentado con acento de cita':'Lema de origen','muted'),p(traits(x)),
    chip(x.sources.every(s=>s.annotationLayer==='auto')?'Propuesta automática':x.sources.every(s=>s.annotationLayer==='manual')?'Anotación manual de origen':'Anotaciones de origen mixtas'),
    disclosure('Fuentes · '+x.postag,...x.sources.map(s=>div('stack',el('a',{href:s.url,target:'_blank',rel:'noopener noreferrer'},s.id),p((s.annotationLayer==='manual'?'Anotación manual · ':s.annotationLayer==='auto'?'Anotación automática · ':'')+s.attribution+' · '+s.license,'muted')))))),
   ...(result.supplement?[div('item',el('strong',{lang:'grc',class:'greek'},result.supplement.lemma),...school(result.supplement),...history(result.supplement),p(traits(result.supplement)),chip('IA · Sin ratificar'),p(result.supplement.note,'muted'))]:[]),
   ...(!result.supplement&&!result.readings.length?[p('Falta una anotación para esta aparición. Puedes importar fuentes desde Léxico → Morfología del corpus.','muted')]:[]),
   ...(result.uncertainAgent?[p('Dos grupos con ὑπό y dos posibles núcleos. Conviene revisar a qué verbo se refiere este grupo.','notice')]:[]),
   ...(result.syntaxConflict?[p('Las fuentes discrepan sobre la función o el núcleo de esta palabra. La dependencia queda pendiente de revisión.','notice')]:[]),
   ...(result.links.length?[h(3,'Dependencia sintáctica')]:[]),
   ...(boundary?[row(chip(relationLabel(boundary.relation)),p(explanation),p(boundary.sources.join(', ')+' · '+boundary.relation,'muted'))]:[]),
   ...result.links.map(link=>navigate(link,true)),
   ...(result.chain.length>1?[disclosure('Cadena de dependencias · '+result.chain.length,...result.chain.map(link=>navigate(link,true)))]:[]),
   ...result.dependents.length?[disclosure('Palabras dependientes · '+result.dependents.length,...result.dependents.map(link=>navigate(link,false)))]:[],
   ...result.evidence.length?[h(3,'Morfosintaxis'),...result.evidence.map(e=>div('item',row(el('strong',{},e.concept),chip(label[e.status]||e.status)),el('span',{lang:'grc'},e.ranges.map(r=>r.text).join(' … '))))]:[],
   eulexisReadings(token.word,result.supplement?[result.supplement]:result.readings,!!result.supplement,false,t.text,token.start),
   ...result.alternatives.length?[h(3,'Otras lecturas de la misma forma'),p('Atestiguadas en otros contextos. La frecuencia no mide la probabilidad aquí.','muted'),...result.alternatives.map(x=>div('item',row(el('strong',{lang:'grc'},x.lemma),chip(x.count+(x.count===1?' aparición':' apariciones'))),p(traits(x)),p(x.example.author+' · '+x.example.reference,'muted')))]:[]);
  body.scrollTop=0;
 }
 d.append(div('reader-head',row(previous,counter,next,back,btn('Cerrar',()=>d.close())),title),body);
 d.addEventListener('keydown',e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();move(e.key==='ArrowLeft'?-1:1);}});
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);draw();d.showModal();
 try{
  const db=await openAnalysisStore();
  try{read=await readBankWords(db,state.texts,t,readerOverlay);}finally{db.close();}
  if(d.open){reviewPassage();draw();}
 }catch(err){if(d.open)body.replaceChildren(p(err.message,'notice'));}
}
function renderBankDetail(){
 bankDetail.replaceChildren();
 const t=state.texts.find(x=>x.id===selected);
 if(!t&&selected!=='new'){
  const host=div('public-reader',p('Abriendo el corpus griego…','muted'));
  bankDetail.append(host);
  const load=()=>openGreekCorpus(null,0,host).catch(()=>host.replaceChildren(panel(p('No se pudo abrir el corpus griego.'),btn('Reintentar',load))));
  void load();return;
 }
 if(!bankDraft||bankDraft.key!==selected||!bankDraftDirty()){
  const value=t?M.clone(t):{title:'',text:'',author:'',work:'',reference:'',origin:'own',difficulty:'?',tags:[]};
  bankDraft={key:selected,value,initial:JSON.stringify(value),original:t?JSON.stringify(t):null};
 }
 const draft=bankDraft,d=draft.value;
 const fixed=t&&(t.origin!=='own'||!!t.docxImport);
 const set=(k,v)=>d[k]=v;
 const pau=div('stack');function pauFields(){pau.replaceChildren();if(d.origin==='pau'){d.pau??={region:'',year:2026,session:'',source:''};for(const [k,label] of [['region','Comunidad'],['year','Año'],['session','Convocatoria'],['source','Referencia del documento original']])pau.append(field(label,bankInput(d.pau[k],v=>d.pau[k]=k==='year'?Number(v):v,{disabled:!!fixed,type:k==='year'?'number':'text'})));}}
 pauFields();
 const tags=div('stack');let concept=M.TAGS[0],evidence='';
 function drawTags(){
  tags.replaceChildren(h(3,'Etiquetas gramaticales'),...d.tags.map((a,i)=>{
   const ranges=M.grammarTagRanges(d.text,a),state=M.grammarTagState(a);
   return row(chip(a.concept),chip(stateLabel(state)),el('span',{lang:'grc'},ranges?ranges.map(r=>r.text).join(' … '):a.evidence),
    ranges?chip(ranges.map(r=>(r.start+1)+'–'+r.end).join(' · ')):chip('Sin posición inequívoca'),
    state!=='ratified'&&ranges?btn('Confirmar',()=>{if(!confirm('¿Ratificar esta evidencia al guardar la ficha?'))return;const primary=ranges.find(r=>r.start===a.start&&r.end===a.end)||ranges[0];d.tags[i]={...a,start:primary.start,end:primary.end,evidence:primary.text,ranges,previousReviewStatus:a.reviewStatus||'registered',reviewStatus:'teacher-ratified'};drawTags();}):null,
    btn('Quitar',()=>{d.tags.splice(i,1);drawTags();},'danger'));
  }),field('Concepto',select(M.TAGS.map(x=>[x,x]),concept,v=>concept=v)),field('Evidencia textual exacta',input(evidence,v=>evidence=v,{lang:'grc',placeholder:'Copia un fragmento del texto'})),btn('Añadir etiqueta',()=>{
   const locations=M.evidenceLocations(d.text,evidence);if(!locations.length)throw Error('La evidencia debe aparecer literalmente en el texto.');
   let n=0;if(locations.length>1){const chosen=prompt('Ocurrencia de la evidencia: '+locations.map((x,i)=>(i+1)+': '+d.text.slice(Math.max(0,x.start-12),Math.min(d.text.length,x.end+12))).join(' | '),'1');if(chosen===null)return;n=Number(chosen)-1;}
   const anchored={...M.anchorEvidence(d.text,concept,evidence,n),reviewStatus:'teacher-ratified'};
   if(!d.tags.some(a=>a.concept===concept&&a.start===anchored.start&&a.end===anchored.end&&M.grammarTagState(a)==='ratified'))d.tags.push(anchored);
   evidence='';drawTags();
  }));
 }
 drawTags();
 const edit=panel(h(2,t?'Editar ficha':'Nuevo texto'),
 field('Título',bankInput(d.title,v=>set('title',v))),
 field('Texto griego',bankArea(d.text,v=>set('text',v),{class:'greek',lang:'grc',rows:8,disabled:!!fixed})),
 fixed?p('Original inmutable. Puedes crear una adaptación propia.','notice'):null,
 disclosure('Autor, referencia y dificultad',row(field('Autor',bankInput(d.author,v=>set('author',v),{disabled:!!fixed})),field('Obra',bankInput(d.work,v=>set('work',v),{disabled:!!fixed})),field('Referencia',bankInput(d.reference,v=>set('reference',v),{disabled:!!fixed}))),field('Dificultad',select([['?','Sin revisar'],['B','Básica'],['M','Media'],['A','Alta']],d.difficulty,v=>set('difficulty',v))),t?.origin==='pau'?pau:null),
 disclosure('Etiquetas gramaticales ('+d.tags.length+')',tags),btn('Guardar ficha',()=>{
  let id=draft.key;
  mutate(s=>{
   if(t){const current=s.texts.find(x=>x.id===t.id);if(JSON.stringify(current)!==draft.original)throw Error('La ficha de origen ha cambiado. Conserva el borrador y vuelve a abrir la ficha.');M.updateText(s,d);}
   else{const fresh=M.makeText(d);M.addText(s,fresh);id=fresh.id;}
  },false);
  bankDraft=null;selected=id;bankReveal=true;render();
 },'primary'));
 bankDetail.append(t?disclosure('Editar ficha y etiquetas',edit):edit);if(t&&bankDraftDirty())bankDetail.lastElementChild.open=true;
 if(t){const related=bankWitnesses?.related(t)||{literal:[],variants:[]};if(related.literal.length||related.variants.length)bankDetail.append(panel(h(3,'Otros testimonios'),p('Se conservan las referencias originales; las variantes son candidatas, no fusiones.','muted'),...[[related.literal,'Coincidencia literal'],[related.variants,'Variante posible']].flatMap(([items,label])=>items.map(x=>row(chip(label),btn(x.title,()=>{if(selectBank(x.id)){renderBankList();renderBankDetail();}}),x.reference,x.pau?x.pau.year+' · '+x.pau.session:'')))));const uses=academicUseCount(t);bankDetail.prepend(panel(h(2,t.title),div('meta',chip(tagLabel[t.origin]),t.author,t.work,t.reference),bankGreek(t),t.teacherReading?div('stack',p(teacherScopeLabel(t.teacherReading.scope),'notice'),p(t.teacherReading.document.filename+' · '+(t.teacherReading.canonicalRefs||[t.teacherReading.canonicalRef]).join('–')+' · '+t.teacherReading.canonicalUrn,'muted'),t.teacherReading.sourceAnchor?row(chip('Párrafo '+t.teacherReading.sourceAnchor.paragraphNumber),chip(t.teacherReading.sourceAnchor.kind==='original'?'Original íntegro':'Extracto literal'),t.teacherReading.sourceAnchor.kind==='extract'?btn('Ver original',()=>{const parent=state.texts.find(x=>x.origin==='teacher'&&x.teacherReading.document.id===t.teacherReading.document.id&&x.teacherReading.key===t.teacherReading.sourceAnchor.parentKey);if(!parent)throw Error('El original no está en este banco.');if(selectBank(parent.id)){for(const k of Object.keys(filters))filters[k]='';filters.origin='teacher';render();}}):null):null,p('Testimonio docente privado; no es una delimitación oficial ni una ratificación filológica.','muted')):null,t.source?div('stack',p(t.source.edition,'muted'),el('a',{href:t.source.url,target:'_blank',rel:'noopener'},'Edición TEI · '+t.source.urn),p(sourceAttribution(t.source)+' · '+t.source.license,'muted')):null,uses?row(chip('Usos anteriores: '+uses),btn('Ver usos anteriores',()=>showAcademicUses(t))):null,row(M.isTranslationEligible(t)?btn('Usar como A',()=>toExam(t,'a'),'primary'):null,M.isTranslationEligible(t)?btn('Usar como B',()=>toExam(t,'b')):null,M.isTranslationEligible(t)?btn('Añadir a cuaderno',()=>addToNotebook(t)):null,btn('Crear adaptación',()=>{
 if(!selectBank('new'))return;
 const empty={title:'',text:'',author:'',work:'',reference:'',origin:'own',difficulty:'?',tags:[]};
 bankDraft={key:'new',value:{...empty,title:t.title+' · adaptación',text:t.text,author:t.author,work:t.work,reference:t.reference},initial:JSON.stringify(empty),original:null};
 render();
 })),state.collections.length?div('stack',h(3,'Colecciones'),state.collections.map(c=>el('label',{class:'row'},el('input',{type:'checkbox',style:'width:auto',checked:c.members.includes(t.id),onchange:e=>safe(()=>mutate(s=>{const dest=s.collections.find(x=>x.id===c.id),r=changeCollectionMembership({title:dest.title,members:dest.members,recordedAt:dest.recordedAt},t,[],e.target.checked,new Date().toISOString());Object.assign(dest,r);} ))}),c.title))):null));
  if(t.docxImport)bankDetail.append(docxReadingInfo(t));
 }
}
async function toExam(t,slot){
 if(state.exam.course!=='greek2'){nav('exam');M.assertActiveGreek2(state.exam);}
 if(!M.isTranslationEligible(t)||!['a','b'].includes(slot))throw Error('Pasaje no habilitado para traducción: consulta su ámbito o crea una adaptación propia.');
 const initial=state.exam;await refreshNotebookUsed();if(state.exam!==initial)throw Error('El borrador ha cambiado; repite la selección.');
 const count=academicUseCount(t);if(count&&!confirm('Este texto tiene '+count+' usos académicos registrados. ¿Reutilizarlo?')){if(page==='exam')render();return;}
 const other=initial[slot==='a'?'b':'a'];
 if(examPassageOverlap(t,other)&&!confirm('Este pasaje coincide o se solapa con la otra opción. ¿Incorporarlo también aquí?')){if(page==='exam')render();return;}
 if(initial[slot]&&!confirm('¿Sustituir el texto '+slot.toUpperCase()+' y sus preguntas vinculadas, incluidos sus bloqueos?')){if(page==='exam')render();return;}
 mutate(s=>{s.exam[slot]=M.passage(t);clearCvSlot(s.exam,slot);M.suggestQuestions(s.exam,slot);},false);activePass=slot;nav('exam');return true;
}
async function showExamBankPicker(slot){
 const initial=state.exam;await refreshNotebookUsed();
 if(page!=='exam'||state.exam!==initial)return;
 const d=el('dialog',{class:'panel',style:'width:min(1050px,96vw);max-height:90vh;overflow:auto'}),list=div('list'),detail=div('stack'),summary=p('','muted');
 const prefs={query:'',author:'',origin:'',difficulty:'',unusedOnly:true};let chosen='',limit=80,balanced=false,excludeOverlap=false;
 const other=initial[slot==='a'?'b':'a'];
 const q=el('input',{type:'search',placeholder:'Autor, obra, título, griego',oninput:e=>{prefs.query=e.target.value;limit=80;draw();}});
 const eligible=()=>state.texts.filter(M.isTranslationEligible);
 const selectFilter=(label,key,values)=>field(label,select([['','Todos'],...values],'',v=>{prefs[key]=v;limit=80;draw();}));
 function drawDetail(t){
  detail.replaceChildren();
  if(!t){detail.append(p(state.texts.length?'Selecciona una ficha para previsualizarla.':'El banco está vacío. Crea un texto propio o guarda un pasaje desde Biblioteca.','muted'));return;}
  const uses=academicUseCount(t),comparison=examPassageComparison(t,other);
  const metrics=[chip(comparison.length+' palabras'),other?chip('Diferencia: '+comparison.lengthDelta+' palabras'):null,other?chip(comparison.difficultyDelta===null?'Dificultad sin cotejar':comparison.difficultyDelta===0?'Misma dificultad registrada':'Dificultad registrada distinta'):null];
  detail.append(row(...metrics));if(comparison.overlap)detail.append(p('Coincide o se solapa con la otra opción.','notice'));
  if(initial.cvProfile){
   const sample={...initial,[slot]:M.passage(t)};
   const counts=['analysis','decline','syntax1'].map(key=>cvQuestionCandidates(sample,slot,key).length);
   detail.append(p('Evidencias revisadas: '+counts[0]+' análisis · '+counts[1]+' declinación · '+counts[2]+' sintaxis','muted'));
  }
  detail.append(h(3,t.title),div('meta',t.author,t.work,t.reference,chip(tagLabel[t.origin]),chip('Dificultad '+t.difficulty)),p(t.text,'greek'),uses?row(chip('Usos anteriores: '+uses),btn('Ver usos anteriores',()=>showAcademicUses(t))):null,
   btn('Incorporar como '+slot.toUpperCase(),async()=>{
    if(state.exam!==initial)throw Error('El borrador ha cambiado; abre de nuevo el selector.');
    const current=state.texts.find(x=>x.id===t.id);
    if(!current||JSON.stringify(current)!==JSON.stringify(t))throw Error('La ficha ha cambiado; abre de nuevo el selector.');
    if(await toExam(current,slot))d.close();
   },'primary'));
 }
 function draw(){
  const found=rankExamPassages(M.queryTexts(eligible(),prefs).filter(t=>!prefs.unusedOnly||!academicUseCount(t)),other,{balanced,excludeOverlap}).map(x=>x.text);
  if(!found.some(t=>t.id===chosen))chosen='';
  summary.textContent=found.length+' fichas · '+Math.min(found.length,limit)+' visibles';
  list.replaceChildren(...found.slice(0,limit).map(t=>div('item'+(chosen===t.id?' selected':''),row(btn(t.title,()=>{chosen=t.id;draw();}),academicUseCount(t)?chip('Utilizado'):null),p([t.author,t.work,t.reference,M.words(t.text).length+' palabras'].filter(Boolean).join(' · '),'muted'))));
  if(found.length>limit)list.append(btn('Mostrar más',()=>{limit+=80;draw();}));
  drawDetail(found.find(t=>t.id===chosen));
 }
 d.append(row(h(2,'Banco de textos · opción '+slot.toUpperCase()),btn('Cerrar',()=>d.close())),field('Buscar',q),row(selectFilter('Autor','author',unique(eligible().map(t=>t.author)).map(v=>[v,v])),selectFilter('Procedencia','origin',Object.entries(tagLabel)),selectFilter('Dificultad','difficulty',[['?','Sin revisar'],['B','Básica'],['M','Media'],['A','Alta']])),el('label',{class:'row'},el('input',{type:'checkbox',style:'width:auto',checked:true,onchange:e=>{prefs.unusedOnly=e.target.checked;limit=80;draw();}}),'Excluir utilizados'),other?row(el('label',{class:'row'},el('input',{type:'checkbox',style:'width:auto',onchange:e=>{balanced=e.target.checked;limit=80;draw();}}),'Ordenar por equilibrio'),el('label',{class:'row'},el('input',{type:'checkbox',style:'width:auto',onchange:e=>{excludeOverlap=e.target.checked;limit=80;draw();}}),'Excluir solapamientos')):null,other?p('Otra opción: '+M.words(other.text).length+' palabras · dificultad '+other.source.difficulty+'. El orden usa dificultad registrada y extensión; no estima la dificultad filológica.','muted'):null,summary,div('split',panel(list),panel(detail)));
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);draw();d.showModal();
}
let libList,libPreview,libStatus,libSearch,libLayout;
async function externalInventory(){const r=await fetch('data/annotated-source-inventory.json');if(!r.ok)throw Error('Inventario de anotaciones no disponible.');return (await r.json()).files;}
async function showExternalImporter(){
 const sources=await externalInventory(),w=workData?.source||catalog[workIndex];
 const choices=sources.filter(s=>s.editionUrn===w.urn);
 if(!choices.length)throw Error('No hay corpus anotado localizado para esta edición.');
 const dialog=el('dialog',{class:'stack'}),details=div('stack'),chooser=select(choices.map(s=>[s.id,s.id]),choices[0].id,draw);
 let selectedSource=choices[0];
 function draw(value){selectedSource=choices.find(s=>s.id===value);details.replaceChildren(p(selectedSource.license,'muted'),el('a',{href:annotationUrl(selectedSource),target:'_blank',rel:'noopener'},'Abrir XML de origen'),p('Guarda el XML original y selecciónalo aquí. Se verifican sus bytes; el cotejo y las anotaciones se conservan solo en este dispositivo.','muted'));}
 draw(choices[0].id);
 const file=el('input',{type:'file',accept:'.xml,application/xml,text/xml'}),message=p('','muted');
 const start=btn('Cotejar y guardar',async()=>{
  const input=file.files[0];if(!input)throw Error('Selecciona el XML original.');if(input.size>EXTERNAL_LIMIT)throw Error('XML demasiado grande.');
  const chosen=selectedSource;if(!confirm('¿Guardar la capa de contraste para uso privado? No se añadirá al banco ni se ratificarán lemas o etiquetas. Conserva los créditos de origen.'))return;
  start.disabled=true;chooser.disabled=true;file.disabled=true;message.textContent='Comprobando y alineando…';
  try{const parsed=workData?.source.urn===w.urn?workData:await loadWork(w),result=await prepareExternalComparison(parsed,chosen,await input.arrayBuffer());
   const s=await openAnalysisStore();try{const saved=await s.importExternalComparison(result);message.textContent=result.summary.matched+' ocurrencias alineadas · '+saved.runs+' nuevos resultados (alineación y, en AGDT, semántica) · '+result.summary.unmatchedLocal+' sin ancla local. No ratificado.';}finally{s.close();}
   if(page==='library'&&workData?.source.urn===w.urn)drawLibrary();
  }catch(e){message.textContent=e.message||String(e);throw e;}finally{start.disabled=false;chooser.disabled=false;file.disabled=false;}
 },'primary');
 dialog.append(h(2,'Anotaciones externas · contraste'),p('Fuente independiente de Lexicon; no sustituye la presentación docente.','notice'),field('Fuente',chooser),details,field('XML original',file),row(start,btn('Cerrar',()=>dialog.close())),message);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
}
async function showExternalComparison(work,part,target){
 const unit=await createCorpusUnit(work,part.ref,'main',part.text),s=await openAnalysisStore();
 try{const runs=(await s.runs(unitVersionKey(unit))).filter(r=>(r.kind==='external-alignment'&&r.payload?.schema==='kibotos/external-comparison/v1')||(r.kind==='external-semantics'&&r.payload?.schema==='kibotos/external-semantics/v1'));
  target.replaceChildren(h(3,'Anotaciones externas · '+part.ref),p('Etiquetas y lemas de las fuentes, no enunciados escolares ni análisis ratificados.','notice'));
  if(!runs.length){target.append(p('No hay cotejos guardados para esta referencia.','muted'));return;}
  for(const r of runs){const q=r.payload;
   if(r.kind==='external-semantics'){target.append(panel(h(3,q.source.id+' · Semántica SG'),p(q.source.attribution+' · '+q.source.license,'muted'),...q.occurrences.filter(x=>x.sg).map(x=>div('item',row(el('strong',{lang:'grc'},x.anchor.word),chip(x.anchor.kind)),p('SG de origen: '+x.sg))),el('a',{href:q.source.url,target:'_blank',rel:'noopener'},'Fuente anotada')));continue;}
   target.append(panel(h(3,q.source.id),p(q.source.attribution+' · '+q.source.license,'muted'),p(q.occurrences.length+' ocurrencias alineadas · '+q.alignmentRevision,'muted'),...q.occurrences.map(x=>div('item',row(el('strong',{lang:'grc'},x.anchor.word),chip(x.source.analysis),chip(x.anchor.kind)),p('Lema de origen: '+x.source.lemma+' · '+x.source.postag+' · '+x.source.relation),p(x.head.status==='anchored'?'Núcleo: '+x.head.anchor.word+' · '+x.head.anchor.ref:x.head.status==='root'?'Raíz':'Núcleo sin ancla','muted'))),el('a',{href:q.source.url,target:'_blank',rel:'noopener'},'Fuente anotada')));
  }
 }finally{s.close();}
}
function showCultureReview(literature=false){
 const snapshot=M.clone(state.exam),d=el('dialog',{class:'panel culture-review'}),body=div('stack');
 const yearOf=u=>M.cultureYear(M.useMetadata(u).date);
 let year=M.cultureYear(snapshot.date)||M.cultureYear(new Date().toLocaleDateString('sv-SE'));
 const years=unique([year,...state.uses.map(yearOf).filter(Boolean)]).sort().reverse();
 let query='';
 function draw(){
  const stats=M.cultureCoverage(state.uses,year);
  if(literature){
   const rows=M.queryTexts(state.texts.filter(M.isLiterary),{query});
   body.replaceChildren(...rows.map(t=>disclosure([t.author,t.work,t.reference,t.title].filter(Boolean).join(' · '),
    el('p',{lang:'grc',class:'greek literal'},t.text),row(chip((stats.comments.get(M.exactKey(t.text))||0)+' usos en el curso'),
    btn('Usar para el comentario',()=>{
     const current=state.texts.find(x=>x.id===t.id);
     if(JSON.stringify(snapshot)!==JSON.stringify(state.exam)||JSON.stringify(current)!==JSON.stringify(t))throw Error('El borrador o la ficha ha cambiado.');
     const c=snapshot.cvProfile?.common||snapshot.freeCommon;
     if((c.commentary||c.commentaryRef)&&!confirm('¿Sustituir el fragmento y su referencia docente?'))return;
     changeExam(e=>M.setLiteraryPassage(e,current),true);d.close();
    })))));
   if(!rows.length)body.append(p('No hay coincidencias. Puedes añadir una ficha de poesía en Banco o escribir el fragmento en el examen.','muted'));
   return;
  }
  const topics=cultureChoices(snapshot.lang,'topic'),parts=cultureChoices(snapshot.lang,'short1');
  const used=items=>items.filter(x=>stats.counts.has(x.code)).length;
  body.replaceChildren(row(chip(stats.total+' usos registrados'),chip(used(topics)+'/7 temas'),chip(used(parts)+'/21 subapartados'),chip(stats.comments.size+' fragmentos distintos')),
   p('De septiembre a agosto. Incluye exámenes y repasos estructurados registrados. Cada apartado cuenta una vez por uso.','muted'),
   ...topics.map(t=>disclosure(t.code+' · '+t.value+' · '+(stats.counts.get(t.code)||0)+' desarrollos',
    ...parts.filter(x=>x.code.startsWith(t.code+'.')).map(x=>p(x.code+' · '+x.value.slice(t.value.length+3)+' · '+(stats.counts.get(x.code)||0)+' usos')))));
  if(stats.custom)body.append(p(stats.custom+' enunciados personalizados o antiguos sin asignar.','muted'));
 }
 d.append(row(h(2,literature?'Fragmentos del banco':'Cobertura de cultura'),btn('Cerrar',()=>d.close())),field('Curso académico',select(years.map(y=>[y,y]),year,v=>{year=v;draw();})));
 if(literature)d.append(field('Buscar fragmento',el('input',{type:'search',oninput:e=>{query=e.target.value;draw();}})));
 d.append(body);d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);draw();d.showModal();
}

// Shared grammar picker for Banco, Biblioteca and the active exam slot.
let grammarTaxonomy=null,grammarPrefs={scope:'bank',concepts:[],mode:'all',includePending:false,query:'',author:'',work:'',origin:'',region:'',year:'',session:'',difficulty:''};
async function getGrammarTaxonomy(){
 if(grammarTaxonomy)return grammarTaxonomy;
 const r=await fetch('data/grammar-taxonomy.json');if(!r.ok)throw Error('Repertorio gramatical no disponible.');
 grammarTaxonomy=validateTaxonomy(await r.json());return grammarTaxonomy;
}
function grammarMarkedText(text,evidence){
 const node=el('p',{lang:'grc',class:'greek grammar-result-text'});
 const ranges=evidence.flatMap(e=>e.ranges||[]).filter(r=>r.start>=0&&r.end>r.start&&text.slice(r.start,r.end)===r.text).sort((a,b)=>a.start-b.start||a.end-b.end);
 const merged=[];
 for(const r of ranges){const last=merged.at(-1);if(last&&r.start<=last.end)last.end=Math.max(last.end,r.end);else merged.push({start:r.start,end:r.end});}
 let from=0;for(const r of merged){node.append(text.slice(from,r.start),el('mark',{},text.slice(r.start,r.end)));from=r.end;}node.append(text.slice(from));return node;
}
async function grammarResultPassage(result){
 if(result.kind==='bank'||result.kind==='teacher'){
  const t=state.texts.find(x=>x.id===result.id);if(!t||t.text!==result.text)throw Error('La ficha ha cambiado: repite la búsqueda.');return t;
 }
 const w=catalog.find(x=>x.urn===result.urn&&x.sha256===result.editionSha256);
 if(!w)throw Error('Edición de origen no disponible.');
 const parsed=await loadWork(w),part=parsed.parts.find(x=>x.ref===result.reference);
 if(!part||part.text!==result.text||await sha256Text(part.text)!==result.textSha256)throw Error('La evidencia ya no coincide con la edición original.');
 const candidate=libraryPassage(w,[part],parsed.license);
 const existing=state.texts.find(t=>M.documentaryIdentity(t)===M.documentaryIdentity(candidate)&&t.text===candidate.text);
 return existing||candidate;
}
async function saveGrammarCorpus(result,proposal=null){
 const candidate=await grammarResultPassage(result),tag=proposal?ratifiedTag(candidate.text,proposal):null;
 let saved;
 mutate(s=>{
  M.importLibraryReferences(s,[candidate]);
  saved=s.texts.find(t=>M.documentaryIdentity(t)===M.documentaryIdentity(candidate));
  if(!saved||saved.text!==candidate.text)throw Error('La ficha existente no conserva las mismas posiciones exactas.');
  if(tag){
   const same=saved.tags.some(a=>a.concept===tag.concept&&M.grammarTagState(a)==='ratified'&&JSON.stringify(M.grammarTagRanges(saved.text,a))===JSON.stringify(tag.ranges));
   if(!same)saved.tags.push(tag);
   M.validateText(saved);
  }
 },false);
 return saved;
}
async function showGrammarSearch(options={}){
 const taxonomy=await getGrammarTaxonomy();
 const prefs={...grammarPrefs,concepts:[...grammarPrefs.concepts],...options};
 const d=el('dialog',{class:'panel grammar-dialog',style:'width:min(1100px,96vw);max-height:90vh;overflow:auto'});
 const chosen=div('row'),list=div('list grammar-results'),detail=div('stack'),summary=p('Elige al menos un concepto.','muted');
 const conceptSearch=el('input',{type:'search',placeholder:'Ej.: absoluto genitivo',oninput:()=>drawConcepts()});
 const conceptPicker=el('select',{onchange:()=>safe(()=>{const v=conceptPicker.value;if(v&&!prefs.concepts.includes(v))prefs.concepts.push(v);drawConcepts();})});
 const gfield=(label,node)=>{node.setAttribute('aria-label',label);return field(label,node);};
 const metadata=()=>[...state.texts,...catalog.map(w=>({author:w.author,work:w.work}))];
 const combo=(key,label,values)=>gfield(label,select([['','Todos'],...unique(values).map(x=>[x,x])],prefs[key]||'',v=>prefs[key]=v));
 function drawConcepts(){
  chosen.replaceChildren(...prefs.concepts.map(c=>row(chip(c),btn('Quitar '+c,()=>{prefs.concepts=prefs.concepts.filter(x=>x!==c);drawConcepts();},'grammar-remove'))));
  conceptPicker.replaceChildren(el('option',{value:''},'Añadir concepto'),...filterConcepts(taxonomy,conceptSearch.value).map(g=>el('optgroup',{label:g.group},...g.concepts.filter(c=>!prefs.concepts.includes(c)).map(c=>el('option',{value:c},c)))).filter(g=>g.children.length));
  conceptPicker.value='';
 }
 const pending=el('input',{type:'checkbox','aria-label':'Incluir propuestas pendientes',checked:prefs.includePending,onchange:e=>prefs.includePending=e.target.checked});
 const trans=el('input',{type:'checkbox','aria-label':'Solo traducción',checked:!!prefs.translationOnly,onchange:e=>prefs.translationOnly=e.target.checked});
 const used=el('input',{type:'checkbox','aria-label':'Excluir usados',checked:!!prefs.unusedOnly,onchange:e=>prefs.unusedOnly=e.target.checked});
 const lemmaField=gfield('Lema exacto',input(prefs.lemma||'',v=>prefs.lemma=v,{type:'search',lang:'grc'}));
 const same=el('input',{type:'checkbox',checked:!!prefs.sameWord,onchange:e=>prefs.sameWord=e.target.checked});
 const advanced=row(lemmaField,el('label',{class:'row'},same,'En la misma palabra'));
 advanced.hidden=prefs.scope!=='teacher';
 const searchButton=btn('Buscar evidencias',runSearch,'primary');
 let results=[],offset=0,busy=false;
 const close=()=>d.close();
 async function runSearch(){
  if(!prefs.concepts.length){summary.textContent='Selecciona al menos un concepto.';return;}
  if(busy)return;busy=true;searchButton.disabled=true;list.replaceChildren();detail.replaceChildren();summary.textContent='Buscando evidencias…';
  try{
   const criteria={...prefs,concepts:[...prefs.concepts]},texts=state.texts;
   if(criteria.scope==='teacher'&&criteria.lemma?.trim()&&!criteria.includePending){
    summary.textContent='Activa las propuestas pendientes para buscar lemas del corpus anotado.';return;
   }
   const bank=['bank','both'].includes(criteria.scope)?searchBankGrammar(texts,criteria.concepts,criteria):[];
   let corpus=[],teacher=[];
   if(criteria.scope==='teacher'&&!criteria.includePending)teacher=await searchTeacherGrammar(null,texts,criteria.concepts,criteria);
   else if(criteria.scope!=='bank'&&criteria.includePending){
    const s=await openAnalysisStore();try{
     if(criteria.scope==='teacher')teacher=await searchTeacherGrammar(s,texts,criteria.concepts,criteria);
     else corpus=await searchExternalGrammar(s,catalog,criteria.concepts,criteria);
    }finally{s.close();}
   }
   if(!d.isConnected)return;
   if(criteria.unusedOnly)await refreshNotebookUsed();
   results=[...bank,...corpus,...teacher].filter(r=>!criteria.unusedOnly||!academicUseCount({id:r.kind==='corpus'?'':r.id,text:r.text}));
   offset=0;grammarPrefs={...criteria,concepts:[...criteria.concepts]};
   summary.textContent=criteria.scope==='teacher'?results.length+' resultados · corpus docente anotado'+(!criteria.includePending?' · sólo ratificadas; activa propuestas para consultar el corpus':' · ratificadas y propuestas; divergencias morfológicas excluidas'):results.length+' resultados · '+results.filter(x=>x.kind==='bank').length+' del banco · '+results.filter(x=>x.kind==='corpus').length+' del corpus anotado'+(criteria.scope!=='bank'&&!criteria.includePending?' · activa propuestas para consultar el corpus':'');
   drawResults();
  }finally{busy=false;searchButton.disabled=false;}
 }
 function drawResults(){
  list.replaceChildren();
  if(!results.length){list.append(p('Sin evidencias registradas para esta consulta. No equivale a ausencia gramatical.','muted'));return;}
  for(const r of results.slice(offset,offset+40)){
   const concepts=[...new Set(r.evidence.map(e=>e.concept))],statuses=[...new Set(r.evidence.map(e=>e.status))];
   list.append(div('item',btn(r.title,()=>showResult(r)),div('meta',chip(r.kind==='teacher'?'Corpus docente anotado':r.kind==='bank'?tagLabel[r.origin]:'Corpus anotado'),...statuses.map(s=>chip(stateLabel(s))),r.reference),p(concepts.join(' · '),'muted'),p(r.text,'greek')));
  }
  if(results.length>40)list.append(row(btn('Anterior',()=>{offset=Math.max(0,offset-40);drawResults();},'',{disabled:offset===0}),chip((offset+1)+'–'+Math.min(offset+40,results.length)+' / '+results.length),btn('Siguiente',()=>{offset+=40;drawResults();},'',{disabled:offset+40>=results.length})));
 }
 function showResult(r){
  const first=state.texts.find(t=>t.id===r.id),eligible=r.kind==='corpus'||first&&M.isTranslationEligible(first);
  const open=async slot=>{
   const t=await grammarResultPassage(r);if(!M.isTranslationEligible(t))throw Error('Texto no habilitado para traducción.');
   close();await toExam(t,slot);
  };
  detail.replaceChildren(panel(h(2,r.title),div('meta',r.author,r.work,r.reference,chip(r.kind==='teacher'?'Corpus docente anotado':r.kind==='corpus'?'Corpus anotado':tagLabel[r.origin])),grammarMarkedText(r.text,r.evidence),
   row(r.kind!=='corpus'?btn('Abrir ficha',()=>{if(selectBank(r.id)){close();nav('bank');}}):btn('Guardar en banco',async()=>{const t=await saveGrammarCorpus(r);say('Ficha guardada sin confirmar propuestas.');if(selectBank(t.id)){close();nav('bank');}}),
    eligible?btn('Usar como A',()=>open('a'),'primary'):null,eligible?btn('Usar como B',()=>open('b')):null,eligible?btn('Añadir a cuaderno',async()=>{const t=await grammarResultPassage(r);close();await addToNotebook(t);}):null)),
   panel(h(3,'Evidencias ('+r.evidence.length+')'),p('Las marcas muestran posiciones literales. Una propuesta no es una ratificación.','muted'),...r.evidence.map(e=>div('item',row(chip(e.concept),chip(stateLabel(e.status)),e.contextual?chip('Interpretación contextual'):null,e.sourceId?chip(e.sourceId):null),p(e.ranges.length?e.ranges.map(x=>x.text).join(' … '):e.evidence||'Sin posición inequívoca','greek grammar-result-text'),e.ranges.length?div('meta',e.ranges.map(x=>(x.start+1)+'–'+x.end).join(' · ')):p('Sin ancla inequívoca','muted'),e.rule?p(e.rule+' · '+(e.sourceAnalysis||'')+' · '+(e.ruleRevision||'')+(e.sourceRuleRevision?' · '+e.sourceRuleRevision:''),'muted'):null,e.sourceSemantic?p('Etiqueta SG original: '+e.sourceSemantic,'muted'):null,e.sourceUrl?el('a',{href:e.sourceUrl,target:'_blank',rel:'noopener'},'Fuente de la propuesta'):null,
    r.kind==='corpus'&&e.status==='external'?btn('Confirmar esta etiqueta',async()=>{if(!confirm('¿Ratificar únicamente esta evidencia y guardarla en la ficha del banco? La anotación de origen se conserva.'))return;const t=await saveGrammarCorpus(r,e);say('Etiqueta ratificada en '+t.title+'.');}):null))));
 }
 d.append(row(h(2,'Buscador gramatical'),btn('Cerrar',close)),
  panel(row(gfield('Buscar concepto',conceptSearch),gfield('Concepto',conceptPicker),gfield('Coincidencia',select([['all','Todos los conceptos'],['any','Alguno de los conceptos']],prefs.mode,v=>prefs.mode=v))),chosen,
   row(gfield('Ámbito',select([['bank','Banco docente'],['teacher','Corpus docente anotado'],['corpus','Corpus anotado'],['both','Banco y corpus']],prefs.scope,v=>{prefs.scope=v;advanced.hidden=v!=='teacher';})),el('label',{class:'row'},pending,'Incluir propuestas pendientes'),el('label',{class:'row'},trans,'Solo traducción'),el('label',{class:'row'},used,'Excluir usados')),
   advanced,row(gfield('Buscar texto o referencia',input(prefs.query,v=>prefs.query=v,{type:'search'})),combo('author','Autor',metadata().map(t=>t.author)),combo('work','Obra',metadata().map(t=>t.work)),gfield('Procedencia',select([['','Todas'],...Object.entries(tagLabel)],prefs.origin,v=>prefs.origin=v))),
   el('details',{},el('summary',{},'Dificultad'),row(gfield('Dificultad',select([['','Todas'],['?','Sin revisar'],['B','Básica'],['M','Media'],['A','Alta']],prefs.difficulty,v=>prefs.difficulty=v)))),
   row(searchButton,summary)),div('split',panel(list),detail));
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);drawConcepts();d.showModal();
}

async function showPauInventory(){
 const response=await fetch('data/pau/cv-archive-inventory.json');if(!response.ok)throw Error('Inventario histórico no disponible.');
 const inventory=await response.json(),docs=state.pauDocuments||[];
 const dialog=el('dialog',{class:'panel',style:'width:min(850px,95vw);max-height:90vh;overflow:auto'});
 const rows=div('stack'),summary=p('','muted');
 const check=p('','muted'),pdf=el('input',{type:'file',accept:'application/pdf,.pdf','aria-label':'Comprobar original PDF'});
 pdf.onchange=()=>safe(async()=>{
  const file=pdf.files[0];if(!file)return;
  check.textContent='Comprobando…';pdf.disabled=true;
  try{
   if(file.size>50000000)throw Error('PDF demasiado grande.');
   const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer()));
   const hash=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
   const match=inventory.records.find(r=>r.sha256===hash);
   check.textContent=match?'Coincidencia exacta · '+match.year+' · '+match.month:'La huella no coincide con los originales registrados.';
  }catch(e){check.textContent=e.message;}finally{pdf.disabled=false;pdf.value='';}
 });
 const stored=r=>r.sha256?docs.some(d=>d.source?.sha256===r.sha256):false;
 const renderRows=year=>{
  rows.replaceChildren();
  const found=inventory.records.filter(r=>!year||String(r.year)===year);
  for(const r of found){
   const label=r.session==='ordinary'?'Ordinaria':r.session==='extraordinary'?'Extraordinaria':'Extra DANA';
   const status=stored(r)?'Original identificado en archivo local':r.discovery==='private-transcription-prepared'?'Paquete privado preparado':r.discovery==='official-subject-link-located'?'Enlace de examen localizado':'Por recuperar';
   rows.append(div('item',row(el('strong',{},r.year+' · '+label+(r.month?' · '+r.month:'')),chip(status)),p(r.note||'Convocatoria del índice; documento pendiente.','muted'),r.review?disclosure('Estructura cotejada',...r.review.map(x=>p(x))):null,row(el('a',{href:r.sourceIndex,target:'_blank',rel:'noopener'},'Índice de origen'),r.examLink?el('a',{href:r.examLink,target:'_blank',rel:'noopener'},'Enlace de Grec II'):null)));
  }
  summary.textContent=found.length+' convocatorias del inventario · '+found.filter(stored).length+' originales reconocidos por huella en este dispositivo';
 };
 dialog.append(row(h(2,'Inventario histórico valenciano'),btn('Cerrar',()=>dialog.close())),disclosure('Comprobar original PDF',p('La comprobación se realiza en el dispositivo y no importa el examen.'),pdf,check),field('Año',select([['','Todos'],...unique(inventory.records.map(r=>String(r.year))).reverse().map(y=>[y,y])],'',renderRows)),summary,rows);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();renderRows('');
}
function showPauArchive(docId){const docs=state.pauDocuments||[];const d=el('dialog',{class:'panel',style:'width:min(850px,95vw);max-height:90vh;overflow:auto'},btn('Cerrar',()=>{d.close();d.remove();}),h(2,'Archivo de exámenes PAU'),btn('Inventario histórico CV',()=>{d.close();d.remove();return showPauInventory();}));const body=div('stack');const show=id=>{body.replaceChildren();const x=docs.find(v=>v.id===id);if(!x){body.append(p('Todavía no hay documentos importados.'));return;}body.append(h(3,x.region+' · '+x.year+' · '+x.session),p(x.source.filename+' · SHA-256 '+x.source.sha256,'muted'),p(x.transcriptionStatus,'muted'),...x.sourceAnomalies.map(v=>p(v,'notice')));for(const q of x.sections)body.append(h(3,'Apartado '+q.id+(q.points===null?'':' · '+q.points+' p.')),el('pre',{style:'white-space:pre-wrap;overflow-wrap:anywhere;font:inherit'},q.text));for(const q of x.passages)body.append(h(3,q.option+' · '+q.title),p(q.markedText,'greek'),p(q.notes));if(x.underlined.length)body.append(p('Subrayados comprobados: '+x.underlined.map(v=>v.language+': '+v.text).join(' · ')));const details=el('details',{},el('summary',{},'Extracción íntegra por páginas'));x.pageTexts.forEach((v,i)=>details.append(h(3,'Página '+(i+1)),el('pre',{style:'white-space:pre-wrap;overflow-wrap:anywhere;font:inherit'},v)));body.append(details);};d.append(field('Documento',select(docs.map(x=>[x.id,x.region+' · '+x.year+' · '+x.session]),docId||docs[0]?.id||'',show)),body);document.body.append(d);d.showModal();show(docId||docs[0]?.id);}
function renderLibrary(){
 const selectWork=select(catalog.map((w,i)=>[String(i),w.author+' · '+w.work+(w.genre==='poetry'?' · poesía':'')]),String(workIndex),v=>{workIndex=Number(v);workData=null;range=[0,0];libQuery='';libGroup='';libLimit=120;libEditorial=null;libRangeMode=false;render();});
 libList=div('list');libPreview=div('stack');libStatus=el('span',{class:'muted'});
 libSearch=field('Buscar referencia o palabras',el('input',{type:'search',value:libQuery,oninput:e=>{libQuery=e.target.value;libLimit=120;drawLibrary();}}));
 libLayout=div('split library-layout',panel(libSearch,libList),libPreview);
 app.append(h(1,'Biblioteca griega'),panel(row(field('Edición',selectWork,'wide-select'),btn('Abrir / descargar obra',openWork,'primary')),libStatus,p('Elige una obra y guarda únicamente los pasajes que quieras incorporar al banco.','muted'),disclosure('Herramientas de consulta',row(btn('Cotejar anotaciones',showExternalImporter),btn('Buscador gramatical',()=>showGrammarSearch({scope:'corpus'}))))),libLayout);drawLibrary();
}
async function openWork(){const i=workIndex,w=catalog[i],target=libStatus;target.textContent='Abriendo '+w.work+'…';try{const data=await loadWork(w);if(page!=='library'||workIndex!==i||libStatus!==target)return;workData=data;range=[0,0];libGroup='';libLimit=120;libEditorial=null;libRangeMode=false;drawLibrary();}catch(e){if(libStatus===target)target.textContent=e.message||String(e);throw e;}}
function drawLibrary(){
 libList.replaceChildren();libPreview.replaceChildren();libLayout.classList.toggle('has-work',!!workData);libSearch.hidden=!workData;
 if(!workData){libList.append(p('Abre una obra para recorrer sus pasajes.','muted'));return;}
 libStatus.textContent=workData.parts.length+' pasajes · '+workData.source.author+' · '+workData.source.work;
 libList.append(row(btn(libRangeMode?'Terminar selección de tramo':'Seleccionar tramo',()=>{libRangeMode=!libRangeMode;drawLibrary();},'',{'aria-pressed':libRangeMode})));
 const q=M.searchKey(libQuery),canonical=workData.canonical;
 const inGroup=ref=>!libGroup||ref===libGroup||ref.startsWith(libGroup+'.');
 const matchesText=(ref,text)=>!q||M.searchKey(ref+' '+text).includes(q);
 const groupLabel=g=>g.path.map(x=>(x.kind==='book'?'Libro ':'Cap. ')+x.n).join(' · ');
 if(canonical){
  libList.append(field('Sección de la obra',select([['','Toda la obra'],...canonical.groups.map(g=>[g.ref,groupLabel(g)+' ('+g.count+')'])],libGroup,v=>{libGroup=v;libLimit=120;libEditorial=null;drawLibrary();})));
  libList.append(p('Corpus íntegro: '+canonical.units.length+' referencias; '+workData.parts.length+' de texto principal.','muted'));
 }
 const matched=workData.parts.map((x,i)=>({x,i})).filter(({x})=>inGroup(x.ref)&&matchesText(x.ref,x.text));
 libList.append(p(matched.length+' coincidencias · '+Math.min(libLimit,matched.length)+' visibles','muted'));
 for(const {x,i} of matched.slice(0,libLimit)){
  libList.append(div('item'+(i>=range[0]&&i<=range[1]&&!libEditorial?' selected':''),row(btn(x.label,()=>{libEditorial=null;range=[i,i];drawLibrary();},'',{'aria-label':'Seleccionar '+x.label}),libRangeMode?btn('Desde',()=>{libEditorial=null;range=[i,Math.max(i,range[1])];drawLibrary();}):null,libRangeMode?btn('Hasta',()=>{libEditorial=null;range=[Math.min(i,range[0]),i];drawLibrary();}):null),p(x.text,'greek')));
 }
 if(matched.length>libLimit)libList.append(btn('Mostrar más',()=>{libLimit+=120;drawLibrary();}));
 const editorialLabel=x=>x.kind==='quotation'?'Cita de otro testimonio':'Pasaje marcado como suprimido';
 const showEditorial=u=>panel(h(2,'Referencia '+u.ref),p('Capa editorial: no entra en el texto principal ni en el sorteo.','notice'),...u.editorial.map(x=>div('stack',chip(editorialLabel(x)),p(x.text,'greek'))));
 if(canonical){
  const excluded=canonical.units.filter(u=>u.status!=='main'&&inGroup(u.ref)&&matchesText(u.ref,u.editorial.map(x=>x.text).join(' ')));
  if(excluded.length)libList.append(div('stack',h(3,'Referencias editoriales ('+excluded.length+')'),...excluded.map(u=>row(chip(u.ref),btn('Consultar '+u.ref,()=>{libEditorial=u.ref;drawLibrary();})))));
  if(libEditorial){
   const u=canonical.units.find(x=>x.ref===libEditorial);
   if(u){libPreview.append(showEditorial(u),el('a',{href:workData.source.local||workData.source.url,target:'_blank',rel:'noopener'},'Original TEI'));return;}
  }
 }
 const selectedParts=workData.parts.slice(range[0],range[1]+1);
 const crosses=canonical&&selectedParts.some((p,i)=>i>0&&p.canonicalOrdinal!==selectedParts[i-1].canonicalOrdinal+1);
 const annotations=canonical?selectedParts.map(p=>canonical.units[p.canonicalOrdinal]).filter(u=>u.editorial.length):[];
 libPreview.append(panel(h(2,'Pasaje seleccionado'),p(selectedParts.length+' secciones · '+selectedParts[0].label+' – '+selectedParts.at(-1).label,'muted'),p(selectedParts.map(x=>x.text).join('\n'),'greek'),crosses?p('La selección salta referencias editoriales. Elige un tramo consecutivo.','notice'):null,btn('Guardar en el banco',()=>{const t=libraryPassage(workData.source,selectedParts,workData.license);mutate(s=>{M.addText(s,t);},false);if(selectBank(t.id))nav('bank');},'primary',{disabled:!!crosses}),el('a',{href:workData.source.local||workData.source.url,target:'_blank',rel:'noopener'},'Original TEI'),workData.source.local?el('a',{href:workData.source.url,target:'_blank',rel:'noopener'},'Fuente de la edición'):null,p(providerLabel(workData.source)+' · '+workData.source.edition+' · '+workData.license,'muted')));
 if(annotations.length)libPreview.append(el('details',{},el('summary',{},'Aparato editorial de la selección'),...annotations.map(showEditorial)));
 if(canonical&&selectedParts.length===1){const target=div('stack'),part=selectedParts[0],source=workData.source;libPreview.append(btn('Consultar anotaciones guardadas',()=>showExternalComparison(source,part,target)),target);}
}
// Shared review dialog: no write occurs until the teacher confirms.
function showEditorialUpdate(old,plan,apply,{notebook=false}={}){
 const d=el('dialog',{class:'panel',style:'width:min(980px,96vw);max-height:90vh;overflow:auto'});
 const lostQuestions=plan.clearedQuestions||[],reviewQuestions=plan.reviewQuestions||[];
 const removals=plan.removed.length+Number(!!plan.removedSyntax)+lostQuestions.length;
 const items=[...plan.removed.map(x=>['Subrayado',x.word+' · '+x.reason]),...(plan.removedSyntax?[['Fragmento sintáctico',plan.removedSyntax]]:[]),...lostQuestions.map(x=>[x.label,x.value])];
 const confirmed=el('input',{type:'checkbox',checked:false,style:'width:auto'}),discard=el('input',{type:'checkbox',checked:false,style:'width:auto'});
 const submit=btn('Aplicar actualización',()=>{apply({confirmed:confirmed.checked,discardUnresolved:discard.checked});d.close();},'primary',{disabled:true});
 const update=()=>submit.disabled=!confirmed.checked||(removals>0&&!discard.checked);
 confirmed.addEventListener('change',update);discard.addEventListener('change',update);
 d.append(row(h(2,'Actualizar desde el banco'),btn('Cancelar',()=>d.close())),
  p('Compara las dos copias. La ficha del banco y los usos académicos anteriores no se modifican.','muted'),
  div('split',panel(h(3,'Copia actual'),renderMarked(old)),panel(h(3,'Copia del banco'),renderMarked(plan.passage))),
  row(chip(plan.retained.length+' subrayados conservados'),chip(plan.glossaryCount+' glosas conservadas'),chip(removals+' elementos sin ancla segura')),
  items.length?panel(h(3,'Elementos que se retirarán si confirmas'),...items.map(([label,value])=>div('item',chip(label),p(value,'greek')))):p('No se han localizado marcas ni preguntas que deban retirarse.','muted'),
  reviewQuestions.length?panel(h(3,'Preguntas conservadas para revisión'),...reviewQuestions.map(x=>div('item',chip(x.label),p(x.value)))):null,
  plan.changedText?p(notebook?'Se conservan título docente, preguntas, glosario y notas. Revisa su adecuación al nuevo texto. La revisión de programación anterior puede quedar desactualizada. Cancela y guarda primero si necesitas conservar cambios aún no guardados.':'Se conservan título docente, preguntas válidas, glosas y la otra opción. Revisa su adecuación y las preguntas libres o comunes. Se guardará una versión del borrador anterior.','notice'):null,
  removals?el('label',{class:'row'},discard,'Acepto retirar los elementos sin ancla inequívoca.'):null,
  el('label',{class:'row'},confirmed,'He revisado la actualización y los elementos conservados.'),row(submit,btn('Cancelar actualización',()=>d.close())));
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
}
function updateExamFromBank(slot){
 const snapshot=M.clone(state.exam),old=snapshot[slot],t=state.texts.find(t=>t.id===old?.source.id);
 if(!t)throw Error('La ficha de origen no está en el banco.');
 const source=M.clone(t),plan=planExamBankUpdate(snapshot,slot,source);
 if(!plan.changedText&&!plan.changedSource){say('La copia ya coincide con el banco.');return;}
 showEditorialUpdate(old,plan,approval=>{
  if(JSON.stringify(state.exam)!==JSON.stringify(snapshot)||JSON.stringify(state.texts.find(t=>t.id===source.id))!==JSON.stringify(source))throw Error('El borrador o la ficha ha cambiado; repite la actualización.');
  mutate(s=>{const updated=approveExamBankUpdate(s.exam,slot,source,approval);M.saveVersion(s);s.exam=updated.exam;},true);
  say('Copia '+slot.toUpperCase()+' actualizada; versión anterior conservada.');
 });
}
function updateNotebookFromBank(entryId){
 if(notebookSaving)throw Error('Termina el guardado actual.');
 const snapshot=M.clone(notebookDraft),entry=snapshot.entries.find(e=>e.id===entryId),old=entry?.passage,t=state.texts.find(t=>t.id===old?.source.id);
 if(!t)throw Error('La ficha de origen no está en el banco.');
 const source=M.clone(t),plan=planPassageBankUpdate(old,source);
 if(!plan.changedText&&!plan.changedSource){say('La copia ya coincide con el banco.');return;}
 showEditorialUpdate(old,plan,approval=>{
  if(notebookSaving||JSON.stringify(notebookDraft)!==JSON.stringify(snapshot)||JSON.stringify(state.texts.find(t=>t.id===source.id))!==JSON.stringify(source))throw Error('El cuaderno o la ficha ha cambiado; repite la actualización.');
  notebookChange(n=>N.updateEntryFromBank(n.entries.find(e=>e.id===entryId),source,approval),true);
  say('Copia del cuaderno actualizada. Guarda la nueva revisión cuando esté lista.');
 },{notebook:true});
}
let preview,examTotal;
function changeExam(fn,redraw=false){mutate(s=>{M.assertActiveGreek2(s.exam);fn(s.exam);},redraw);}
function changePass(fn,redraw=false){changeExam(e=>fn(e[activePass]),redraw);}
function fitPrompts(){
 if(page!=='exam')return;
 for(const node of app.querySelectorAll('.auto-prompt')){
  node.style.height='auto';
  node.style.height=(node.scrollHeight+node.offsetHeight-node.clientHeight)+'px';
 }
}
window.addEventListener('resize',fitPrompts);
app.addEventListener('input',event=>{if(event.target.matches('.auto-prompt'))fitPrompts();});
function renderExam(){
 if(state.exam.course!=='greek2'){
  const e=state.exam;preview=null;examTotal=null;
  app.append(h(1,'Δοκιμαστής · Creador de exámenes'),panel(h(2,'Borrador histórico de Griego I'),p('Se conserva intacto. Kibotos sólo permite preparar nuevos documentos de Griego II.','notice'),row(btn('Archivar y crear examen de Griego II',()=>{if(confirm('¿Conservar el borrador histórico y empezar otro de Griego II?'))mutate(s=>M.archiveLegacyDraft(s));},'primary'),btn('Descargar .examen',()=>download('Kibotos-'+e.id+'.examen',JSON.stringify({schema:'kibotos-exam/v1',exam:e},null,2)))),sheet(e)));
  return;
 }
 const e=state.exam,pass=e[activePass];preview=div('preview exam-sheet');examTotal=el('span',{class:'chip'});const buttons=row(btn('Nuevo',()=>{if(confirm('¿Crear un examen nuevo? Se conserva una versión del actual.')){activePass='a';mutate(s=>{M.saveVersion(s);s.exam=M.createExamForModel(e.cvProfile?.mode||'',e.lang);});}}),btn('Guardar versión',()=>{let existing=false;mutate(s=>{const count=s.versions.length;M.saveVersion(s);existing=s.versions.length===count;});say(existing?'Ya existe esta versión exacta.':'Versión guardada.');}),disclosure('Archivos de examen',row(btn('Abrir examen',()=>pickFile(raw=>{const candidate=raw.exam||raw;M.validateExam(candidate);if(candidate.course==='greek1'){if(confirm('¿Incorporar el examen histórico al archivo de sólo consulta sin cambiar el borrador activo?'))mutate(s=>M.archiveExam(s,candidate));return;}if(confirm('¿Abrir como borrador independiente?'))mutate(s=>{M.saveVersion(s);s.exam={...M.clone(candidate),id:M.id()};});})),btn('Descargar .examen',async()=>{const snapshot=M.clone(state.exam);if(workspace.status().pending||workspace.status().failed)await workspace.flush();download('Kibotos-'+snapshot.id+'.examen',JSON.stringify({schema:'kibotos-exam/v1',exam:snapshot},null,2));}))),btn('Word',()=>downloadExamWord(M.clone(state.exam)),'primary'),btn('Imprimir / PDF',printExam),btn('Registrar uso',()=>{if(confirm('¿Registrar este examen o repaso como utilizado, con todas sus opciones presentes?')){let existing=false;mutate(s=>{const count=s.uses.length;M.markUsed(s);existing=s.uses.length===count;});say(existing?'Esta versión ya está registrada para esa fecha y tipo.':'Uso académico registrado.');}}));
 const meta=panel(row(field('Tipo',select(Object.entries(typeLabel),e.type,v=>changeExam(x=>x.type=v))),field('Fecha',input(e.date,v=>changeExam(x=>x.date=v),{type:'date'}))),row(field('Título',input(e.title,v=>changeExam(x=>x.title=v))),field('Unidad / evaluación',input(e.unit,v=>changeExam(x=>x.unit=v))),field('Lengua del documento',select([['es','Castellano'],['va','Valenciano (enunciados editables)']],e.lang,v=>changeExam(x=>M.setLanguage(x,v),true)))),field('Modelo de examen',select(PROFILES,e.cvProfile?.mode||'',v=>{
  if(v===(e.cvProfile?.mode||''))return;
  if(!confirm('¿Crear un nuevo borrador con este modelo? El documento actual se conservará íntegro como versión independiente.')){render();return;}
  activePass='a';mutate(s=>{M.saveVersion(s);s.exam=M.createExamForModel(v,e.lang);
   const prior=e.cvProfile?.common||e.freeCommon;
   if(prior){if(v)s.exam.cvProfile.common=M.clone(prior);else s.exam.freeCommon=M.clone(prior);}
   for(const slot of ['a','b'])if(e[slot]){
    s.exam[slot]=structuredClone(e[slot]);
    if(v){delete s.exam[slot].decline;delete s.exam[slot].syntaxAlt;delete s.exam[slot].secondRoot;if(s.exam[slot].etym!==undefined)s.exam[slot].marks=[];s.exam[slot].syntax='';delete s.exam[slot].etym;}
    M.suggestQuestions(s.exam,slot);
   }});
 }),'wide-select'),e.cvProfile?p('Modelo estructurado: revisa las preguntas y la optatividad antes de exportar.','muted'):null);
 meta.classList.add('document-meta');
 const options=panel(div('section-heading',h(2,'Texto '+activePass.toUpperCase()),row(btn('A',()=>{activePass='a';render();},activePass==='a'?'primary':''),btn('B',()=>{activePass='b';render();},activePass==='b'?'primary':''))),row(btn('Corpus griego…',()=>openGreekCorpus()),btn('Banco de textos…',()=>showExamBankPicker(activePass),'primary'),btn('Buscar gramática',()=>showGrammarSearch({translationOnly:true})),pass?btn('Quitar '+activePass.toUpperCase(),()=>{if(confirm('¿Quitar este texto del examen?'))changeExam(x=>{x[activePass]=null;clearCvSlot(x,activePass);M.balanceRoots(x);},true);},'danger'):null));
 if(pass){let syntaxValue=pass.syntax;options.append(div('meta',pass.source.author,pass.source.work,pass.source.reference,chip(tagLabel[pass.source.origin])),field('Título del pasaje',input(M.passageTitle(pass),v=>changePass(x=>{if(v.trim())x.editorialTitle=v.trim();else delete x.editorialTitle;},true))),btn('Actualizar desde el banco',()=>updateExamFromBank(activePass),'',{disabled:!state.texts.some(t=>t.id===pass.source.id)}),field('Copia editable del pasaje (el banco no cambia)',textarea(pass.text,v=>{if(v===pass.text)return;if((pass.marks.length||pass.syntax||pass.glossary.length||e.cvProfile)&&!confirm('Al editar el texto se borrarán las marcas, el glosario y las preguntas vinculadas de esta opción. ¿Continuar?')){render();return;}changeExam(x=>{M.replacePassageText(x[activePass],v);clearCvSlot(x,activePass);},true);},{class:'greek',lang:'grc',rows:5})),btn('Completar preguntas del pasaje',()=>changeExam(x=>M.suggestQuestions(x,activePass),true)),e.cvProfile?p('El análisis y la declinación se subrayan automáticamente en la vista previa.','muted'):div('stack',p('Pulsa las palabras que quieras subrayar para el análisis morfológico.','muted'),wordEditor(pass),field('Fragmento de análisis sintáctico (literal)',input(syntaxValue,v=>{changePass(x=>x.syntax=v,true);},{lang:'grc'})),pass.decline?wordChoice('Forma para declinación',pass,pass.decline,v=>{if(v)changePass(x=>x.decline=v,true);}):null,
 pass.syntaxAlt?field('Sintaxis · alternativa 2',input(pass.syntaxAlt,v=>{if(v.trim())changePass(x=>x.syntaxAlt=v,true);},{lang:'grc'})):null,
 wordChoice('Étimo del pasaje',pass,pass.etym||'',v=>changePass(x=>x.etym=v,true)),
 !e.b&&pass.secondRoot?wordChoice('Segundo étimo',pass,pass.secondRoot,v=>{if(v)changePass(x=>x.secondRoot=v,true);}):null),h(3,'Vocabulario del pasaje'),glossEditor(pass));if(pass.source.docxImport)options.append(docxReadingInfo(pass.source));}
 const qs=e.cvProfile?cvEditor(e):panel(div('section-heading',h(2,'Preguntas comunes'),examTotal),e.freeCommon?commonEditor(e):btn('Añadir temas y cuestiones de cultura',()=>changeExam(x=>x.freeCommon=cultureDefaults(x.lang),true)),...e.questions.map((q,i)=>div('q',field('Enunciado '+(i+1),input(q.prompt,v=>changeExam(x=>x.questions[i].prompt=v))),field('Puntos',input(q.points,v=>changeExam(x=>x.questions[i].points=Number(v)),{type:'number',step:'0.25',min:'0',max:'10'})),btn('Quitar',()=>changeExam(x=>{if(x.questions.length===1)throw Error('Debe existir alguna pregunta.');x.questions.splice(i,1);},true),'danger'),textarea(q.body,v=>changeExam(x=>x.questions[i].body=v),{rows:2,placeholder:'Subpreguntas o ejercicios concretos (sin soluciones)'}))),btn('Añadir pregunta',()=>changeExam(x=>x.questions.push({kind:'custom',prompt:'Nueva pregunta',points:0,body:''}),true)),field('Instrucciones generales',textarea(e.common,v=>changeExam(x=>x.common=v),{rows:2})));
 app.append(div('section-heading',h(1,'Δοκιμαστής · Creador de exámenes'),buttons),div('split',div('stack',meta,options,qs),div('stack sticky',h(2,'Vista previa'),preview)));refreshPreview();fitPrompts();
}
function showCvQuestionPicker(slot,key,label){
 const snapshot=M.clone(state.exam),pass=snapshot[slot],candidates=availableCvQuestionCandidates(snapshot,slot,key);
 if(!pass||cvQuestionLocked(snapshot,slot,key)||!candidates.length)throw Error('No hay candidatas disponibles.');
 const d=el('dialog',{class:'panel',style:'width:min(820px,95vw);max-height:90vh;overflow:auto'});
 d.append(row(h(2,label+' · texto '+slot.toUpperCase()),btn('Cerrar',()=>d.close())),
  ...candidates.map(c=>div('item',el('p',{lang:'grc',class:'greek'},pass.text.slice(Math.max(0,c.start-60),c.start),el('mark',{},c.fragment),pass.text.slice(c.end,c.end+60)),
   row(btn(c.value,()=>{if(JSON.stringify(snapshot)!==JSON.stringify(state.exam))throw Error('El borrador ha cambiado; repite la selección.');
    changeExam(x=>selectCvQuestion(x,slot,key,c),true);d.close();},'',{disabled:c.value===snapshot.cvProfile[slot][key]})))));
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
}
function wordChoice(label,pass,value,apply){
 const forms=new Set(M.words(pass?.text||'').map(w=>w.word));
 return field(label,select([['','Sin seleccionar'],...[...forms].map(w=>[w,w])],value,apply));
}
function commonEditor(e){
 const get=x=>x.cvProfile?.common||x.freeCommon,c=get(e);
 const menus=new Map();
 const common=(key,v)=>{
  changeExam(x=>get(x)[key]=v);
  for(const [k,refresh] of menus)refresh(get(state.exam));
 };
 const free=(label,key)=>field(label,textarea(c[key],v=>common(key,v),{rows:key==='commentary'?5:2,class:'auto-prompt'}));
 const choose=(label,key)=>{
  const choices=cultureChoices(e.lang,key);
  const sibling=key==='short1'?'short2':key==='short2'?'short1':null;
  const control=select([['','Elegir del temario'],...choices.map(x=>[x.value,x.code+' · '+x.value])],choices.some(x=>x.value===c[key])?c[key]:'',v=>{
   if(!v)return;
   changeExam(x=>{const target=get(x);
    if(sibling&&M.exactKey(target[sibling])===M.exactKey(v))throw Error('Elige dos cuestiones breves distintas.');
    target[key]=v;
   },true);
  });
  const sync=values=>{
   control.value=choices.some(x=>x.value===values[key])?values[key]:'';
   if(sibling)for(const option of control.options)option.disabled=!!option.value&&option.value===values[sibling];
  };
  menus.set(key,sync);sync(c);
  return field(label,control,'wide-select');
 };
 return div('stack',p('Subraya cada helenismo con dobles corchetes, por ejemplo [[teatro]].','muted'),free('Helenismos: enunciado y oraciones','reverse'),free('Lista de étimos (si procede)','rootList'),row(h(3,'Cultura · 2 p.'),btn('Cobertura por curso',()=>showCultureReview())),choose('Temario general','topic'),free('Tema de desarrollo (1,5 p.)','topic'),choose('Subtema 1','short1'),free('Cuestión breve 1','short1'),choose('Subtema 2','short2'),free('Cuestión breve 2','short2'),div('stack',h(3,'Alternativa de comentario (2 p.)'),btn('Elegir fragmento griego',()=>showCultureReview(true)),free('Fragmento literario','commentary'),free('Referencia docente (no se exporta)','commentaryRef')));
}
function cvEditor(e){
 const p0=e.cvProfile,c=p0.common,slot=activePass,q=p0[slot];
 const edit=(key,v)=>changeExam(x=>x.cvProfile[slot][key]=v);
 const linked=(label,key)=>key.startsWith('etym')?wordChoice(label,e[slot],q[key],v=>changeExam(x=>{x.cvProfile[slot][key]=v;if(slot==='a'&&key==='etym2')delete x.cvProfile.autoRoot;},true)):field(label,input(q[key],v=>edit(key,v),{lang:'grc',class:'greek'}));
 const assisted=(label,key,control)=>{
  const other=btn('Otra',()=>changeExam(x=>regenerateCvQuestion(x,slot,key),true),'',{'aria-label':'Otra · '+label});
  const pick=btn('Elegir',()=>showCvQuestionPicker(slot,key,label),'',{'aria-label':'Elegir · '+label});
  const count=chip('');
  const lock=btn('Bloquear',()=>{
   changeExam(x=>setCvQuestionLock(x,slot,key,!cvQuestionLocked(x,slot,key)));
   syncButtons();
  },'',{'aria-label':'Bloqueo · '+label,disabled:!e[slot]});
  function syncButtons(){
   const current=state.exam,locked=cvQuestionLocked(current,slot,key),pool=availableCvQuestionCandidates(current,slot,key);
   lock.textContent=locked?'Desbloquear':'Bloquear';lock.setAttribute('aria-pressed',String(locked));
   other.disabled=pick.disabled=locked||!pool.some(c=>M.exactKey(c.value)!==M.exactKey(current.cvProfile[slot][key]));
   count.textContent=pool.length+' candidatas revisadas';
  }
  syncButtons();
  return div('stack',control,div('question-tools',other,pick,lock,count));
 };
 const issues=div('notice');issues.id='profile-issues';
 return panel(div('section-heading',h(2,'Preguntas · '+(p0.mode==='cv-2027'?'PAU CV 2027':'modelo docente')),examTotal),h(3,'Preguntas vinculadas al texto '+slot.toUpperCase()),p('Modelo 2026 · Cita en cada pregunta de sintaxis una palabra o construcción literal. Dos alternativas de morfología (1 p.) y dos de sintaxis (1 p.). Se responde una de cada bloque.','muted'),p('Otra selecciona sólo evidencias auditadas o ratificadas de la copia exacta. El bloqueo afecta a la regeneración; la edición manual sigue disponible.','muted'),row(assisted('Forma para análisis','analysis',linked('Forma para análisis','analysis')),assisted('Forma para declinación','decline',linked('Forma para declinación','decline'))),assisted('Sintaxis · alternativa 1','syntax1',field('Sintaxis · alternativa 1',textarea(q.syntax1,v=>edit('syntax1',v),{rows:2}))),assisted('Sintaxis · alternativa 2','syntax2',field('Sintaxis · alternativa 2',textarea(q.syntax2,v=>edit('syntax2',v),{rows:2}))),h(3,'Etimología · 1 p.'),row(linked('Étimo 1 del texto','etym1'),linked('Étimo 2 del texto','etym2')),p(p0.derivationFormat==='two-roots'?'Selecciona exactamente dos étimos en total entre A y B. La alternativa inversa es común.':'Perfil histórico: dos étimos de al menos un texto. La alternativa inversa es común.','muted'),commonEditor(e),field('Instrucciones generales',textarea(e.common,v=>changeExam(x=>x.common=v),{rows:2})),issues);
}
function wordEditor(pass){const node=div('greek');let offset=0;M.words(pass.text).forEach((w,i)=>{node.append(pass.text.slice(offset,w.start));const b=el('button',{type:'button',class:'word','aria-pressed':pass.marks.includes(i),'aria-label':w.word,onclick:()=>safe(()=>{changePass(x=>{x.marks=x.marks.includes(i)?x.marks.filter(a=>a!==i):[...x.marks,i].sort((a,b)=>a-b);});b.setAttribute('aria-pressed',String(state.exam[activePass].marks.includes(i)));})},w.word);node.append(b);offset=w.end;});node.append(pass.text.slice(offset));return node;}
function vocabularyPicker(lang,passage,apply){
 const book=savedVocabulary();
 if(!book)throw Error('Carga primero el vocabulario desde Léxico o el paquete CV 2027.');
 const dialog=el('dialog',{class:'panel glossary-picker'});
 const selected=new Map(),list=div('stack'),summary=p('','muted');
 const search=el('input',{type:'search','aria-label':'Buscar glosas',placeholder:'Griego, castellano o valenciano'});
 let limit=30,matching=null;
 const original=state.texts.find(t=>t.id===passage.source.id&&t.origin==='teacher'&&t.text===passage.text);
 const scope=el('input',{type:'checkbox',disabled:true,onchange:()=>{limit=30;draw();}});
 const note=p('','muted');
 async function matchPassage(){
  if(!original)return;
  note.textContent='Comprobando lemas del pasaje…';
  try{
   const db=await openAnalysisStore();
   let read;
   try{read=await readBankWords(db,state.texts,original,readerOverlay);}finally{db.close();}
   if(!dialog.open)return;
   matching=new Set();
   for(const token of corpusTokens(original.text)){
    const r=read(token);
    for(const x of r.supplement?[r.supplement]:r.readings){
     for(const hit of book.lookup(x.lemma,x.postag))matching.add(hit.row);
    }
   }
   scope.disabled=!matching.size;
   note.textContent=matching.size?'Incluye propuestas pendientes. Revisa cada acepción.':'Sin coincidencias anotadas.';
  }catch{note.textContent='No se pudo contrastar el pasaje. Puedes buscar manualmente.';}
 }
 const add=btn('Añadir selección',()=>{
  if(!selected.size)return;
  apply([...selected.values()]);dialog.close();
 },'primary');
 function update(){
  add.disabled=!selected.size;add.textContent='Añadir selección ('+selected.size+')';
 }
 function draw(){
  const seen=new Set();
  const rows=lookupGlosses(book,search.value,lang).filter(x=>{
   const key=JSON.stringify([x.entry,x.meaning]);
   if(!x.meaning||seen.has(key)||(scope.checked&&!matching?.has(x.row)))return false;
   seen.add(key);return true;
  });
  summary.textContent=rows.length+' glosas · '+(lang==='va'?'valenciano':'castellano');
  list.replaceChildren(...rows.slice(0,limit).map(x=>{
   const check=el('input',{type:'checkbox',checked:selected.has(x.row),onchange:()=>{if(check.checked)selected.set(x.row,x);else selected.delete(x.row);update();}});
   return el('label',{class:'gloss-choice'},check,el('span',{lang:'grc'},x.entry),el('span',{lang},x.meaning));
  }));
  if(rows.length>limit)list.append(btn('Mostrar más',()=>{limit+=30;draw();}));
  if(!book.all.some(x=>x.gloss))list.append(p('Carga el paquete bilingüe R2 desde Léxico para incorporar las glosas.','notice'));
 }
 search.oninput=()=>{limit=30;draw();};
 dialog.append(row(h(2,'Glosas escolares'),btn('Cancelar',()=>dialog.close())),search,...(original?[row(el('label',{class:'row'},scope,'Solo lemas del pasaje'),note)]:[]),row(summary,add),list);
 dialog.onclose=()=>dialog.remove();document.body.append(dialog);draw();update();dialog.showModal();search.focus();matchPassage();
}
function glossEditor(pass){let entry='',meaning='';const list=div('stack',pass.glossary.map((x,i)=>row(field('Enunciado '+(i+1),input(x.entry,v=>changePass(z=>z.glossary[i].entry=v.trim()),{lang:'grc',maxlength:500,'aria-label':'Enunciado de glosa '+(i+1)})),field('Traducción '+(i+1),input(x.meaning,v=>changePass(z=>z.glossary[i].meaning=v.trim()),{maxlength:4000,'aria-label':'Traducción de glosa '+(i+1)})),btn('Quitar',()=>changePass(z=>z.glossary.splice(i,1),true),'danger'))));const en=el('input',{lang:'grc',placeholder:'Enunciado',oninput:e=>entry=e.target.value});const me=el('input',{placeholder:'Traducción',oninput:e=>meaning=e.target.value});
 function add(a,b){if(!a.trim()||!b.trim())throw Error('Falta el enunciado o la traducción.');changePass(x=>{if(!x.glossary.some(g=>M.exactKey(g.entry)===M.exactKey(a)&&M.exactKey(g.meaning)===M.exactKey(b)))x.glossary.push({entry:a,meaning:b});},true);}
 return div('stack',list,btn('Elegir glosas',()=>vocabularyPicker(state.exam.lang,state.exam[activePass],rows=>changePass(x=>addGlossaryRows(x,rows),true))),row(field('Enunciado',en),field('Glosa',me),btn('Añadir manual',()=>add(entry,meaning))));
}
function renderMarked(pass){const node=el('p',{class:'greek',lang:'grc'});let end=0;M.words(pass.text).forEach((w,i)=>{node.append(pass.text.slice(end,w.start),pass.marks.includes(i)?el('u',{},w.word):w.word);end=w.end;});node.append(pass.text.slice(end));return node;}
function sheet(e){
 const header=examHeader(e).map(([left,right],i)=>el(i?'p':'h2',i?{}:{'aria-label':left},el('span',{},left),right?el('span',{},right):null));
 const n=div('preview exam-sheet',div('exam-header',...header));
 if(e.common)n.append(p(e.common));if(e.cvProfile){const q=M.examQuestions(e)[0];n.append(div('question',el('strong',{},'1. '+q.prompt+' ('+q.points+' p.)'),p(q.body)));}for(const [slot,pass] of [['A',e.a],['B',e.b]]){if(!pass)continue;n.append(h(3,documentTitle(e,pass,slot)),renderMarked(M.examPass(e,slot.toLowerCase())),el('p',{class:'reference'},...referenceParts(pass).map((part,i)=>i===1?el('i',{},part):part)));if(pass.syntax&&!M.syntaxInQuestion(e))n.append(p((e.lang==='va'?'Fragment per a l’anàlisi sintàctica: ':'Fragmento para análisis sintáctico: ')+pass.syntax,'greek'));if(pass.glossary.length)n.append(p(pass.glossary.map(x=>x.entry+': '+x.meaning).join(' · '),'gloss'));}M.examQuestions(e).forEach((q,i)=>{if(e.cvProfile&&i===0)return;n.append(div('question',el('strong',{},(i+1)+'. '+q.prompt+' ('+q.points+' p.)'),q.parts?el('p',{},...q.parts.map(x=>x.underline?el('u',{},x.text):x.text)):q.body?p(q.body):null));});return n;}
function refreshPreview(){if(!preview||page!=='exam')return;preview.replaceChildren(...sheet(state.exam).childNodes);examTotal.textContent=M.total(state.exam)+' / 10';examTotal.className='chip'+(M.total(state.exam)!==10?' status-error':'');const issues=$('profile-issues');if(issues){const errs=cvProfileErrors(state.exam);issues.textContent=errs.length?errs.join(' · '):'Modelo completo: 10 puntos.';}}
let preparingPdf=false;
async function printExam(){
 if(preparingPdf)return;
 const snapshot=M.clone(state.exam);
 if(workspace.status().pending||workspace.status().failed)await workspace.flush();
 M.assertExportReady(snapshot);
 const copy=sheet(snapshot);
 $('print').replaceChildren(copy);
 if(!isIOS()){
  window.print();
  return;
 }
 preparingPdf=true;
 try{
  say('Preparando PDF…');
  deliverPdf(await generatePdf(copy.cloneNode(true)),snapshot.title);
  say('PDF preparado.');
 }finally{preparingPdf=false;}
}
const vocabularyKey='kibotos:vocabulary:2020-21:'+new URL('.',location.href).pathname;
function savedVocabulary(){
 const raw=localStorage.getItem(vocabularyKey);
 return raw===null?null:historicalVocabulary(JSON.parse(raw));
}
function historicalEntry(x){
 const labels=['Apolodoro','Platón','Lisias'];
 return div('item',row(el('strong',{lang:'grc',class:'greek'},x.entry),chip(x.supplement?'Suplemento escolar':x.category),...(x.supplement?[]:[chip('Fila '+x.row)])),
  ...(x.gloss?[div('stack',p('ES · '+x.gloss.es),el('p',{lang:'va'},'VA · '+x.gloss.va))]:[]),
  ...(schoolEntry(x)!==x.entry.normalize('NFC')?[el('p',{lang:'grc'},'Enunciado escolar · '+schoolEntry(x))]:[]),
  ...(x.forms?[p('Formas de la hoja','muted'),el('p',{lang:'grc',class:'greek'},x.forms)]:[]),
  ...x.refs.flatMap((ref,i)=>ref?[p(labels[i]+' · '+ref,'muted')]:[]),
  ...(x.frequency===null?[]:[p('Frecuencia en la hoja · '+x.frequency,'muted')]));
}
function historicalPanel(){
 const status=p('','muted'),matches=div('stack'),query=el('input',{type:'search',placeholder:'Lema, forma o traducción','aria-label':'Buscar en el vocabulario de 2020–2021'});
 let book=null,limit=20;
 function draw(){
  const hits=new Set(book?lookupGlosses(book,query.value).map(x=>x.row):[]),rows=(book?.all||[]).filter(x=>hits.has(x.row));
  status.textContent=book?rows.length+' resultados · '+book.items.length+' entradas históricas · '+book.supplement.length+' complementarias':'Carga el JSON privado del vocabulario de 2020–2021.';
  matches.replaceChildren(...rows.slice(0,limit).map(historicalEntry),...(rows.length>limit?[btn('Mostrar más',()=>{limit+=20;draw();})]:[]));
 }
 query.oninput=()=>{limit=20;draw();};
 try{book=savedVocabulary();draw();}catch{status.textContent='No se pudo leer el vocabulario guardado.';}
 return disclosure('Vocabulario PAU 2020–2021',p('Referencia histórica. Las formas y frecuencias proceden de la hoja. Las glosas bilingües son propuestas escolares. Puedes cargar aquí el paquete R2 para actualizar solo el vocabulario.','muted'),
  row(btn('Cargar vocabulario JSON',()=>pickFile(async data=>{
   if(data.schema==='kibotos/cv-2027/v2'){await verifyCVPackage(data);data=data.vocabulary;}
   const checked=historicalVocabulary(data);
   localStorage.setItem(vocabularyKey,JSON.stringify({schema:data.schema,items:checked.items,supplement:checked.supplement.map(({lemma,tag,gloss})=>({lemma,tag,gloss}))}));
   book=checked;query.value='';limit=20;draw();
  })),btn('Retirar vocabulario',()=>{localStorage.removeItem(vocabularyKey);book=null;draw();})),query,status,matches);
}
let lexiconEpoch=0;
function renderLexicon(){
 const epoch=++lexiconEpoch,holder=div('stack',p('Preparando el inventario del corpus…','muted'));
 app.append(row(h(1,'Léxico de Griego II'),btn('Banco etimológico',showEtymology)),historicalPanel(),eulexisPanel(),holder);
 const teacherRows=state.texts.filter(t=>t.origin==='teacher');
 if(!teacherRows.length){holder.replaceChildren(panel(h(2,'Repertorio del corpus'),p('Importa primero las lecturas docentes desde Banco.','muted')));return;}
 safe(async()=>{
  const inventory=await buildTeacherInventory(teacherRows);
  if(epoch!==lexiconEpoch||page!=='lexicon'||!holder.isConnected)return;
  const n=inventory.counts,list=div('list'),summary=p('','muted'),detail=div('stack'),registration=p('','muted');
  let query='',translationOnly=true,offset=0,registering=false,concordanceEpoch=0;
  const current=()=>epoch===lexiconEpoch&&page==='lexicon'&&holder.isConnected;
  const refreshRegistration=async()=>{
   const db=await openAnalysisStore();
   try{
    let count=0;for(const unit of inventory.units)if(await db.unit(unitVersionKey(unit)))count++;
    if(current())registration.textContent=count+' de '+n.originals+' unidades registradas en el almacén de análisis.';
   }finally{db.close();}
  };
  const register=btn('Preparar unidades de análisis',async()=>{
   if(registering)return;
   requireSavedAcademic();workspace.assertWritable();
   const snapshot=await workspace.flush();await workspace.assertSnapshot(snapshot.revision);
   const latest=await buildTeacherInventory(snapshot.state.texts);
   if(JSON.stringify(latest.units)!==JSON.stringify(inventory.units)||JSON.stringify(latest.projections)!==JSON.stringify(inventory.projections))throw Error('El corpus ha cambiado. Vuelve a abrir Léxico.');
   await workspace.assertSnapshot(snapshot.revision);requireSavedAcademic();
   registering=true;register.disabled=true;
   const db=await openAnalysisStore();
   try{const r=await db.registerUnits(latest.units);await refreshRegistration();say(r.added+' unidades nuevas · '+r.existing+' ya registradas. No se han generado análisis.');}
   finally{db.close();registering=false;register.disabled=false;}
  },'primary',{disabled:!n.originals});
  function showForm(form){
   const token=++concordanceEpoch,rows=teacherConcordance(inventory,form,{translationOnly});
   let pos=0;
   function drawMatches(){
    if(token!==concordanceEpoch)return;
    const entries=rows.slice(pos,pos+40).map(o=>{
     const mark=el('p',{lang:'grc',class:'greek'},o.text.slice(0,o.start),el('mark',{},o.word),o.text.slice(o.end));
     return div('item',row(chip(o.reference),o.author,btn('Ver original',()=>{if(selectBank(o.textId)){for(const k of Object.keys(filters))filters[k]='';nav('bank');}})),mark);
    });
    detail.replaceChildren(h(2,form),p(rows.length+' ocurrencias · formas literales, no lemas','muted'),...entries);
    if(rows.length>40)detail.append(row(btn('Anterior',()=>{pos-=40;drawMatches();},'',{disabled:pos===0}),chip((pos+1)+'–'+Math.min(pos+40,rows.length)+' de '+rows.length),btn('Siguiente',()=>{pos+=40;drawMatches();},'',{disabled:pos+40>=rows.length})));
   }
   drawMatches();
  }
  function draw(){
   const found=searchTeacherForms(inventory,{query,translationOnly,offset});
   summary.textContent=found.total+' formas distintas';
   list.replaceChildren(...found.rows.map(f=>div('item',row(btn(f.form,()=>showForm(f.form)),chip(String(translationOnly?f.translationCount:f.count))),f.variants.length>1?p(f.variants.join(' · '),'muted'):null)));
   if(!found.total)list.append(p('No hay coincidencias.','muted'));
   if(found.total>80)list.append(row(btn('Página anterior',()=>{offset=Math.max(0,offset-80);draw();},'',{disabled:offset===0}),chip((offset+1)+'–'+Math.min(offset+80,found.total)+' de '+found.total),btn('Página siguiente',()=>{offset+=80;draw();},'',{disabled:found.nextOffset===null})));
  }
  const reset=()=>{offset=0;concordanceEpoch++;detail.replaceChildren();draw();};
  holder.replaceChildren(panel(h(2,'Inventario del corpus docente'),
   row(chip(n.originals+' originales'),chip(n.occurrences+' ocurrencias'),chip(n.translationOccurrences+' de traducción'),chip(n.translationForms+' formas de traducción')),
   disclosure('Por obra',...inventory.groups.map(g=>p(g.author+' · '+g.work+': '+g.originals+' originales, '+g.translationOccurrences+'/'+g.occurrences+' ocurrencias'))),
   p('Las ocurrencias de los extractos remiten al original. No se duplican ni se cuentan como otro testimonio. Las formas se agrupan en NFC, sin lematizar ni eliminar acentos.','muted'),
   inventory.issues.length?p(inventory.issues.length+' fichas sin original anclado, excluidas del inventario de análisis.','notice'):null,
   row(register,registration,btn('Cotejar ediciones',()=>showTeacherCollation(inventory),'',{disabled:!n.originals}),btn('Morfología del corpus',()=>showTeacherMorphology(inventory,refreshRegistration),'',{disabled:!n.originals}),btn('Auditar gramática',showTeacherGrammarAudit,'',{disabled:!n.originals}),btn('Concordancias por lema',()=>showTeacherLemmas(inventory),'',{disabled:!n.originals}))),div('split',panel(h(2,'Formas atestiguadas'),
    field('Buscar forma griega',el('input',{type:'search',lang:'grc',oninput:e=>{query=e.target.value;reset();}})),
    el('label',{class:'row'},el('input',{type:'checkbox',checked:true,style:'width:auto',onchange:e=>{translationOnly=e.target.checked;reset();}}),'Sólo traducción'),
    summary,list),detail));
  draw();await refreshRegistration();
 });
}
let etymologyBank=null;
async function showEtymology(){
 const d=el('dialog',{class:'panel',style:'width:min(820px,95vw);max-height:90vh;overflow:auto'});
 const results=div('stack'),message=p('','notice'),coverage=p('Consultando el corpus local…','muted');
 let query='',language='both',attested=false,offset=0,index=null,inventory=null,request=0;
 const choose=el('input',{type:'file',accept:'.json,application/json',onchange:async e=>{
  const file=e.target.files[0];if(!file)return;
  const id=++request;e.target.value='';
  try{
   if(file.size>3000000)throw Error('El fichero supera 3 MB.');
   const data=parseTeacherEtymology(JSON.parse(await file.text()));
   if(id!==request||!d.isConnected)return;
   etymologyBank=data;message.textContent='';reset();
  }catch(err){if(id===request)message.textContent=err instanceof SyntaxError?'JSON ilegible.':err.message;}
 }});
 const only=el('input',{type:'checkbox',style:'width:auto',disabled:true,onchange:e=>{attested=e.target.checked;reset();}});
 function card(r){
  const w=r.witness;
  return div('item',row(el('h3',{lang:'grc'},r.lemma),chip('Pág. '+r.page),
   ...r.links.map(link=>btn((describeExternalPostag(link.pos+'--------')[0]||link.pos)+' · '+link.count+' en traducción',()=>showTeacherLemmas(inventory,link.key)))),
   language==='va'?null:el('p',{lang:'es'},'Castellano · '+r.es.join(' · ')),
   language==='es'?null:el('p',{lang:'ca-valencia'},'Valenciano (propuesta) · '+r.va.join(' · ')),
   w?p('Uso bilingüe de '+r.es[w.index]+' / '+r.va[w.index]+' · '+w.file+' · pág. '+w.page,'muted'):null);
 }
 function reset(){offset=0;draw();}
 function draw(){
  if(!etymologyBank){results.replaceChildren(p('Abre un fichero de etimologías de Griego II.','muted'));return;}
  const rows=searchTeacherEtymology(etymologyBank,index,{query,language,attested});
  results.replaceChildren(row(chip(rows.length+' familias de '+etymologyBank.rows.length),etymologyBank.source,
   btn('Retirar de la sesión',()=>{request++;etymologyBank=null;message.textContent='';reset();})),
   ...rows.slice(offset,offset+20).map(card),
   rows.length>20?row(btn('Anterior',()=>{offset-=20;draw();},'',{disabled:offset===0}),chip((offset+1)+'–'+Math.min(offset+20,rows.length)),btn('Siguiente',()=>{offset+=20;draw();},'',{disabled:offset+20>=rows.length})):null);
 }
 d.append(row(h(2,'Banco etimológico'),btn('Cerrar',()=>d.close())),field('Repertorio privado JSON',choose),
  p('Consulta docente durante esta sesión. Las coincidencias de lema requieren revisión. Los ejemplos no se trasladan al examen.','muted'),message,
  row(field('Étimo o helenismo',el('input',{type:'search',oninput:e=>{query=e.target.value;reset();}})),
  field('Lengua moderna',select([['both','Ambas'],['es','Castellano'],['va','Valenciano']],language,v=>{language=v;reset();}))),
  el('label',{class:'row'},only,'Con coincidencias en traducción'),coverage,results);
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();draw();
 try{
  inventory=await buildTeacherInventory(state.texts.filter(t=>t.origin==='teacher'));
  if(inventory.records.length){
   const store=await openAnalysisStore();
   try{index=await readTeacherLemmaIndex(store,inventory);}finally{store.close();}
  }
  only.disabled=!index?.groups.length;
  coverage.textContent=only.disabled?'Sin anotaciones disponibles para el cotejo.':'Enlaces por lema exacto y categoría de origen. Se excluyen divergencias.';
  draw();
 }catch{coverage.textContent='No se pudo consultar el corpus. El repertorio sigue disponible.';}
}
async function showTeacherLemmas(inventory,initialKey=null){
 const d=el('dialog',{class:'panel',style:'width:min(980px,95vw);max-height:90vh;overflow:auto'}),content=div('stack',p('Consultando anotaciones locales…','muted'));
 d.append(row(h(2,'Concordancias por lema'),btn('Cerrar',()=>d.close())),content);
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
 try{
  const store=await openAnalysisStore();let index;
  try{index=await readTeacherLemmaIndex(store,inventory);}finally{store.close();}
  if(!d.isConnected)return;
  let query='',author='',pos='',sort='frequency',translationOnly=true,includeDivergent=false,offset=0,readingOffset=0,formOffset=0,formFilter='',tagFilter='',groupBy='form';
  const list=div('stack'),detail=div('stack'),summary=p('','muted');
  const scope=()=>({query,author,pos,sort,translationOnly,includeDivergent});
  const posLabel=pos=>describeExternalPostag(pos+'--------')[0]||'POS '+pos;
  const provenance=p0=>div('item',row(chip(p0.node.analysis==='manual'?'Manual de origen':'Automática'),chip(p0.source.id)),el('p',{lang:'grc'},p0.node.lemma.normalize('NFC')),p(describeExternalPostag(p0.node.postag).join(' · ')||p0.node.postag),p('Etiqueta '+p0.node.postag+' · nodo '+p0.node.id,'muted'),p(p0.source.attribution+' · '+p0.source.license,'muted'),el('a',{href:p0.source.url,target:'_blank',rel:'noopener noreferrer'},'Fuente anotada'));
  const detailTitle=(g)=>row(el('h3',{lang:'grc'},g.lemma),chip(posLabel(g.pos)),chip(g.documented+' documentadas'),g.divergent?chip(g.divergent+' divergentes'):null);
  const freqFormat=new Intl.NumberFormat('es-ES',{maximumFractionDigits:1});
  const freqLine=(label,x)=>p(label+': '+x.documented+'/'+x.total+' ocurrencias documentadas · '+(x.perThousand===null?'sin frecuencia calculable':freqFormat.format(x.perThousand)+' por mil')+' · '+x.covered+'/'+x.total+' con propuesta'+(x.divergent?' · '+x.divergent+' alternativas de este lema':'')+(x.unresolved?' · '+x.unresolved+' divergentes totales':''),'muted');
  const compareGroup=(label,x)=>div('item',h(4,label),freqLine('Traducción',x.translation),freqLine('Corpus completo',x.all));
  function show(key){
   const g=teacherLemmaConcordance(inventory,index,key,scope());if(!g){detail.replaceChildren();return;}
   const filtered=formFilter?g.entries.filter(r=>r.matching.some(p=>JSON.stringify([r.word.normalize('NFC'),p.node.postag])===formFilter)):tagFilter?g.entries.filter(r=>r.matching.some(p=>p.node.postag===tagFilter)):g.entries;
   const forms=groupBy==='tag'?teacherLemmaFeatureGroups(g):g.forms,formPages=forms.slice(formOffset,formOffset+30),matches=filtered.slice(readingOffset,readingOffset+30);
   const comparison=teacherLemmaFrequencies(index,key);
   const formItem=f=>div('item',row(btn(f.form,()=>{formFilter=f.key;tagFilter='';readingOffset=0;show(key);}),chip(f.documented+' documentadas'),f.divergent?chip(f.divergent+' divergentes'):null),p(describeExternalPostag(f.postag).join(' · ')||f.postag,'muted'),f.variants.length>1?p(f.variants.join(' · '),'muted'):null);
   const tagItem=f=>div('item',row(btn(describeExternalPostag(f.postag).join(' · ')||f.postag,()=>{tagFilter=f.postag;formFilter='';readingOffset=0;show(key);}),chip(f.documented+' documentadas'),f.divergent?chip(f.divergent+' divergentes'):null),el('p',{lang:'grc'},f.forms.map(x=>x.form).join(' · ')));
   detail.replaceChildren(panel(detailTitle(g),p('Lema y categoría de origen; posibles homónimos de la misma categoría no se desambiguan. No es un enunciado escolar ni un lema ratificado.','muted'),
    disclosure('Comparar frecuencias por autor',p('Comparación del corpus completo y los pasajes de traducción, independiente de los filtros de la concordancia. Tasas mínimas documentadas por mil ocurrencias totales; la cobertura incompleta y las divergencias pueden ocultar otras apariciones. No se suman alternativas.','muted'),compareGroup('Total',comparison),...comparison.authors.map(x=>compareGroup(x.author,x))),
    h(3,'Formas y rasgos atestiguados'),p('Sólo combinaciones registradas en las fuentes; no se completan paradigmas.','muted'),
    field('Agrupar flexiones',select([['form','Por forma'],['tag','Por rasgos']],groupBy,v=>{groupBy=v;formFilter='';tagFilter='';readingOffset=0;formOffset=0;show(key);})),
    ...formPages.map(groupBy==='tag'?tagItem:formItem),
    forms.length>30?row(btn('Formas anteriores',()=>{formOffset-=30;show(key);},'',{disabled:formOffset===0}),chip((formOffset+1)+'–'+Math.min(formOffset+30,forms.length)+' de '+forms.length),btn('Formas siguientes',()=>{formOffset+=30;show(key);},'',{disabled:formOffset+30>=forms.length})):null),
    panel(row(h(3,'Ocurrencias originales'),chip(filtered.length+' ocurrencias'),(formFilter||tagFilter)?btn('Todas las formas',()=>{formFilter='';tagFilter='';readingOffset=0;show(key);}):null),
    ...matches.map(r=>div('item',row(chip(r.reference),r.author,r.status==='divergent'?chip('Divergente'):null,btn('Ver original',()=>{if(selectBank(r.textId)){for(const k of Object.keys(filters))filters[k]='';d.close();nav('bank');}})),
     el('p',{lang:'grc',class:'greek'},r.text.slice(0,r.start),el('mark',{},r.word),r.text.slice(r.end)),
     disclosure('Anotaciones de origen ('+r.proposals.length+')',...r.proposals.map(provenance)))),
    !filtered.length?p('No hay ocurrencias en este ámbito.','muted'):null,
    filtered.length>30?row(btn('Ocurrencias anteriores',()=>{readingOffset-=30;show(key);},'',{disabled:readingOffset===0}),chip((readingOffset+1)+'–'+Math.min(readingOffset+30,filtered.length)+' de '+filtered.length),btn('Ocurrencias siguientes',()=>{readingOffset+=30;show(key);},'',{disabled:readingOffset+30>=filtered.length})):null));
  }
  function draw(){
   const found=searchTeacherLemmas(index,{...scope(),offset}),c=found.counts;
   summary.textContent=found.total+' grupos de lema/categoría · '+c.documented+' ocurrencias documentadas · '+c.divergent+' divergentes · '+c.pending+' pendientes sin lema';
   list.replaceChildren(...found.rows.map(g=>div('item',row(btn(g.lemma,()=>{readingOffset=0;formOffset=0;formFilter='';tagFilter='';show(g.key);}),chip(posLabel(g.pos)),chip(g.documented+' doc.'),g.divergent?chip(g.divergent+' div.'):null),p(g.forms+' formas distintas','muted'))));
   if(!found.total)list.append(p('No hay coincidencias. Importa anotaciones externas desde Morfología del corpus si aún no las tienes.','muted'));
   if(found.total>60)list.append(row(btn('Anterior',()=>{offset-=60;draw();},'',{disabled:offset===0}),chip((offset+1)+'–'+Math.min(offset+60,found.total)+' de '+found.total),btn('Siguiente',()=>{offset+=60;draw();},'',{disabled:found.nextOffset===null})));
  }
  function reset(){offset=0;readingOffset=0;formOffset=0;formFilter='';tagFilter='';detail.replaceChildren();draw();}
  content.replaceChildren(p('Concordancia documental de las anotaciones externas importadas. Se cuentan originales, no copias de extractos ni votos de fuentes. Las lecturas divergentes son alternativas, no frecuencias confirmadas. No se modifica el banco ni se determina vocabulario exigible.','notice'),
   row(field('Buscar lema o forma',el('input',{type:'search',lang:'grc',oninput:e=>{query=e.target.value.trim();reset();}})),field('Autor de concordancia',select([['','Todos'],...index.authors.map(v=>[v,v])],author,v=>{author=v;reset();}))),
   row(field('Categoría de origen',select([['','Todas'],...[...new Set(index.groups.map(g=>g.pos))].sort().map(v=>[v,posLabel(v)])],pos,v=>{pos=v;reset();})),field('Orden léxico',select([['frequency','Frecuencia documentada'],['alphabetical','Alfabético'],['forms','Formas distintas']],sort,v=>{sort=v;reset();}))),
   row(el('label',{class:'row'},el('input',{type:'checkbox',checked:true,style:'width:auto',onchange:e=>{translationOnly=e.target.checked;reset();}}),'Sólo traducción'),el('label',{class:'row'},el('input',{type:'checkbox',checked:false,style:'width:auto',onchange:e=>{includeDivergent=e.target.checked;reset();}}),'Incluir lecturas divergentes')),
   summary,div('split',list,detail));draw();
  if(initialKey)show(initialKey);
 }catch(e){if(d.isConnected)content.replaceChildren(p(e.message||String(e),'notice'));}
}
async function showTeacherGrammarAudit(){
 const d=el('dialog',{class:'panel',style:'width:min(980px,95vw);max-height:90vh;overflow:auto'}),content=div('stack',p('Calculando la cobertura local…','muted'));
 const close=btn('Cerrar',()=>d.close());
 d.append(row(h(2,'Cobertura gramatical del corpus docente'),close),content);
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
 try{
  const taxonomy=await getGrammarTaxonomy(),texts=state.texts,s=await openAnalysisStore();
  let report;try{report=await readTeacherGrammarAudit(s,texts,taxonomy);}finally{s.close();}
  if(!d.isConnected)return;
  let scope='translation',author='',status='all',query='';
  const body=div('stack'),summary=p('','muted');
  const label={postag:'Etiqueta morfológica','lemma-class':'Lema y rasgos documentados','form-class':'Lema, forma, tiempo y voz documentados','dependency-pair':'Dependencia anclada','closed-sentence':'Oración cerrada','contextual-pattern':'Patrón contextual (revisión docente)','literal-phenomenon':'Forma literal y lema documentados','not-implemented':'Sin regla automática'};
  const stateName={documented:'Con evidencias','no-evidence':'Sin evidencia localizada','not-implemented':'Sin regla'};
  function draw(){
   const data=report.scopes[scope],x=author?data.authors.find(a=>a.author===author)||data.total:data.total;
   const supported=x.concepts.filter(c=>c.rule!=='not-implemented').length,found=x.concepts.filter(c=>c.status==='documented').length;
   summary.textContent=found+' de '+x.concepts.length+' conceptos con evidencias · '+supported+' con regla · '+(x.concepts.length-supported)+' sin regla';
   const filtered=x.concepts.filter(c=>(status==='all'||c.status===status)&&(!query||M.searchKey(c.category+' '+c.concept).includes(M.searchKey(query))));
   body.replaceChildren(panel(row(chip(x.passages+' pasajes'),chip(x.occurrences+' ocurrencias'),chip(x.documented+' documentadas sin divergencia'),chip(x.pending+' pendientes'),chip(x.divergent+' divergentes')),
    p(x.closedSpans+' secuencias cerradas distintas · '+x.closedTokens+' ocurrencias en ellas · '+x.syntaxPassages+' pasajes con propuestas sintácticas','muted')),
    ...taxonomy.categories.map(g=>({name:g.group,rows:filtered.filter(c=>c.category===g.group)})).filter(g=>g.rows.length).map(g=>panel(h(3,g.name),...g.rows.map(c=>div('item',row((c.occurrences||c.ratifiedAnchors)?btn(c.concept,()=>{d.close();return showGrammarSearch({scope:'teacher',concepts:[c.concept],includePending:!!c.occurrences,translationOnly:scope==='translation',author,work:'',origin:'',query:'',region:'',year:'',session:'',difficulty:'',unusedOnly:false,mode:'all'});}):el('strong',{},c.concept),chip(stateName[c.status])),
     p(label[c.rule]+(c.occurrences?' · '+c.occurrences+' ocurrencias principales · '+c.passages+' pasajes · '+c.anchors+' ámbitos de evidencia · '+c.manual+' manuales de origen · '+c.automatic+' automáticas':'')+(c.ratifiedAnchors?' · '+c.ratifiedAnchors+' evidencias ratificadas por el profesor en '+c.ratifiedPassages+' pasajes':''),'muted'))))));
   if(!filtered.length)body.append(p('No hay coincidencias.','muted'));
  }
  content.replaceChildren(p('Auditoría de propuestas externas, no de conocimientos exigibles ni de análisis ratificados. Las etiquetas ratificadas expresamente en las fichas del Banco se cuentan aparte, incluidas las de conceptos sin regla automática. Las listas de clases de lema y forma son parciales. Sin evidencia localizada no significa ausencia de la construcción. Los recuentos de fuentes manuales y automáticas pueden solaparse.','notice'),
   row(field('Ámbito de auditoría',select([['translation','Sólo traducción'],['all','Corpus completo']],scope,v=>{scope=v;draw();})),field('Autor de auditoría',select([['','Todos'],...report.scopes.all.authors.map(a=>[a.author,a.author])],author,v=>{author=v;draw();})),field('Estado de cobertura',select([['all','Todos'],['documented','Con evidencias'],['no-evidence','Sin evidencia localizada'],['not-implemented','Sin regla']],status,v=>{status=v;draw();}))),
   row(field('Buscar concepto de auditoría',el('input',{type:'search',oninput:e=>{query=e.target.value.trim();draw();}})),btn('Exportar resumen sin textos',()=>download('Kibotos-auditoria-gramatical.json',JSON.stringify(report,null,2)))),
   summary,report.excluded?p(report.excluded+' fichas sin original anclado, excluidas de la auditoría.','notice'):null,body);draw();
 }catch(e){if(d.isConnected)content.replaceChildren(p(e.message||String(e),'notice'));}
}
async function showTeacherCollation(inventory){
 const d=el('dialog',{class:'panel',style:'width:min(980px,95vw);max-height:90vh;overflow:auto'}),content=div('stack',p('Cargando las ediciones verificadas de Biblioteca…','muted'));
 const close=btn('Cerrar',()=>d.close());d.append(row(h(2,'Cotejo con las ediciones de Biblioteca'),close),content);
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
 try{
  const urns=[...new Set(inventory.groups.map(g=>g.urn))],editions=[],missing=[];
  for(const urn of urns){
   const work=catalog.find(w=>w.urn===urn);
   if(!work){missing.push(urn);continue;}
   try{editions.push(await loadWork(work,{remember:true}));}catch{missing.push(work.author+' · '+work.work);}
   if(!d.isConnected)return;
  }
  const report=await collateTeacherInventory(inventory,editions);
  if(!d.isConnected)return;
  const boundary=teacherBoundaryCandidates(inventory,editions,report),s=report.summary,details=div('stack'),list=div('stack');let onlyDifferences=true;
  const markRanges=(text,ranges)=>{
   const node=el('p',{lang:'grc',class:'greek'});let end=0;
   for(const r of [...ranges].sort((a,b)=>a.start-b.start)){if(r.start<end||r.end>text.length||text.slice(r.start,r.end)!==r.word)continue;node.append(text.slice(end,r.start),el('mark',{title:r.kind==='normalized'?'Variante de codificación o apóstrofo':r.kind==='case-variant'?'Variante de mayúsculas/minúsculas':'Sin ancla segura'},r.word));end=r.end;}
   node.append(text.slice(end));return node;
  };
  const show=row0=>{
   details.replaceChildren(panel(h(3,row0.author+' · '+row0.refs.join('–')),
    p('Sin ancla segura: '+row0.counts.unmatchedLocal+' en el cuaderno y '+row0.counts.unmatchedRemote+' en la edición. No significa automáticamente error. También se resaltan las variantes de codificación, apóstrofo y mayúsculas.','notice'),
    div('split',div('stack',h(3,'Cuaderno docente'),...row0.records.map(r=>div('item',p(r.title,'muted'),markRanges(r.text,[...row0.unmatchedLocal.filter(x=>x.unitId===r.unitId),...row0.pairs.filter(x=>x.unitId===r.unitId&&x.kind!=='literal')])))),
     div('stack',h(3,row0.edition.name),...row0.sourceRefs.map(p0=>div('item',p(p0.ref,'muted'),markRanges(p0.text,[...row0.unmatchedRemote.filter(x=>x.ref===p0.ref),...row0.pairs.filter(x=>x.ref===p0.ref&&x.kind!=='literal').map(x=>({start:x.sourceStart,end:x.sourceEnd,word:x.sourceWord,kind:x.kind}))]))))),
    ...boundary.gaps.filter(g=>g.group===row0.group&&g.candidates.some(p=>row0.records.some(r=>r.unitId===p.unitId))).map(g=>disclosure('Posibles cambios de límite · no ratificados',...g.candidates.filter(p=>row0.records.some(r=>r.unitId===p.unitId)).map(p0=>div('item',row(el('strong',{lang:'grc'},p0.word),chip(p0.declaredRef+' → '+p0.sourceRef)),p('Correspondencia propuesta con '+p0.sourceWord+'; no se transfiere morfología.','muted'))))),
    p(row0.edition.license+' · '+row0.edition.name,'muted'),
    el('a',{href:row0.edition.url,target:'_blank',rel:'noopener noreferrer'},'Consultar fuente TEI')));
  };
  const draw=()=>{
   details.replaceChildren();const rows=report.rows.filter(r=>!onlyDifferences||r.counts.unmatchedLocal||r.counts.unmatchedRemote||r.counts.normalized||r.counts.caseVariant);
   list.replaceChildren(...rows.map(r=>div('item',row(btn(r.author+' · '+r.refs.join('–'),()=>show(r)),chip(r.counts.matched+'/'+r.counts.local+' ancladas')),p(r.counts.literal+' literales · '+r.counts.normalized+' normalizadas · '+r.counts.caseVariant+' mayúsculas/minúsculas · '+r.counts.unmatchedLocal+' sin ancla docente','muted'))));
   if(!rows.length)list.append(p('No hay diferencias de tokenización o anclaje en las referencias cotejadas.','muted'));
  };
  content.replaceChildren(p('Cotejo de ocurrencias por referencia. Se alinean sólo parejas forzadas por la secuencia; no se corrigen textos, no se transfieren análisis ni se certifica el ámbito oficial.','notice'),
   row(chip((s.matched||0)+' ancladas'),chip((s.unmatchedLocal||0)+' sin ancla docente'),chip((s.matchedTranslation||0)+'/'+(s.translation||0)+' de traducción')),
   ...report.groups.map(g=>p(g.author+': '+(g.matched||0)+'/'+(g.local||0)+' ancladas · '+(g.unmatchedLocal||0)+' sin ancla')),
   ...(boundary.summary.candidates?[p(boundary.summary.candidates+' posibles correspondencias por límites contiguos · '+boundary.summary.translationCandidates+' de traducción. No se suman a las anclas estrictas.','notice')]:[]),
   ...(boundary.issues.length?[p(boundary.issues.length+' grupos excluidos del diagnóstico de límites por orden no canónico.','notice')]:[]),
   ...(missing.length?[p('Ediciones no disponibles: '+missing.join(' · '),'notice')]:[]),
   ...(report.issues.length?[p(report.issues.length+' incidencias de referencia o disponibilidad, excluidas del recuento.','notice')]:[]),
   row(el('label',{class:'row'},el('input',{type:'checkbox',checked:true,style:'width:auto',onchange:e=>{onlyDifferences=e.target.checked;draw();}}),'Sólo diferencias'),
    btn('Exportar cotejo privado',()=>download('Kibotos-cotejo-docente.json',JSON.stringify({...report,boundary},null,2)))),
   div('split',list,details));draw();
 }catch(e){if(d.isConnected)content.replaceChildren(p(e.message||String(e),'notice'));}
}
async function showTeacherMorphology(inventory,refreshRegistration){
 const d=el('dialog',{class:'panel',style:'width:min(980px,95vw);max-height:90vh;overflow:auto'}),importArea=div('stack'),summary=p('','muted'),list=div('stack'),detail=div('stack'),progress=p('','muted'),preview=div('stack');
 let busy=false,pending=null,coverage=null,query='',onlyTranslation=true,status='all',author='',offset=0;
 const reviewByAuthor=div('stack');
 const close=btn('Cerrar',()=>{if(!busy)d.close();});
 const report=p('','muted');
 const reportOverlay=()=>{
  try{
   const count=readerOverlay.load(inventory).size;
   report.textContent=count?count+' propuestas guardadas en este navegador. Solo se muestran si falta la anotación externa.':'Sin propuestas privadas guardadas en este navegador.';
  }catch{report.textContent='No se pueden leer las propuestas guardadas con este corpus. Se conservan sin aplicar.';}
 };
 reportOverlay();
 const overlayPanel=disclosure('Propuestas privadas del lector',report,row(btn('Cargar propuestas JSON',()=>pickFile(data=>{
  try{readerOverlay.save(data,inventory);reportOverlay();}catch(e){report.textContent='No se guardaron las propuestas. Se conserva la selección anterior. '+e.message;}
 })),btn('Retirar propuestas',()=>{readerOverlay.clear();reportOverlay();})));
 d.append(row(h(2,'Morfología del corpus docente'),close),p('Propuestas de corpus anotados. No son una selección de Lexicon Classicum ni análisis ratificados por el profesor. No se modifican los textos, exámenes o glosarios.','notice'),summary,overlayPanel,disclosure('Cobertura por autor',reviewByAuthor),disclosure('Importar anotaciones externas',importArea,preview,progress),div('split',list,detail));
 d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
 const units=new Map(inventory.units.map(u=>[unitVersionKey(u),u]));
 function showOccurrence(r){
  const u=units.get(r.unitId);
  detail.replaceChildren(panel(row(h(3,r.word),chip(r.reference),r.author),el('p',{lang:'grc',class:'greek'},u.text.slice(0,r.start),el('mark',{},r.word),u.text.slice(r.end)),
   r.proposals.length?p(r.proposals.length+' propuestas documentadas · no ratificadas'+(morphologyStatus(r)==='divergent'?' · divergentes':''),'muted'):p('Pendiente de análisis. La ausencia de una propuesta no indica que la forma carezca de análisis.','notice'),
   ...r.proposals.map(p0=>div('item',row(chip(p0.node.analysis==='manual'?'Manual de origen':'Automática'),chip(p0.source.id),chip(p0.library.kind==='literal'&&p0.sourceKind==='literal'?'Literal':'Normalización gráfica')),
    el('p',{lang:'grc'},'Lema de origen: ',el('strong',{},p0.node.lemma.normalize('NFC'))),p(describeExternalPostag(p0.node.postag).join(' · ')||'Consultar etiqueta original'),p('Etiqueta de origen: '+p0.node.postag+' · nodo '+p0.node.id,'muted'),p(p0.source.attribution+' · '+p0.source.license,'muted'),el('a',{href:p0.source.url,target:'_blank',rel:'noopener noreferrer'},'Fuente anotada'))),
   btn('Ver original en Banco',()=>{if(selectBank(r.textId)){for(const k of Object.keys(filters))filters[k]='';d.close();nav('bank');}})));
 }
 const controls=div('stack'),items=div('stack'),count=p('','muted');
 const reset=()=>{offset=0;detail.replaceChildren();draw();};
 controls.append(row(field('Autor',select([['','Todos'],...unique(inventory.records.map(r=>r.author)).map(v=>[v,v])],author,v=>{author=v;reset();})),
  field('Buscar forma o lema de origen',el('input',{lang:'grc',type:'search',oninput:e=>{query=e.target.value.trim().normalize('NFC');reset();}}))),
  row(el('label',{class:'row'},el('input',{type:'checkbox',checked:true,style:'width:auto',onchange:e=>{onlyTranslation=e.target.checked;reset();}}),'Sólo traducción'),
   field('Estado de propuesta',select([['all','Todas'],['proposed','Con propuesta externa'],['pending','Sin propuesta externa'],['divergent','Con propuestas divergentes']],status,v=>{status=v;reset();}))));
 list.append(controls,count,items);
 function draw(){
  if(!coverage||!d.isConnected)return;
  const rows=filterMorphologyRows(coverage.rows,{translationOnly:onlyTranslation,status,author,query});
  offset=Math.min(offset,Math.max(0,Math.floor((rows.length-1)/50)*50));count.textContent=rows.length+' ocurrencias';
  items.replaceChildren(...rows.slice(offset,offset+50).map(r=>div('item',row(btn(r.word,()=>showOccurrence(r)),chip(r.reference),chip(morphologyStatus(r)==='divergent'?'Divergentes':r.proposals.length?r.proposals.length+' propuestas':'Pendiente')),p(r.author,'muted'))));
  if(!rows.length)items.append(p('No hay coincidencias.','muted'));
  if(rows.length>50)items.append(row(btn('Anterior',()=>{offset-=50;draw();},'',{disabled:offset===0}),chip((offset+1)+'–'+Math.min(offset+50,rows.length)+' de '+rows.length),btn('Siguiente',()=>{offset+=50;draw();},'',{disabled:offset+50>=rows.length})));
 }
 async function refresh(){
  const db=await openAnalysisStore(),runs=[];
  try{for(const u of inventory.units)runs.push(...(await db.runs(unitVersionKey(u))).filter(r=>r.kind==='external-morphology'));}
  finally{db.close();}
  if(!d.isConnected)return;
  coverage=morphologyCoverage(inventory,runs);
  const c=coverage.summary;summary.textContent=c.proposed+'/'+c.total+' ocurrencias con propuesta externa · '+c.translationProposed+'/'+c.translation+' de traducción · '+c.divergent+' con propuestas divergentes';
  const describe=(label,x)=>p(label+': '+x.proposed+'/'+x.total+' con propuesta · '+x.pending+' pendientes · '+x.divergent+' divergentes · '+x.manual+' de fuente manual · '+x.automatic+' automáticas','muted');
  reviewByAuthor.replaceChildren(p('Recuento por ocurrencia. Las fuentes manuales y automáticas pueden coincidir; no constituyen ratificaciones.','muted'),...morphologyReviewByAuthor(coverage.rows).map(g=>div('item',h(3,g.author),describe('Traducción',g.translation),describe('Corpus completo',g.all))));
  draw();
 }
 try{
  const response=await fetch('data/annotated-source-inventory.json');if(!response.ok)throw Error('Inventario de fuentes no disponible.');
  const sources=(await response.json()).teacherFiles.filter(s=>inventory.groups.some(g=>g.urn===s.editionUrn));
  if(!d.isConnected)return;
  if(!sources.length){importArea.append(p('No hay fuentes anotadas identificadas para estas obras.','muted'));await refresh();return;}
  let chosen=sources[0],sourceInfo=div('stack'),file=el('input',{type:'file',accept:'.xml,application/xml,text/xml',onchange:()=>clearPreview()});
  const chooser=select(sources.map(s=>[s.id,(catalog.find(w=>w.urn===s.editionUrn)?.author||s.id)+' · '+s.id]),chosen.id,id=>{chosen=sources.find(s=>s.id===id);file.value='';clearPreview();drawSource();});
  const clearPreview=()=>{pending=null;preview.replaceChildren();progress.textContent='';};
  const drawSource=()=>sourceInfo.replaceChildren(p(chosen.attribution+' · '+chosen.license,'muted'),el('a',{href:annotationUrl(chosen),target:'_blank',rel:'noopener noreferrer'},'Abrir XML de origen'),p('Guarda el XML original sin modificar y selecciónalo. La verificación y el cotejo se hacen localmente. Si las propuestas son anteriores a K09b, repite la importación para habilitar las evidencias sintácticas.','muted'));
  async function checkSource(remote=false){
   if(busy)return;const input=file.files[0],source=chosen;
   if(!remote&&!input){progress.textContent='Selecciona el XML original.';return;}
   if(!remote&&input.size>EXTERNAL_LIMIT){progress.textContent='XML demasiado grande.';return;}
   clearPreview();busy=true;close.disabled=true;chooser.disabled=true;file.disabled=true;check.disabled=true;acquire.disabled=true;progress.textContent=remote?'Descargando el XML público fijado…':'Verificando el XML y cotejando las ocurrencias…';
   try{
    const work=catalog.find(w=>w.urn===source.editionUrn);
    if(!work)throw Error('Edición de Biblioteca no encontrada.');
    const bytes=remote?await downloadAnnotationBytes(source):await input.arrayBuffer();
    progress.textContent='Verificando el XML y cotejando las ocurrencias…';
    const parsed=await loadWork(work),comparison=await prepareTeacherMorphology(inventory,parsed,source,bytes);
    if(!d.isConnected)return;
    pending=comparison;
    const c=comparison.summary,save=btn('Incorporar propuestas',async()=>{
     if(busy||pending!==comparison)return;
     busy=true;close.disabled=true;chooser.disabled=true;file.disabled=true;check.disabled=true;acquire.disabled=true;save.disabled=true;
     try{
      requireSavedAcademic();workspace.assertWritable();const snapshot=await workspace.flush();
      const latest=await buildTeacherInventory(snapshot.state.texts);
      if(JSON.stringify(latest.units)!==JSON.stringify(inventory.units)||JSON.stringify(latest.projections)!==JSON.stringify(inventory.projections))throw Error('El corpus ha cambiado. Repite el cotejo.');
      await workspace.assertSnapshot(snapshot.revision);
      const db=await openAnalysisStore();let result;
      try{result=await db.importTeacherMorphology(comparison);}finally{db.close();}
      pending=null;preview.replaceChildren();progress.textContent=result.runs+' resultados nuevos · '+result.existing+' registros ya existentes. No ratificado.';detail.replaceChildren();await refresh();await refreshRegistration();
     }catch(e){progress.textContent=e.message||String(e);}
     finally{busy=false;close.disabled=false;chooser.disabled=false;file.disabled=false;check.disabled=false;acquire.disabled=false;save.disabled=pending!==comparison;}
    },'primary');
    preview.replaceChildren(panel(h(3,'Revisión de propuestas'),p(c.proposed+'/'+c.occurrences+' ocurrencias con propuesta · '+c.translationProposed+'/'+c.translation+' de traducción'),p(c.manual+' de fuente manual · '+c.automatic+' automáticas · '+c.unproposed+' sin propuesta','muted'),p(comparison.records.reduce((n,r)=>n+(r.payload.closedSentences?.length||0),0)+' oraciones de origen cerradas para propuestas sintácticas complejas','muted'),p('No se guardará ninguna selección ni glosa. Las revisiones y discrepancias se mantienen separadas.','notice'),save));progress.textContent='XML verificado; revisa antes de guardar.';
   }catch(e){progress.textContent=e.message||String(e);}
   finally{busy=false;close.disabled=false;chooser.disabled=false;file.disabled=false;check.disabled=false;acquire.disabled=false;}
  }
  const check=btn('Revisar propuestas',()=>checkSource(false),'primary'),acquire=btn('Descargar XML y revisar',()=>checkSource(true));
  drawSource();importArea.append(field('Fuente',chooser),sourceInfo,field('XML original',file),row(check,acquire),p('La descarga opcional sólo solicita el XML público fijado; no envía tu corpus ni guarda propuestas hasta que las confirmes.','muted'));
  await refresh();
 }catch(e){progress.textContent=e.message||String(e);summary.textContent='No se ha podido abrir el inventario de propuestas.';}
}
// Cuadernos uses immutable bank copies and one independent revision journal.
let notebookDraft=null,notebookRevision=null,notebookEntryId='',notebookDirty=false,notebookSaving=false,notebookEpoch=0,notebookPreview=null,notebookList=null;
async function withNotebooks(fn){const s=await openNotebooks();try{return await fn(s);}finally{s.close();}}
function notebookSet(r){notebookRevision=r.id;notebookDraft=M.clone(r.content);notebookEntryId=notebookDraft.entries[0]?.id||'';notebookDirty=false;}
async function notebookSave(){
 const intendedNotebook=notebookDraft;
 if(workspace.status().pending||workspace.status().failed)await workspace.flush();
 if(notebookDraft!==intendedNotebook)throw Error('El cuaderno activo ha cambiado; repite el guardado.');
 if(notebookDraft)M.assertActiveGreek2(notebookDraft);
 if(!notebookDraft||notebookSaving)throw Error('Abre un cuaderno o termina el guardado actual.');
 const snapshot=M.clone(notebookDraft),expected=notebookRevision;notebookSaving=true;
 try{
  const r=await withNotebooks(s=>s.save(snapshot,expected));
  if(notebookDraft?.id===snapshot.id&&notebookRevision===expected){
   notebookRevision=r.id;notebookDirty=JSON.stringify(notebookDraft)!==JSON.stringify(snapshot);
   notebookRefresh();
  }
  say(notebookDirty?'Revisión guardada; quedan cambios posteriores sin guardar.':'Revisión del cuaderno guardada.');return r;
 }finally{notebookSaving=false;}
}
function notebookCanSwitch(){if(notebookSaving){say('Termina el guardado actual.',true);return false;}return !notebookDirty||confirm('Hay cambios sin guardar en el cuaderno. ¿Descartarlos y cambiar de cuaderno?');}
async function notebookOpen(key){
 if(!notebookCanSwitch()){if(page==='notebooks')render();return;}
 const r=await withNotebooks(s=>s.get(key));if(!r)throw Error('Cuaderno no encontrado.');notebookSet(r);nav('notebooks');
}
async function notebookCreate(){
 const title=prompt('Título del cuaderno');if(title===null||!notebookCanSwitch())return;
 const n=N.newNotebook(title),r=await withNotebooks(s=>s.save(n));notebookSet(r);nav('notebooks');
}
async function addToNotebook(t){
 if(workspace.status().pending||workspace.status().failed)await workspace.flush();
 if(!M.isTranslationEligible(t))throw Error('El pasaje no está habilitado para traducción.');
 if(notebookDraft?.course==='greek1'){notebookDraft=null;notebookRevision=null;notebookEntryId='';}
 if(!notebookDraft){
  const rows=(await withNotebooks(s=>s.list())).filter(r=>r.course==='greek2');
  if(rows.length){const d=el('dialog',{class:'panel stack'}),choice=select(rows.map(x=>[x.id,x.title]),rows[0].id,()=>{});
   d.append(h(2,'Añadir a cuaderno'),field('Cuaderno',choice),row(btn('Añadir',async()=>{const r=await withNotebooks(s=>s.get(choice.value));M.assertActiveGreek2(r?.content);notebookSet(r);d.close();await addToNotebook(t);},'primary'),btn('Cancelar',()=>d.close())));d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();return;
  }
  const title=prompt('Título del nuevo cuaderno');if(title===null)return;
  const r=await withNotebooks(s=>s.save(N.newNotebook(title)));notebookSet(r);
 }
 await refreshNotebookUsed();
 const count=academicUseCount(t);if(count&&!confirm('Este texto tiene '+count+' usos académicos registrados. ¿Reutilizarlo?'))return;
 const previous=notebookDraft.entries.some(e=>M.exactKey(e.passage.text)===M.exactKey(t.text));
 if(previous&&!confirm('Este texto ya aparece en el cuaderno. ¿Añadir otra copia editorial?'))return;
 if(notebookSaving)throw Error('Termina el guardado actual.');const e=N.addNotebookEntry(notebookDraft,t);notebookEntryId=e.id;notebookDirty=true;
 nav('notebooks');say('Texto añadido al borrador del cuaderno. Guarda los cambios.');
}
function notebookSheet(n){
 const body=div('preview notebook-sheet',h(2,n.title),p([documentCourse(n),n.subtitle].filter(Boolean).join(' · ')),n.introduction?p(n.introduction):null);
 for(const [i,e] of n.entries.entries()){
  const x=e.passage;
  body.append(div('notebook-card-print',h(3,(i+1)+'. '+e.title),renderMarked(x),p([x.source.author,x.source.work,x.source.reference].filter(Boolean).join(', '),'reference'),x.syntax?p((n.lang==='va'?'Fragment per a l’anàlisi sintàctica: ':'Fragmento para análisis sintáctico: ')+x.syntax):null,x.glossary.length?p(x.glossary.map(g=>g.entry+': '+g.meaning).join(' · '),'gloss'):null,...e.questions.map((q,j)=>p((j+1)+'. '+q.prompt,'question'))));
 }
 const sources=n.entries.filter(e=>e.passage.source.source);
 if(sources.length)body.append(h(3,n.lang==='va'?'Fonts':'Fuentes'),...sources.map(e=>{const t=e.passage.source,s=t.source;return p(sourceAttribution(s)+' · '+s.edition+' · '+s.urn+' · '+t.reference+' · '+s.license+' · '+s.url,'gloss');}));
 return body;
}
function notebookRefresh(){if(notebookPreview&&notebookDraft)notebookPreview.replaceChildren(notebookSheet(notebookDraft));const badge=$('notebook-save-state');if(badge)badge.textContent=notebookDirty?'Sin guardar':'Guardado';}
function notebookChange(fn,redraw=false){
 M.assertActiveGreek2(notebookDraft);
 if(redraw){const copy=M.clone(notebookDraft);fn(copy);notebookDraft=copy;}else fn(notebookDraft);notebookDirty=true;
 if(redraw)render();else notebookRefresh();
}
const liveInput=(value,fn,attrs={})=>el('input',{...attrs,value,oninput:e=>fn(e.target.value)});
const liveArea=(value,fn,attrs={})=>el('textarea',{...attrs,oninput:e=>fn(e.target.value)},value);
async function notebookHistory(){
 if(!notebookDraft)return;const id=notebookDraft.id,revisions=await withNotebooks(s=>s.history(id));
 const d=el('dialog',{class:'panel',style:'width:min(800px,95vw);max-height:90vh;overflow:auto'});
 d.append(row(h(2,'Diario del cuaderno'),btn('Cerrar',()=>d.close())),p('Recuperar crea una revisión nueva; no elimina las posteriores.','muted'),...revisions.slice().reverse().map(r=>div('item',row(el('strong',{},r.content.title),chip(r.id===notebookRevision?'Actual':r.createdAt.replace('T',' ').slice(0,16))),p(r.content.entries.length+' tarjetas · '+r.content.discarded.length+' descartes','muted'),row(btn('Ver revisión',()=>{const v=el('dialog',{class:'panel',style:'width:min(780px,95vw);max-height:90vh;overflow:auto'},btn('Cerrar',()=>v.close()),notebookSheet(r.content));v.addEventListener('close',()=>v.remove(),{once:true});document.body.append(v);v.showModal();}),r.id!==notebookRevision&&notebookDraft.course==='greek2'&&r.content.course==='greek2'?btn('Recuperar',async()=>{if(notebookDirty||notebookSaving){say('Guarda el borrador antes de recuperar una revisión.',true);return;}if(!confirm('¿Recuperar esta revisión sin borrar las posteriores?'))return;notebookSet(await withNotebooks(s=>s.restore(id,r.id,notebookRevision)));d.close();render();},'primary'):null))));
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
}
async function notebookBankPicker(){
 M.assertActiveGreek2(notebookDraft);
 await refreshNotebookUsed();
 const d=el('dialog',{class:'panel',style:'width:min(850px,95vw);max-height:90vh;overflow:auto'}),list=div('list'),q=el('input',{type:'search',placeholder:'Autor, obra, título, griego',oninput:draw});
 const chosen=new Set();
 function draw(){const found=M.queryTexts(state.texts,{query:q.value}).filter(M.isTranslationEligible);list.replaceChildren(p(found.length+' fichas · primeras 160','muted'),...found.slice(0,160).map(t=>el('label',{class:'item'},row(el('input',{type:'checkbox',style:'width:auto',checked:chosen.has(t.id),onchange:e=>e.target.checked?chosen.add(t.id):chosen.delete(t.id)}),el('strong',{},t.title)),p(t.text,'greek'))));}
 d.append(row(h(2,'Banco propio'),btn('Cerrar',()=>d.close())),field('Buscar',q),list,btn('Añadir seleccionados',()=>{
  const texts=state.texts.filter(t=>chosen.has(t.id)&&M.isTranslationEligible(t));
  if(!texts.length)throw Error('Selecciona uno o varios pasajes.');
  if(texts.some(t=>notebookDraft.entries.some(e=>M.exactKey(e.passage.text)===M.exactKey(t.text)))&&!confirm('Hay textos ya presentes. ¿Añadir también esas copias?'))return;
  if(texts.some(t=>academicUseCount(t))&&!confirm('Hay pasajes con usos académicos anteriores. ¿Reutilizarlos?'))return;
  const draft=M.clone(notebookDraft);for(const t of texts){const e=N.addNotebookEntry(draft,t);notebookEntryId=e.id;}notebookDraft=draft;notebookDirty=true;d.close();render();
 },'primary'));d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);draw();d.showModal();
}
async function notebookProgramPicker(){
 M.assertActiveGreek2(notebookDraft);
 if(notebookSaving)throw Error('Termina el guardado actual.');
 const n=notebookDraft;await refreshNotebookUsed();
 if(page!=='notebooks'||notebookDraft!==n||notebookSaving)return;
 const progress=N.notebookProgramProgress(n);
 if(progress.unreviewed||progress.stale||progress.outOfOrder)throw Error('Revisa y ordena primero las tarjetas existentes.');
 const stages=progress.stages;if(!n.planning?.academicYear||!stages.length)throw Error('Configura el curso académico y la programación.');
 let stage=stages.find(s=>s.target>s.count)?.key||stages[0].key,hideUsed=true;
 const d=el('dialog',{class:'panel',style:'width:min(850px,95vw);max-height:90vh;overflow:auto'}),list=div('list'),q=el('input',{type:'search',placeholder:'Autor, obra, título, griego',oninput:draw});
 function draw(){
  const candidates=N.notebookProgramCandidates(n,M.queryTexts(state.texts,{query:q.value}),stage).filter(x=>!hideUsed||!academicUseCount(x.t));
  list.replaceChildren(p(candidates.length+' candidatos · primeras 80 fichas','muted'),...candidates.slice(0,80).map(({t,findings})=>div('item',row(el('strong',{},t.title),academicUseCount(t)?chip('Utilizado'):null),p([t.author,t.work,t.reference].filter(Boolean).join(' · '),'muted'),p(t.text,'greek'),findings.focusEvidence.length?row(...findings.focusEvidence.map(x=>chip(x.text+' · '+stateLabel(x.status)))):null,findings.pending.length?p('Etiquetas pendientes: '+findings.pending.join(' · '),'notice'):null,btn('Revisar e incorporar',()=>{
   if(notebookSaving||notebookDraft!==n)throw Error('El borrador ha cambiado; abre de nuevo la selección.');
   const current=state.texts.find(x=>x.id===t.id);if(!current||JSON.stringify(current)!==JSON.stringify(t))throw Error('La ficha ha cambiado; vuelve a buscarla.');
   if(academicUseCount(current)&&!confirm('Este texto ya se ha utilizado. ¿Reutilizarlo?'))return;
   if(!confirm('¿Confirmas que has revisado TODO el texto, que contiene el objetivo seleccionado (si procede) y que no anticipa ningún contenido ni contiene conceptos excluidos o sin asignar? Las etiquetas no certifican la ausencia.'))return;
   notebookChange(y=>{notebookEntryId=N.addReviewedNotebookEntry(y,current,stage,true).id;},true);d.close();
  },'primary'))));
 }
 d.append(row(h(2,'Selección acumulativa'),btn('Cerrar',()=>d.close())),p('Preselección por evidencias registradas. Requiere revisión íntegra antes de incorporar cada ficha.','muted'),field('Etapa',select(stages.map(s=>[s.key,s.label+' ('+s.count+'/'+s.target+')']),stage,v=>{stage=v;draw();})),field('Buscar',q),el('label',{class:'row'},el('input',{type:'checkbox',style:'width:auto',checked:true,onchange:e=>{hideUsed=e.target.checked;draw();}}),'Excluir utilizados'),list);
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);draw();d.showModal();
}
function renderNotebookEditor(){
 const n=notebookDraft;
 const meta=panel(row(field('Título',liveInput(n.title,v=>notebookChange(x=>x.title=v))),field('Lengua',select([['es','Castellano'],['va','Valenciano']],n.lang,v=>notebookChange(x=>x.lang=v)))),field('Subtítulo / curso',liveInput(n.subtitle,v=>notebookChange(x=>x.subtitle=v))),field('Introducción',liveArea(n.introduction,v=>notebookChange(x=>x.introduction=v),{rows:2})));
 meta.classList.add('document-meta');
 const cards=panel(row(h(2,'Tarjetas'),btn('Banco propio',notebookBankPicker,'primary'),btn('Buscar gramática',()=>showGrammarSearch({translationOnly:true}))),...n.entries.map((e,i)=>div('item'+(e.id===notebookEntryId?' selected':''),row(btn((i+1)+'. '+e.title,()=>{notebookEntryId=e.id;render();}),btn('↑',()=>notebookChange(x=>N.reorderEntry(x,e.id,-1),true),'',{'aria-label':'Subir '+e.title,disabled:i===0}),btn('↓',()=>notebookChange(x=>N.reorderEntry(x,e.id,1),true),'',{'aria-label':'Bajar '+e.title,disabled:i===n.entries.length-1}),btn('Descartar',()=>{notebookChange(x=>N.discardEntry(x,e.id),true);},'danger')),n.program.length?chip(({valid:'Revisada · '+(e.programReview?.stage==='background'?'Fondo':e.programReview?.stage),stale:'Revisión desactualizada',unreviewed:'Sin revisar'})[N.notebookReviewState(n,e)]):null,p(e.passage.text,'greek'))),n.discarded.length?el('details',{},el('summary',{},'Descartes recuperables ('+n.discarded.length+')'),...n.discarded.map(d=>row(d.entry.title,btn('Recuperar '+d.entry.title,()=>notebookChange(x=>{notebookEntryId=N.recoverEntry(x,d.entry.id).id;},true))))):null);
 const e=n.entries.find(x=>x.id===notebookEntryId)||n.entries[0];
 const editor=panel(h(2,'Editar tarjeta'));
 if(!e)editor.append(p('Añade textos del banco o del buscador gramatical.','muted'));
 else{
  const x=e.passage,edit=fn=>notebookChange(y=>fn(y.entries.find(a=>a.id===e.id)),false),full=fn=>notebookChange(y=>fn(y.entries.find(a=>a.id===e.id)),true);
  const markNode=div('greek');let from=0;for(const [i,w] of M.words(x.text).entries()){
   markNode.append(x.text.slice(from,w.start),el('button',{type:'button',class:'word','aria-label':w.word,'aria-pressed':x.marks.includes(i),onclick:ev=>{edit(a=>{const p=a.passage;p.marks=p.marks.includes(i)?p.marks.filter(j=>j!==i):[...p.marks,i].sort((a,b)=>a-b);});ev.currentTarget.setAttribute('aria-pressed',String(x.marks.includes(i)));}},w.word));from=w.end;
  }markNode.append(x.text.slice(from));
  const glossary=div('stack',...x.glossary.map((g,i)=>row(field('Enunciado',liveInput(g.entry,v=>edit(a=>a.passage.glossary[i].entry=v),{lang:'grc'})),field('Traducción',liveInput(g.meaning,v=>edit(a=>a.passage.glossary[i].meaning=v))),btn('Quitar',()=>full(a=>a.passage.glossary.splice(i,1)),'danger'))));
  let entry='',meaning='';const findings=N.grammarProgramFindings(n,e);
  editor.append(field('Título de tarjeta',liveInput(e.title,v=>edit(a=>a.title=v))),p([x.source.author,x.source.work,x.source.reference].filter(Boolean).join(' · '),'muted'),
   field('Copia editorial del texto',textarea(x.text,v=>{if(v===x.text)return;if(!confirm('¿Editar la copia? Se quitarán subrayados y fragmento sintáctico; revisa las preguntas y el vocabulario conservados.')){render();return;}full(a=>N.replaceEntryText(a,v));},{class:'greek',lang:'grc',rows:5})),
   btn('Actualizar desde el banco',()=>updateNotebookFromBank(e.id),'',{disabled:!state.texts.some(t=>t.id===x.source.id)}),
   p('Subrayado morfológico manual','muted'),markNode,field('Fragmento sintáctico',input(x.syntax,v=>{if(v&&!x.text.includes(v))throw Error('El fragmento no aparece literalmente.');edit(a=>a.passage.syntax=v);},{lang:'grc'})),
   h(3,'Vocabulario'),glossary,btn('Elegir glosas',()=>vocabularyPicker(n.lang,x,rows=>full(a=>addGlossaryRows(a.passage,rows)))),row(field('Nuevo enunciado',liveInput('',v=>entry=v,{lang:'grc'})),field('Traducción',liveInput('',v=>meaning=v)),btn('Añadir glosa',()=>{if(!entry.trim()||!meaning.trim())throw Error('Indica enunciado y traducción.');full(a=>a.passage.glossary.push({entry:entry.trim(),meaning:meaning.trim()}));})),
   ...(x.source.docxImport?[docxReadingInfo(x.source)]:[]),h(3,'Preguntas'),...e.questions.map((q,i)=>row(field('Pregunta '+(i+1),liveArea(q.prompt,v=>edit(a=>a.questions[i].prompt=v),{rows:2})),btn('Quitar pregunta',()=>full(a=>a.questions.splice(i,1)),'danger'))),btn('Añadir pregunta',()=>{const promptText=prompt('Enunciado de la pregunta');if(promptText?.trim())full(a=>a.questions.push({id:M.id(),prompt:promptText.trim()}));}),
   field('Notas docentes (no se exportan)',liveArea(e.notes,v=>edit(a=>a.notes=v),{rows:2})),findings.excluded.length?p('Revisar conceptos excluidos registrados: '+findings.excluded.join(' · '),'notice'):null,!findings.exact?p('La copia ha cambiado; no se trasladan automáticamente evidencias del original.','notice'):null);
 }
 let concept=M.TAGS[0],role='progressive';
 const progress=N.notebookProgramProgress(n);
 const stages=progress.stages;
 let reviewStage=stages.some(s=>s.key===e?.programReview?.stage)?e.programReview.stage:stages[0]?.key||'';
 const reviewState=e?N.notebookReviewState(n,e):'unreviewed';
 const program=panel(h(2,'Programación gramatical'),p('Fondo desde el inicio; objetivos progresivos en orden; excluidos y sin asignar no permitidos en la selección asistida.','muted'),
 field('Curso académico',input(n.planning?.academicYear||'',v=>{if(v===n.planning?.academicYear)return;if(n.planning?.academicYear&&n.program.length&&!confirm('¿Cambiar el curso de este cuaderno? No se cargará una programación de otro curso. Las revisiones anteriores dejarán de ser válidas.')){render();return;}notebookChange(y=>N.setNotebookPlanningYear(y,v),true);},{placeholder:'2026-2027'})),
 ...n.program.map((x,i)=>row(chip(x.concept),select([['background','Fondo'],['progressive','Progresivo'],['excluded','Excluido']],x.role,v=>notebookChange(y=>y.program[i].role=v,true)),btn('↑',()=>notebookChange(y=>{if(i>0)[y.program[i-1],y.program[i]]=[y.program[i],y.program[i-1]];},true),'',{disabled:i===0}),btn('Quitar',()=>notebookChange(y=>y.program.splice(i,1),true),'danger'))),
 row(field('Concepto',select(M.TAGS.map(c=>[c,c]),concept,v=>concept=v),'wide-select'),field('Papel',select([['background','Fondo'],['progressive','Progresivo'],['excluded','Excluido']],role,v=>role=v)),btn('Añadir concepto',()=>{if(n.program.some(x=>x.concept===concept))throw Error('Concepto ya incluido.');notebookChange(y=>y.program.push({concept,role}),true);})),
 stages.length?h(3,'Etapas y objetivos de tarjetas'):null,
 ...stages.map(s=>row(chip(s.label),el('span',{},s.count+' revisadas'),field('Objetivo '+s.label,input(String(s.target),v=>notebookChange(y=>N.setNotebookStageTarget(y,s.key,Number(v)),true),{type:'number',min:0,max:1000,step:1})))),
 stages.length?p('Sin revisar: '+progress.unreviewed+' · Revisión desactualizada: '+progress.stale+' · Fuera de orden: '+progress.outOfOrder,'muted'):null,
 e&&stages.length?div('stack',p('Tarjeta: '+e.title+' · '+({valid:'Revisada para '+e.programReview?.stage,stale:'Revisión desactualizada',unreviewed:'Sin revisar'})[reviewState]),field('Etapa de la tarjeta',select(stages.map(s=>[s.key,s.label]),reviewStage,v=>reviewStage=v)),btn('Confirmar revisión de tarjeta',()=>{
  if(!n.planning?.academicYear)throw Error('Indica el curso académico.');
  const found=N.inspectProgramStage(n,e.passage.source,reviewStage,e.passage.text);
  if(found.blocked.length)throw Error('Conceptos fuera de etapa: '+found.blocked.join(' · '));
  if(!confirm('¿Has revisado íntegramente la copia editorial y confirmado que no contiene contenidos fuera de la etapa y, si procede, contiene el objetivo?'+(found.pending.length?' Etiquetas pendientes: '+found.pending.join(' · '):'')))return;
  notebookChange(y=>N.reviewNotebookEntry(y,y.entries.find(a=>a.id===e.id),reviewStage,true),true);
 }),e.programReview?btn('Retirar revisión',()=>notebookChange(y=>{delete y.entries.find(a=>a.id===e.id).programReview;},true)):null):null,
 btn('Selección acumulativa',notebookProgramPicker,'primary',{disabled:!n.planning?.academicYear||!stages.length||!!(progress.unreviewed||progress.stale||progress.outOfOrder)}));
 notebookPreview=div('stack',notebookSheet(n));
 const programSection=disclosure('Programación gramatical',program);programSection.open=notebookProgramOpen;programSection.addEventListener('toggle',()=>{if(programSection.isConnected)notebookProgramOpen=programSection.open;});
 return div('stack',meta,div('split',div('stack',cards,editor,programSection),notebookPreview));
}
function renderNotebooks(){
 const epoch=++notebookEpoch;notebookList=div('stack',p('Cargando cuadernos…','muted'));
 app.append(div('section-heading',h(1,'Cuadernos'),row(btn('Nuevo cuaderno',notebookCreate,'primary'),btn('Importar cuaderno',()=>pickFile(async b=>{
  if(notebookDirty||notebookSaving){say('Guarda el borrador antes de importar.',true);return;}
  if(!confirm('¿Incorporar el diario del cuaderno sin sobrescribir versiones divergentes?'))return;
  await withNotebooks(s=>s.import(b));await refreshNotebookUsed();const r=await withNotebooks(s=>s.get(b.notebookId));notebookSet(r);render();
 })))),notebookList);
 safe(async()=>{const rows=await withNotebooks(s=>s.list());if(page!=='notebooks'||epoch!==notebookEpoch)return;
  notebookList.replaceChildren(panel(row(field('Mis cuadernos',select([['','Selecciona un cuaderno'],...rows.map(r=>[r.id,r.course==='greek1'?'Archivo histórico · '+r.title:r.title])],notebookDraft?.id||'',v=>v?notebookOpen(v):null)),notebookDraft?el('span',{id:'notebook-save-state',class:'chip'},notebookDirty?'Sin guardar':'Guardado'):null)));
 });
 if(!notebookDraft){app.append(panel(p('Crea o abre un cuaderno, o añade un pasaje desde Banco.','muted')));return;}
 if(notebookDraft.course!=='greek2'){
  const n=notebookDraft;
  app.append(panel(h(2,'Cuaderno histórico de Griego I'),p('Sólo consulta y exportación; se conserva su diario original.','notice'),row(btn('Diario',notebookHistory),btn('Exportar cuaderno JSON',async()=>{const b=await withNotebooks(s=>s.export(n.id));download('Kibotos-cuaderno-'+n.id+'.json',JSON.stringify(b));}),btn('Word',async()=>{download('Kibotos-cuaderno-'+n.id+'.docx',await makeNotebookDocx(n),'application/vnd.openxmlformats-officedocument.wordprocessingml.document');}),btn('Imprimir / PDF',()=>{if(!n.entries.length)throw Error('El cuaderno está vacío.');$('print').replaceChildren(notebookSheet(n));window.print();})),notebookSheet(n)));
  return;
 }
 app.append(panel(row(btn('Guardar cuaderno',async()=>{await notebookSave();render();},'primary'),btn('Diario',notebookHistory),disclosure('Archivo del cuaderno',btn('Exportar cuaderno JSON',async()=>{if(notebookDirty)await notebookSave();if(notebookDirty)throw Error('Hay cambios posteriores sin guardar.');const b=await withNotebooks(s=>s.export(notebookDraft.id));download('Kibotos-cuaderno-'+notebookDraft.id+'.json',JSON.stringify(b));})),btn('Word',async()=>{N.validateNotebook(notebookDraft);download('Kibotos-cuaderno-'+notebookDraft.id+'.docx',await makeNotebookDocx(notebookDraft),'application/vnd.openxmlformats-officedocument.wordprocessingml.document');}),btn('Imprimir / PDF',()=>{N.validateNotebook(notebookDraft);if(!notebookDraft.entries.length)throw Error('El cuaderno está vacío.');$('print').replaceChildren(notebookSheet(notebookDraft));window.print();}),btn('Registrar uso',async()=>{if(notebookDirty||notebookSaving)throw Error('Guarda los cambios antes de registrar el uso.');if(confirm('¿Registrar esta revisión exacta como utilizada?')){await withNotebooks(s=>s.registerUse(notebookDraft.id,notebookRevision));await refreshNotebookUsed();say('Uso del cuaderno registrado.');}}))),renderNotebookEditor());
}
async function showAcademicUses(t){
 const examUses=M.usesOf(state,t),rows=await withNotebooks(s=>s.uses()),ids=new Set(N.notebookUseIds(N.notebookUseIndex(rows),t)),bookUses=rows.filter(u=>ids.has(u.id));
 const d=el('dialog',{class:'panel',style:'width:min(780px,95vw);max-height:90vh;overflow:auto'});
 d.append(row(h(2,'Usos anteriores'),btn('Cerrar',()=>d.close())),h(3,t.title),...examUses.map(u=>div('item',row(chip(typeLabel[M.useMetadata(u).type]),M.useMetadata(u).title,M.useMetadata(u).date),btn('Ver examen exacto',()=>showSnapshot(u)))),...bookUses.map(u=>div('item',row(chip('Cuaderno'),u.content.title,u.createdAt.slice(0,10)),btn('Ver cuaderno exacto',()=>{const v=el('dialog',{class:'panel',style:'width:min(780px,95vw);max-height:90vh;overflow:auto'},btn('Cerrar',()=>v.close()),notebookSheet(u.content));v.addEventListener('close',()=>v.remove(),{once:true});document.body.append(v);v.showModal();}))));
 if(!examUses.length&&!bookUses.length)d.append(p('No hay usos registrados.','muted'));
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
}
function notebookUsesPanel(){
 const list=div('stack',p('Consultando cuadernos…','muted'));
 safe(async()=>{const uses=await withNotebooks(s=>s.uses());list.replaceChildren(...(uses.length?uses.map(u=>div('item',row(el('strong',{},u.content.title),chip(u.createdAt.slice(0,10))),p(u.content.entries.length+' tarjetas','muted'),btn('Ver cuaderno exacto',()=>{const d=el('dialog',{class:'panel',style:'width:min(800px,95vw);max-height:90vh;overflow:auto'},btn('Cerrar',()=>d.close()),notebookSheet(u.content));d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();}))):[p('No hay usos de cuadernos registrados.','muted')]));});
 return panel(h(2,'Usos de cuadernos'),list);
}
window.addEventListener('beforeunload',e=>{if(bankDraftDirty()||notebookDirty||notebookSaving||workspace.status().pending||workspace.status().failed||workspace.status().hasRejected||academicOperation){e.preventDefault();e.returnValue='';}});

let academicOperation=false;
const dropboxAuth=createDropboxAuth();
function requireSavedAcademic(){
 if(bankDraftDirty())throw Error('Guarda la ficha del banco antes de preparar o restaurar una copia académica.');
 if(notebookDirty||notebookSaving)throw Error('Guarda el cuaderno abierto antes de preparar o restaurar una copia académica.');
 if(workspace.status().hasRejected)throw Error('Descarga o resuelve el intento de guardado pendiente antes de continuar.');
}
async function captureAcademic(){
 requireSavedAcademic();
 const {revision,state:saved}=await workspace.flush();
 requireSavedAcademic();await workspace.assertSnapshot(revision);
 const notebooks=await withNotebooks(db=>db.exportAll());
 await workspace.assertSnapshot(revision);requireSavedAcademic();
 const archive=await makeAcademicArchive(saved,notebooks);
 await workspace.assertSnapshot(revision);requireSavedAcademic();
 return {revision,saved,notebooks,...archive};
}
function academicCounts(saved,notebooks){
 const revisions=notebooks.reduce((n,b)=>n+b.revisions.length,0),uses=notebooks.reduce((n,b)=>n+b.uses.length,0);
 return saved.texts.length+' fichas · '+saved.versions.length+' versiones de examen · '+saved.uses.length+' usos de examen · '+notebooks.length+' cuadernos · '+revisions+' revisiones · '+uses+' usos de cuaderno';
}
// The cloud connection is explicit and manual. No network request is made
// by opening History or during normal local editing.
const cloudActions={same:'Sin cambios: las copias coinciden',upload:'Subir cambios locales',download:'Recuperar cambios de Dropbox',merge:'Reunir cambios independientes',conflict:'Conflictos que requieren revisión'};
const cloudPhases={prepare:'Protegiendo la copia local anterior…',upload:'Subiendo copia con revisión condicionada…',notebooks:'Fusionando los diarios de cuadernos…',workspace:'Aplicando los cambios académicos…',verify:'Comprobando las copias local y remota…'};
const cloudPending={prepared:'Operación preparada', 'remote-confirmed':'Dropbox confirmado', 'notebooks-applied':'Cuadernos confirmados', 'workspace-applied':'Banco y exámenes confirmados'};
const cloudReasons={'remote-missing-after-sync':'La copia remota ha desaparecido después de una sincronización.', 'first-link-with-independent-data':'Primera vinculación con datos distintos en ambos dispositivos.', 'concurrent-root-edit':'Cambios simultáneos de estructura.', 'concurrent-exam-edit':'El examen activo se ha editado en los dos dispositivos.', 'delete-versus-edit':'Una copia ha retirado este registro y la otra lo ha editado.', 'concurrent-edit':'Este registro se ha editado en los dos dispositivos.', 'incompatible-order':'No se puede conservar el orden editorial de ambas copias.', 'table-removed-with-records':'Una copia ha retirado un archivo que contiene registros.', 'missing-or-altered-diary-history':'Falta una revisión de cuaderno previamente conocida.', 'divergent-diary':'Las dos cadenas de revisiones del cuaderno divergen.', 'different-notebook-use':'Un mismo uso de cuaderno tiene dos contenidos.', 'duplicate-import-identity':'Posible importación duplicada del mismo testimonio.'};
const cloudSections={workspace:'Espacio académico',exam:'Examen activo',texts:'Banco',versions:'Versiones',uses:'Historial',collections:'Colecciones',pauDocuments:'Archivo PAU',notebooks:'Cuadernos',remote:'Dropbox'};
function dropboxPanel(){
 let linked=false;try{linked=!!dropboxAuth.describe();}catch{}
 return panel(row(h(2,'Dropbox'),chip(linked?'Vinculado · manual':'Sin vincular'),btn('Configurar y sincronizar',showDropbox,'primary')),
  p('Banco, exámenes, historial y diarios de cuadernos. Las copias de análisis siguen separadas. No se conecta ni sincroniza automáticamente.','muted'));
}
async function refreshAfterDropbox(){
 // Read only the durable result. If a transaction was rejected, the editor
 // still exposes its rejected copy through the existing recovery control.
 const saved=await workspace.durableRecovery();
 if(saved)state=saved;
 if(!notebookDirty&&!notebookSaving){notebookDraft=null;notebookRevision=null;notebookEntryId='';notebookEpoch++;}
 if(!bankDraftDirty()){bankDraft=null;selected='';}
 try{await refreshNotebookUsed();}catch{}
 render();
}
async function showDropbox(){
 const d=el('dialog',{class:'panel',style:'width:min(780px,95vw);max-height:90vh;overflow:auto'}),body=div('stack'),progress=p('','muted');
 let busy=false,review=null,reviewConnection=null;
 const cancel=btn('Cerrar',()=>{if(!busy)d.close();});
 const message=(v,error=false)=>{progress.textContent=v;progress.className=error?'status-error':'muted';};
 function locked(value){busy=value;cancel.disabled=value;for(const e of body.querySelectorAll('button,input,select')){if(value){e.dataset.wasDisabled=e.disabled?'1':'0';e.disabled=true;}else if(e.dataset.wasDisabled!==undefined){e.disabled=e.dataset.wasDisabled==='1';delete e.dataset.wasDisabled;}}}
 async function withService(fn){
  const c=dropboxAuth.describe();if(!c)throw Error('Vincula Dropbox antes de continuar.');
  const scope=await syncScope(c.appKey,c.accountId),journal=await openDropboxJournal();
  const authGuard=()=>dropboxAuth.assertConnection(c);
  const transport=createDropboxTransport({accessToken:options=>dropboxAuth.accessToken(c,options)});
  const local=createAcademicSyncAdapter({workspace,guard:()=>{requireSavedAcademic();authGuard();}});
  const sync=createDropboxSync({scope,journal,transport,local,onProgress:key=>message(cloudPhases[key]||key)});
  try{authGuard();return await fn({c,scope,journal,transport,local,sync});}finally{journal.close();}
 }
 async function run(fn,{academic=false,redraw=false}={}){
  if(busy)return;
  if(academicOperation){message('Termina primero la otra operación académica.',true);return;}
  try{if(academic){requireSavedAcademic();workspace.assertWritable();}}
  catch(e){message(e.message||String(e),true);return;}
  locked(true);academicOperation=true;
  try{await fn();if(redraw)await refreshAfterDropbox();}
  catch(e){
   if(redraw){try{await refreshAfterDropbox();await draw();}catch{}}
   message(e.message||String(e),true);
  }
  finally{academicOperation=false;locked(false);}
 }
 async function archive(snapshot,name){
  const {blob}=await makeAcademicArchive(snapshot.workspace,snapshot.notebooks);
  download(name,blob,'application/zip');
 }
 async function draw(){
  if(!d.isConnected)return;
  body.replaceChildren();let c;
  try{c=dropboxAuth.describe();}catch(e){body.append(p(e.message,'notice'),btn('Retirar vinculación local inválida',()=>{if(confirm('¿Retirar sólo la autorización local? Las copias y diarios se conservan.')){dropboxAuth.disconnect();return draw();}}));return;}
  if(!c){
   let appKey='';body.append(p('Vincula una aplicación Dropbox propia con acceso App folder y permisos files.content.read y files.content.write. No uses un secreto de aplicación.','muted'),
    field('URL de retorno',el('input',{value:dropboxAuth.redirect(),readonly:'readonly'})),
    el('a',{href:'https://www.dropbox.com/developers/apps',target:'_blank',rel:'noopener noreferrer'},'Consola de aplicaciones Dropbox'),
    field('Clave pública de aplicación (App key)',el('input',{autocomplete:'off',spellcheck:'false',oninput:e=>appKey=e.target.value.trim()})),
    btn('Vincular Dropbox',()=>run(async()=>{requireSavedAcademic();workspace.assertWritable();const url=await dropboxAuth.begin(appKey);location.assign(url);},{academic:true}),'primary'));
   return;
  }
  if(reviewConnection&&reviewConnection!==c.id){review=null;reviewConnection=null;}
  const row0=await withService(({sync})=>sync.status());
  body.append(row(chip('Vinculado'),chip('Sincronización manual')),p(row0.checkpoint?'Última sincronización confirmada: '+new Date(row0.checkpoint.completedAt).toLocaleString('es-ES'):'Aún no hay una sincronización confirmada.','muted'));
  if(row0.pending){
   body.append(p('Hay una operación pendiente: '+cloudPending[row0.pending.phase]+'. No inicies otra sincronización hasta resolverla.','notice'),
    row(btn('Reanudar sincronización',()=>run(async()=>{const result=await withService(({sync})=>sync.resume());review=null;message('Sincronización confirmada · '+cloudActions[result.action]);await draw();},{academic:true,redraw:true}),'primary'),
     btn('Descargar copia anterior',()=>run(()=>archive(row0.pending.before,'Kibotos-Dropbox-antes.zip'))),
     btn('Descargar objetivo pendiente',()=>run(()=>archive(row0.pending.target,'Kibotos-Dropbox-objetivo.zip')))));
  }else{
   body.append(row(btn('Revisar sincronización',()=>run(async()=>{message('Comparando las copias verificadas…');review=await withService(async({sync,c})=>{const result=await sync.preview();dropboxAuth.assertConnection(c);reviewConnection=c.id;return result;});message(cloudActions[review.action]);await draw();},{academic:true}),'primary'),
    btn('Descargar copia local',()=>run(async()=>{const current=await captureAcademic();download('Kibotos-Dropbox-local.zip',current.blob,'application/zip');},{academic:true})),
    btn('Descargar copia de Dropbox',()=>run(async()=>{const remote=await withService(({transport})=>transport.read());if(!remote)throw Error('No hay copia remota.');download('Kibotos-Dropbox-remota.zip',remote.blob,'application/zip');}))));
   if(review){
    body.append(h(3,cloudActions[review.action]));
    if(review.conflicts.length){
     body.append(p('No se ha aplicado ningún cambio. Conserva las dos copias y revisa las divergencias; no se permite sobrescribir un conflicto.','notice'),
      ...review.conflicts.slice(0,100).map(c=>div('item',row(chip(cloudSections[c.section]||c.section),c.id||''),p(cloudReasons[c.reason]||c.reason))));
     if(review.conflicts.length>100)body.append(p(review.conflicts.length+' conflictos en total.','muted'));
    }else{
     body.append(p('Se volverán a verificar los cambios antes de ejecutar. El diario conserva una copia previa y las revisiones incompatibles bloquean la operación.','muted'),
      btn('Confirmar sincronización',()=>run(async()=>{const result=await withService(({sync,c})=>{if(c.id!==reviewConnection)throw Error('La vinculación ha cambiado; repite la revisión.');return sync.start(review);});review=null;message('Sincronización confirmada · '+cloudActions[result.action]);await draw();},{academic:true,redraw:true}),'primary'));
    }
   }
  }
  if(row0.recovery)body.append(btn('Descargar copia previa de la última sincronización',()=>run(()=>archive(row0.recovery.before,'Kibotos-Dropbox-recuperacion.zip'))));
  body.append(disclosure('Vinculación',p('Desvincular sólo retira la autorización de este dispositivo; no elimina datos remotos ni diarios. Para revocar el permiso de Dropbox usa la configuración de tu cuenta.','muted'),
   btn('Desvincular este dispositivo',()=>run(async()=>{if(!confirm('¿Retirar sólo la autorización local de Dropbox?'))return;dropboxAuth.disconnect(c);review=null;message('Dropbox desvinculado.');await draw();}),'danger')));
 }
 d.append(row(h(2,'Sincronización Dropbox'),cancel),progress,body);
 d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
 try{await draw();}catch(e){message(e.message||String(e),true);}
}
function academicBackupPanel(){
 const exportCopy=async()=>{
  if(academicOperation)throw Error('Termina primero la operación de copia.');
  academicOperation=true;
  try{say('Preparando copia académica…');const result=await captureAcademic();download('Kibotos-academica-'+new Date().toISOString().slice(0,10)+'.zip',result.blob,'application/zip');say('Copia académica preparada. Conserva también el ZIP de análisis.');}
  finally{academicOperation=false;}
 };
 return panel(h(2,'Copia académica conjunta'),p('Banco, examen activo, versiones, usos y todos los diarios de cuadernos. Las anotaciones filológicas se guardan en su ZIP independiente. Los PDF originales y obras descargadas no se incluyen.','muted'),
 row(btn('Exportar copia académica ZIP',exportCopy,'primary'),btn('Restaurar copia académica ZIP',()=>{
  requireSavedAcademic();workspace.assertWritable();
  const i=el('input',{type:'file',accept:'.zip,application/zip',onchange:()=>safe(async()=>{
   if(!i.files[0])return;if(i.files[0].size>ACADEMIC_MAX)throw Error('Copia demasiado grande.');
   if(academicOperation)throw Error('Termina primero la operación de copia.');
   academicOperation=true;
   try{const incoming=await inspectAcademicArchive(i.files[0]);const current=await captureAcademic();showAcademicRestore(incoming,current);}
   finally{academicOperation=false;}
  })});i.click();
 })));
}
function showAcademicRestore(incoming,current){
 const d=el('dialog',{class:'panel',style:'width:min(760px,95vw);max-height:90vh;overflow:auto'});
 let downloaded=false,working=false;
 const review=el('input',{type:'checkbox',disabled:true,style:'width:auto'}),progress=p('','muted');
 const apply=btn('Restaurar copia verificada',async()=>{
  if(working||academicOperation)return;
  requireSavedAcademic();workspace.assertWritable();
  if(!downloaded||!review.checked)throw Error('Conserva y confirma la copia previa antes de restaurar.');
  working=true;academicOperation=true;apply.disabled=true;cancel.disabled=true;saveBefore.disabled=true;review.disabled=true;
  let merged=false,workspaceApplied=false,submitted=false;
  try{
   await workspace.assertSnapshot(current.revision);
   progress.textContent='Comprobando y fusionando diarios de cuaderno…';
   const report=await withNotebooks(db=>db.importAll(incoming.notebooks));merged=true;
   progress.textContent='Restaurando banco y exámenes…';
   // No cross-store transaction is possible. The notebook operation is
   // additive and idempotent; if the workspace write fails, do not roll
   // back by deleting notebook revisions or overwrite newer local data.
   workspace.assertWritable();
   await workspace.assertSnapshot(current.revision);
   store(M.clone(incoming.workspace));submitted=true;await workspace.flush();workspaceApplied=true;
   notebookDraft=null;notebookRevision=null;notebookEntryId='';notebookDirty=false;notebookEpoch++;
   bankDraft=null;selected='';
   try{await refreshNotebookUsed();}catch(e){console.warn('Índice de usos pendiente de recarga',e);}
   d.close();render();say('Copia académica restaurada · '+report.notebooks+' diarios comprobados.');
  }catch(e){if(submitted&&!workspaceApplied){state=M.clone(current.saved);bankDraft=null;selected='';render();}const message=(workspaceApplied?'La copia se ha restaurado, pero ha fallado la actualización de la interfaz. Recarga Kibotos. ':merged?'Los diarios ya se han fusionado sin borrar revisiones; el banco no se ha sustituido. Puedes repetir la restauración. ':'No se ha aplicado el lote de cuadernos ni se ha sustituido el banco. ')+(e.message||String(e));if(workspaceApplied)say(message,true);else{progress.textContent=message;progress.className='status-error';}}
  finally{working=false;academicOperation=false;apply.disabled=!review.checked;cancel.disabled=false;saveBefore.disabled=false;review.disabled=false;}
 },'primary',{disabled:true});
 const cancel=btn('Cancelar',()=>{if(!working)d.close();});
 const saveBefore=btn('Descargar copia previa',()=>{
  download('Kibotos-antes-de-restaurar.zip',current.blob,'application/zip');downloaded=true;review.disabled=false;
 });
 review.addEventListener('change',()=>apply.disabled=!review.checked);
 d.append(row(h(2,'Restaurar copia académica'),cancel),
  panel(h(3,'Datos actuales'),p(academicCounts(current.saved,current.notebooks))),
  panel(h(3,'Copia verificada'),p(academicCounts(incoming.workspace,incoming.notebooks))),
  p('El banco, exámenes e historial JSON se sustituirán por los de la copia. Los cuadernos se fusionarán sin borrar diarios locales. Si alguno diverge, se abortará el lote. No se restaura el ZIP de análisis aquí.','notice'),
  saveBefore,el('label',{class:'row'},review,'He guardado la copia previa y autorizo sustituir el banco y los exámenes.'),apply,progress);
 d.addEventListener('cancel',e=>{if(working)e.preventDefault();});
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
}
function analysisBackupPanel(){
 const summary=p('Consultando almacenamiento…','muted');
 const refresh=async()=>{const s=await openAnalysisStore();try{const x=await s.stats();summary.textContent=x.units+' unidades · '+x.runs+' resultados · '+x.reviews+' revisiones · '+(x.queued+x.leased)+' pendientes · '+x.failed+' fallidos';}finally{s.close();}};
 safe(refresh);
 return panel(h(2,'Copias de análisis'),summary,p('Almacén independiente del banco. ZIP recomendado para corpus grandes. Las copias se fusionan, sin sustituir el historial académico. Uso privado; conserva atribuciones y licencias.','muted'),
 row(btn('Exportar análisis ZIP',async()=>{const s=await openAnalysisStore();try{say('Preparando copia fragmentada…');const now=Date.now(),parts=await s.exportBackupParts(now),result=await makeAnalysisArchive(parts,now);download('Kibotos-analisis-'+new Date(now).toISOString().slice(0,10)+'.zip',result.blob,'application/zip');say('Copia ZIP preparada: '+result.manifest.parts.length+' fragmentos.');}finally{s.close();}},'primary'),btn('Importar análisis ZIP',()=>{const i=el('input',{type:'file',accept:'.zip,application/zip',onchange:()=>safe(async()=>{if(!i.files[0]||!confirm('¿Restaurar una copia privada ZIP? Se comprobarán todos los fragmentos. Cada fusión es atómica; un conflicto detiene la recuperación sin borrar los fragmentos anteriores. Las revisiones requieren una copia de confianza.'))return;const s=await openAnalysisStore();try{const r=await restoreAnalysisArchive(s,i.files[0],{acceptReviews:true,onProgress:x=>say((x.phase==='verify'?'Verificando ':'Fusionando ')+x.done+'/'+x.total)});say(r.done+' fragmentos recuperados · '+r.stats.runs+' resultados nuevos.');}finally{s.close();await refresh();}})});i.click();}),btn('Exportar análisis JSON',async()=>{const s=await openAnalysisStore();try{const data=await s.exportBackup(),json=JSON.stringify(data);if(new Blob([json]).size>BACKUP_LIMIT)throw Error('La copia completa supera el límite de recuperación. No se ha generado un archivo que no pueda restaurarse.');download('Kibotos-analisis-'+new Date().toISOString().slice(0,10)+'.json',json);say('Copia de análisis preparada.');}finally{s.close();}}),
 btn('Importar análisis JSON',()=>pickFile(async raw=>{
  if(!confirm('¿Fusionar esta copia privada de análisis? No se eliminarán datos. Las revisiones incluidas conservan su autor y estado; importa solo copias de confianza.'))return;
  const s=await openAnalysisStore();try{const r=await s.importBackup(raw,{acceptReviews:true});say(r.units+' unidades, '+r.runs+' resultados y '+r.reviews+' revisiones incorporadas.');}finally{s.close();}
  await refresh();
 })),btn('Proteger almacenamiento',async()=>{
  if(!navigator.storage?.persist)throw Error('Este navegador no permite solicitar almacenamiento persistente.');
  const granted=await navigator.storage.persist();say(granted?'Almacenamiento persistente concedido; mantén copias externas.':'No se ha concedido persistencia; conserva copias externas.');
 })));
}
const historyPrefs={query:'',course:'greek2',type:'',dateFrom:'',dateTo:'',showUsedVersions:false};
function editAcademicUse(a){
 const current=M.clone(M.useMetadata(a)),draft=M.clone(current),d=el('dialog',{class:'panel',style:'width:min(640px,95vw);max-height:90vh;overflow:auto'});
 d.append(row(h(2,'Datos académicos'),btn('Cerrar',()=>d.close())),p('Se corrigen sólo los datos del registro. El examen utilizado, sus preguntas y sus textos permanecen intactos.','muted'),
 field('Título del registro',input(draft.title,v=>draft.title=v)),field('Tipo de uso',select(Object.entries(typeLabel),draft.type,v=>draft.type=v)),field('Fecha de uso',input(draft.date,v=>draft.date=v,{type:'date'})),field('Unidad / evaluación',input(draft.unit,v=>draft.unit=v)),
 btn('Guardar datos académicos',()=>{mutate(s=>{const latest=s.uses.find(u=>u.id===a.id);if(!latest||JSON.stringify(M.useMetadata(latest))!==JSON.stringify(current))throw Error('El registro ha cambiado. Vuelve a abrirlo.');M.updateUseMetadata(s,a.id,draft);});d.close();},'primary'));
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
}
async function downloadExamWord(snapshot){
 if(workspace.status().pending||workspace.status().failed)await workspace.flush();
 const e=M.clone(snapshot),blob=await makeDocx(e);
 download('Kibotos-'+e.id+'.docx',blob,'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}
function renderHistory(){
 const uses=div('stack'),versions=div('stack'),counts=p('','muted');
 const excerpt=p0=>{const text=p0.text;return M.words(text).length>18?text.slice(0,M.words(text)[17].end)+'…':text;};
 const passages=e=>div('stack',...[['A',e.a],['B',e.b]].filter(([,p0])=>p0).map(([slot,p0])=>div('stack',row(chip(slot),M.passageTitle(p0)),p(excerpt(p0),'greek'))));
 const draw=()=>{
  const academic=M.filterExamHistory(state.uses,{...historyPrefs,academic:true}),allVersions=M.filterExamHistory(state.versions,historyPrefs);
  const documents=new Set(state.uses.map(u=>M.examDocumentKey(u.exam)));
  const visibleVersions=allVersions.filter(v=>historyPrefs.showUsedVersions||!documents.has(M.examDocumentKey(v.exam)));
  counts.textContent=academic.length+' usos · '+visibleVersions.length+' versiones visibles'+(allVersions.length!==visibleVersions.length?' · '+(allVersions.length-visibleVersions.length)+' versiones ya registradas ocultas':'');
  uses.replaceChildren(...(academic.length?academic.map(a=>{
   const meta=M.useMetadata(a);
   return div('item',el('strong',{},meta.title),div('meta',typeLabel[meta.type],meta.date,meta.unit),passages(a.exam),row(
    btn('Ver texto exacto',()=>showSnapshot(a)),
    a.exam.course==='greek2'?btn('Editar datos',()=>editAcademicUse(a)):null,
    a.exam.course==='greek2'?btn('Eliminar registro',()=>{if(confirm('¿Eliminar sólo esta marca académica?'))mutate(s=>s.uses=s.uses.filter(x=>x.id!==a.id));},'danger'):null));
  }):[p('No hay usos registrados que coincidan.','muted')]));
  versions.replaceChildren(...(visibleVersions.length?visibleVersions.map(a=>div('item',row(el('strong',{},a.exam.title),documents.has(M.examDocumentKey(a.exam))?chip('Ya registrado'):null),p(a.date.replace('T',' ').slice(0,16),'muted'),passages(a.exam),row(
   btn('Ver versión',()=>showSnapshot(a)),
   a.exam.course==='greek2'?btn('Recuperar',()=>{if(confirm('¿Recuperar como borrador independiente?')){mutate(s=>M.restoreVersion(s,a.id),false);nav('exam');}},'primary'):null,
   a.exam.course==='greek2'?btn('Eliminar versión',()=>{if(confirm('¿Eliminar esta versión de borrador? No afecta al historial académico.'))mutate(s=>s.versions=s.versions.filter(x=>x.id!==a.id));},'danger'):null))):[p('No hay versiones de borrador que coincidan.','muted')]));
 };
 const choose=(label,key,options)=>field(label,select(options,historyPrefs[key],v=>{historyPrefs[key]=v;draw();}));
 const dates=(label,key)=>field(label,input(historyPrefs[key],v=>{historyPrefs[key]=v;draw();},{type:'date'}));
 const legacyBackup=row(btn('Exportar copia JSON',async()=>{requireSavedAcademic();const saved=await workspace.flush();await workspace.assertSnapshot(saved.revision);download('Kibotos-copia-'+new Date().toISOString().slice(0,10)+'.json',JSON.stringify(saved.state,null,2));}),btn('Importar copia JSON',()=>pickFile(async raw=>{requireSavedAcademic();workspace.assertWritable();M.validateState(raw);const saved=await workspace.flush();if(!confirm('La importación sustituirá el espacio local. Se descargará una copia del actual antes de continuar.'))return;await workspace.assertSnapshot(saved.revision);download('Kibotos-anterior.json',JSON.stringify(saved.state,null,2));store(M.clone(raw));await workspace.flush();bankDraft=null;selected='';render();})));
 app.append(h(1,'Historial académico'),
 panel(field('Buscar en historial',el('input',{type:'search',value:historyPrefs.query,placeholder:'Título, autor, texto A o B',oninput:e=>{historyPrefs.query=e.target.value;draw();}})),row(choose('Tipo','type',[['','Todos'],...Object.entries(typeLabel)]),dates('Desde','dateFrom'),dates('Hasta','dateTo')),el('label',{class:'row'},el('input',{type:'checkbox',style:'width:auto',checked:historyPrefs.showUsedVersions,onchange:e=>{historyPrefs.showUsedVersions=e.target.checked;draw();}}),'Mostrar versiones ya registradas'),[...state.uses,...state.versions].some(x=>x.exam.course==='greek1')?el('label',{class:'row'},el('input',{type:'checkbox',style:'width:auto',checked:historyPrefs.course==='greek1',onchange:e=>{historyPrefs.course=e.target.checked?'greek1':'greek2';draw();}}),'Consultar archivo histórico de Griego I'):null,counts),
 div('split',panel(h(2,'Usos académicos'),p('Exámenes o repasos registrados expresamente.','muted'),uses),panel(h(2,'Versiones de borradores'),p('Recuperar crea un borrador independiente. Las versiones ya registradas se ocultan, no se borran.','muted'),versions)));
 draw();app.append(notebookUsesPanel(),academicBackupPanel(),dropboxPanel(),disclosure('Copias avanzadas',legacyBackup,analysisBackupPanel()));
}
function showSnapshot(a){
 const d=el('dialog',{class:'panel',style:'max-width:min(850px,95vw);max-height:90vh;overflow:auto'},row(btn('Cerrar',()=>d.close()),btn('Word del documento',()=>downloadExamWord(a.exam)),btn('Descargar .examen',()=>download('Kibotos-'+a.exam.id+'.examen',JSON.stringify({schema:'kibotos-exam/v1',exam:a.exam},null,2)))),sheet(a.exam));
 d.addEventListener('close',()=>d.remove(),{once:true});document.body.append(d);d.showModal();
}
for(const b of document.querySelectorAll('nav button'))b.addEventListener('click',()=>nav(b.dataset.page));
window.addEventListener('hashchange',()=>{const p=location.hash.slice(1);if(['bank','library','exam','notebooks','lexicon','history'].includes(p)&&p!==page){page=p;render();}});
function preference(key,fallback){try{return localStorage.getItem('kibotos:ui:'+key)||fallback}catch{return fallback;}}
function setPref(key,v){try{localStorage.setItem('kibotos:ui:'+key,v)}catch{}}
document.documentElement.dataset.theme=preference('theme','light');document.documentElement.style.setProperty('--zoom',preference('zoom','1'));
if(globalThis.ResizeObserver){const chromeObserver=new ResizeObserver(()=>{for(const [selector,name] of [['.topbar','--topbar-height'],['footer','--footer-height']]){const n=document.querySelector(selector);if(n)document.documentElement.style.setProperty(name,Math.ceil(n.getBoundingClientRect().height)+'px');}});for(const n of document.querySelectorAll('.topbar,footer'))chromeObserver.observe(n);}
$('theme').onclick=()=>{const a=['light','dark','oled'];let next=a[(a.indexOf(document.documentElement.dataset.theme)+1)%3];document.documentElement.dataset.theme=next;setPref('theme',next);};
$('zoom').onclick=()=>{const a=['1','1.1','1.2','0.9'];const next=a[(a.indexOf(preference('zoom','1'))+1)%a.length];document.documentElement.style.setProperty('--zoom',next);fitPrompts();setPref('zoom',next);};
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;$('install').hidden=false;});
$('install').onclick=()=>safe(async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;}else say('En iPad o iPhone: menú Compartir → Añadir a pantalla de inicio.');});
function pendingReload(){
 return bankDraftDirty()||notebookDirty||notebookSaving||workspace.status().pending||workspace.status().failed||workspace.status().hasRejected||academicOperation||!!document.querySelector('dialog[open]')||!!document.activeElement?.matches('input:not([type=button]),textarea,select');
}
async function requestWorkerActivation(worker){
 const channel=new MessageChannel();
 try{return await new Promise(resolve=>{
  const timeout=setTimeout(()=>resolve({ok:false,reason:'La versión en espera no ha confirmado la activación. Cierra las demás pestañas y vuelve a abrir Kibotos.'}),5000);
  channel.port1.onmessage=e=>{clearTimeout(timeout);resolve(e.data);};
  worker.postMessage({type:'ACTIVATE_IF_SOLE_CLIENT'},[channel.port2]);
 });}finally{channel.port1.close();}
}
const updateButton=$('update');updateButton.setAttribute('aria-label','Actualizar');
let updating=false,needsReload=false;
function waitForInstall(worker){
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>finish('La descarga sigue en curso. Comprueba la conexión y vuelve a pulsar Actualizar.'),90000);
  function finish(message){
   clearTimeout(timer);worker.removeEventListener('statechange',check);
   if(message)reject(Error(message));else resolve();
  }
  function check(){
   if(worker.state==='redundant')finish('No se pudo completar la descarga. Se conserva la versión anterior.');
   else if(['installed','activating','activated'].includes(worker.state))finish();
  }
  worker.addEventListener('statechange',check);check();
 });
}
function registerKibotos(){
 return navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
}
function watchUpdates(reg){
 const announce=()=>{
  if(reg.waiting&&navigator.serviceWorker.controller&&!updating){
   updateButton.textContent='Actualizar ↓';
   say('Nueva versión disponible. Pulsa Actualizar.');
  }
 };
 const track=()=>{const worker=reg.installing;if(worker)worker.addEventListener('statechange',announce);};
 reg.addEventListener('updatefound',track);track();announce();
 document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible'&&!updating){
   if(reg.waiting)announce();
   else if(!reg.installing&&navigator.onLine)reg.update().catch(()=>{});
  }
 });
}
updateButton.onclick=()=>safe(async()=>{
 if(updating)return;
 if(pendingReload())throw Error('Guarda la ficha y el cuaderno, resuelve los intentos pendientes y termina las copias antes de actualizar.');
 if(needsReload){location.reload();return;}
 if(!navigator.serviceWorker)throw Error('Este navegador no admite la actualización de la PWA.');
 updating=true;updateButton.disabled=true;
 try{
  updateButton.textContent='Buscando…';
  const reg=await navigator.serviceWorker.getRegistration('./')||await registerKibotos();
  if(!reg.waiting&&!reg.installing)await reg.update();
  const worker=reg.installing;
  if(worker){updateButton.textContent='Descargando…';await waitForInstall(worker);}
  const waiting=reg.waiting||(worker?.state==='installed'?worker:null);
  if(!waiting){say('Versión instalada: 1.0.0-rc.10. Sin actualización pendiente.');return;}
  if(pendingReload())throw Error('Nueva versión descargada. Guarda los cambios y pulsa Actualizar.');
  const result=await requestWorkerActivation(waiting);
  if(!result?.ok)say(result?.reason||'La actualización permanece en espera.',true);
  else say('Actualización verificada. Recargando…');
 }finally{
  updating=false;updateButton.disabled=false;updateButton.textContent='Actualizar';
 }
});
let hasController=Boolean(navigator.serviceWorker?.controller);
navigator.serviceWorker?.addEventListener('controllerchange',()=>{
 if(hasController){
  if(pendingReload()){needsReload=true;say('Actualización instalada. Guarda los cambios pendientes antes de recargar.',true);return;}
  location.reload();
 }else hasController=true;
});
async function start(){
 try{const b=await fetch('data/catalog.json');if(!b.ok)throw Error('No se pudo cargar el catálogo de fábrica.');catalog=await b.json();await workspace.acquire();state=await workspace.read();
 try{await refreshNotebookUsed();}catch(e){console.warn('Historial de cuadernos no disponible',e);}
 page=['bank','library','exam','notebooks','lexicon','history'].includes(location.hash.slice(1))?location.hash.slice(1):'bank';render();renderWorkspaceStatus();
 if('serviceWorker' in navigator)registerKibotos().then(watchUpdates).catch(e=>say('PWA: '+e.message,true));
 try{if(await dropboxAuth.callback()){nav('history');say('Dropbox vinculado. Revisa y confirma la primera sincronización.');}}catch(e){say(e.message||String(e),true);}
 }catch(e){await workspace.close();app.replaceChildren(panel(h(1,'No se ha podido abrir Kibotos'),p(String(e.message||e)),p('Los datos locales no se han sobrescrito.'),btn('Descargar datos locales originales',()=>download('Kibotos-recuperacion.json',localStorage.getItem(M.KEY)||'')),btn('Descargar datos guardados en IndexedDB',downloadDurableRecovery)));app.setAttribute('aria-busy','false');say('Error de inicio',true);}
}
start();


// Adaptador de Lexicon Classicum. Solo admite el motor del mismo origen.
// Una revisión por sesión, incluso si se publica otra con un examen abierto.
let lexiconSession;
void lexiconSchool().then(api=>connectSchoolRules(api?.contextRules));
async function lexiconSchool(){
  if(!globalThis.location||!/^https?:$/u.test(location.protocol)||navigator.onLine===false)return null;
  if(!lexiconSession){
    lexiconSession=(async()=>{
      const base=new URL('/LexiconClassicum/',location.origin);
      const response=await fetch(new URL('engine-v1.json',base),{
        cache:'no-store',redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(2500)
      });
      if(!response.ok)throw Error('Lexicon no disponible');
      const {schema,revision}=await response.json();
      if(schema!=='lexicon-school/1'||!/^[a-f0-9]{64}$/u.test(revision))throw Error('Revisión de Lexicon incompatible');
      const api=await import(new URL('engine-v1/'+revision+'/school-engine.mjs',base).href);
      if(api.schema!==schema)throw Error('Contrato de Lexicon incompatible');
      return api;
    })().catch(()=>null);
  }
  return lexiconSession;
}
async function withLexiconSchool(fallback,operation){
  let timer;
  try{
    return await Promise.race([
      lexiconSchool().then(api=>api?operation(api):fallback),
      new Promise(resolve=>{timer=setTimeout(()=>resolve(fallback),8000);})
    ]);
  }catch{return fallback;}
  finally{clearTimeout(timer);}
}

function lexiconPanel(word,text,start){
  const out=div('stack'),box=disclosure('Lexicon Classicum · Significado y análisis',out);
  box.ontoggle=async()=>{
    if(!box.open||out.childElementCount)return;
    const wait=p('Consultando…','muted');
    out.append(wait);
    await showLexiconSchool(word,out,text,start);
    wait.remove();
    if(!out.childElementCount)out.append(p('Sin información adicional. Se conserva el análisis del corpus.','muted'));
  };
  return box;
}
async function showLexiconSchool(word,out,text,start){
  const [study,person,editorial,proposal]=await withLexiconSchool([],async api=>{
    const words=M.words(text||'');
    const i=words.findIndex(t=>t.start===start&&t.word===word);
    const pair=i>0?words.slice(i-1,i+1):[];
    const rows=await api.analyzeWords(pair.length?pair.map(t=>t.word):[word],{language:'grc'});
    const row=rows.at(-1),rules=api.contextRules;
    const editorial=i>=0?rules?.editorialGreek?.(text).find(h=>h.start===start&&h.word===word):null;
    let proposal;
    if(pair.length&&!editorial&&rules?.contextualReadings){
      const tokens=pair.map((t,j)=>{
        const cands=rows[j].entries.map((e,lid)=>({lid,lemma:e.lemma,morphos:e.morphos??[]}));
        return {s:t.start,e:t.end,w:t.word,cands,sel:j===0&&cands.length===1?{lid:0}:null};
      });
      proposal=rules.contextualReadings(tokens,text).find(h=>h.start===start);
    }
    const match=text?.slice(start,start+word.length)===word
      ?api.identifyPeople?.(text).find(x=>x.start===start&&x.end===start+word.length):null;
    return [row,match,editorial,proposal];
  });
  if(person)out.append(div('item',el('strong',{lang:'grc'},person.head),p(person.meaning)));
  if(editorial)out.append(div('item',el('strong',{},'Lectura editorial · '+(editorial.head||editorial.lemma)),p(editorial.features.join(' · '))));
  else if(proposal)out.append(div('item',el('strong',{},'Propuesta contextual · '+proposal.lemma),p(proposal.morpho)));
  if(study?.input!==word||!study.entries.length)return;
  for(const entry of study.entries){
    out.append(div('item',el('strong',{lang:'grc'},entry.lemma),
      p([entry.meaningLanguage==='en'?'Inglés':'',entry.meaning,entry.credit||entry.source].filter(Boolean).join(' · ')),
      ...entry.lines.map(line=>p(line.text))));
  }
}
