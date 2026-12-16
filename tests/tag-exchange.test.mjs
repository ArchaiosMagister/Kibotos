import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.mjs';
import {makeTagExchange,inspectTagExchange,planTagExchange,applyTagExchange} from '../src/tag-exchange.mjs';
const date='2026-12-15T00:00:00Z';
const make=()=>{
 const s=M.emptyState(),t=M.makeText({id:'a',title:'A',text:'ὁ λόγος καὶ ὁ θεός.',tags:[{concept:'Artículo',evidence:'ὁ',start:0,end:1,reviewStatus:'teacher-ratified'}]});
 s.texts=[t];s.exam.a=M.passage(t);M.saveVersion(s);M.markUsed(s,date);return s;
};
const proposal=(t,concept,evidence,occurrence=0,extra=[])=>{
 const a=M.anchorEvidence(t.text,concept,evidence,occurrence),ranges=[{start:a.start,end:a.end,text:a.evidence},...extra].sort((a,b)=>a.start-b.start);
 return {textId:t.id,...a,ranges};
};
test('exchange preserves exact signed baseline, imports anchored proposals only as pending, is idempotent',async()=>{
 const s=make(),before=M.clone(s),t=s.texts[0],x=await makeTagExchange([t],'selected',date);
 x.proposals=[proposal(t,'Artículo','ὁ',0),proposal(t,'Artículo','ὁ',1),proposal(t,'Coordinación copulativa','καὶ')];
 const b=await inspectTagExchange(x),plan=planTagExchange(s.texts,b);
 assert.deepEqual([plan.added,plan.existing,plan.conflicts],[2,1,0]);
 const result=applyTagExchange(s,b,plan.rows.filter(r=>r.status==='add').map(r=>r.key));
 assert.deepEqual(s,before);assert.equal(result.added,2);assert.deepEqual(result.state.texts[0].tags[0],t.tags[0]);
 assert(result.state.texts[0].tags.slice(1).every(tag=>M.grammarTagState(tag)==='pending'&&tag.provenance.baseSha256===b.base.sha256));
 assert.equal(result.state.texts[0].tags[1].start,t.text.lastIndexOf('ὁ'));
 for(const k of ['exam','versions','uses','collections','pauDocuments'])assert.deepEqual(result.state[k],before[k]);
 assert.deepEqual([planTagExchange(result.state.texts,b).added,planTagExchange(result.state.texts,b).existing],[0,3]);
});
test('exchange rejects modified base, unknown concept, repeated proposals, spoofed ratification or wrong anchor',async()=>{
 const t=make().texts[0],x=await makeTagExchange([t],'filtered',date),p=proposal(t,'Artículo','ὁ',1);
 const bad=M.clone(x);bad.base.texts[0].title='Alteración';await assert.rejects(inspectTagExchange(bad),/huella de la copia/);
 for(const proposals of [[{...p,concept:'Inventado'}],[{...p,start:0}],[{...p,reviewStatus:'teacher-ratified'}],[p,p],[{...p,textId:'other'}],[{...p,ranges:[{start:0,end:1,text:'ὁ'}]}]]){
  await assert.rejects(inspectTagExchange({...x,proposals}));
 }
});
test('exchange detects stale source and prior decisions while allowing independent additions',async()=>{
 const s=make(),t=s.texts[0],x=await makeTagExchange([t],'all',date);
 x.proposals=[proposal(t,'Artículo','ὁ',1)];
 const b=await inspectTagExchange(x),key=planTagExchange(s.texts,b).rows[0].key;
 const removed=M.clone(s);removed.texts[0].tags=[];
 assert.equal(planTagExchange(removed.texts,b).conflicts,1);assert.throws(()=>applyTagExchange(removed,b,[key]),/ya no puede/);
 const renamed=M.clone(s);renamed.texts[0].title='Otro título';assert.equal(planTagExchange(renamed.texts,b).conflicts,1);
 assert.equal(planTagExchange([],b).conflicts,1);
 const added=M.clone(s);added.texts[0].tags.push({...M.anchorEvidence(t.text,'Coordinación copulativa','καὶ',0),reviewStatus:'teacher-ratified'});
 assert.equal(planTagExchange(added.texts,b).added,1);
 assert.equal(applyTagExchange(added,b,[key]).state.texts[0].tags.length,3);
});
