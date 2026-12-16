// Kibotos K02. The PAU 2028 proposal is documentary only.
export const PROFILES=[['','Libre · Griego II'],['teacher-gr2','Docente estructurado · 5/1/1/1/2'],['cv-2027','PAU CV 2027 · simulación']];
export const CV_MODEL_URL="https://universitats.gva.es/documents/389338055/389339991/GRIE+Modelo+de+Examen+PAU+2026.pdf/1293ec2e-d0cb-61cb-9c42-c82eb9e4012c?t=1781007396706";
export const CV_MINUTES_URL="https://universitats.gva.es/documents/389338055/389340468/GRIE+Acta+octubre+2026+PAU+2027.pdf/cb8950c9-f6ba-3a6f-848f-dbe76996db89?t=1793971313814";
// Model supplied by the teacher, section II. Headings only.
export const TOPICS=[
 [
  "El legado griego",
  "La transmisión del legado griego: concepto, fuentes e historia.",
  "Herencia en el campo de conocimiento: filosofía, ciencia, literatura, arte, etimología.",
  "Herencia socio-cultural: mito y pensamiento religioso, política, vida cotidiana…"
 ],
 [
  "Espacios y monumentos de la Atenas clásica",
  "Del Pireo a la astý: los largos muros.",
  "Las murallas y sus puertas.",
  "Interior de los muros: ladera de la Pnix, colina del Areópago, barrio del Cerámico, Ágora, Acrópolis."
 ],
 [
  "La situación de la mujer",
  "Etapas de la vida: infancia, matrimonio, maternidad.",
  "La mujer en el espacio privado: la familia.",
  "La mujer en el espacio público: sacerdotisas, profesionales, prostitutas."
 ],
 [
  "Homero",
  "La épica: características. La cuestión homérica.",
  "La Ilíada y la Odisea.",
  "Hombres y dioses en Homero."
 ],
 [
  "El teatro: tragedia y comedia",
  "Condiciones de representación.",
  "Estructura de las obras: características de la tragedia y la comedia.",
  "Autores y obras: Esquilo, Sófocles, Eurípides, Aristófanes y Menandro."
 ],
 [
  "La prosa ática: la historiografía",
  "El surgimiento de la prosa y los logógrafos.",
  "Heródoto y su obra: las guerras médicas.",
  "Tucídides y Jenofonte: la guerra del Peloponeso y la Anábasis."
 ],
 [
  "La oratoria ática",
  "Democracia y oratoria. El sistema judicial.",
  "Tipos de discursos: discursos públicos y privados.",
  "La oratoria en la democracia ateniense: Lisias, Demóstenes e Isócrates."
 ]
];
export const TOPICS_VA=[
 [
  "El llegat grec",
  "La transmissió del llegat grec: concepte, fonts i història.",
  "Herència en el camp de coneixement: filosofia, ciència, literatura, art, etimologia.",
  "Herència sòcio-cultural: mite i pensament religiós, política, vida quotidiana…"
 ],
 [
  "Espais i monuments de l’Atenes clàssica",
  "Del Pireu a la astý: la muralla llarga.",
  "Les muralles i les seues portes.",
  "Interior de la muralla: la Pnix, l’Areòpag, barri del Ceràmic, Àgora, Acròpolis."
 ],
 [
  "La situació de la dona",
  "Etapes de la vida: infància, matrimoni, maternitat.",
  "La dona en l’espai privat: la família.",
  "La dona en l’espai públic: sacerdotesses, professionals, prostitutes."
 ],
 [
  "Homer",
  "L’èpica: característiques. La qüestió homèrica.",
  "La Ilíada i l’Odissea.",
  "Homes i déus en Homer."
 ],
 [
  "El teatre: tragèdia i comèdia",
  "Condicions de representació.",
  "Estructura de les obres: característiques de la tragèdia i la comèdia.",
  "Autors i obres: Èsquil, Sòfocles, Eurípides, Aristòfanes i Menandre."
 ],
 [
  "La prosa àtica: la historiografia",
  "El sorgiment de la prosa i els logògrafs.",
  "Heròdot i la seua obra: les guerres mèdiques.",
  "Tucídides i Xenofont: la guerra del Peloponès i l’Anàbasi."
 ],
 [
  "L’oratòria àtica",
  "Democràcia i oratòria. El sistema judicial.",
  "Tipus de discursos: discursos públics i privats.",
  "L’oratòria en la democràcia atenesa: Lísias, Demòstenes i Isòcrates."
 ]
];
export function cultureChoices(lang,key){
 const topics=lang==='va'?TOPICS_VA:TOPICS;
 if(key==='topic')return topics.map(([title],i)=>({code:String(i+1),value:title}));
 if(!['short1','short2'].includes(key))throw Error('Campo de cultura inválido.');
 return topics.flatMap(([title,...parts],i)=>parts.map((part,j)=>({
  code:(i+1)+'.'+(j+1),value:title+' — '+part
 })));
}
export function localizeCulture(common,from,to){
 for(const key of ['topic','short1','short2']){
  const match=cultureChoices(from,key).find(x=>x.value===common[key]);
  if(match)common[key]=cultureChoices(to,key).find(x=>x.code===match.code).value;
 }
}
const slot=()=>({analysis:'',decline:'',syntax1:'',syntax2:'',etym1:'',etym2:''});
export const SELECTABLE_CV_FIELDS=Object.freeze(['analysis','decline','syntax1','syntax2']);
const common=()=>({reverse:'',rootList:'',topic:'',short1:'',short2:'',commentary:'',commentaryRef:''});
const text=v=>typeof v==='string'&&v.length<=20000;
export function makeCvProfile(mode='cv-2027'){
 if(!['teacher-gr2','cv-2027'].includes(mode))throw Error('Perfil no reconocido.');
 return {mode,derivationFormat:'two-roots',a:slot(),b:slot(),common:common()};
}
export function validateCvProfile(p){
 if(!p||!['teacher-gr2','cv-2027'].includes(p.mode))throw Error('Perfil inválido.');
 if(p.derivationFormat!==undefined&&p.derivationFormat!=='two-roots')throw Error('Formato de derivación inválido.');
 for(const s of ['a','b'])if(!p[s]||!Object.keys(slot()).every(k=>text(p[s][k])))throw Error('Preguntas vinculadas inválidas.');
 if(!p.common||!Object.keys(common()).every(k=>text(p.common[k])))throw Error('Preguntas comunes inválidas.');
 if(p.locks!==undefined&&(!p.locks||typeof p.locks!=='object'||Array.isArray(p.locks)||Object.entries(p.locks).some(([s,locks])=>!['a','b'].includes(s)||!locks||typeof locks!=='object'||Array.isArray(locks)||Object.entries(locks).some(([k,v])=>!SELECTABLE_CV_FIELDS.includes(k)||v!==true))))throw Error('Bloqueos de preguntas inválidos.');
 return p;
}
export function clearCvSlot(e,s){
 if(!['a','b'].includes(s))throw Error('Opción inválida.');
 if(e.cvProfile){e.cvProfile[s]=slot();if(e.cvProfile.locks)delete e.cvProfile.locks[s];}
}
export function cvQuestionLocked(e,s,key){return e.cvProfile?.locks?.[s]?.[key]===true;}
export function setCvQuestionLock(e,s,key,locked){
 validateCvProfile(e.cvProfile);
 if(!['a','b'].includes(s)||!SELECTABLE_CV_FIELDS.includes(key)||typeof locked!=='boolean')throw Error('Bloqueo de pregunta inválido.');
 if(locked){
  if(!e[s]||!e.cvProfile[s][key].trim())throw Error('Introduce primero la pregunta que quieres conservar.');
  const locks=e.cvProfile.locks??={};(locks[s]??={})[key]=true;
 }else if(e.cvProfile.locks?.[s]){delete e.cvProfile.locks[s][key];if(!Object.keys(e.cvProfile.locks[s]).length)delete e.cvProfile.locks[s];}
 return e;
}
const norm=s=>String(s??'').normalize('NFC').replace(/\s+/gu,' ').trim();
// Match complete literal forms (or a whole-word literal phrase), not an
// accidental substring of another inflected form. NFC does not fold accents.
const wordPart=/[\p{L}\p{M}\p{N}’ʼ᾽']/u;
const present=(pass,v)=>{
 if(!pass||!v.trim())return false;
 const text=norm(pass.text),target=norm(v);
 for(let from=0;;){
  const at=text.indexOf(target,from);if(at<0)return false;
  const end=at+target.length;
  if(!wordPart.test(text[at-1]||'')&&!wordPart.test(text[end]||''))return true;
  from=at+1;
 }
};
const derivationForms=p=>['a','b'].flatMap(s=>['etym1','etym2'].filter(k=>p[s][k].trim()).map(k=>({slot:s,value:p[s][k]})));
export function cvProfileErrors(e){
 const p=e.cvProfile;if(!p)return [];
 validateCvProfile(p);const errors=[];
 for(const s of ['a','b']){
  const label=s.toUpperCase(),pass=e[s],q=p[s];
  if(!pass){errors.push('Falta el texto '+label);continue;}
  if(!present(pass,q.analysis))errors.push('Análisis '+label+': forma literal del texto.');
  if(!present(pass,q.decline))errors.push('Declinación '+label+': forma literal del texto.');
  if(!q.syntax1.trim()||!q.syntax2.trim())errors.push('Faltan dos preguntas de sintaxis en '+label+'.');
  if(p.derivationFormat==='two-roots'){
   if(['etym1','etym2'].some(k=>q[k].trim()&&!present(pass,q[k])))errors.push('Etimología '+label+': utiliza formas literales del pasaje.');
  }else if(q.etym1.trim()||q.etym2.trim())if(!present(pass,q.etym1)||!present(pass,q.etym2)||norm(q.etym1)===norm(q.etym2))errors.push('Etimología '+label+': dos formas distintas y literales del pasaje.');
 }
 if(p.derivationFormat==='two-roots'){
  const forms=derivationForms(p);if(forms.length!==2||new Set(forms.map(x=>norm(x.value))).size!==2)errors.push('Derivación: selecciona exactamente dos formas distintas en total, de A, B o ambos.');
 }else if(!['a','b'].some(s=>p[s].etym1.trim()&&p[s].etym2.trim()))errors.push('Falta la opción de derivación (dos étimos de al menos un texto).');
 if(!p.common.reverse.trim())errors.push('Falta la pregunta de helenismos.');
 for(const k of ['topic','short1','short2'])if(!p.common[k].trim())errors.push('Falta pregunta de cultura: '+k+'.');
 if(p.mode==='cv-2027'&&(!p.common.commentary.trim()||!p.common.commentaryRef.trim()))errors.push('Falta el fragmento de comentario y su referencia docente.');
 return errors;
}
export function cvQuestions(e){
 const p=validateCvProfile(e.cvProfile),va=e.lang==='va',t=(es,val)=>va?val:es,field=v=>v.trim()||'________________',labels=['a','b'];
 const trans={kind:'translation',prompt:t('Traducción','Traducció'),points:5,body:t('Elige y traduce uno de los dos textos.','Tria i traduïx un dels dos texts.')};
 const morph=labels.flatMap((s,i)=>[(i*2+1)+'. '+t('Analiza morfológicamente ','Analisa morfològicament ')+field(p[s].analysis)+' ('+s.toUpperCase()+').',(i*2+2)+'. '+t('Declina en singular y plural ','Declina en singular i plural ')+field(p[s].decline)+' ('+s.toUpperCase()+').']).join('\n');
 const synt=labels.flatMap((s,i)=>[(i*2+1)+'. '+field(p[s].syntax1)+' ('+s.toUpperCase()+').',(i*2+2)+'. '+field(p[s].syntax2)+' ('+s.toUpperCase()+').']).join('\n');
 const choice=t('Elige una pregunta correspondiente al texto traducido.','Tria una pregunta corresponent al text traduït.');
 const ms=p.mode==='cv-2027'?[{kind:'morphosyntax',prompt:t('Morfosintaxis','Morfosintaxis'),points:2,body:'A. '+t('Morfología','Morfologia')+' (1 p.). '+choice+'\n'+morph+'\nB. '+t('Sintaxis','Sintaxis')+' (1 p.). '+choice+'\n'+synt}]:[{kind:'morph',prompt:t('Morfología','Morfologia'),points:1,body:choice+'\n'+morph},{kind:'syntax',prompt:'Sintaxis',points:1,body:choice+'\n'+synt}];
 const deriv=p.derivationFormat==='two-roots'?derivationForms(p).map(x=>field(x.value)+' ('+x.slot.toUpperCase()+')').join(' · '):labels.filter(s=>p[s].etym1.trim()||p[s].etym2.trim()).map(s=>field(p[s].etym1)+' / '+field(p[s].etym2)+' ('+s.toUpperCase()+')').join(' · ');
 const etym={kind:'lex',prompt:t('Etimología','Etimologia'),points:1,body:t('Elige una de las dos preguntas.','Tria una de les dos preguntes.')+'\na) '+(p.derivationFormat==='two-roots'?t('Indica dos derivados modernos de cada uno de los étimos siguientes: ','Indica dos derivats moderns de cada un dels ètims següents: '):t('Escribe dos derivados modernos de cada uno de los dos étimos de uno de los textos indicados: ','Escriu dos derivats moderns de cada un dels dos ètims d’un dels texts indicats: '))+(deriv||'________________')+'\nb) '+t('Identifica los étimos griegos de los helenismos indicados.','Identifica els ètims grecs dels helenismes indicats.')+'\n'+field(p.common.reverse)+(p.common.rootList.trim()?'\n'+t('Listado de étimos: ','Llistat d’ètims: ')+p.common.rootList:'')};
 const a=t('a) Tema obligatorio (1,5 p.): ','a) Tema obligatori (1,5 p.): ')+field(p.common.topic)+'\n'+t('b) Elige una cuestión breve (0,5 p.):','b) Tria una qüestió breu (0,5 p.):')+'\nb.1. '+field(p.common.short1)+'\nb.2. '+field(p.common.short2);
 const b=t('Identifica el autor y la obra, sitúa el fragmento en su contexto y coméntalo: identificación, autor, argumento de la obra, contextualización, resumen o explicación y análisis literario y cultural.','Identifica l’autor i l’obra, situa el fragment en el seu context i comenta’l: identificació, autor, argument de l’obra, contextualisació, resum o explicació i anàlisi literària i cultural.')+'\n'+field(p.common.commentary);
 const culture={kind:'culture',prompt:'Cultura',points:2,body:p.mode==='cv-2027'?t('Elige la opción A o B.','Tria l’opció A o B.')+'\n'+t('OPCIÓN A','OPCIÓ A')+'\n'+a+'\n'+t('OPCIÓN B','OPCIÓ B')+'\n'+b:a};
 return [trans,...ms,etym,culture];
}
export function cvReadingScope(urn,ref){
 if(urn==='urn:cts:greekLit:tlg0548.tlg002.perseus-grc2')return /^7\.(?:[3-9]|1[0-7])$/.test(ref)?'epitome':null;
 if(urn==='urn:cts:greekLit:tlg0059.tlg022.perseus-grc2')return /^(?:320[c-e]|321[a-e]|322[a-d])$/.test(ref)?'protagoras':null;
 if(urn==='urn:cts:greekLit:tlg0540.tlg001.perseus-grc2')return /^(?:[6-9]|1\d|2[0-6])$/.test(ref)?'lysias-extracts-pending':null;
 return null;
}
