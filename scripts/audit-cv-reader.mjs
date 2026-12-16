// Local verification with private inputs. Emit aggregate counts only.
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import * as M from '../src/model.mjs';
import {verifyTeacherBundle} from '../src/teacher-readings.mjs';
import {buildTeacherInventory} from '../src/teacher-corpus.mjs';
import {historicalVocabulary,schoolEntry,verifyCVPackage,inspectCVPackage,readerProposals,makeWordReader} from '../src/grammar-search.mjs';
import {prepareEulexisData} from '../lexicon-core/eulexis-data.mjs';
import '../lexicon-core/vendor/eulexis/greek-tagged.js';
import {contrast} from '../src/eulexis.mjs';
const {CV_FILE,EULEXIS_FILE}=process.env;
if(!CV_FILE||!EULEXIS_FILE)throw Error('Indica CV_FILE y EULEXIS_FILE mediante rutas locales.');
const data=JSON.parse(await fs.readFile(CV_FILE,'utf8')),state=M.emptyState();
M.importTeacherReadings(state,await verifyTeacherBundle(await verifyCVPackage(data)));
const inventory=await buildTeacherInventory(state.texts);
const coverage=await inspectCVPackage(data,inventory);
const book=historicalVocabulary(data.vocabulary);
const bilingual=data.schema==='kibotos/cv-2027/v2';
let withGloss=0;
if(bilingual){
 assert.equal(book.items.length,587);
 assert.equal(book.supplement.length,164);
 for(const x of book.all)assert(x.gloss.es&&x.gloss.va&&schoolEntry(x).trim());
}
const overlay=readerProposals(data.proposals,inventory);
const pack=await prepareEulexisData(await fs.readFile(EULEXIS_FILE));
const files=new Map(pack.files.map(f=>[f.path,f.text]));
const engine=await new globalThis.GreekCore(async path=>files.get(path)).init();
const syntax={},comparison={},seen=new Set();
let reverseLinks=0,lemmaQueries=0,passages=0;
for(const projection of inventory.projections.filter(x=>x.translation)){
 passages++;
 const text=state.texts.find(t=>t.id===projection.textId);
 const read=makeWordReader(state.texts,text,inventory,data.analysis.runs,overlay);
 for(const token of projection.tokens){
  const r=read(token);
  for(const edge of r.links){
   assert(read(edge.target).dependents.some(e=>e.target.start===token.start&&e.relation===edge.relation));
   reverseLinks++;
  }
  assert.equal(new Set([token.start,...r.chain.map(e=>e.target.start)]).size,r.chain.length+1);
  if(seen.has(token.occurrenceId))continue;
  seen.add(token.occurrenceId);
  const kind=r.supplement?'private':r.syntax;
  syntax[kind]=(syntax[kind]||0)+1;
  const readings=r.supplement?[r.supplement]:r.readings;
  assert.equal(readings.length,1);
  if(book.lookup(readings[0].lemma,readings[0].postag).some(x=>x.gloss?.es&&x.gloss?.va))withGloss++;
  const candidates=await engine.analyse(token.word.replaceAll('ϐ','β').replaceAll('ϲ','σ'));
  const ranked=contrast(candidates.map(x=>({lemma:x.lemme,readings:x.formes,exact:x.exact})),readings);
  const match=ranked[0]?.readings[0]?.match||'missing';
  comparison[match]=(comparison[match]||0)+1;
  if(!ranked.length&&(await engine.analyse(readings[0].lemma)).length)lemmaQueries++;
 }
}
assert.equal(seen.size,coverage.total);
if(bilingual)assert.equal(withGloss,coverage.total);
console.log(JSON.stringify({passages,coverage,withGloss,syntax,reverseLinks,comparison,lemmaQueries},null,2));
