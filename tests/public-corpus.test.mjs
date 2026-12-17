import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makeText,words,addText,emptyState} from '../src/model.mjs';
test('43 public passages, Greek only, aligned weighted readings and acyclic syntax',()=>{
 const rows=JSON.parse(readFileSync('data/greek-corpus.json')),bank=emptyState();
 assert.equal(rows.length,43);
 assert.deepEqual([...new Set(rows.map(t=>t.work))].map(w=>rows.filter(t=>t.work===w).length),[15,17,11]);
 for(const {analysis,...t} of rows){
  addText(bank,makeText(t));assert.equal(t.origin,'library');
  assert.doesNotMatch(t.text,/[a-zA-Z]|ΣΩ\.|ἐκπεφεύγοιτὰς/);
  const tokens=words(t.text);assert.equal(tokens.length,analysis.length);
  analysis.forEach(({m,h,r,p,other},i)=>{
   assert(other.every(([j,rel,weight])=>j!==i&&j!==h&&(j===-1||analysis[j])&&rel&&weight>0&&weight<=1));
   assert(m.length&&m.every(([lemma,tag,w])=>lemma&&tag.length===9&&w>=0&&w<=1));
   assert(Math.abs(m.reduce((n,x)=>n+x[2],0)-1)<.001);
   assert.equal(h===-1,r==='root');assert(p>=0&&p<=1);
   const seen=new Set();
   for(let j=i;j!==-1;j=analysis[j].h){assert(!seen.has(j)&&analysis[j]);seen.add(j);}
  });
 }
});
test('Epítome 7.4–5: adjective agreement and the Cyclops clause survive regeneration',()=>{
 const rows=JSON.parse(readFileSync('data/greek-corpus.json'));
 for(const [ref,form,head,tag] of [['7.4','ὑπερμεγέθης','ἀνὴρ','a-s---mn-'],['7.5','ὑπερμεγέθη','πέτρον','a-s---ma-']]){
  const t=rows.find(x=>x.reference===ref),tokens=words(t.text).map(x=>x.word);
  const a=t.analysis[tokens.indexOf(form)];
  assert.deepEqual(a.m,[['ὑπερμεγέθης',tag,1]]);
  assert.equal(a.contextual,true);assert.equal(a.r,'amod');assert.equal(tokens[a.h],head);
  if(ref==='7.5'){
   const stone=t.analysis[a.h];assert.equal(stone.r,'obj');assert.equal(tokens[stone.h],'προσέθηκε');
   assert.equal(t.analysis[tokens.indexOf('θύρᾳ')].m[0][1],'n-s---fd-');
  }
 }
});
