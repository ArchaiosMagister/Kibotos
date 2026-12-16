// Input: JSON output of cvReferencePassages(catalog) from the bundled TEI files.
// Only public TEI and the pinned morphology pack are used.
import fs from 'node:fs/promises';
import {words} from '../src/model.mjs';
import {prepareEulexisData} from '../lexicon-core/eulexis-data.mjs';
import '../lexicon-core/vendor/eulexis/greek-tagged.js';
const source=JSON.parse(await fs.readFile(process.argv[2],'utf8'));
const files=new Map((await prepareEulexisData(await fs.readFile(process.argv[3]))).files.map(f=>[f.path,f.text]));
const engine=await new globalThis.GreekCore(async p=>files.get(p)).init();
const corpus=[],forms={};
function segment(i,j,start,end){
 const items=source.slice(i,j+1),t=structuredClone(items[0]);
 let text=items.map(x=>x.text).join(' ');
 if(start){if(!text.includes(start))throw Error(start);text=text.slice(text.indexOf(start));}
 if(end){if(!text.includes(end))throw Error(end);text=text.slice(0,text.indexOf(end));}
 t.text=text.trim().replace('ἐκπεφεύγοιτὰς','ἐκπεφεύγοι τὰς');t.reference=items.map(x=>x.reference).filter((_,k)=>!k||k===items.length-1).join('–');
 t.title=t.author+' · '+t.work+' '+t.reference;
 delete t.id;delete t.createdAt;delete t.source.curriculumScope;
 t.source.attribution+=' Selección y cortes de Kibōtos.';
 corpus.push(t);
}
for(let i=0;i<15;i++)segment(i,i);
segment(27,27,null,'ἐν μὲν οὖν');segment(27,28,'ἐν μὲν οὖν');
for(let i=29;i<=31;i++)segment(i,i);
segment(32,33,null,'ἡ δὲ τὸ μὲν πρῶτον');
segment(33,33,'ἡ δὲ τὸ μὲν πρῶτον','κἀγὼ μὲν ἐγέλων');
segment(33,35,'κἀγὼ μὲν ἐγέλων','ἐρομένου δέ');
segment(37,37);segment(38,38,null,'ἐνθυμούμενος μὲν');
segment(38,39,'ταῦτά μου πάντα','ψεύσῃ δὲ');segment(39,41,'ψεύσῃ δὲ','κατηγόρει πρῶτον');
segment(41,41,'κατηγόρει πρῶτον','ἐπειδὴ δὲ πάντα');
segment(44,44,'ἐπειδὴ δὲ καλῶς');segment(45,45);segment(46,46,null,'ἐγὼ δʼ εἶπον');segment(46,47,'ἐγὼ δʼ εἶπον');
segment(15,16,'ἦν γάρ ποτε χρόνος');segment(17,18,null,'καὶ τἆλλα');
segment(18,19,'καὶ τἆλλα','τοὐντεῦθεν');corpus.at(-1).text=corpus.at(-1).text.replace('τὰ δὲ δέρμασιν','τὰ δὲ [θριξὶν καὶ] δέρμασιν');segment(19,19,'τοὐντεῦθεν','ἅτε δὴ οὖν');
segment(19,20,'ἅτε δὴ οὖν');segment(21,21,null,'εἰς δὲ τὸ τῆς');
segment(21,23,'εἰς δὲ τὸ τῆς','Προμηθέα δὲ');segment(23,24,'Προμηθέα δὲ','ἀπώλλυντο');
segment(24,24,'ἀπώλλυντο');segment(25,26,null,'ἐπὶ πάντας, ἔφη');segment(26,26,'ἐπὶ πάντας, ἔφη','οὕτω δή');
for(const t of corpus){
 t.text=t.text.replaceAll(' ΣΩ. ',' ').replace('φειδωλὸς καὶ','φειδωλὸς [ἀγαθὴ] καὶ').replace('ταύτην γὰρ τέχνην','ταύτην γὰρ [τὴν] τέχνην');
 t.tokens=words(t.text).filter(x=>/\p{L}/u.test(x.word));
 for(const {word} of t.tokens){
  if(forms[word])continue;
  const key=word.replace(/[ʼ᾽’]/gu,"'").replaceAll('ϐ','β').replaceAll('ϲ','σ');
  let matches=await engine.analyse(key);
  if(!matches.length&&key.endsWith("'"))matches=await engine.analyse(key.slice(0,-1));
  forms[word]=matches.flatMap(m=>m.formes.map(x=>[m.lemme,x.morpho,x.tag,x.exact]));
 }
}
console.log(corpus.length,corpus.reduce((n,t)=>n+t.tokens.length,0),Object.keys(forms).filter(k=>!forms[k].length));
await fs.writeFile(process.argv[4],JSON.stringify({corpus,forms}));
