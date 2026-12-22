import {schoolRule} from './teacher-morphology-record.mjs';
import {validateAnalysisBackup} from './analysis-backup.mjs';
// Grammar search is an evidence projection, not a morphology engine.
import {sha256Text,corpusTokens} from './corpus-units.mjs';
import {TAGS,searchKey,grammarTagState,grammarTagRanges,isTranslationEligible} from './model.mjs';
import {ALIGNMENT_REVISION} from './annotation-alignment.mjs';
import {SEMANTIC_REVISION} from './external-annotations.mjs';
import {buildTeacherInventory} from './teacher-corpus.mjs';
import {morphologyCoverage,morphologyStatus} from './teacher-morphology.mjs';
import {TEACHER_MORPHOLOGY_RULES,closedTeacherSentence,validDependencyFields,literalComparisonKey} from './teacher-morphology-record.mjs';
export const GRAMMAR_RULE_REVISION='agdt-explicit-2';
const BASIC_RULE_REVISION='agdt-explicit-1';
export const COMPLEX_CONCEPTS=Object.freeze(['Genitivo absoluto','Participio concertado','Participio atributivo','Participio sustantivado','Participio predicativo','Participio completivo','Infinitivo articular','Acusativo con infinitivo','Infinitivo no concertado','Subordinada de relativo','Subordinada completiva','Subordinada temporal','Subordinada causal','Subordinada final','Subordinada condicional','Subordinada consecutiva','Infinitivo consecutivo']);
const finite=t=>t[0]==='v'&&['i','s','o','m'].includes(t[4]);
const participle=t=>t[0]==='v'&&t[4]==='p';
const infinitive=t=>t[0]==='v'&&t[4]==='n';
const substantive=t=>['n','p','a','m'].includes(t[0]);
const agrees=(a,b)=>[2,6,7].every(i=>a[i]!=='-'&&a[i]===b[i]);
const lemmaKey=s=>String(s||'').normalize('NFD').replace(/\u0300/gu,'\u0301').normalize('NFC');
const tagOf=x=>x.source.postag;
const relOf=x=>x.source.relation;
const distinctNodes=xs=>new Set(xs.map(x=>x.anchor.start)).size===xs.length;
// Positive structural patterns only. No unseen dependents or unexpressed
// subjects are assumed; no semantic value is inferred from tense alone.
function complexProposals(nodes,heads,emit){
 const children=new Map();
 for(const x of nodes){const h=heads.get(x.source.id);if(h){if(!children.has(h.source.id))children.set(h.source.id,[]);children.get(h.source.id).push(x);}}
 const deps=(x,fn)=> (children.get(x.source.id)||[]).filter(fn);
 const articles=x=>deps(x,a=>relOf(a)==='ATR'&&tagOf(a)[0]==='l'&&a.anchor.start<x.anchor.start);
 const subjects=x=>deps(x,s=>relOf(s)==='SBJ');
 const add=(concept,rule,x,...rest)=>{if(distinctNodes([x,...rest]))emit(concept,rule,[x,...rest],GRAMMAR_RULE_REVISION);};
 for(const x of nodes){
  const t=tagOf(x),rel=relOf(x),h=heads.get(x.source.id),ht=h?tagOf(h):'';
  if(participle(t)){
   const agreeingSubjects=subjects(x).filter(s=>substantive(tagOf(s))&&agrees(t,tagOf(s)));
   const article=articles(x).filter(a=>agrees(t,tagOf(a)));
   if(rel==='ATR'&&h&&substantive(ht)&&agrees(t,ht))add('Participio atributivo','ATR+part+agreement',x,h);
   if(article.length===1&&h&&finite(ht)&&['SBJ','OBJ'].includes(rel)&&['n','a','g','d'].includes(t[7])&&!subjects(x).length)
    add('Participio sustantivado','part+agreeing-article+nominal-role',x,article[0],h);
   if(!h||!finite(ht)||article.length)continue;
   if(rel==='ADV'&&t[7]==='g'&&agreeingSubjects.length===1&&subjects(x).length===1)
    add('Genitivo absoluto','ADV+gen-part+gen-SBJ+agreement',x,agreeingSubjects[0],h);
   // An explicit common governor and exactly one agreeing controller.
   // Case/gender/number alone never identify a participle as concerted.
   const controllerRole=t[7]==='n'?'SBJ':t[7]==='a'?'OBJ':null;
   const controllers=controllerRole?deps(h,s=>relOf(s)===controllerRole&&substantive(tagOf(s))&&agrees(t,tagOf(s))):[];
   if(rel==='ADV'&&controllers.length===1&&!subjects(x).length)
    add('Participio concertado','ADV+explicit-controller+agreement',x,controllers[0],h);
   if(rel==='OCOMP'&&t[7]==='a'&&controllers.length===1&&!subjects(x).length){
    add('Participio predicativo','OCOMP+acc-controller+agreement',x,controllers[0],h);
    add('Participio completivo','OCOMP+acc-controller+agreement',x,controllers[0],h);
   }
   if(rel==='OBJ'&&t[7]==='a'&&agreeingSubjects.length===1&&subjects(x).length===1)
    add('Participio completivo','OBJ+acc-part+acc-SBJ+agreement',x,agreeingSubjects[0],h);
  }
  if(infinitive(t)){
   const article=articles(x).filter(a=>tagOf(a)[2]==='s'&&tagOf(a)[6]==='n'&&['n','a','g','d'].includes(tagOf(a)[7]));
   if(article.length===1)add('Infinitivo articular','inf+neuter-singular-article',x,article[0]);
   const sub=subjects(x).filter(s=>substantive(tagOf(s))&&tagOf(s)[7]==='a');
   if(h&&finite(ht)&&['OBJ','SBJ'].includes(rel)&&sub.length===1&&subjects(x).length===1&&!article.length){
    add('Acusativo con infinitivo','inf+acc-SBJ+verbal-governor',x,sub[0],h);
    add('Infinitivo no concertado','inf+acc-SBJ+verbal-governor',x,sub[0],h);
   }
  }
  if(finite(t)&&h&&rel==='ATR'&&substantive(ht)){
   const relatives=deps(x,r=>tagOf(r)[0]==='p'&&['ὅς','ὅστις','ὅσπερ'].includes(lemmaKey(r.source.lemma))&&['SBJ','OBJ','ADV','ATR'].includes(relOf(r))&&tagOf(r)[2]===ht[2]&&tagOf(r)[6]===ht[6]&&ht[2]!=='-'&&ht[6]!=='-');
   if(relatives.length===1)add('Subordinada de relativo','finite-ATR+relative+antecedent',x,relatives[0],h);
  }
  if((finite(t)||infinitive(t))&&h&&relOf(h)==='AuxC'&&tagOf(h)[0]==='c'){
   const main=heads.get(h.source.id);
   if(!main||!finite(tagOf(main)))continue;
   const k=lemmaKey(h.source.lemma);
   if(finite(t)&&['SBJ','OBJ'].includes(rel)&&k==='ὅτι')add('Subordinada completiva','AuxC+ὅτι+finite-SBJ/OBJ',x,h,main);
   if(rel!=='ADV')continue;
   if(finite(t)&&['ὅτε','ὅταν','ἐπειδάν','ἐπάν','ἕως'].includes(k))add('Subordinada temporal','AuxC+temporal-marker+finite-ADV',x,h,main);
   if(finite(t)&&['ὅτι','διότι'].includes(k))add('Subordinada causal','AuxC+causal-marker+finite-ADV',x,h,main);
   if(finite(t)&&k==='ἵνα'&&['s','o'].includes(t[4]))add('Subordinada final','AuxC+ἵνα+subj/opt-ADV',x,h,main);
   if(finite(t)&&['εἰ','ἐάν','ἤν'].includes(k))add('Subordinada condicional','AuxC+conditional-marker+finite-ADV',x,h,main);
   if(k==='ὥστε'){
    add('Subordinada consecutiva','AuxC+ὥστε+ADV',x,h,main);
    if(infinitive(t))add('Infinitivo consecutivo','AuxC+ὥστε+inf-ADV',x,h,main);
   }
  }
 }
}
const KNOWN=new Set(TAGS);
const ensure=(ok,m)=>{if(!ok)throw Error(m);};
const normalized=s=>searchKey(s).replace(/[^\p{L}\p{N}\p{M}]+/gu,' ').trim();
export function validateTaxonomy(t){
 ensure(t?.schema==='kibotos/grammar-taxonomy/v1'&&Array.isArray(t.categories),'Repertorio gramatical inválido.');
 const concepts=t.categories.flatMap(g=>g.concepts);
 ensure(new Set(concepts).size===concepts.length&&concepts.length===TAGS.length&&concepts.every(c=>KNOWN.has(c)),'Repertorio y etiquetas no coinciden.');
 return t;
}
export function filterConcepts(taxonomy,query){
 const words=normalized(query).split(/\s+/u).filter(Boolean);
 return taxonomy.categories.map(g=>({...g,concepts:g.concepts.filter(c=>{
  const label=normalized(g.group+' '+c);return words.every(w=>label.includes(w));
 })})).filter(g=>g.concepts.length);
}
export const stateLabel=s=>({ratified:'Ratificada',audited:'Auditada',registered:'Registrada (legado)',pending:'Pendiente',external:'Propuesta externa'}[s]||s);
const normForm=s=>s.normalize('NFC').replace(/[’ʼ᾽']/gu,"'");
const validTag=s=>typeof s==='string'&&/^[a-z0-9-]{9}$/u.test(s);
const relation=s=>String(s||'').replace(/_(?:AP_CO|CO|AP)$/u,'');
const nominal=p=>['n','p','a','l','m'].includes(p[0])||p[0]==='v'&&p[4]==='p';
const MORPH_TENSES=Object.freeze({p:'Presente',i:'Imperfecto',f:'Futuro',a:'Aoristo',r:'Perfecto',l:'Pluscuamperfecto'});
const MORPH_MODES=Object.freeze({s:'Subjuntivo',o:'Optativo',m:'Imperativo',p:'Participio',n:'Infinitivo'});
const MORPH_NONFINITE_TENSES=Object.freeze({p:'presente',a:'aoristo',f:'futuro',r:'perfecto'});
export const TEACHER_MORPH_CONCEPTS=Object.freeze(['Artículo','Pronombres','Numeral','Dual','Comparativo','Superlativo','Vocativo',...Object.values(MORPH_TENSES),...Object.values(MORPH_MODES),...['Participio','Infinitivo'].flatMap(x=>Object.values(MORPH_NONFINITE_TENSES).map(y=>x+' de '+y)),'Voz media','Voz pasiva','Voz medio-pasiva','Perfecto medio-pasivo']);
// Finite, positive, versioned class conditions, not a second lexicon.
// The lemma and its POS are supplied by the already anchored source. Unknown
// lemmas are left unclassified. Never use a nominative suffix as a paradigm.
export const TEACHER_CLASS_REVISION='teacher-lemma-form-projection-2';
const NOUN_CLASSES=[
 ['Primera declinación',null,'f','οἰκία θύρα ζημία τιμωρία θεράπαινα ἡμέρα δίκη γνώμη ἀγορά συγγνώμη ἔχθρα αἰτία ἐκφορά σιωπή ὑποψία χώρα μάχη νίκη ψυχή τιμή ἀρχή φυγή θάλασσα ἀλήθεια παιδεία ἐλευθερία ἀνάγκη τέχνη σοφία ἐπιστήμη'],
 ['Primera declinación',null,'m','νεανίας στρατιώτης πολίτης δικαστής δεσπότης ποιητής ναύτης μαθητής'],
 ['Segunda declinación',null,'m','νόμος ἄνθρωπος χρόνος μοιχός ἀγρός λόγος τρόπος θάνατος ἥλιος οἶκος δοῦλος φίλος κύριος πόνος πόλεμος βίος στρατηγός θεός ἵππος'],
 ['Segunda declinación',null,'f','ὁδός νῆσος νόσος'],
 ['Segunda declinación',null,'n','παιδίον ἔργον δωμάτιον δῶρον τέκνον ὅπλον δένδρον βιβλίον χωρίον ζῷον'],
 ['Segunda declinación','Declinación contracta','m','νοῦς νόος πλοῦς πλόος'],
 ['Segunda declinación','Declinación contracta','n','ὀστοῦν ὀστέον'],
 ['Segunda declinación','Declinación ática','m','νεώς λεώς'],
 ['Tercera declinación','Tema en oclusiva','m','παῖς φύλαξ ἄρχων γέρων'],
 ['Tercera declinación','Tema en oclusiva','f','παῖς γυνή νύξ ἐλπίς χάρις λαμπάς'],
 ['Tercera declinación','Tema en oclusiva','n','πρᾶγμα χρῆμα ἀδίκημα σῶμα ὄνομα ῥῆμα ποίημα γράμμα δρᾶμα τραῦμα'],
 ['Tercera declinación','Tema en líquida','m','ἀνήρ πατήρ ῥήτωρ μάρτυς σωτήρ'],
 ['Tercera declinación','Tema en líquida','f','μήτηρ θυγάτηρ μάρτυς'],
 ['Tercera declinación','Tema en nasal','m','ἀγών δαίμων αἰών λειμών ἡγεμών'],
 ['Tercera declinación','Tema en nasal','f','δαίμων ἡγεμών'],
 ['Tercera declinación','Tema en sigma','n','γένος ἔθνος τέλος ὄρος ἔτος μέρος πάθος μέγεθος βάθος πλῆθος τεῖχος'],
 ['Tercera declinación','Tema en vocal o diptongo','f','πόλις δύναμις πρᾶξις τάξις φύσις κρίσις'],
 ['Tercera declinación','Tema en vocal o diptongo','m','βασιλεύς ἱερεύς γραμματεύς ἱππεύς'],
 ['Tercera declinación','Tema en vocal o diptongo','n','ἄστυ']
];
// Explicit base-adjective classes: comparative/superlative forms of a
// different inflection are not classified by their positive lemma.
const LEMMA_CLASSES=[
 ['Adjetivo de dos terminaciones','a','ἀληθής ἀσθενής εὐτυχής δυστυχής σώφρων ἄφρων ἄδικος ἀθάνατος ἔνδοξος ἄλογος ἄπιστος ἄγνωστος ἀδύνατος'],
 ['Adjetivo de tres terminaciones','a','ἀγαθός κακός καλός μικρός δίκαιος ἄξιος φίλος μόνος δεινός κύριος ἰσχυρός νέος σοφός ἴσος ἐχθρός ἕτερος ἴδιος πᾶς ἅπας ἡδύς ταχύς βαρύς βαθύς πλατύς'],
 ['Adjetivo irregular','a','μέγας πολύς'],
 ['Pronombre relativo','p','ὅς ὅσπερ ὅστις'],
 ['Pronombre interrogativo','p','τίς πότερος πόσος ποῖος πηλίκος'],
 ['Pronombre indefinido','p','τις οὐδείς μηδείς δεῖνα'],
 ['Pronombre reflexivo','p','ἐμαυτοῦ σεαυτοῦ σαυτοῦ ἑαυτοῦ αὑτοῦ'],
 ['Pronombre demostrativo','p','ὅδε οὗτος ἐκεῖνος τοιοῦτος τοσοῦτος τοιόσδε τοσόσδε'],
 ['Pronombre personal','p','ἐγώ σύ ἡμεῖς ὑμεῖς'],
 ['Verbo contracto','v','ποιέω ἀδικέω ὁμολογέω ἀξιόω ἡγέομαι διηγέομαι συνδειπνέω σκοπέω λυπέω τελευτάω ἀκολουθέω ὁράω δοκέω τιμάω φιλέω δηλόω δουλόω ζητέω νικάω ἐπιμελέομαι ἐπιτηρέω κατηγορέω ἀγνοέω νοέω ἐρωτάω αἰτέω καλέω ἐπιθυμέω'],
 ['Verbo en -μι','v','εἰμί φημί εἶμι δίδωμι ἀποδίδωμι παραδίδωμι ἀναδίδωμι τίθημι ἐπιτίθημι προστίθημι ἀποτίθημι συντίθημι ἵστημι ἀνίστημι καθίστημι ἀφίστημι ἐφίστημι ἵημι ἀφίημι συνίημι δείκνυμι ἐπιδείκνυμι ἀπόλλυμι ὄλλυμι μείγνυμι ζεύγνυμι']
];
// Exact lemma + attested surface + tense + voice. This intentionally finite
// table does not classify an entire aorist paradigm by the present lemma.
// Distinguish -κ- bearing forms from radical athematic forms without -κ-.
const FORM_CLASSES=[
 // Visible augment/reduplication in a finite table of identified forms.
 ['Aumento','i','a','λύω','ἔλυον ἔλυες ἔλυε ἔλυεν'],
 ['Aumento','a','a','λύω','ἔλυσα ἔλυσας ἔλυσε ἔλυσεν ἔλυσαν'],
 ['Aumento','a','a','λαμβάνω','ἔλαβον ἔλαβε ἔλαβεν'],
 ['Aumento','a','a','γράφω','ἔγραψα ἔγραψε ἔγραψεν'],
 ['Aumento','a','a','δίδωμι','ἔδωκα ἔδωκε ἔδωκεν'],
 ['Aumento','a','a','ἵστημι','ἔστησα ἔστη ἔστην'],
 ['Aumento','a','a','κελεύω','ἐκέλευσα ἐκέλευσε ἐκέλευσεν'],
 ['Aumento','i','a','κελεύω','ἐκέλευον ἐκέλευε ἐκέλευεν'],
 ['Aumento','a','a','ποιέω','ἐποίησα ἐποίησε ἐποίησεν'],
 ['Aumento','i','a','ἀδικέω','ἠδίκουν ἠδίκει'],
 ['Aumento','a','m','γίγνομαι','ἐγένετο ἐγενόμην'],
 ['Aumento','a','p','λύω','ἐλύθη ἐλύθην'],
 ['Aumento','a','p','πράσσω','ἐπράχθη'],
 ['Aumento','a','p','φαίνω','ἐφάνη'],
 ['Reduplicación','r','a','λύω','λέλυκα λελυκώς λελυκέναι'],
 ['Reduplicación','r','e','λύω','λέλυμαι λελύμενος λελύσθαι'],
 ['Reduplicación','r','a','γράφω','γέγραφα γεγραφώς γεγραφέναι'],
 ['Reduplicación','r','e','γράφω','γέγραμμαι γεγραμμένος'],
 ['Reduplicación','r','e','πράσσω','πέπραγμαι πεπραγμένα'],
 ['Reduplicación','r','e','δίδωμι','δέδομαι δεδομένος δεδομένα'],
 ['Reduplicación','r','a','πάσχω','πέπονθα πεπονθότες πεπονθώς'],
 ['Aoristo sigmático','a','a','λύω','ἔλυσα ἔλυσε ἔλυσεν ἔλυσαν λύσας λύσαντες λῦσαι'],
 ['Aoristo sigmático','a','m','λύω','λύσασθαι ἐλυσάμην ἐλύσατο'],
 ['Aoristo sigmático','a','a','ποιέω','ἐποίησεν ἐποίησε ποιῆσαι ποιήσας ποιήσαντες'],
 ['Aoristo sigmático','a','m','ποιέω','ποιησαίμην ἐποιήσω ποιήσηται'],
 ['Aoristo sigmático','a','m','ἡγέομαι','ἡγησαμένη ἡγησάμενοι ἡγήσατο ἡγήσασθαι'],
 ['Aoristo sigmático','a','a','κελεύω','ἐκέλευσα ἐκέλευσε ἐκέλευσεν κελεῦσαι κελεύσας'],
 ['Aoristo sigmático','a','a','πράσσω','ἔπραξα πρᾶξαι πράξας'],
 ['Aoristo sigmático','a','m','πράσσω','πράξασθαι'],
 ['Aoristo sigmático','a','a','γράφω','ἔγραψα ἔγραψε ἔγραψεν γράψαι γράψας'],
 ['Aoristo sigmático','a','a','πείθω','ἔπεισα πείσαντας πεῖσαι'],
 ['Aoristo sigmático','a','a','ἵστημι','ἔστησα ἔστησε ἔστησεν στῆσαι στήσαντες στήσας'],
 ['Aoristo sigmático','a','a','πλήσσω','πλήξας ἔπληξα'],
 ['Aoristo sigmático','a','a','δοκέω','ἔδοξε ἔδοξέ ἔδοξεν'],
 ['Aoristo sigmático','a','a','ὑβρίζω','ὕβρισεν ὕβρισε'],
 ['Aoristo sigmático','a','a','τελευτάω','ἐτελεύτησε ἐτελεύτησεν'],
 ['Aoristo sigmático','a','a','ἀκολουθέω','ἀκολουθήσασα ἠκολούθησε'],
 ['Aoristo temático','a','a','λαμβάνω','λάβῃς λαβοῦσα λαβόντες ἔλαβον ἔλαβε ἔλαβεν λαβών λάβῃ λαβεῖν'],
 ['Aoristo temático','a','a','καταλαμβάνω','κατέλαβον καταλαβεῖν καταλαβών'],
 ['Aoristo temático','a','a','ἔρχομαι','ἐλθών ἦλθεν ἐλθούσης ἐλθόντες ἐλθεῖν ἐλθόντων ἐλθοῦσα ἦλθε ἦλθον'],
 ['Aoristo temático','a','a','εἰσέρχομαι','εἰσελθόντας εἰσελθεῖν εἰσῆλθεν'],
 ['Aoristo temático','a','a','προσέρχομαι','προσελθοῦσα προσελθεῖν προσῆλθεν'],
 ['Aoristo temático','a','m','γίγνομαι','γενέσθαι γένωμαι ἐγένετο γενόμενα γενόμενος'],
 ['Aoristo temático','a','a','λέγω','εἰπεῖν εἰπών εἰποῦσα εἶπον εἶπε εἶπεν'],
 ['Aoristo temático','a','a','ὁράω','ἰδών ἰδοῦσα εἶδον εἶδεν ἰδόντες εἴδομεν ἰδεῖν'],
 ['Aoristo temático','a','a','πάσχω','παθεῖν πάθοι ἔπαθον'],
 ['Aoristo temático','a','a','βάλλω','ἔβαλεν βαλών ἔβαλε βαλεῖν'],
 ['Aoristo temático','a','a','λείπω','λιπών ἔλιπον λιπεῖν'],
 ['Aoristo temático','a','a','αἱρέω','εἷλον ἑλεῖν'],
 ['Aoristo temático','a','m','αἱρέω','ἑλέσθαι'],
 ['Aoristo temático','a','a','ἄγω','ἀγαγών ἤγαγον ἀγαγεῖν'],
 ['Aoristo temático','a','m','ἄγω','ἠγαγόμην'],
 ['Aoristo temático','a','m','πυνθάνομαι','ἐπυθόμην πύθηται πυθέσθαι'],
 ['Aoristo temático','a','a','τυγχάνω','τυχεῖν ἔτυχεν ἔτυχε τυχών'],
 ['Aoristo temático','a','a','ἀποθνῄσκω','ἀποθανοῦσα ἀποθάνῃ ἀπέθανεν ἀποθανεῖν'],
 ['Aoristo temático','a','m','ἀφικνέομαι','ἀφίκετο ἀφικομένη ἀφικόμενος ἀφικόμεναι ἀφικέσθαι'],
 ['Aoristo radical atemático','a','a','ἵστημι','στάς ἔστη ἔστην ἔστησαν στῆναι στάντες'],
 ['Aoristo radical atemático','a','a','βαίνω','ἔβην ἔβη βῆναι βάς'],
 ['Aoristo radical atemático','a','a','ἀναβαίνω','ἀναβάντες ἀνάβητε ἀνέβη ἀναβῆναι'],
 ['Aoristo radical atemático','a','a','ἀποβαίνω','ἀποβῆναι ἀποβάντα ἀπέβη ἀποβάς'],
 ['Aoristo radical atemático','a','a','γιγνώσκω','γνῶναι γνούς ἔγνων ἔγνω'],
 ['Aoristo radical atemático','a','a','ἀναγιγνώσκω','ἀνάγνωθι ἀναγνούς ἀναγνῶναι'],
 ['Aoristo radical atemático','a','a','ἁλίσκομαι','ἁλῶναι ἑάλω ἁλούς'],
 ['Aoristo radical atemático','a','a','δίδωμι','δόντος δούς δοῦσα δοῦναι'],
 ['Aoristo radical atemático','a','a','τίθημι','θεῖναι θείς'],
 ['Aoristo radical atemático','a','m','τίθημι','ἔθετο θεμένη θέσθαι'],
 ['Aoristo de líquidas o nasales','a','a','μένω','ἔμεινε μείνας ἔμεινεν μεῖναι'],
 ['Aoristo de líquidas o nasales','a','a','κτείνω','ἔκτεινεν ἔκτεινε κτείνας κτεῖναι κτείνασα κτείναντα κτείναντες ἔκτειναν'],
 ['Aoristo de líquidas o nasales','a','a','ἀποκτείνω','ἀπέκτεινε ἀπέκτεινεν ἀπέκτειναν ἀποκτεῖναι'],
 ['Aoristo de líquidas o nasales','a','a','διαφθείρω','διέφθειρε διέφθειρεν διαφθείραντα διαφθεῖραι'],
 ['Aoristo de líquidas o nasales','a','a','τείνω','τείναντί τεῖναι ἔτεινα'],
 ['Aoristo de líquidas o nasales','a','a','ἀγγέλλω','ἤγγειλα ἤγγειλε ἀγγεῖλαι'],
 ['Aoristo en -κ-','a','a','δίδωμι','ἔδωκα ἔδωκας ἔδωκε ἔδωκεν ἔδωκαν'],
 ['Aoristo en -κ-','a','a','παραδίδωμι','παρέδωκα παρέδωκε παρέδωκεν'],
 ['Aoristo en -κ-','a','a','ἀποδίδωμι','ἀπέδωκα ἀπέδωκε ἀπέδωκεν'],
 ['Aoristo en -κ-','a','a','τίθημι','ἔθηκα ἔθηκας ἔθηκε ἔθηκεν ἔθηκαν'],
 ['Aoristo en -κ-','a','a','ἵημι','ἧκα ἧκας ἧκε ἧκεν ἧκαν'],
 ['Aoristo pasivo en -θη-','a','p','λύω','ἐλύθη ἐλύθην λυθείς λυθῆναι λυθέντος'],
 ['Aoristo pasivo en -θη-','a','p','δίδωμι','δοθεῖσαν δοθέντος δοθέντα ἐδόθη δοθῆναι'],
 ['Aoristo pasivo en -θη-','a','p','ὁράω','ὀφθεῖσα ὤφθη ὀφθῆναι'],
 ['Aoristo pasivo en -θη-','a','p','πείθω','πεισθείη ἐπείσθη πεισθῆναι'],
 ['Aoristo pasivo en -θη-','a','p','πράσσω','πραχθέντα ἐπράχθη πραχθῆναι'],
 ['Aoristo pasivo en -θη-','a','p','ἀποκτείνω','ἀπεκτάνθησαν'],
 ['Aoristo pasivo en -θη-','a','p','αἱρέω','αἱρεθείη ᾑρέθη'],
 ['Aoristo pasivo en -θη-','a','p','λείπω','λειφθέντων ἐλείφθη'],
 ['Aoristo pasivo en -θη-','a','p','δύναμαι','δυνηθῶ ἐδυνήθην'],
 ['Aoristo pasivo en -η-','a','p','φαίνω','φανείσης φανεῖσαι φανείς ἐφάνη φανῆναι'],
 ['Aoristo pasivo en -η-','a','p','πλήσσω','πληγείς ἐπλήγη πληγῆναι'],
 ['Aoristo pasivo en -η-','a','p','τρέπω','τραπέντες τραπείς ἐτράπη τραπῆναι'],
 ['Aoristo pasivo en -η-','a','p','διαφθείρω','διαφθαρῆναι διεφθάρησαν διαφθαρείς'],
 ['Aoristo pasivo en -η-','a','p','γράφω','ἐγράφην ἐγράφη γραφείς γραφῆναι'],
 ['Futuro contracto','f','a','κτείνω','κτενῶ κτενεῖς κτενεῖ κτενοῦμεν κτενεῖν κτενῶν'],
 ['Futuro contracto','f','a','ἀποκτείνω','ἀποκτενῶ ἀποκτενεῖ ἀποκτενεῖν'],
 ['Futuro contracto','f','a','μένω','μενῶ μενεῖς μενεῖ μενεῖν μενῶν'],
 ['Futuro contracto','f','a','ἀγγέλλω','ἀγγελῶ ἀγγελεῖ ἀγγελεῖν'],
 ['Futuro contracto','f','a','στέλλω','στελῶ στελεῖ στελεῖν']
];
const NOUN_CLASS_INDEX=new Map(),LEMMA_CLASS_INDEX=new Map(),FORM_CLASS_INDEX=new Map();
function classAdd(map,key,concept){
 if(!map.has(key))map.set(key,new Set());map.get(key).add(concept);
}
for(const [decl,stem,gender,lemmas] of NOUN_CLASSES)for(const lemma of lemmas.split(' ')){
 const key=gender+':'+lemmaKey(lemma);classAdd(NOUN_CLASS_INDEX,key,decl);if(stem)classAdd(NOUN_CLASS_INDEX,key,stem);
}
for(const [concept,pos,lemmas] of LEMMA_CLASSES)for(const lemma of lemmas.split(' '))classAdd(LEMMA_CLASS_INDEX,pos+':'+lemmaKey(lemma),concept);
for(const [concept,tense,voices,lemma,forms] of FORM_CLASSES)for(const voice of voices)for(const form of forms.split(' '))classAdd(FORM_CLASS_INDEX,JSON.stringify([lemmaKey(lemma),lemmaKey(form),tense,voice]),concept);
export const TEACHER_LEMMA_CLASS_CONCEPTS=Object.freeze([...new Set([...NOUN_CLASSES.flatMap(([decl,stem])=>stem?[decl,stem]:[decl]),...LEMMA_CLASSES.map(r=>r[0])])]);
export const TEACHER_FORM_CLASS_CONCEPTS=Object.freeze([...new Set(FORM_CLASSES.map(r=>r[0]))]);
export function explicitMorphClassProposals(node){
 if(!node||!validTag(node.postag)||typeof node.lemma!=='string'||typeof node.form!=='string')return [];
 const tag=node.postag,lemma=lemmaKey(node.lemma),form=lemmaKey(node.form),pos=tag[0],out=[];
 const nominalFeatures=['s','p','d'].includes(tag[2])&&['n','g','d','a','v'].includes(tag[7]);
 const add=(concept,rule)=>out.push({concept,rule:rule+':'+lemma+' · '+tag,ruleRevision:TEACHER_CLASS_REVISION});
 if(pos==='n'&&nominalFeatures){
  for(const c of NOUN_CLASS_INDEX.get(tag[6]+':'+lemma)||[])add(c,'lemma+gender+nominal-postag');
 }
 if(pos==='v'||nominalFeatures&&(pos==='p'||pos==='a'&&['-','p'].includes(tag[8]))){
  for(const c of LEMMA_CLASS_INDEX.get(pos+':'+lemma)||[])add(c,'lemma+postag');
 }
 if(pos==='v'&&['i','s','o','m','p','n'].includes(tag[4])){
  for(const c of FORM_CLASS_INDEX.get(JSON.stringify([lemma,form,tag[3],tag[5]]))||[]){
   if(c==='Aumento'&&tag[4]!=='i')continue;
   add(c,'lemma+literal-form+tense+voice');
  }
 }
 return out;
}
export function explicitMorphConcepts(tag){
 if(!validTag(tag))return [];
 const [pos,person,num,tense,mood,voice,gender,casus,degree]=tag,found=[];
 if(pos==='l')found.push('Artículo');if(pos==='p')found.push('Pronombres');if(pos==='m')found.push('Numeral');
 if(num==='d'&&(nominal(tag)||pos==='v'&&mood!=='n'))found.push('Dual');
 if(['a','d'].includes(pos)&&degree==='c')found.push('Comparativo');
 if(['a','d'].includes(pos)&&degree==='s')found.push('Superlativo');
 if(nominal(tag)&&casus==='v')found.push('Vocativo');
 if(pos==='v'){
  const time=MORPH_TENSES[tense];
  if(time)found.push(time);
  const mode=MORPH_MODES[mood];if(mode)found.push(mode);
  const suffix=MORPH_NONFINITE_TENSES[tense];
  if(suffix&&['p','n'].includes(mood))found.push((mood==='p'?'Participio':'Infinitivo')+' de '+suffix);
  if(voice==='m')found.push('Voz media');if(voice==='p')found.push('Voz pasiva');
  if(voice==='e'){found.push('Voz medio-pasiva');if(tense==='r')found.push('Perfecto medio-pasivo');}
 }
 return found;
}
function anchorValid(unit,x,tokenMap){
 const a=x?.anchor,s=x?.source;
 if(!a||!s||a.unitId!==unit.id||a.ref!==unit.ref||!['literal','normalized'].includes(a.kind)||typeof s.form!=='string'||typeof s.id!=='string'||typeof s.sentence!=='string'||!validTag(s.postag))return false;
 const t=tokenMap.get(a.start);
 return !!t&&t.end===a.end&&t.word===a.word&&unit.text.slice(a.start,a.end)===a.word&&normForm(s.form)===normForm(a.word);
}
function range(x){return {start:x.anchor.start,end:x.anchor.end,text:x.anchor.word};}
const distinctRanges=xs=>[...new Map(xs.map(x=>[x.anchor.start,range(x)])).values()].sort((a,b)=>a.start-b.start);
export const SEMANTIC_CONCEPTS=Object.freeze(['Participio temporal','Participio causal','Participio final','Participio concesivo','Participio condicional','Infinitivo final','Infinitivo consecutivo','Subordinada temporal','Subordinada causal','Subordinada final','Subordinada condicional','Subordinada consecutiva','Subordinada concesiva','Subordinada completiva']);
export const SEMANTIC_RULE_REVISION='agdt-sg-projection-1';
function semanticProposals(clean,heads,push){
 const part={tmp:'Participio temporal',cau:'Participio causal',fnl:'Participio final',cnc:'Participio concesivo',cnd:'Participio condicional'};
 const clause={tmp:'Subordinada temporal',cau:'Subordinada causal',fnl:'Subordinada final',cnd:'Subordinada condicional',cns:'Subordinada consecutiva',cnc:'Subordinada concesiva'};
 const finite=t=>t[0]==='v'&&['i','s','o','m'].includes(t[4]);
 for(const x of clean){
  const sg=x.sg;if(typeof sg!=='string'||!sg.trim()||sg.length>1000||!/^[a-z_\s]+$/u.test(sg)||x.source.analysis!=='original-treebank')continue;
  const [a,b,c,d]=sg.trim().split(/\s+/u),tag=x.source.postag,rel=x.source.relation,h=heads.get(x.source.id);
  if(!h||tag[0]!=='v')continue;
  const ht=h.source.postag,conjunction=ht[0]==='c'&&h.source.relation==='AuxC',main=conjunction?heads.get(h.source.id):h;
  if(!main||!finite(main.source.postag)||main===x)continue;
  const evidence=conjunction?[x,h,main]:[x,h];
  if(new Set(evidence.map(n=>n.anchor.start)).size!==evidence.length)continue;
  const emit=concept=>push(concept,'SG:'+sg.trim(),evidence,SEMANTIC_RULE_REVISION,sg);
  if(tag[4]==='p'&&rel==='ADV'&&!conjunction&&a==='adj'&&b==='crc'&&Object.hasOwn(part,c))emit(part[c]);
  if(tag[4]==='n'&&['ADV','OBJ'].includes(rel)&&a==='dpd'&&b==='vrb'&&c==='unc'){
   if(d==='fnl')emit('Infinitivo final');
   if(d==='cns')emit('Infinitivo consecutivo');
  }
  if(finite(tag)&&rel==='ADV'&&a==='dpn'&&b==='adv_cls'&&Object.hasOwn(clause,c))emit(clause[c]);
  if(finite(tag)&&['SBJ','OBJ'].includes(rel)&&a==='dpn'&&b==='sbs_cls'&&c==='stt')emit('Subordinada completiva');
 }
}
function structuralPairProposals(x,head,push){
 const tag=x.source.postag,rel=relation(x.source.relation);
  const htag=head.source.postag;
  if(nominal(tag)&&tag[7]==='n'&&rel==='SBJ'&&htag[0]==='v')push('Nominativo sujeto','SBJ+n',[x,head]);
  if(nominal(tag)&&tag[7]==='n'&&rel==='PNOM'&&htag[0]==='v')push('Nominativo atributo','PNOM+n',[x,head]);
  if(nominal(tag)&&tag[7]==='a'&&rel==='OBJ'&&htag[0]==='v')push('Acusativo de objeto directo','OBJ+a',[x,head]);
  if(nominal(tag)&&nominal(htag)&&rel==='APOS')push('Aposición','APOS',[x,head]);
  if(nominal(tag)&&['ADV','ATR','OBJ'].includes(rel)&&htag[0]==='r'&&head.source.relation==='AuxP'){
   const label=({a:'Preposición con acusativo',g:'Preposición con genitivo',d:'Preposición con dativo'})[tag[7]];
   if(label)push(label,'AuxP+case',[head,x]);
  }
}
export function externalGrammarEvidence(unit,run,concepts){
 const payload=run?.payload;
 const semantic=run?.kind==='external-semantics'&&payload?.schema==='kibotos/external-semantics/v1'&&payload.semanticRevision===SEMANTIC_REVISION&&payload.source?.format==='agdt';
 const structural=run?.kind==='external-alignment'&&payload?.schema==='kibotos/external-comparison/v1';
 if(unit?.layer!=='main'||run?.unitId!==unit.id||(!semantic&&!structural)||run.status!=='automatic'||payload.alignmentRevision!==ALIGNMENT_REVISION||!payload.source?.id||!Array.isArray(payload.occurrences))return [];
 if(semantic&&!SEMANTIC_CONCEPTS.some(c=>concepts.includes(c)))return [];
 const wanted=new Set(concepts),tokenMap=new Map(unit.tokens.map(t=>[t.start,t]));
 const occurrences=payload.occurrences.filter(x=>anchorValid(unit,x,tokenMap)),seenIds=new Set(),duplicate=new Set();
 for(const x of occurrences){if(seenIds.has(x.source.id))duplicate.add(x.source.id);seenIds.add(x.source.id);}
 const duplicateAnchors=new Set(),seenAnchors=new Set();
 for(const x of occurrences){if(seenAnchors.has(x.anchor.start))duplicateAnchors.add(x.anchor.start);seenAnchors.add(x.anchor.start);}
 const clean=occurrences.filter(x=>!duplicate.has(x.source.id)&&!duplicateAnchors.has(x.anchor.start)&&!x.source.artificial),out=[],heads=new Map(),cleanIds=new Map(clean.map(x=>[x.source.id,x]));
 const push=(concept,rule,nodes,revision=BASIC_RULE_REVISION,sourceSemantic)=>{
  if(!wanted.has(concept)||!KNOWN.has(concept))return;
  const primary=range(nodes[0]),ranges=distinctRanges(nodes);
  out.push({concept,status:'external',ranges,primary,rule,ruleRevision:revision,...(sourceSemantic?{sourceSemantic}:{}),runKey:run.key,sourceId:payload.source.id,sourceUrl:payload.source.url,sourceLicense:payload.source.license,sourceAnalysis:nodes[0].source.analysis,postag:nodes[0].source.postag,relation:nodes[0].source.relation,sourceNode:nodes[0].source.id,sourceNodes:nodes.map(n=>n.source.id)});
 };
 for(const x of clean){
  const tag=x.source.postag;
  if(!semantic)for(const c of explicitMorphConcepts(tag))push(c,'postag:'+tag,[x]);
  const head=x.source.headId&&cleanIds.get(x.source.headId);
  // Only dependencies whose two endpoints are in the same canonical unit,
  // with unambiguous exact anchors and the same original sentence.
  if(!head||head===x||x.source.sentence!==head.source.sentence||x.head?.status!=='anchored'||!x.head.anchor||['unitId','ref','start','end','word','kind'].some(k=>x.head.anchor[k]!==head.anchor[k]))continue;
  heads.set(x.source.id,head);
  if(semantic)continue;
  structuralPairProposals(x,head,push);
 }
 if(semantic)semanticProposals(clean,heads,push);
 else if(COMPLEX_CONCEPTS.some(c=>wanted.has(c)))complexProposals(clean,heads,push);
 return out;
}
export function bankGrammarEvidence(text,concepts,{includePending=false}={}){
 const chosen=new Set(concepts),out=[];
 for(const a of text.tags){
  if(!chosen.has(a.concept))continue;
  const status=grammarTagState(a);
  if(status==='pending'&&!includePending)continue;
  const ranges=grammarTagRanges(text.text,a);
  out.push({concept:a.concept,status,ranges:ranges||[],primary:ranges?.find(r=>r.start===a.start&&r.end===a.end)||ranges?.[0]||null,evidence:a.evidence,sourceId:a.provenance?.sourceId||null,rule:a.provenance?.rule||null});
 }
 return out;
}
export function matchGrammarConcepts(evidence,concepts,mode='all'){
 if(!concepts.length)return false;
 const found=new Set(evidence.map(e=>e.concept));
 return mode==='any'?concepts.some(c=>found.has(c)):concepts.every(c=>found.has(c));
}
export function grammarMetadataMatch(t,filters){
 const {query='',author='',work='',origin='',region='',year='',session='',difficulty='',translationOnly=false}=filters;
 return (!author||t.author===author)&&(!work||t.work===work)&&(!origin||t.origin===origin)&&(!region||t.pau?.region===region)&&(!year||String(t.pau?.year)===String(year))&&(!session||t.pau?.session===session)&&(!difficulty||t.difficulty===difficulty)&&(!translationOnly||isTranslationEligible(t))&&(!query||searchKey([t.title,t.author,t.work,t.reference,t.text].join(' ')).includes(searchKey(query)));
}
export function searchBankGrammar(texts,concepts,filters={}){
 return texts.filter(t=>grammarMetadataMatch(t,filters)).map(t=>({kind:'bank',id:t.id,title:t.title,author:t.author,work:t.work,reference:t.reference,text:t.text,origin:t.origin,evidence:bankGrammarEvidence(t,concepts,filters)})).filter(r=>matchGrammarConcepts(r.evidence,concepts,filters.mode));
}
// Same source, same concept and exact same anchors: show the stronger
// explicit SG evidence once. Distinct scopes and distinct sources remain.
export function mergeGrammarEvidence(evidence){
 const unique=new Map();
 for(const e of evidence){
  const key=JSON.stringify([e.sourceId,e.sourceUrl,e.concept,e.sourceNode,e.primary?.start,e.ranges.map(r=>[r.start,r.end])]);
  const prev=unique.get(key);
  if(!prev||e.sourceSemantic&&!prev.sourceSemantic)unique.set(key,e);
 }
 return [...unique.values()];
}
export async function searchExternalGrammar(store,catalog,concepts,filters={}){
 if(!concepts.length||!filters.includePending)return [];
 if(filters.region||filters.year||filters.session||filters.origin&&filters.origin!=='library'||filters.difficulty&&filters.difficulty!=='?')return [];
 const editions=new Map(catalog.map(w=>[w.urn+'|'+w.sha256,w])),found=new Map();
 await store.scanRuns((u,r)=>{
  const w=editions.get(u.urn+'|'+u.editionSha256);
  if(!w||!w.canonical||u.layer!=='main')return;
  const meta={title:w.author+' · '+w.work+' '+u.ref,author:w.author,work:w.work,reference:u.ref,text:u.text,origin:'library',genre:w.genre,difficulty:'?'};
  if(!grammarMetadataMatch(meta,filters))return;
  const evidence=externalGrammarEvidence(u,r,concepts);
  if(!evidence.length)return;
  if(!found.has(u.id))found.set(u.id,{kind:'corpus',id:u.id,...meta,urn:u.urn,editionSha256:u.editionSha256,textSha256:u.textSha256,evidence:[]});
  found.get(u.id).evidence.push(...evidence);
 },{kind:SEMANTIC_CONCEPTS.some(c=>concepts.includes(c))?['external-alignment','external-semantics']:'external-alignment'});
 return [...found.values()].map(r=>({...r,evidence:mergeGrammarEvidence(r.evidence)})).filter(r=>matchGrammarConcepts(r.evidence,concepts,filters.mode)).sort((a,b)=>a.author.localeCompare(b.author,'es')||a.work.localeCompare(b.work,'es')||a.reference.localeCompare(b.reference,'es',{numeric:true}));
}
export function ratifiedTag(text,proposal){
 ensure(proposal?.status==='external'&&KNOWN.has(proposal.concept)&&proposal.primary&&Array.isArray(proposal.ranges),'Propuesta gramatical inválida.');
 const p=proposal.primary;
 const tag={concept:proposal.concept,evidence:p.text,start:p.start,end:p.end,ranges:proposal.ranges.map(r=>({...r})),reviewStatus:'teacher-ratified',provenance:{type:'external-confirmed-by-teacher',sourceId:proposal.sourceId,sourceUrl:proposal.sourceUrl,sourceLicense:proposal.sourceLicense,sourceAnalysis:proposal.sourceAnalysis,...(proposal.sourceSemantic?{sourceSemantic:proposal.sourceSemantic}:{}),sourceNode:proposal.sourceNode,sourceNodes:proposal.sourceNodes,runKey:proposal.runKey,rule:proposal.rule,ruleRevision:proposal.ruleRevision}};
 ensure(grammarTagRanges(text,tag)!==null,'La propuesta no coincide con el texto.');
 return tag;
}

export const TEACHER_GRAMMAR_REVISION='teacher-postag-projection-1';
export const TEACHER_SYNTAX_REVISION='teacher-dependency-projection-5';
export const TEACHER_ADDITIONAL_RULE_REVISION='teacher-explicit-5';
export const TEACHER_ADDITIONAL_PAIR_CONCEPTS=Object.freeze(['Genitivo regido','Construcción con ἄν']);
export const TEACHER_ADDITIONAL_CLOSED_CONCEPTS=Object.freeze(['Coordinación copulativa','Coordinación adversativa','Infinitivo complementario','Infinitivo concertado','Dativo de objeto indirecto','Doble acusativo','Predicativo','Artículo sustantivador','Posición atributiva','Posición predicativa','Optativo potencial','Condicional eventual','Condicional potencial']);
const MODAL_GOVERNORS=new Set(['δύναμαι','βούλομαι','ἐθέλω','μέλλω','ἐπιχειρέω']);
const TRANSFER_GOVERNORS=new Set(['δίδωμι','ἀποδίδωμι','παραδίδωμι','δωρέομαι','προσφέρω','πέμπω']);
const DOUBLE_ACC_GOVERNORS=new Set(['διδάσκω','ἐρωτάω','αἰτέω','ἀφαιρέω','κρύπτω']);
const particleAn=x=>tagOf(x)[0]==='g'&&lemmaKey(x.source.lemma)==='ἄν'&&['AuxY','AuxZ'].includes(relOf(x));
function additionalPairProposals(x,h,emit){
 const tag=tagOf(x),ht=tagOf(h);
 if(substantive(tag)&&tag[7]==='g'&&relOf(x)==='OBJ'&&ht[0]==='v')
  emit('Genitivo regido','gen+explicit-verbal-OBJ',[x,h],TEACHER_ADDITIONAL_RULE_REVISION);
 if(particleAn(x)&&ht[0]==='v')
  emit('Construcción con ἄν','particle-ἄν+verbal-head',[x,h],TEACHER_ADDITIONAL_RULE_REVISION);
}
// These rules require the entire closed lexical source sentence. No claim
// about missing subjects, articles or competing objects is made on a partial
// graph. Lemma lists are narrow positive rule conditions, not a lexicon or
// a general valency model. In particular these are proposals, not solutions.
function additionalClosedProposals(nodes,heads,emit){
 const children=new Map(),index=new Map(nodes.map((n,i)=>[n.source.id,i]));
 for(const n of nodes){const h=heads.get(n.source.id);if(h){if(!children.has(h.source.id))children.set(h.source.id,[]);children.get(h.source.id).push(n);}}
 const deps=(n,fn)=> (children.get(n.source.id)||[]).filter(fn);
 const articles=n=>deps(n,a=>relOf(a)==='ATR'&&tagOf(a)[0]==='l');
 const agreedArticles=n=>articles(n).filter(a=>agrees(tagOf(n),tagOf(a)));
 const before=(a,b)=>a.anchor.start<b.anchor.start;
 const adjacent=(...xs)=>xs.slice(1).every((x,i)=>index.get(x.source.id)===index.get(xs[i].source.id)+1);
 const roots=n=>n.source.head==='0'&&relOf(n)==='PRED';
 const add=(concept,rule,...xs)=>{if(distinctNodes(xs))emit(concept,rule,xs,TEACHER_ADDITIONAL_RULE_REVISION);};
 for(const x of nodes){
  const t=tagOf(x),rel=relOf(x),h=heads.get(x.source.id),ht=h?tagOf(h):'',lemma=lemmaKey(x.source.lemma);
  if(rel==='COORD'&&['b','c'].includes(t[0])){
   const label=['καί','οὐδέ','μηδέ'].includes(lemma)?'Coordinación copulativa':lemma==='ἀλλά'?'Coordinación adversativa':null;
   const conjuncts=deps(x,y=>/^(?:PRED|SBJ|OBJ|ADV|ATR|APOS|PNOM|OCOMP)_CO$/u.test(relOf(y)));
   const left=conjuncts.filter(y=>before(y,x)).at(-1),right=conjuncts.find(y=>before(x,y));
   if(label&&left&&right&&relOf(left)===relOf(right))
    add(label,'COORD+explicit-matching-conjuncts',x,left,right);
  }
  if(infinitive(t)&&h&&rel==='OBJ'&&(finite(ht)||participle(ht)||infinitive(ht))&&MODAL_GOVERNORS.has(lemmaKey(h.source.lemma))&&!articles(x).length&&!deps(x,n=>relation(relOf(n))==='SBJ').length){
   add('Infinitivo complementario','modal-verbal-OBJ+inf',x,h);
   const controllers=deps(h,n=>relation(relOf(n))==='SBJ');
   if(finite(ht)&&controllers.length===1&&relOf(controllers[0])==='SBJ'&&substantive(tagOf(controllers[0]))&&tagOf(controllers[0])[7]==='n')
    add('Infinitivo concertado','modal-inf+explicit-main-SBJ',x,h,controllers[0]);
  }
  // Nonfinite recipients require an explicit personal dative. Exclude
  // coordinated or competing objects and never infer a missing patient.
  if((infinitive(t)||participle(t))&&['δίδωμι','ἀποδίδωμι','παραδίδωμι','ἐπιδείκνυμι'].includes(lemma)){
   const args=deps(x,n=>relation(relOf(n))==='OBJ');
   const recipients=args.filter(n=>relOf(n)==='OBJ'&&tagOf(n)[0]==='p'&&tagOf(n)[7]==='d'&&['αὐτός','ἐγώ','σύ','ἐκεῖνος'].includes(lemmaKey(n.source.lemma)));
   if(recipients.length===1){
    const dat=recipients[0],thing=args.find(n=>relOf(n)==='OBJ'&&substantive(tagOf(n))&&tagOf(n)[7]==='a');
    if(t[5]==='a'&&args.length===2&&thing)
     add('Dativo de objeto indirecto','active-nonfinite+recipient+acc',dat,x,thing);
    if(lemma==='δίδωμι'&&participle(t)&&t[3]==='a'&&t[5]==='p'&&args.length===1)
     add('Dativo de objeto indirecto','passive-give-participle+recipient',dat,x);
   }
  }
  if(finite(t)){
   const objects=deps(x,n=>relOf(n)==='OBJ'&&substantive(tagOf(n))),acc=objects.filter(n=>tagOf(n)[7]==='a'),dat=objects.filter(n=>['n','p'].includes(tagOf(n)[0])&&tagOf(n)[7]==='d');
   if(TRANSFER_GOVERNORS.has(lemma)&&acc.length===1&&dat.length===1)
    add('Dativo de objeto indirecto','transfer+dat-OBJ+acc-OBJ',dat[0],x,acc[0]);
   if(DOUBLE_ACC_GOVERNORS.has(lemma)&&acc.length===2){
    const persons=acc.filter(n=>tagOf(n)[0]==='p'&&['ἐγώ','σύ','αὐτός'].includes(lemmaKey(n.source.lemma)));
    const things=acc.filter(n=>tagOf(n)[0]==='n');
    if(persons.length===1&&things.length===1)add('Doble acusativo','double-acc-verb+two-OBJ',x,persons[0],things[0]);
   }
   const an=deps(x,particleAn);
   if(roots(x)&&t[4]==='o'&&an.length===1)add('Optativo potencial','main-optative+anchored-ἄν',x,an[0]);
  }
  if((t[0]==='a'||participle(t))&&h&&finite(ht)&&['SBJ','OBJ'].includes(rel)&&['n','a','g','d'].includes(t[7])){
   const art=agreedArticles(x);
   if(art.length===1&&before(art[0],x)&&!deps(x,n=>relation(relOf(n))==='SBJ').length)
    add('Artículo sustantivador','article+agreeing-adjective/participle+nominal-role',art[0],x,h);
  }
  if(infinitive(t)){
   const art=articles(x).filter(a=>tagOf(a)[2]==='s'&&tagOf(a)[6]==='n'&&['n','a','g','d'].includes(tagOf(a)[7])&&before(a,x));
   if(art.length===1)add('Artículo sustantivador','neuter-article+inf',art[0],x);
  }
  if(t[0]==='a'&&h&&finite(ht)){
   const role=rel==='OCOMP'&&t[7]==='a'?'OBJ':rel==='PNOM'&&t[7]==='n'&&lemmaKey(h.source.lemma)==='εἰμί'?'SBJ':null;
   const controllers=role?deps(h,n=>relOf(n)===role&&['n','p'].includes(tagOf(n)[0])&&agrees(t,tagOf(n))):[];
   if(controllers.length===1&&!articles(x).length){
    const noun=controllers[0];
    if(rel==='OCOMP')add('Predicativo','adjective-OCOMP+acc-controller',x,noun,h);
    const art=agreedArticles(noun);
    if(art.length===1&&(adjacent(x,art[0],noun)||adjacent(art[0],noun,x)))
     add('Posición predicativa','adjective-outside-article-nominal-group',x,art[0],noun,h);
   }
  }
  if(t[0]==='a'&&rel==='ATR'&&h&&tagOf(h)[0]==='n'&&agrees(t,ht)){
   const nounArt=agreedArticles(h),adjArt=agreedArticles(x);
   // First attributive position: article adjective noun. Second: article
   // noun article adjective. Require literal lexical adjacency and matching
   // article dependencies rather than guessing from word order alone.
   if(nounArt.length===1&&!adjArt.length&&adjacent(nounArt[0],x,h))
    add('Posición atributiva','first-attributive-position',x,nounArt[0],h);
   if(nounArt.length===1&&adjArt.length===1&&adjacent(nounArt[0],h,adjArt[0],x))
    add('Posición atributiva','second-attributive-position',x,nounArt[0],h,adjArt[0]);
  }
  if(finite(t)&&rel==='ADV'&&h&&relOf(h)==='AuxC'&&tagOf(h)[0]==='c'){
   const main=heads.get(h.source.id);if(!main||!finite(tagOf(main)))continue;
   const marker=lemmaKey(h.source.lemma),mt=tagOf(main);
   if(['ἐάν','ἤν'].includes(marker)&&t[4]==='s'&&(mt[4]==='m'||mt[4]==='i'&&mt[3]==='f'))
    add('Condicional eventual','ἐάν+subjunctive+future/imperative',x,h,main);
   const an=deps(main,particleAn);
   if(marker==='εἰ'&&t[4]==='o'&&mt[4]==='o'&&an.length===1)
    add('Condicional potencial','εἰ+optative+optative-ἄν',x,h,main,an[0]);
  }
 }
}

export const TEACHER_CONTEXT_RULE_REVISION='teacher-explicit-context-6';
export const TEACHER_CONTEXT_CONCEPTS=Object.freeze([
 'Acusativo de extensión','Genitivo posesivo','Genitivo partitivo','Genitivo de comparación','Dativo de posesión','Complemento agente',
 'Participio final','Participio temporal','Participio causal','Participio concesivo','Infinitivo final',
 'Subordinada concesiva','Optativo oblicuo','Subjuntivo eventual','Condicional real','Condicional irreal','Interrogativa indirecta','Discurso indirecto','Correlación μέν… δέ',
 'Acusativo de relación','Dativo de instrumento','Dativo de interés','Subjuntivo exhortativo'
]);
const POSSESSION_NOUNS=new Set(['οἰκία','οἶκος','κτῆμα','χρῆμα','βιβλίον','ὅπλον','ἀγρός','δῶρον','δωμάτιον','σῶμα','χείρ','κεφαλή']);
const PERSONAL_GEN_DAT=new Set(['ἐγώ','σύ','ἡμεῖς','ὑμεῖς','ἐμαυτοῦ','σεαυτοῦ','σαυτοῦ','ἑαυτοῦ','αὑτοῦ']);
const TIME_NOUNS=new Set(['ἡμέρα','νύξ','μήν','ἔτος','χρόνος','ὥρα']);
const AGENT_NOUNS=new Set(['Μάρων','Ὀδυσσεύς','ἄνθρωπος','ἀνήρ','γυνή','παῖς','στρατιώτης','δοῦλος','θεράπαινα','θεός','στρατηγός','πολίτης']);
const MOTION_GOVERNORS=new Set(['ἔρχομαι','εἰσέρχομαι','προσέρχομαι','ἀπέρχομαι','ἥκω','ἀφικνέομαι','βαίνω','ἀναβαίνω','καταβαίνω']);
const QUESTION_GOVERNORS=new Set(['ἐρωτάω','πυνθάνομαι','ἀπορέω','σκοπέω','οἶδα','γιγνώσκω','ἀγνοέω','ἐπίσταμαι']);
const SPEECH_GOVERNORS=new Set(['λέγω','φημί','ἀποκρίνομαι','ἀγγέλλω','ἀπαγγέλλω','ὁμολογέω','διηγέομαι']);
const INTERROGATIVES=new Set(['τίς','πότερος','πόσος','ποῖος','πηλίκος','ποῦ','πῶς','πότε','πόθεν','ποῖ','ὁπότερος']);
const PARTITIVE_HEADS=new Set(['τις','οὐδείς','μηδείς','ἕκαστος','εἷς']);
const BODY_NOUNS=new Set(['σῶμα','πόδας','πούς','χείρ','κεφαλή','ὀφθαλμός','γόνυ','σκέλος']);
const BODY_ADJECTIVES=new Set(['χωλός','τυφλός','ὑγιής','ἰσχυρός','ἀσθενής']);
const INSTRUMENT_NOUNS=new Set(['ξίφος','μάχαιρα','δόρυ','λίθος','ῥάβδος','τόξον','βέλος','πέλεκυς']);
const INSTRUMENT_ACTIONS=new Set(['τύπτω','πλήσσω','παίω','βάλλω','τιτρώσκω','κόπτω','κτείνω','ἀποκτείνω','τέμνω']);
const BENEFICIARY_ACTIONS=new Set(['παρασκευάζω','φυλάσσω','σῴζω','οἰκοδομέω','γράφω','ποιέω']);
const pastIndicative=t=>t[0]==='v'&&t[4]==='i'&&['i','a','l'].includes(t[3]);
// Contextual readings are proposals, not explicit semantic source tags.
// A preceding mediopassive participle can compete with the infinitive
// for the first of two ὑπό phrases. Do not silently reattach the phrase.
function uncertainAgent(prep,verb,nodes,heads){
 if(!verb||!infinitive(tagOf(verb))||tagOf(verb)[5]!=='p'||relOf(prep)!=='AuxP'||lemmaKey(prep.source.lemma)!=='ὑπό'||prep.anchor.start>=verb.anchor.start)return false;
 const prev=nodes[nodes.indexOf(prep)-1];
 return !!prev&&prev.source.sentence===prep.source.sentence&&participle(tagOf(prev))&&['p','m','e'].includes(tagOf(prev)[5])&&
  nodes.some(y=>heads.get(y.source.id)===verb&&y.anchor.start>verb.anchor.start&&relOf(y)==='AuxP'&&lemmaKey(y.source.lemma)==='ὑπό');
}
function contextClosedProposals(nodes,heads,emit,text){
 const children=new Map(),index=new Map(nodes.map((n,i)=>[n.source.id,i]));
 for(const n of nodes){const h=heads.get(n.source.id);if(h){if(!children.has(h.source.id))children.set(h.source.id,[]);children.get(h.source.id).push(n);}}
 const deps=(n,fn)=>(children.get(n.source.id)||[]).filter(fn);
 const lemma=n=>lemmaKey(n.source.lemma),sub=n=>deps(n,y=>relation(relOf(y))==='SBJ');
 const articles=n=>deps(n,y=>relation(relOf(y))==='ATR'&&tagOf(y)[0]==='l');
 const advMarker=(n,keys)=>deps(n,y=>['g','d','c','b'].includes(tagOf(y)[0])&&keys.includes(lemma(y))&&['AuxY','AuxZ','ADV'].includes(relOf(y)));
 const finiteHead=n=>n&&finite(tagOf(n));
 const add=(concept,rule,...xs)=>{if(distinctNodes(xs))emit(concept,rule,xs,TEACHER_CONTEXT_RULE_REVISION);};
 for(const x of nodes){
  const t=tagOf(x),rel=relOf(x),h=heads.get(x.source.id),ht=h?tagOf(h):'',l=lemma(x),hl=h?lemma(h):'';
  // Narrow candidates: do not infer instrument or beneficiary from dative
  // alone, or relation from accusative alone.
  if(h&&t[0]==='n'&&t[7]==='a'&&rel==='ADV'&&ht[0]==='a'&&BODY_NOUNS.has(l)&&BODY_ADJECTIVES.has(hl)){
   const copula=heads.get(h.source.id);
   if(copula&&finiteHead(copula)&&lemma(copula)==='εἰμί'&&relOf(h)==='PNOM'){
    const s=sub(copula);
    if(s.length===1&&substantive(tagOf(s[0]))&&agrees(ht,tagOf(s[0])))add('Acusativo de relación','body-part-acc+predicative-adjective+agreeing-subject',x,h,copula,s[0]);
   }
  }
  if(h&&t[0]==='n'&&t[7]==='d'&&rel==='ADV'&&finiteHead(h)&&ht[5]==='a'&&INSTRUMENT_NOUNS.has(l)&&INSTRUMENT_ACTIONS.has(hl))
   add('Dativo de instrumento','concrete-instrument+adverbial-dative+action',x,h);
  if(h&&t[0]==='p'&&t[7]==='d'&&rel==='ADV'&&finiteHead(h)&&ht[5]==='a'&&['ἐγώ','σύ','ἡμεῖς','ὑμεῖς'].includes(l)&&BENEFICIARY_ACTIONS.has(hl)){
   const objects=deps(h,y=>relOf(y)==='OBJ'&&tagOf(y)[0]==='n'&&tagOf(y)[7]==='a'),s=sub(h);
   if(objects.length===1&&s.length===1&&substantive(tagOf(s[0]))&&tagOf(s[0])[7]==='n'&&lemma(s[0])!==l)
    add('Dativo de interés','beneficiary-dative+explicit-object+distinct-subject',x,h,objects[0],s[0]);
  }
  if(finite(t)&&t[1]==='1'&&t[2]==='p'&&t[4]==='s'&&rel==='PRED'&&x.source.head==='0'&&!deps(x,particleAn).length){
   // Require an explicit exhortatory particle plus a visible declarative
   // boundary. A bare first-person subjunctive may be deliberative.
   const marker=deps(x,y=>['ἄγε','φέρε'].includes(lemma(y))&&['AuxY','AuxZ'].includes(relOf(y))&&(tagOf(y)[0]==='g'||tagOf(y)[0]==='d'));
   const first=nodes[0].anchor.start,last=nodes.at(-1).anchor.end;
   const after=text.slice(last).match(/^\s*([.!;;;·])/u),before=text.slice(0,first).trimEnd();
   if(marker.length===1&&after&&/[.!]/u.test(after[1])&&(!before||/[.!;;·\]]$/u.test(before)))
    add('Subjuntivo exhortativo','main-1pl-subj+exhortatory-marker+noninterrogative-boundary',x,marker[0]);
  }
  if(h&&t[0]==='n'&&t[7]==='a'&&rel==='ADV'&&finiteHead(h)&&TIME_NOUNS.has(l)){
   const quantity=deps(x,y=>relOf(y)==='ATR'&&tagOf(y)[0]==='m');
   if(quantity.length===1)add('Acusativo de extensión','temporal-acc-ADV+explicit-numeral',x,quantity[0],h);
  }
  if(h&&t[0]==='p'&&t[7]==='g'&&rel==='ATR'&&ht[0]==='n'&&POSSESSION_NOUNS.has(hl)&&PERSONAL_GEN_DAT.has(l))
   add('Genitivo posesivo','personal-gen+explicit-possessable-noun',x,h);
  if(h&&['n','p','a'].includes(t[0])&&t[7]==='g'&&['p','d'].includes(t[2])&&rel==='ATR'&&['p','m','a'].includes(ht[0])&&ht[2]==='s'&&PARTITIVE_HEADS.has(hl))
   add('Genitivo partitivo','plural-gen+singular-partitive-quantifier',x,h);
  if(h&&['n','p','a'].includes(t[0])&&t[7]==='g'&&rel==='ADV'&&['a','d'].includes(ht[0])&&ht[8]==='c')
   add('Genitivo de comparación','gen-ADV+comparative-head',x,h);
  if(h&&t[0]==='p'&&t[7]==='d'&&['ADV','OBJ'].includes(rel)&&finiteHead(h)&&hl==='εἰμί'&&PERSONAL_GEN_DAT.has(l)){
   const s=sub(h);
   if(s.length===1&&tagOf(s[0])[0]==='n'&&tagOf(s[0])[7]==='n'&&POSSESSION_NOUNS.has(lemma(s[0]))&&!deps(h,y=>relOf(y)==='PNOM').length)
    add('Dativo de posesión','εἰμί+personal-dative+possessable-subject',x,h,s[0]);
  }
  if(h&&t[0]==='r'&&l==='ὑπό'&&rel==='AuxP'&&ht[0]==='v'&&ht[5]==='p'&&!uncertainAgent(x,h,nodes,heads)){
   const agent=deps(x,y=>relOf(y)==='OBJ'&&tagOf(y)[7]==='g'&&(tagOf(y)[0]==='p'&&PERSONAL_GEN_DAT.has(lemma(y))||tagOf(y)[0]==='n'&&AGENT_NOUNS.has(lemma(y))));
   if(agent.length===1)add('Complemento agente','passive+ὑπό+explicit-personal-genitive',x,agent[0],h);
  }
  if(h&&participle(t)&&rel==='ADV'&&finiteHead(h)&&!articles(x).length){
   for(const [concept,keys] of [['Participio causal',['ἅτε']],['Participio concesivo',['καίπερ']],['Participio temporal',['ἅμα']]]){
    const m=advMarker(x,keys);
    if(m.length===1)add(concept,'explicit-participial-marker:'+lemma(m[0]),x,m[0],h);
   }
   const s=sub(h);
   if(t[3]==='f'&&['a','m'].includes(t[5])&&t[7]==='n'&&MOTION_GOVERNORS.has(hl)&&!sub(x).length&&s.length===1&&substantive(tagOf(s[0]))&&agrees(t,tagOf(s[0]))&&!advMarker(x,['ἅτε','καίπερ','ἅμα','ὡς']).length)
    add('Participio final','motion+future-participle+explicit-common-subject',x,h,s[0]);
  }
  if(h&&infinitive(t)&&rel==='ADV'&&finiteHead(h)&&MOTION_GOVERNORS.has(hl)&&['a','m'].includes(t[5])&&!articles(x).length&&!sub(x).length){
   const s=sub(h);
   if(s.length===1&&substantive(tagOf(s[0]))&&tagOf(s[0])[7]==='n')
    add('Infinitivo final','motion+adverbial-infinitive+explicit-subject',x,h,s[0]);
  }
  if(h&&finite(t)&&rel==='OBJ'&&finiteHead(h)&&QUESTION_GOVERNORS.has(hl)){
   const q=deps(x,y=>['p','d'].includes(tagOf(y)[0])&&INTERROGATIVES.has(lemma(y))&&['SBJ','OBJ','ADV','PNOM'].includes(relOf(y)));
   if(q.length===1){
    add('Interrogativa indirecta','question/knowledge-governor+interrogative+finite-OBJ',x,q[0],h);
    if(t[4]==='o'&&pastIndicative(ht)&&!deps(x,particleAn).length)
     add('Optativo oblicuo','indirect-question+historical-governor+optative',x,q[0],h);
   }
  }
  if(h&&infinitive(t)&&rel==='OBJ'&&finiteHead(h)&&SPEECH_GOVERNORS.has(hl)&&!articles(x).length){
   const s=sub(x);
   if(s.length===1&&substantive(tagOf(s[0]))&&tagOf(s[0])[7]==='a')add('Discurso indirecto','speech-governor+accusative-subject+infinitive',x,s[0],h);
  }
  if(h&&finite(t)&&relOf(h)==='AuxC'&&ht[0]==='c'){
   const main=heads.get(h.source.id);
   if(!finiteHead(main))continue;
   const mt=tagOf(main);
   if(rel==='OBJ'&&hl==='ὅτι'&&SPEECH_GOVERNORS.has(lemma(main)))
    add('Discurso indirecto','speech-governor+ὅτι+finite-OBJ',x,h,main);
   if(rel!=='ADV'||!['εἰ','ἐάν','ἤν'].includes(hl))continue;
   const kai=deps(h,y=>lemma(y)==='καί'&&['b','d','g'].includes(tagOf(y)[0])&&['AuxY','AuxZ','ADV'].includes(relOf(y))&&index.get(y.source.id)===index.get(h.source.id)+1);
   if(kai.length===1){add('Subordinada concesiva','explicit-εἰ/ἐάν-καί+adverbial-clause',x,h,kai[0],main);continue;}
   const an=deps(main,particleAn),subAn=deps(x,particleAn);
   if(['ἐάν','ἤν'].includes(hl)&&t[4]==='s')
    add('Subjuntivo eventual','ἐάν/ἤν+subjunctive-adverbial-clause',x,h,main);
   if(hl==='εἰ'&&t[4]==='i'&&mt[4]==='i'&&!an.length&&!subAn.length&&['p','f'].includes(t[3])&&['p','f'].includes(mt[3]))
    add('Condicional real','εἰ+present/future-indicative+indicative-without-ἄν',x,h,main);
   if(hl==='εἰ'&&pastIndicative(t)&&pastIndicative(mt)&&an.length===1&&!subAn.length)
    add('Condicional irreal','εἰ+past-indicative+past-indicative-ἄν',x,h,main,an[0]);
  }
  if(l==='δέ'&&rel==='COORD'&&['b','c'].includes(t[0])){
   const men=deps(x,y=>lemma(y)==='μέν'&&tagOf(y)[0]==='g'&&relOf(y)==='AuxY'&&y.anchor.start<x.anchor.start);
   const branches=deps(x,y=>/^(?:PRED|SBJ|OBJ|ADV|ATR|APOS|PNOM|OCOMP)_CO$/u.test(relOf(y)));
   const left=branches.filter(y=>y.anchor.start<x.anchor.start).at(-1),right=branches.find(y=>y.anchor.start>x.anchor.start);
   if(men.length===1&&left&&right&&relOf(left)===relOf(right))
    add('Correlación μέν… δέ','shared-coordination-head+explicit-μέν-δέ',men[0],x,left,right);
  }
 }
}
export const TEACHER_ORTHOGRAPHIC_REVISION='teacher-literal-phenomena-1';
export const TEACHER_ORTHOGRAPHIC_CONCEPTS=Object.freeze(['Crasis','Elisión']);
const CRASIS_FORMS=[
 ['ἐγώ','p','κἀγώ κἀμοί κἀμέ'],
 ['ἐκεῖνος','p','κἀκεῖνος κἀκείνη κἀκεῖνο κἀκείνου κἀκείνῳ κἀκείνην'],
 ['ἀληθής','a','τἀληθῆ'],
 ['ἄλλος','p','τἆλλα'],
 ['ὄπισθεν','d','τοὔπισθεν']
];
const ELISION_FORMS=[
 ['δέ','bcg','δ’'],['ἀλλά','bc','ἀλλ’'],['παρά','r','παρ’'],['ἀπό','r','ἀπ’ ἀφ’'],
 ['ἐπί','r','ἐπ’ ἐφ’'],['ὑπό','r','ὑπ’ ὑφ’'],['κατά','r','κατ’ καθ’'],
 ['μετά','r','μετ’ μεθ’'],['διά','r','δι’'],['ἀντί','r','ἀντ’'],
 ['οὐδέ','bc','οὐδ’'],['μηδέ','bc','μηδ’'],['οὔτε','bc','οὔτ’ οὔθ’'],
 ['μήτε','bc','μήτ’ μήθ’'],['οὗτος','p','ταῦτ’ ταῦθ’'],['οἶδα','v','οἶδ’'],
 ['τριάκοντα','m','τριάκοντ’ τριάκονθ’']
];
const orthKey=s=>normForm(lemmaKey(s));
const orthMatch=(rows,node,word)=>rows.some(([lemma,poses,forms])=>orthKey(node.lemma)===orthKey(lemma)&&poses.includes(node.postag[0])&&forms.split(' ').some(f=>orthKey(f)===orthKey(word)));
export function explicitOrthographicProposals(...args){return schoolRule('explicitOrthographicProposals',local_explicitOrthographicProposals,args)}
function local_explicitOrthographicProposals(node,word,nextWord='',separator=''){
 if(!node||!validTag(node.postag)||typeof node.lemma!=='string'||typeof node.form!=='string'||typeof word!=='string'||literalComparisonKey(node.form)!==literalComparisonKey(word))return [];
 const out=[];
 if(orthMatch(CRASIS_FORMS,node,word))out.push({concept:'Crasis',rule:'literal-crasis+source-lemma',ruleRevision:TEACHER_ORTHOGRAPHIC_REVISION,next:false});
 if(orthMatch(ELISION_FORMS,node,word)&&typeof nextWord==='string'&&/^[αεηιουωΑΕΗΙΟΥΩ]/u.test(nextWord.normalize('NFD'))&&/^\s+$/u.test(separator))
  out.push({concept:'Elisión',rule:'literal-elision+source-lemma+following-vowel',ruleRevision:TEACHER_ORTHOGRAPHIC_REVISION,next:true});
 return out;
}
export const TEACHER_PAIR_CONCEPTS=Object.freeze(['Nominativo sujeto','Nominativo atributo','Acusativo de objeto directo','Aposición','Preposición con acusativo','Preposición con genitivo','Preposición con dativo']);
// Never combine nodes from different runs. Positive two-node constructions
// need both endpoints; rules relying on complete child sets are only evaluated
// on a closed source sentence, before clipping to a selectable extract.
// Compare source edges by original offsets, never by source-local node ids.
// Retain morphology when sources agree on the tag but disagree on syntax.
function syntaxIndex(inventory,runs,coverage){
 const rows=new Map(coverage.rows.map(r=>[r.id,r]));
 const units=new Map(inventory.units.map(u=>[JSON.stringify([u.key,u.textSha256,u.tokenizer]),u]));
 const seen=new Map(),edges=new Map();
 for(const run of runs){
  const unit=units.get(run.unitId);
  if(!unit)continue;
  if(seen.has(run.unitId))seen.set(run.unitId,true);
  else seen.set(run.unitId,false);
 }
 for(const run of runs){
  if(!seen.get(run.unitId))continue;
  const graph=teacherSyntaxGraph(units.get(run.unitId),run,rows);
  if(!graph)continue;
  const id=a=>JSON.stringify([run.unitId,a.start,a.end]);
  for(const n of graph.nodes){
   const head=graph.heads.get(n.source.id);
   if(!n.source.relation||graph.cyclic.has(n.source.id))continue;
   if(!head&&n.source.head!=='0'&&!n.source.headId)continue;
   const key=id(n.anchor),edge=JSON.stringify([n.source.relation,head?id(head.anchor):n.source.head==='0'?null:'unresolved']);
   if(!edges.has(key))edges.set(key,new Set());
   edges.get(key).add(edge);
  }
 }
 for(const [key,values] of edges)if(values.size>1)rows.set(key,{...rows.get(key),syntaxConflict:true});
 return rows;
}
function teacherSyntaxGraph(unit,run,byOccurrence){
 const p=run.payload;
 if(run.status!=='automatic'||run.kind!=='external-morphology'||p?.rules!==TEACHER_MORPHOLOGY_RULES||!Array.isArray(p.closedSentences))return null;
 const source=p.source,unitId=run.unitId;
 const idOf=a=>JSON.stringify([unitId,a.start,a.end]);
 const originalTokens=new Map(unit.tokens.map(t=>[t.start,t]));
 const nodes=p.occurrences.filter(o=>{
  const a=o.anchor,n=o.node,r=byOccurrence.get(idOf(a)),t=originalTokens.get(a.start);
  return a.unitId===unitId&&t?.end===a.end&&t.word===a.word&&o.status==='external-proposal'&&r&&!r.syntaxConflict&&morphologyStatus(r)==='documented'&&n.analysis===source.annotationLayer&&n.lexical===true&&!n.artificial&&validDependencyFields(n)&&validTag(n.postag)&&typeof n.form==='string'&&literalComparisonKey(n.form)===literalComparisonKey(a.word);
 }).map(o=>({anchor:o.anchor,source:o.node}));
 const byNode=new Map(nodes.map(n=>[n.source.id,n]));
 if(byNode.size!==nodes.length)return null;
 const heads=new Map();
 for(const x of nodes){
  const h=byNode.get(x.source.headId);
  if(h&&h.source.sentence===x.source.sentence)heads.set(x.source.id,h);
 }
 // Reject any anchored chain containing a cycle, even for simple pair rules.
 const cyclic=new Set();
 for(const x of nodes){
  const visited=new Set();let n=x;
  while(n){if(visited.has(n.source.id)){for(const id of visited)cyclic.add(id);break;}visited.add(n.source.id);n=heads.get(n.source.id);}
 }
 for(const id of cyclic)heads.delete(id);
 const closed=[];
 for(const entry of p.closedSentences){
  const group=entry.nodeIds.map(id=>byNode.get(id));
  if(group.some(n=>!n)||!closedTeacherSentence(group.map(n=>({anchor:n.anchor,node:n.source})),unit))continue;
  if(group.some(n=>n.source.sentence!==entry.sentence))continue;
  const localHeads=new Map(group.filter(n=>heads.has(n.source.id)).map(n=>[n.source.id,heads.get(n.source.id)]));
  closed.push({group,heads:localHeads});
 }
 return {nodes,heads,closed,cyclic};
}
function teacherSyntaxEvidence(unit,projection,run,byOccurrence,wanted){
 const graph=teacherSyntaxGraph(unit,run,byOccurrence);
 if(!graph)return [];
 const {nodes,heads,closed}=graph,source=run.payload.source,out=[],unitId=projection.unitId;
 const idOf=a=>JSON.stringify([unitId,a.start,a.end]);
 const projected=new Map(projection.tokens.map(t=>[t.occurrenceId,t]));
 function emit(concept,rule,parts,revision=BASIC_RULE_REVISION){
  if(!wanted.has(concept)||!KNOWN.has(concept))return;
  const tokens=parts.map(n=>projected.get(idOf(n.anchor)));
  if(tokens.some((t,i)=>!t||t.word!==parts[i].anchor.word||t.originalStart!==parts[i].anchor.start||t.originalEnd!==parts[i].anchor.end||t.start+projection.start!==t.originalStart||t.end+projection.start!==t.originalEnd))return;
  const ranges=tokens.map(t=>({start:t.start,end:t.end,text:t.word})),primary=ranges[0],n=parts[0].source;
  out.push({concept,status:'external',primary,ranges:[...ranges].sort((a,b)=>a.start-b.start),rule,ruleRevision:TEACHER_SYNTAX_REVISION,sourceRuleRevision:revision,...(revision===TEACHER_CONTEXT_RULE_REVISION?{contextual:true}:{}),runKey:run.key,sourceId:source.id,sourceUrl:source.url,sourceLicense:source.license,sourceAnalysis:n.analysis,sourceNode:n.id,sourceNodes:parts.map(x=>x.source.id),postag:n.postag,relation:n.relation,originalOccurrenceId:idOf(parts[0].anchor),originalOccurrenceIds:parts.map(x=>idOf(x.anchor))});
 }
 if(TEACHER_PAIR_CONCEPTS.some(c=>wanted.has(c))||TEACHER_ADDITIONAL_PAIR_CONCEPTS.some(c=>wanted.has(c)))for(const x of nodes){const h=heads.get(x.source.id);if(h){structuralPairProposals(x,h,emit);additionalPairProposals(x,h,emit);}}
 if([...COMPLEX_CONCEPTS,...TEACHER_ADDITIONAL_CLOSED_CONCEPTS,...TEACHER_CONTEXT_CONCEPTS].some(c=>wanted.has(c)))for(const entry of closed){
  complexProposals(entry.group,entry.heads,emit);
  additionalClosedProposals(entry.group,entry.heads,emit);
  contextClosedProposals(entry.group,entry.heads,emit,unit.text);
 }
 return out;
}
// Use the original occurrence identity and project offsets into the actual
// selectable passage. No grammar is inferred from orthography or an unresolved
// dependency. Conflicting lemma/tag proposals remain in the morphology queue.
export const TEACHER_RATIFIED_REVISION='teacher-bank-tag-projection-1';
// Use only explicit teacher-ratified bank tags with exact literal ranges.
// Both source and target are verified projections of the same original.
// Nothing is written back, and a tag is never propagated to another text
// merely because its words happen to coincide.
function teacherRatifiedIndex(inventory,units,byId,wanted){
 const index=new Map();
 for(const p of inventory.projections){
  const u=units.get(p.unitId),t=byId.get(p.textId);
  if(!u||!t||t.origin!=='teacher'||u.text.slice(p.start,p.end)!==t.text)continue;
  for(const tag of t.tags||[]){
   if(!wanted.has(tag.concept)||grammarTagState(tag)!=='ratified')continue;
   const local=grammarTagRanges(t.text,tag);if(!local||!local.length)continue;
   const primary=local.find(r=>r.start===tag.start&&r.end===tag.end)||local[0];
   const ranges=local.map(r=>({start:r.start+p.start,end:r.end+p.start,text:r.text}));
   if(ranges.some(r=>r.start<p.start||r.end>p.end||u.text.slice(r.start,r.end)!==r.text))continue;
   const key=JSON.stringify([p.unitId,ranges.map(r=>[r.start,r.end])]);
   if(!index.has(p.unitId))index.set(p.unitId,new Map());
   const bucket=index.get(p.unitId),identity=JSON.stringify([tag.concept,key]);
   if(!bucket.has(identity))bucket.set(identity,{concept:tag.concept,ranges,primary:{start:primary.start+p.start,end:primary.end+p.start,text:primary.text},key});
  }
 }
 return index;
}
function projectedRatifiedEvidence(index,p,text){
 const out=[];
 for(const e of (index.get(p.unitId)||new Map()).values()){
  if(e.ranges.some(r=>r.start<p.start||r.end>p.end))continue;
  const local=r=>({start:r.start-p.start,end:r.end-p.start,text:r.text}),ranges=e.ranges.map(local);
  if(ranges.some(r=>text.slice(r.start,r.end)!==r.text))continue;
  out.push({concept:e.concept,status:'ratified',primary:local(e.primary),ranges,rule:'etiqueta docente explícita',ruleRevision:TEACHER_RATIFIED_REVISION,sourceAnalysis:'teacher',originalEvidenceKey:e.key});
 }
 return out;
}
export function projectTeacherGrammar(texts,inventory,runs,concepts,filters={}){
 if(!concepts.length)return [];
 if(!filters.includePending)runs=[];
 const wanted=new Set(concepts.filter(c=>KNOWN.has(c)));
 if(!wanted.size)return [];
 const coverage=morphologyCoverage(inventory,runs);
 const byOccurrence=syntaxIndex(inventory,runs,coverage);
 const units=new Map(inventory.units.map(u=>[JSON.stringify([u.key,u.textSha256,u.tokenizer]),u]));
 const byId=new Map(texts.map(t=>[t.id,t])),results=[],runsByUnit=new Map();
 const ratified=teacherRatifiedIndex(inventory,units,byId,wanted);
 for(const r of runs){if(!runsByUnit.has(r.unitId))runsByUnit.set(r.unitId,[]);runsByUnit.get(r.unitId).push(r);}
 for(const p of inventory.projections){
  if(filters.textId&&p.textId!==filters.textId)continue;
  // The full corpus searches originals once. Translation scope searches the
  // literal selectable extracts instead of their containing context paragraphs.
  if(filters.translationOnly?!p.translation:p.kind!=='original')continue;
  const t=byId.get(p.textId),u=units.get(p.unitId);
  if(!t||!u||t.origin!=='teacher'||u.text.slice(p.start,p.end)!==t.text||!grammarMetadataMatch(t,filters))continue;
  const evidence=projectedRatifiedEvidence(ratified,p,t.text);
  for(const [i,token] of p.tokens.entries()){
   const r=byOccurrence.get(token.occurrenceId);
   if(!r||r.unitId!==p.unitId||r.word!==token.word||r.start!==token.originalStart||r.end!==token.originalEnd||t.text.slice(token.start,token.end)!==token.word||token.start+p.start!==r.start||token.end+p.start!==r.end||morphologyStatus(r)!=='documented')continue;
   const primary={start:token.start,end:token.end,text:token.word};
   for(const q of r.proposals){
    if(q.anchor.unitId!==p.unitId||q.anchor.start!==r.start||q.anchor.end!==r.end||q.anchor.word!==r.word||q.status!=='external-proposal')continue;
    const proposals=[...explicitMorphConcepts(q.node.postag).map(concept=>({concept,rule:'postag:'+q.node.postag,ruleRevision:TEACHER_GRAMMAR_REVISION})),...explicitMorphClassProposals(q.node)];
    for(const {concept,rule,ruleRevision} of proposals){
     if(!wanted.has(concept))continue;
     evidence.push({concept,status:'external',primary,ranges:[primary],rule,ruleRevision,runKey:q.runKey,sourceId:q.source.id,sourceUrl:q.source.url,sourceLicense:q.source.license,sourceAnalysis:q.node.analysis,sourceNode:q.node.id,sourceNodes:[q.node.id],postag:q.node.postag,originalOccurrenceId:r.id});
    }
    const next=p.tokens[i+1],separator=next?t.text.slice(token.end,next.start):'';
    for(const x of explicitOrthographicProposals(q.node,token.word,next?.word||'',separator)){
     if(!wanted.has(x.concept))continue;
     if(x.next&&(!next||t.text.slice(next.start,next.end)!==next.word||next.originalStart!==next.start+p.start||next.originalEnd!==next.end+p.start))continue;
     const ranges=x.next?[primary,{start:next.start,end:next.end,text:next.word}]:[primary];
     evidence.push({concept:x.concept,status:'external',primary,ranges,rule:x.rule,ruleRevision:x.ruleRevision,runKey:q.runKey,sourceId:q.source.id,sourceUrl:q.source.url,sourceLicense:q.source.license,sourceAnalysis:q.node.analysis,sourceNode:q.node.id,sourceNodes:[q.node.id],postag:q.node.postag,originalOccurrenceId:r.id,originalOccurrenceIds:x.next?[r.id,next.occurrenceId]:[r.id]});
    }
   }
  }
  if([...TEACHER_PAIR_CONCEPTS,...COMPLEX_CONCEPTS,...TEACHER_ADDITIONAL_PAIR_CONCEPTS,...TEACHER_ADDITIONAL_CLOSED_CONCEPTS,...TEACHER_CONTEXT_CONCEPTS].some(c=>wanted.has(c)))for(const r of runsByUnit.get(p.unitId)||[])evidence.push(...teacherSyntaxEvidence(u,p,r,byOccurrence,wanted));
  const unique=filterTeacherEvidence(mergeGrammarEvidence(evidence),[...wanted],filters,byOccurrence);
  if(matchGrammarConcepts(unique,[...wanted],filters.mode))results.push({kind:'teacher',id:t.id,title:t.title,author:t.author,work:t.work,reference:t.reference,text:t.text,origin:t.origin,evidence:unique});
 }
 return results;
}
async function readTeacherGrammarRuns(store,inventory){
 const ids=new Set(inventory.records.map(r=>r.unitId)),runs=[];
 if(ids.size)await store.scanRuns((u,r)=>{if(u.layer==='teacher:original'&&ids.has(u.id)&&r.unitId===u.id&&r.kind==='external-morphology'&&r.status==='automatic')runs.push(r);},{kind:'external-morphology'});
 return runs;
}
export async function searchTeacherGrammar(store,texts,concepts,filters={}){
 if(!concepts.length)return [];
 const inventory=await buildTeacherInventory(texts),runs=filters.includePending?await readTeacherGrammarRuns(store,inventory):[];
 return projectTeacherGrammar(texts,inventory,runs,concepts,filters);
}

export const TEACHER_GRAMMAR_AUDIT='kibotos/teacher-grammar-audit/v2';
export function teacherGrammarCapability(concept){
 if(TEACHER_MORPH_CONCEPTS.includes(concept))return 'postag';
 if(TEACHER_LEMMA_CLASS_CONCEPTS.includes(concept))return 'lemma-class';
 if(TEACHER_FORM_CLASS_CONCEPTS.includes(concept))return 'form-class';
 if(TEACHER_PAIR_CONCEPTS.includes(concept)||TEACHER_ADDITIONAL_PAIR_CONCEPTS.includes(concept))return 'dependency-pair';
 if(COMPLEX_CONCEPTS.includes(concept)||TEACHER_ADDITIONAL_CLOSED_CONCEPTS.includes(concept))return 'closed-sentence';
 if(TEACHER_CONTEXT_CONCEPTS.includes(concept))return 'contextual-pattern';
 if(TEACHER_ORTHOGRAPHIC_CONCEPTS.includes(concept))return 'literal-phenomenon';
 return 'not-implemented';
}
// Aggregate-only, reproducible snapshot of the same search rules used by the
// application. Neither absent evidence nor rule availability means mastery,
// official syllabus coverage, or philological correctness.
export function auditTeacherGrammar(texts,inventory,runs,taxonomy){
 const concepts=validateTaxonomy(taxonomy).categories.flatMap(g=>g.concepts.map(concept=>({concept,category:g.group,rule:teacherGrammarCapability(concept)})));
 const names=concepts.map(c=>c.concept),authors=[...new Set(inventory.records.map(r=>r.author))];
 const coverage=morphologyCoverage(inventory,runs),byOccurrence=syntaxIndex(inventory,runs,coverage);
 const units=new Map(inventory.units.map(u=>[JSON.stringify([u.key,u.textSha256,u.tokenizer]),u]));
 const records=new Map(inventory.records.map(r=>[r.unitId,r]));
 const projected=new Map();
 for(const p of inventory.projections.filter(p=>p.translation)){
  if(!projected.has(p.unitId))projected.set(p.unitId,[]);
  projected.get(p.unitId).push(new Set(p.tokens.map(t=>t.occurrenceId)));
 }
 const scopes=[{key:'all',translationOnly:false},{key:'translation',translationOnly:true}];
 function bucket(){
  return {passages:new Set(),occurrences:new Set(),documented:new Set(),pending:new Set(),divergent:new Set(),closedSpans:new Set(),closedTokens:new Set(),syntaxPassages:new Set(),concepts:new Map(names.map(c=>[c,{passages:new Set(),occurrences:new Set(),anchors:new Set(),manual:new Set(),automatic:new Set(),ratifiedAnchors:new Set(),ratifiedPassages:new Set()}]))};
 }
 const aggregate=Object.fromEntries(scopes.map(s=>[s.key,{total:bucket(),authors:new Map(authors.map(a=>[a,bucket()]))}]));
 function each(scope,author,fn){const g=aggregate[scope];fn(g.total);const x=g.authors.get(author);if(x)fn(x);}
 for(const s of scopes){
  for(const p of inventory.projections.filter(p=>s.translationOnly?p.translation:p.kind==='original')){
   const author=records.get(p.unitId)?.author;each(s.key,author,x=>x.passages.add(p.textId));
  }
  for(const r of coverage.rows.filter(r=>!s.translationOnly||r.translation)){
   each(s.key,r.author,x=>{x.occurrences.add(r.id);x[morphologyStatus(r)].add(r.id);});
  }
  const found=projectTeacherGrammar(texts,inventory,runs,names,{includePending:true,translationOnly:s.translationOnly,mode:'any'});
  for(const row of found)for(const e of row.evidence){
   const ids=e.originalOccurrenceIds||[e.originalOccurrenceId];
   const signature=JSON.stringify([e.originalOccurrenceId,[...ids].sort()]);
   each(s.key,row.author,x=>{
    const c=x.concepts.get(e.concept);if(!c)return;
    if(e.status==='ratified'){c.ratifiedAnchors.add(e.originalEvidenceKey);c.ratifiedPassages.add(row.id);return;}
    c.passages.add(row.id);c.occurrences.add(e.originalOccurrenceId);c.anchors.add(signature);
    if(e.sourceAnalysis==='manual')c.manual.add(e.originalOccurrenceId);
    if(e.sourceAnalysis==='auto')c.automatic.add(e.originalOccurrenceId);
    if(e.ruleRevision===TEACHER_SYNTAX_REVISION)x.syntaxPassages.add(row.id);
   });
  }
 }
 for(const run of runs){
  const u=units.get(run.unitId),record=records.get(run.unitId);if(!u||!record)continue;
  const graph=teacherSyntaxGraph(u,run,byOccurrence);if(!graph)continue;
  for(const s of graph.closed){
   const ids=s.group.map(n=>JSON.stringify([run.unitId,n.anchor.start,n.anchor.end])),key=JSON.stringify(ids);
   const add=x=>{x.closedSpans.add(key);for(const id of ids)x.closedTokens.add(id);};
   each('all',record.author,add);
   if((projected.get(run.unitId)||[]).some(p=>ids.every(id=>p.has(id))))each('translation',record.author,add);
  }
 }
 const count=x=>({
  passages:x.passages.size,occurrences:x.occurrences.size,documented:x.documented.size,pending:x.pending.size,divergent:x.divergent.size,
  closedSpans:x.closedSpans.size,closedTokens:x.closedTokens.size,syntaxPassages:x.syntaxPassages.size,
  concepts:concepts.map(c=>{const y=x.concepts.get(c.concept);return {...c,passages:y.passages.size,occurrences:y.occurrences.size,anchors:y.anchors.size,manual:y.manual.size,automatic:y.automatic.size,ratifiedAnchors:y.ratifiedAnchors.size,ratifiedPassages:y.ratifiedPassages.size,status:y.occurrences.size||y.ratifiedAnchors.size?'documented':c.rule==='not-implemented'?'not-implemented':'no-evidence'};})
 });
 const sources=new Map();
 for(const r of runs)if(units.has(r.unitId)&&r.kind==='external-morphology'&&r.status==='automatic'){
  const p=r.payload,s=p.source,key=JSON.stringify([s.id,s.blob,p.rules]);
  if(!sources.has(key))sources.set(key,{id:s.id,blob:s.blob,sha256:s.sha256,rules:p.rules,layer:s.annotationLayer});
 }
 return {schema:TEACHER_GRAMMAR_AUDIT,revisions:{morphology:TEACHER_GRAMMAR_REVISION,classes:TEACHER_CLASS_REVISION,syntax:TEACHER_SYNTAX_REVISION,orthography:TEACHER_ORTHOGRAPHIC_REVISION,ratified:TEACHER_RATIFIED_REVISION},taxonomy:taxonomy.schema,originals:inventory.counts.originals,excluded:inventory.issues.length,sources:[...sources.values()],scopes:Object.fromEntries(scopes.map(s=>{const g=aggregate[s.key];return [s.key,{total:count(g.total),authors:[...g.authors].map(([author,x])=>({author,...count(x)}))}];})),limitations:['Explicit teacher ratifications are counted separately from external evidence, once per original range combination.','Contextual syntax patterns are proposals, not explicit semantic annotations or definitive analyses.','Lemma and form class tables are finite positive rules, not complete paradigms.','No evidence does not establish absence.','Counts are unique original primary occurrences and anchor combinations, not votes from sources.','Manual and automatic source counts can overlap.','Closed spans count distinct complete lexical source sequences; different segmentations may overlap.','No teacher texts, individual annotations, or personal identifiers are included.']};
}
export async function readTeacherGrammarAudit(store,texts,taxonomy){
 const inventory=await buildTeacherInventory(texts),runs=await readTeacherGrammarRuns(store,inventory);
 return auditTeacherGrammar(texts,inventory,runs,taxonomy);
}

// A surface match outside the selected occurrence supplies comparanda only.
// Citation display only. Never infer a lemma or POS from surface spelling.
const schoolForms=new Map([
 ...(
  'Αἰαίη Αἰαίης f|'+
  'Αἰήτης Αἰήτου m|'+
  'Αἴολος Αἰόλου m|'+
  'αἰτία αἰτίας f|'+
  'ἀλληλοφθορία ἀλληλοφθορίας f|'+
  'ἄλφιτον ἀλφίτου n|'+
  'ἁμάρτημα ἁμαρτήματος n|'+
  'ἀνδρωνῖτις ἀνδρωνίτιδος f|'+
  'Ἀντίκλεια Ἀντικλείας f|'+
  'Ἀντιφάτης Ἀντιφάτου m|'+
  'ἄντρον ἄντρου n|'+
  'ἀπορία ἀπορίας f|'+
  'ἀργύριον ἀργυρίου n|'+
  'ἀριθμός ἀριθμοῦ m|'+
  'βία βίας f|'+
  'βορά βορᾶς f|'+
  'βοτάνη βοτάνης f|'+
  'βωμός βωμοῦ m|'+
  'γνώμη γνώμης f|'+
  'γυναικωνῖτις γυναικωνίτιδος f|'+
  'δᾴς δᾳδός f|'+
  'δεῖπνον δείπνου n|'+
  'δέρμα δέρματος n|'+
  'δεσμός δεσμοῦ m|'+
  'δημιουργός δημιουργοῦ m|'+
  'διαφυγή διαφυγῆς f|'+
  'δωμάτιον δωματίου n|'+
  'εἰκός εἰκότος n|'+
  'εἴσοδος εἰσόδου f|'+
  'ἐκφορά ἐκφορᾶς f|'+
  'Ἐλπήνωρ Ἐλπήνορος m|'+
  'ἐνιαυτός ἐνιαυτοῦ m|'+
  'ἐπιμελητής ἐπιμελητοῦ m|'+
  'εὐλάβεια εὐλαβείας f|'+
  'εὐμάρεια εὐμαρείας f|'+
  'εὐνή εὐνῆς f|'+
  'εὐπορία εὐπορίας f|'+
  'Εὐρύλοχος Εὐρυλόχου m|'+
  'ἡδονή ἡδονῆς f|'+
  'ἡρωίς ἡρωίδος f|'+
  'ἡρωΐς ἡρωΐδος f|'+
  'θεία θείας f|'+
  'θηρίον θηρίου n|'+
  'Θόωσα Θοώσης f|'+
  'ἰδιώτης ἰδιώτου m|'+
  'Ἰθάκη Ἰθάκης f|'+
  'καπηλεῖον καπηλείου n|'+
  'καπνός καπνοῦ m|'+
  'καῦμα καύματος n|'+
  'κλῆρος κλήρου m|'+
  'κλῖμαξ κλίμακος f|'+
  'κλίνη κλίνης f|'+
  'κλοπή κλοπῆς f|'+
  'κόσμος κόσμου m|'+
  'κριός κριοῦ m|'+
  'κυκεών κυκεῶνος m|'+
  'Λαιστρυγών Λαιστρυγόνος m|'+
  'λήθη λήθης f|'+
  'λύκος λύκου m|'+
  'λωτός λωτοῦ m|'+
  'μάντις μάντεως m|'+
  'Μάρων Μάρωνος m|'+
  'μέγεθος μεγέθους n|'+
  'μέθη μέθης f|'+
  'μέτωπον μετώπου n|'+
  'μορφή μορφῆς f|'+
  'μυλών μυλῶνος m|'+
  'νόμος νόμου m|'+
  'νόσος νόσου f|'+
  'νύμφη νύμφης f|'+
  'ξίφος ξίφους n|'+
  'οἰκειότης οἰκειότητος f|'+
  'οἴκημα οἰκήματος n|'+
  'οἴκησις οἰκήσεως f|'+
  'οἰκίδιον οἰκιδίου n|'+
  'οἰκονόμος οἰκονόμου m|'+
  'οἰκονόμος οἰκονόμου f|'+
  'ὀλιγογονία ὀλιγογονίας f|'+
  'ὁπλή ὁπλῆς f|'+
  'ὀργή ὀργῆς f|'+
  'παιδίσκη παιδίσκης f|'+
  'πεῖσμα πείσματος n|'+
  'Πέρση Πέρσης f|'+
  'πέτρα πέτρας f|'+
  'πέτρος πέτρου m|'+
  'πίστις πίστεως f|'+
  'πολυγονία πολυγονίας f|'+
  'Πολύφημος Πολυφήμου m|'+
  'πομπή πομπῆς f|'+
  'πρόθυρον προθύρου n|'+
  'ῥίζα ῥίζης f|'+
  'ῥόπαλον ῥοπάλου n|'+
  'σιωπή σιωπῆς f|'+
  'σμικρότης σμικρότητος f|'+
  'σοφία σοφίας f|'+
  'συγγένεια συγγενείας f|'+
  'συγγνώμη συγγνώμης f|'+
  'σφάγιον σφαγίου n|'+
  'σωτηρία σωτηρίας f|'+
  'τάχος τάχους n|'+
  'Τειρεσίας Τειρεσίου m|'+
  'Τηλέγονος Τηλεγόνου m|'+
  'τιτθός τιτθοῦ m|'+
  'τρόπος τρόπου m|'+
  'τυρός τυροῦ m|'+
  'ὑπόδεσις ὑποδέσεως f|'+
  'ὑποψία ὑποψίας f|'+
  'φυγή φυγῆς f|'+
  'φυλακή φυλακῆς f|'+
  'φωνή φωνῆς f|'+
  'χρυσός χρυσοῦ m|'+
  'Ὠκεανός Ὠκεανοῦ m|'+
  'ὥρα ὥρας f|'+
  'πατήρ πατρός m|'+
  'θυγάτηρ θυγατρός f|'+
  'βασιλεύς βασιλέως m|'+
  'παῖς παιδός m|'+
  'παῖς παιδός f|'+
  'θεός θεοῦ m|'+
  'θεός θεοῦ f|'+
  'ἥρως ἥρωος m|'+
  'γαστήρ γαστρός f|'+
  'λόγος λόγου m|'+
  'οἶνος οἴνου m|'+
  'οἰκία οἰκίας f|'+
  'δύναμις δυνάμεως f|'+
  'φύσις φύσεως f|'+
  'φῶς φωτός n|'+
  'κλείς κλειδός f|'+
  'σῦς συός m|'+
  'σῦς συός f|'+
  'ὀφθαλμός ὀφθαλμοῦ m|'+
  'σῶμα σώματος n|'+
  'ἀγρός ἀγροῦ m|'+
  'δένδρον δένδρου n|'+
  'νομή νομῆς f|'+
  'ζῷον ζῴου n|'+
  'ὕδωρ ὕδατος n|'+
  'ἡμέρα ἡμέρας f|'+
  'νύξ νυκτός f|'+
  'ἄστυ ἄστεως n|'+
  'μέρος μέρους n|'+
  'δόρυ δόρατος n|'+
  'χειμών χειμῶνος m|'+
  'κρέας κρέως n|'+
  'ἔτος ἔτους n|'+
  'ἀγορά ἀγορᾶς f|'+
  'οἶκος οἴκου m|'+
  'βίος βίου m|'+
  'ὄνος ὄνου m|'+
  'ἰσχύς ἰσχύος f|'+
  'ἄγαλμα ἀγάλματος n|'+
  'γόνυ γόνατος n|'+
  'πνεῦμα πνεύματος n|'+
  'σκάφος σκάφους n|'+
  'τέλος τέλους n|'+
  'θρίξ τριχός f|'+
  'μέλι μέλιτος n|'+
  'λέων λέοντος m|'+
  'ῥάβδος ῥάβδου f|'+
  'φάρμακον φαρμάκου n|'+
  'στρωμνή στρωμνῆς f|'+
  'ἔριφος ἐρίφου m|'+
  'Ἥλιος Ἡλίου m|'+
  'Ποσειδῶν Ποσειδῶνος m|'+
  'φιλία φιλίας f|'+
  'ψυχή ψυχῆς f|'+
  'θεράπων θεράποντος m|'+
  'τέκνον τέκνου n|'+
  'ἀδελφός ἀδελφοῦ m|'+
  'ὁδός ὁδοῦ f|'+
  'ἀρχή ἀρχῆς f|'+
  'ἔργον ἔργου n|'+
  'φόβος φόβου m|'+
  'πρᾶγμα πράγματος n|'+
  'ἀσκός ἀσκοῦ m|'+
  'καρπός καρποῦ m|'+
  'νοῦς νοῦ m|'+
  'ἐσθής ἐσθῆτος f|'+
  'χώρα χώρας f|'+
  'ἀνάγκη ἀνάγκης f|'+
  'πλῆθος πλήθους n|'+
  'πόλεμος πολέμου m|'+
  'ὅρκος ὅρκου m|'+
  'Ὀδυσσεύς Ὀδυσσέως m|'+
  'ἄνθρωπος ἀνθρώπου m|'+
  'ναῦς νεώς f|'+
  'γυνή γυναικός f|'+
  'γῆ γῆς f|'+
  'Ζεύς Διός m|'+
  'χρόνος χρόνου m|'+
  'τέχνη τέχνης f|'+
  'ἑταῖρος ἑταίρου m|'+
  'ἀνήρ ἀνδρός m|'+
  'πόλις πόλεως f|'+
  'Κύκλωψ Κύκλωπος m|'+
  'Κίρκη Κίρκης f|'+
  'Προμηθεύς Προμηθέως m|'+
  'πῦρ πυρός n|'+
  'ποίμνιον ποιμνίου n|'+
  'θύρα θύρας f|'+
  'θεράπαινα θεραπαίνης f|'+
  'γένος γένους n|'+
  'δίκη δίκης f|'+
  'νῆσος νήσου f|'+
  'ἄνεμος ἀνέμου m|'+
  'μήτηρ μητρός f|'+
  'παιδίον παιδίου n|'+
  'τροφή τροφῆς f|'+
  'αἰδώς αἰδοῦς f|'+
  'θάλασσα θαλάσσης f|'+
  'ὄνομα ὀνόματος n|'+
  'χείρ χειρός f|'+
  'Ἐπιμηθεύς Ἐπιμηθέως m|'+
  'Ἑρμῆς Ἑρμοῦ m|'+
  'Ἀθηνᾶ Ἀθηνᾶς f|'+
  'Ἥφαιστος Ἡφαίστου m|'+
  'Ἐρατοσθένης Ἐρατοσθένους m').split('|').map(s=>{
  const [l,g,k]=s.split(' ');return ['n'+k+l,l+', '+g+' ('+({m:'ὁ',f:'ἡ',n:'τό'})[k]+')'];
 }),
 ...(
  'ταχύς ταχεῖα ταχύ|'+
  'ἀκριβής ἀκριβές|'+
  'ἄλογος ἄλογον|'+
  'ἄναιμος ἄναιμον|'+
  'ἄγριος ἀγρία ἄγριον|'+
  'ἀμήχανος ἀμήχανον|'+
  'ἀκόσμητος ἀκόσμητον|'+
  'ἀνυπόδητος ἀνυπόδητον|'+
  'ἔμπειρος ἔμπειρον|'+
  'ἔντεχνος ἔντεχνον|'+
  'ἐνδεής ἐνδεές|'+
  'ἐλάττων ἔλαττον|'+
  'ὑπερμεγέθης ὑπερμέγεθες|'+
  'συνήθης σύνηθες|'+
  'ἕτερος ἑτέρα ἕτερον|'+
  'ἄλλος ἄλλη ἄλλο|'+
  'πρῶτος πρώτη πρῶτον|'+
  'δεινός δεινή δεινόν|'+
  'θνητός θνητή θνητόν|'+
  'μόνος μόνη μόνον|'+
  'δυνατός δυνατή δυνατόν|'+
  'σύμπας σύμπασα σύμπαν|'+
  'ἴσος ἴση ἴσον|'+
  'κοινός κοινή κοινόν|'+
  'ἐπιτήδειος ἐπιτηδεία ἐπιτήδειον|'+
  'πᾶς πᾶσα πᾶν|'+
  'πολύς πολλή πολύ|'+
  'μέγας μεγάλη μέγα|'+
  'ἅπας ἅπασα ἅπαν|'+
  'ἡδύς ἡδεῖα ἡδύ|'+
  'ἀληθής ἀληθές|'+
  'ἀσθενής ἀσθενές|'+
  'ἄοπλος ἄοπλον|'+
  'σώφρων σῶφρον|'+
  'ἀγαθός ἀγαθή ἀγαθόν|'+
  'κακός κακή κακόν|'+
  'ἐμός ἐμή ἐμόν|'+
  'σός σή σόν|'+
  'πολιτικός πολιτική πολιτικόν|'+
  'γυμνός γυμνή γυμνόν|'+
  'ἱκανός ἱκανή ἱκανόν|'+
  'λοιπός λοιπή λοιπόν').split('|').map(s=>['a'+s.split(' ')[0],s.split(' ').join(', ')]),
 ...(
  'λύω λύσω ἔλυσα λέλυκα|'+
  'γράφω γράψω ἔγραψα γέγραφα|'+
  'λέγω ἐρῶ εἶπον εἴρηκα|'+
  'ἔρχομαι εἶμι ἦλθον ἐλήλυθα|'+
  'βάλλω βαλῶ ἔβαλον βέβληκα|'+
  'φέρω οἴσω ἤνεγκον ἐνήνοχα|'+
  'τίθημι θήσω ἔθηκα τέθεικα|'+
  'ἵστημι στήσω ἔστησα ἕστηκα|'+
  'πάσχω πείσομαι ἔπαθον πέπονθα|'+
  'φεύγω φεύξομαι ἔφυγον πέφευγα|'+
  'πίπτω πεσοῦμαι ἔπεσον πέπτωκα|'+
  'ἀποθνῄσκω ἀποθανοῦμαι ἀπέθανον τέθνηκα|'+
  'γιγνώσκω γνώσομαι ἔγνων ἔγνωκα|'+
  'εὑρίσκω εὑρήσω ηὗρον ηὕρηκα|'+
  'πράττω πράξω ἔπραξα πέπραχα|'+
  'ἀκούω ἀκούσομαι ἤκουσα ἀκήκοα|'+
  'μένω μενῶ ἔμεινα μεμένηκα|'+
  'νομίζω νομιῶ ἐνόμισα νενόμικα|'+
  'αἱρέω αἱρήσω εἷλον ᾕρηκα|'+
  'τυγχάνω τεύξομαι ἔτυχον τετύχηκα|'+
  'αἰσθάνομαι αἰσθήσομαι ᾐσθόμην ᾔσθημαι|'+
  'δύναμαι δυνήσομαι ἐδυνήθην δεδύνημαι|'+
  'βούλομαι βουλήσομαι ἐβουλήθην βεβούλημαι|'+
  'φαίνω φανῶ ἔφηνα πέφαγκα|'+
  'ζητέω ζητήσω ἐζήτησα ἐζήτηκα|'+
  'εἰσέρχομαι εἴσειμι εἰσῆλθον εἰσελήλυθα|'+
  'καταλείπω καταλείψω κατέλιπον καταλέλοιπα|'+
  'ἐξέρχομαι ἔξειμι ἐξῆλθον ἐξελήλυθα|'+
  'πυνθάνομαι πεύσομαι ἐπυθόμην πέπυσμαι|'+
  'ἔχω ἕξω ἔσχον ἔσχηκα|'+
  'λαμβάνω λήψομαι ἔλαβον εἴληφα|'+
  'δίδωμι δώσω ἔδωκα δέδωκα|'+
  'ὁράω ὄψομαι εἶδον ἑόρακα|'+
  'ἄγω ἄξω ἤγαγον ἦχα|'+
  'πίνω πίομαι ἔπιον πέπωκα|'+
  'μανθάνω μαθήσομαι ἔμαθον μεμάθηκα|'+
  'γίγνομαι γενήσομαι ἐγενόμην γέγονα|'+
  'ποιέω ποιήσω ἐποίησα πεποίηκα|'+
  'πέμπω πέμψω ἔπεμψα πέπομφα|'+
  'λείπω λείψω ἔλιπον λέλοιπα|'+
  'πείθω πείσω ἔπεισα πέπεικα').split('|').map(s=>['v'+s.split(' ')[0],s.split(' ').join(', ')])
]);
export function schoolCitation(...args){return schoolRule('schoolCitation',local_schoolCitation,args)}
function local_schoolCitation(lemma,tag){
 return schoolForms.get(tag[0]+(tag[0]==='n'?tag[6]:'')+lemma.normalize('NFC'))||null;
}
export function makeWordReader(texts,t,inventory,runs,overlay=new Map()){
 const projection=inventory.projections.find(p=>p.textId===t.id);
 const coverage=morphologyCoverage(inventory,runs);
 const byId=syntaxIndex(inventory,runs,coverage);
 const links=new Map(),roots=new Map(),outside=new Map(),partial=new Map();
 const unit=projection&&inventory.units.find(u=>JSON.stringify([u.key,u.textSha256,u.tokenizer])===projection.unitId);
 const uncertain=new Set();
 const passage=t.text,positions=new Map(corpusTokens(passage).map(t=>[t.start,t]));
 if(projection&&(!unit||t.origin!=='teacher'||unit.text.slice(projection.start,projection.end)!==passage))throw Error('La ficha no coincide con el original.');
 if(unit){
  const visible=new Map(projection.tokens.map(t=>[t.occurrenceId,t]));
  const locate=a=>visible.get(JSON.stringify([projection.unitId,a.start,a.end]));
  for(const run of runs){
   if(run.unitId!==projection.unitId)continue;
   const graph=teacherSyntaxGraph(unit,run,byId);
   if(!graph)continue;
   for(const node of graph.nodes){
    const from=locate(node.anchor),head=graph.heads.get(node.source.id);
    if(from&&uncertainAgent(node,head,graph.nodes,graph.heads)){uncertain.add(from.start);continue;}
    const target=head&&locate(head.anchor);
    if(!from||!node.source.relation)continue;
    if(!target){
     if(graph.cyclic.has(node.source.id))continue;
     const collection=node.source.head==='0'?roots:head?outside:node.source.headId?partial:null;
     if(collection){
      if(!collection.has(from.start))collection.set(from.start,{relation:node.source.relation,word:head?.anchor.word,sources:[]});
      const sources=collection.get(from.start).sources;
      if(!sources.includes(run.payload.source.id))sources.push(run.payload.source.id);
     }
     continue;
    }
    if(!links.has(from.start))links.set(from.start,[]);
    const list=links.get(from.start);
    let link=list.find(l=>l.relation===node.source.relation&&l.target.start===target.start);
    if(!link){link={relation:node.source.relation,target,sources:[]};list.push(link);}
    if(!link.sources.includes(run.payload.source.id))link.sources.push(run.payload.source.id);
   }
  }
 }
 const dependents=new Map();
 for(const from of projection?.tokens||[]){
  if(uncertain.has(from.start))continue;
  for(const link of links.get(from.start)||[]){
   const key=link.target.start;
   if(!dependents.has(key))dependents.set(key,[]);
   dependents.get(key).push({...link,target:from});
  }
 }
 // Only follow unambiguous edges within the current selection.
 function ancestry(start){
  const chain=[],seen=new Set([start]);
  while(!uncertain.has(start)){
   const edges=links.get(start);
   if(edges?.length!==1)break;
   const edge=edges[0];
   start=edge.target.start;
   if(seen.has(start))return [];
   seen.add(start);chain.push(edge);
  }
  return chain;
 }
 const forms=new Map(),genitives=new Map();
 const readingKey=n=>JSON.stringify([n.lemma.normalize('NFC'),n.postag]);
 for(const r of coverage.rows){
  if(morphologyStatus(r)!=='documented')continue;
  const n=r.proposals[0].node,form=r.word.normalize('NFC'),key=readingKey(n);
  if(!forms.has(form))forms.set(form,new Map());
  const group=forms.get(form);
  if(!group.has(key))group.set(key,{lemma:n.lemma.normalize('NFC'),postag:n.postag,count:0,example:r});
  group.get(key).count++;
  if(/^n.s...[mfn]g./.test(n.postag)){
   const k=JSON.stringify([n.lemma.normalize('NFC'),n.postag[6]]);
   if(!genitives.has(k))genitives.set(k,new Set());
   genitives.get(k).add(lemmaKey(form));
  }
 }
 const projected=projection?projectTeacherGrammar(texts,inventory,runs,TAGS,{textId:t.id,includePending:true,mode:'any',translationOnly:projection.kind==='extract'}).find(x=>x.id===t.id)?.evidence||[]:[];
 const local=t.tags.flatMap(tag=>{
  const ranges=grammarTagRanges(t.text,tag);
  return ranges?[{ranges,concept:tag.concept,status:grammarTagState(tag)}]:[];
 });
 return token=>{
  const {word,start,end}=token;
  if(t.text!==passage||!word||positions.get(start)?.word!==word||positions.get(start)?.end!==end)throw Error('La selección ya no coincide con el pasaje.');
  const point=projection?.tokens.find(x=>x.start===start&&x.end===end&&x.word===word);
  const row=byId.get(point?.occurrenceId),choices=new Map();
  for(const p of row?.proposals||[]){
   const key=readingKey(p.node),[lemma,postag]=JSON.parse(key);
   if(!choices.has(key)){
    const gen=genitives.get(JSON.stringify([lemma,postag[6]]));
    const article={m:'ὁ',f:'ἡ',n:'τό'}[postag[6]];
    const citation=postag[0]==='n'&&article&&gen?.size===1?lemma+', '+[...gen][0]+' ('+article+')':null;
    choices.set(key,{lemma,postag,citation,school:schoolCitation(lemma,postag),sources:[]});
   }
   choices.get(key).sources.push(p.source);
  }
  const alternatives=[...(forms.get(word.normalize('NFC'))||[])].filter(([key])=>!choices.has(key)).map(([,v])=>v).sort((a,b)=>b.count-a.count);
  const evidence=new Map();
  for(const e of [...projected,...local]){
   if(!e.ranges.some(r=>r.start<=start&&r.end>=end))continue;
   const key=JSON.stringify([e.concept,e.status,e.ranges.map(r=>[r.start,r.end])]);
   if(!evidence.has(key))evidence.set(key,e);
  }
  const candidate=row&&!choices.size&&row.word===word?overlay.get(row.id):null;
  const syntax=uncertain.has(start)?'uncertain':row?.syntaxConflict?'conflict':links.has(start)?'linked':roots.has(start)?'root':outside.has(start)?'outside':partial.has(start)?'partial':'unresolved';
  return {word,syntax,boundary:syntax==='root'?roots.get(start):syntax==='outside'?outside.get(start):syntax==='partial'?partial.get(start):null,chain:ancestry(start),dependents:dependents.get(start)||[],supplement:candidate?.word===word?{...candidate,school:schoolCitation(candidate.lemma,candidate.postag)}:null,uncertainAgent:uncertain.has(start),syntaxConflict:!!row?.syntaxConflict,links:uncertain.has(start)?[]:links.get(start)||[],status:row?morphologyStatus(row):'pending',readings:[...choices.values()],alternatives,evidence:[...evidence.values()]};
 };
}
export async function readBankWords(store,texts,t,overlay){
 const inventory=await buildTeacherInventory(texts);
 const runs=await readTeacherGrammarRuns(store,inventory);
 let saved;
 try{saved=overlay?.load(inventory);}catch{saved=new Map();}
 return makeWordReader(texts,t,inventory,runs,saved);
}

// Private review overlay. Never enters academic state, syntax graphs or GLAUx.
export function readerProposals(data,inventory){
 const invalid=()=>{throw Error('Propuestas incompatibles con el corpus o con su versión.');};
 if(data?.schema!=='kibotos/reader-proposals/v1'||!Array.isArray(data.items)||!data.items.length||data.items.length>20000)invalid();
 const eligible=new Map(inventory.projections.filter(p=>p.translation).flatMap(p=>p.tokens.map(t=>[t.occurrenceId,t.word])));
 const out=new Map();
 for(const x of data.items){
  if(!x||!eligible.has(x.id)||eligible.get(x.id)!==x.word||out.has(x.id)||
    typeof x.lemma!=='string'||!x.lemma.trim()||x.lemma.length>140||
    !validTag(x.postag)||typeof x.note!=='string'||x.note.length>600)invalid();
  out.set(x.id,{lemma:x.lemma,postag:x.postag,note:x.note,word:x.word});
 }
 return out;
}

// Store only validated proposals, outside the bank and exam exports.
export function privateReaderStore(storage,path){
 const key='kibotos:reader:v1:'+path;
 return {
  present(){return storage.getItem(key)!==null;},
  load(inventory){
   const raw=storage.getItem(key);
   return raw===null?new Map():readerProposals(JSON.parse(raw),inventory);
  },
  save(data,inventory){
   const checked=readerProposals(data,inventory);
   const items=Array.from(checked,([id,x])=>({id,...x}));
   storage.setItem(key,JSON.stringify({schema:data.schema,items}));
   return checked.size;
  },
  clear(){storage.removeItem(key);}
 };
}

// Historic teacher inventory. Surface forms are searchable, never a POS or lemma selector.
const sourcePOS=new Map(Object.entries({'sust':'n','sust p':'n',vb:'v',adj:'a',pron:'p',adv:'d',prep:'r',det:'map'}));
export function historicalVocabulary(data){
 const fail=()=>{throw Error('Archivo de vocabulario PAU 2020–2021 incompatible.');};
 if(data?.schema!=='kibotos/vocabulary-2020-21/v1'||!Array.isArray(data.items)||!data.items.length||data.items.length>3000)fail();
 const index=new Map(),rows=new Set(),items=[];
 const field=x=>typeof x==='string'&&x.length<=1000;
 for(const x of data.items){
  if(!x||!Number.isSafeInteger(x.row)||x.row<2||rows.has(x.row)||!sourcePOS.has(x.category)||!field(x.entry)||!x.entry.trim()||!field(x.forms)||!Array.isArray(x.refs)||x.refs.length!==3||!x.refs.every(field)||!(x.frequency===null||Number.isSafeInteger(x.frequency)&&x.frequency>=0))fail();
  rows.add(x.row);
  const {row,entry,category,forms,refs,frequency}=x,item={row,entry,category,forms,refs,frequency};
  if(x.gloss!==undefined){
   if(!['es','va'].every(lang=>field(x.gloss?.[lang])&&x.gloss[lang].trim()))fail();
   item.gloss={es:x.gloss.es,va:x.gloss.va};
  }
  items.push(item);
  for(const lemma of entry.split(',')[0].replace(/ \(ε[ἰἶ]μι\)$/u,'').split('/').map(l=>l.trim().normalize('NFC'))){
   if(!lemma)fail();
   for(const pos of sourcePOS.get(category)){
    const k=pos+lemma;
    if(!index.has(k))index.set(k,[]);
    index.get(k).push(item);
   }
  }
 }
 const extras=new Map(),supplement=[];
 if(data.supplement!==undefined){
  if(!Array.isArray(data.supplement)||data.supplement.length>3000)fail();
  for(const x of data.supplement){
   if(!field(x?.lemma)||!x.lemma.trim()||x.lemma.length>250||typeof x.tag!=='string'||!/^(?:n[mfnc]|[alrvpgdibcm])$/u.test(x.tag)||
      !['es','va'].every(lang=>field(x.gloss?.[lang])&&x.gloss[lang].trim()))fail();
   const lemma=x.lemma.normalize('NFC'),key=x.tag+':'+lemma;
   if(extras.has(key))fail();
   const tag=x.tag[0]+'-----'+(x.tag[1]||'-')+'--';
   const entry=schoolCitation(lemma,tag)||supplementForms.get(x.tag+':'+lemma)||lemma;
   const item={entry,lemma,tag:x.tag,row:key,category:x.tag,forms:'',refs:[],frequency:null,supplement:true,gloss:{es:x.gloss.es,va:x.gloss.va}};
   extras.set(key,item);supplement.push(item);
  }
 }
 return {items,supplement,all:[...items,...supplement],lookup(lemma,tag){
  const extra=extras.get((tag[0]==='n'?'n'+tag[6]:tag[0])+':'+lemma.normalize('NFC'));
  if(extra)return [extra];
  const found=index.get(tag[0]+lemma.normalize('NFC'))||[];
  if(tag[0]!=='n')return found;
  const article=new Map([['m','ὁ'],['f','ἡ'],['n','τό']]).get(tag[6]);
  return found.filter(x=>article&&x.entry.normalize('NFC').replace(/,\s*$/u,'').split(',').at(-1).split('/').some(s=>s.trim()===article));
 }};
}

// Validate all layers before opening the import dialog. Counts refer to the
// package only, never to other teacher documents already on the device.
export async function inspectCVPackage(data,inventory){
 const backup=await validateAnalysisBackup(data.analysis);
 const proposals=readerProposals(data.proposals,inventory);
 const vocabulary=historicalVocabulary(data.vocabulary);
 const units=new Set(inventory.records.map(r=>r.unitId));
 if(backup.reviews.length||backup.units.length!==units.size||backup.units.some(u=>!units.has(u.id))||
    backup.runs.some(r=>r.kind!=='external-morphology'||r.status!=='automatic'))throw Error('Análisis ajenos al corpus.');
 const rows=morphologyCoverage(inventory,backup.runs).rows.filter(r=>r.translation);
 let external=0;
 for(const r of rows){
  const status=morphologyStatus(r);
  if(status==='divergent'||(status==='pending')!==proposals.has(r.id))throw Error('Hay lecturas ausentes, duplicadas o incompatibles.');
  if(status==='documented')external++;
 }
 return {external,privateCount:proposals.size,total:rows.length,vocabularyCount:vocabulary.items.length};
}
export async function verifyCVPackage(data){
 const hash=new Map([['kibotos/cv-2027/v2','4a4cf287b5b33f4114ef069dd6c21746582c0e59dd30fdff5313b3313c108f54'],['kibotos/cv-2027/v1','dce0ab394d3333eb263132a713383996cf5d9054b4c5d7245d82a89a28d13f81']]);
 if(!hash.has(data?.schema)||await sha256Text(JSON.stringify(data))!==hash.get(data.schema))
  throw Error('Se necesita el paquete completo Kibotos_CV_2027.json sin modificaciones. Para otros archivos usa las importaciones individuales.');
 return data.readings;
}

// A school display never replaces the literal source entry.
const supplementForms=new Map([
 ['l:ὁ','ὁ, ἡ, τό'],['p:ὅς','ὅς, ἥ, ὅ'],['p:τίς','τίς, τί'],['p:τις','τις, τι'],
 ['p:πᾶς','πᾶς, πᾶσα, πᾶν'],['p:ἄλλος','ἄλλος, ἄλλη, ἄλλο'],['p:μηδείς','μηδείς, μηδεμία, μηδέν'],
 ['p:οὐδείς','οὐδείς, οὐδεμία, οὐδέν'],['p:ὅδε','ὅδε, ἥδε, τόδε'],['p:ὅστις','ὅστις, ἥτις, ὅ τι'],
 ['p:τοιοῦτος','τοιοῦτος, τοιαύτη, τοιοῦτο'],['p:ὅσος','ὅσος, ὅση, ὅσον'],['nc:παῖς','παῖς, παιδός (ὁ / ἡ)'],
 ['p:οἷος','οἷος, οἵα, οἷον'],['a:χρήσιμος','χρήσιμος, χρήσιμον'],['a:θεῖος','θεῖος, θεία, θεῖον'],
 ['d:ἀκριβής','ἀκριβῶς'],['d:ἔσχατος','ἐσχάτως'],['d:ἠλίθιος','ἠλιθίως'],['d:καλός','καλῶς'],
 ['d:ἐμμελής','ἐμμελῶς'],['d:ἀπροσδόκητος','ἀπροσδοκήτως'],['d:πρότερος','πρότερον'],['d:μόνος','μόνον'],
 ['d:ὕστερος','ὕστερον'],['p:καί+ἐγώ','κἀγώ'],['a:ὁ+ἀληθής','τἀληθῆ'],['v:χράω','χράομαι'],
 ['nf:δαίς','δᾴς, δᾳδός (ἡ)']
]);
const schoolCorrections=new Map([
 ['γαστήρ, τρός, ὁ','γαστήρ, γαστρός (ἡ)'],['ἀριθμός, οῦ, τό','ἀριθμός, ἀριθμοῦ (ὁ)'],
 ['μέλι, ιτος, ἡ','μέλι, μέλιτος (τό)'],['ῥάβδος, οῦ, ὁ','ῥάβδος, ῥάβδου (ἡ)'],
 ['φῶς, φωτός, ὁ','φῶς, φωτός (τό)'],['καύμα, ματος, τό','καῦμα, καύματος (τό)'],
 ['κλίμαξ, ακος, ἡ','κλῖμαξ, κλίμακος (ἡ)'],['προθύρον, ου, τό','πρόθυρον, προθύρου (τό)'],
 ['ἀλφίτον, ου, τό','ἄλφιτον, ἀλφίτου (τό)'],['ἧκω','ἥκω'],['βοηθόος, ον','βοηθός, βοηθόν'],
 ['Λωτοφάγοι, ων, οἱ','Λωτοφάγοι, Λωτοφάγων (οἱ)'],['Θεσμοφόρια, ων τὰ','Θεσμοφόρια, Θεσμοφορίων (τά)'],
 ['παῖς, ιδός, ὁ / ἡ','παῖς, παιδός (ὁ / ἡ)'],
 ['οἴνος, ου, ὁ','οἶνος, οἴνου (ὁ)'],
 ['μέγας, μεγάλη, μέγαν','μέγας, μεγάλη, μέγα'],['πολύ, πολλή, πολύ','πολύς, πολλή, πολύ'],
 ['χρησίμος, η, ον','χρήσιμος, χρήσιμον'],['ἀπροσδοκήτος, ον','ἀπροσδόκητος, ἀπροσδόκητον'],
 ['Ὀδυσσεύς, έως','Ὀδυσσεύς, Ὀδυσσέως (ὁ)'],['ὀφθαλμός, οῦ','ὀφθαλμός, ὀφθαλμοῦ (ὁ)'],
 ['σῦς, συός','σῦς, συός (ὁ / ἡ)'],['ἀκρόπολις, εως, ἡ,','ἀκρόπολις, ἀκροπόλεως (ἡ)'],
 ['γή, ῆς, ἡ','γῆ, γῆς (ἡ)'],['ἐλάττων','ἐλάττων, ἔλαττον']
]);
export function schoolEntry(item){
 if(item.supplement)return item.entry;
 const raw=item.entry.normalize('NFC').trim();
 if(schoolCorrections.has(raw))return schoolCorrections.get(raw);
 const pos=sourcePOS.get(item.category),lemma=raw.split(',')[0].trim();
 const article=raw.split(',').at(-1).trim();
 const gender=({ὁ:'m',ἡ:'f',τό:'n'})[article];
 const citation=pos?.length===1&&schoolCitation(lemma,pos+'-----'+(gender||'-')+'--');
 if(citation)return citation;
 if(pos==='n'&&gender)return raw.slice(0,raw.lastIndexOf(',')).trim()+' ('+article+')';
 return raw;
}
export function lookupGlosses(book,query='',lang='es'){
 const key=searchKey(query.trim());
 return book.all.filter(x=>!key||searchKey([x.entry,x.lemma,schoolEntry(x),x.forms,x.gloss?.es,x.gloss?.va].join(' ')).includes(key))
  .map(x=>({row:x.row,entry:schoolEntry(x),meaning:x.gloss?.[lang]||''}));
}
export function addGlossaryRows(passage,rows){
 const seen=new Set(passage.glossary.map(x=>JSON.stringify([x.entry.normalize('NFC').trim(),x.meaning.normalize('NFC').trim()])));
 for(const {entry,meaning} of rows){
  if(!entry?.trim()||!meaning?.trim())continue;
  const key=JSON.stringify([entry.normalize('NFC').trim(),meaning.normalize('NFC').trim()]);
  if(seen.has(key))continue;
  passage.glossary.push({entry:entry.trim(),meaning:meaning.trim()});seen.add(key);
 }
}
export function filterTeacherEvidence(evidence,concepts,filters,byOccurrence){
 const lemma=filters.lemma?.trim().normalize('NFC');
 let rows=evidence;
 if(lemma)rows=rows.filter(e=>{
  const r=byOccurrence.get(e.originalOccurrenceId);
  return r&&morphologyStatus(r)==='documented'&&r.proposals[0].node.lemma.normalize('NFC')===lemma;
 });
 if(!filters.sameWord)return rows;
 const groups=new Map();
 for(const e of rows){
  const key=e.primary||(e.ranges.length===1?e.ranges[0]:null);
  if(!key)continue;
  const id=key.start+'-'+key.end;
  if(!groups.has(id))groups.set(id,[]);
  groups.get(id).push(e);
 }
 return [...groups.values()].filter(group=>matchGrammarConcepts(group,concepts,filters.mode)).flat();
}
