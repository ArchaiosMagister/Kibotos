import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.mjs';
import {makeBankPartial,inspectBankPartial,planBankPartial,applyBankPartial,canonicalBankJson} from '../src/bank-partial.mjs';
const own=(id,text,title=id)=>M.makeText({id,title,text});
const library=(id,text,reference)=>M.makeText({id,title:id,text,origin:'library',author:'Platón',work:'Protágoras',reference,source:{urn:'urn:cts:greekLit:tlg0059.tlg022.perseus-grc2',url:'https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/master/data/tlg0059/tlg022/tlg0059.tlg022.perseus-grc2.xml',license:'CC BY-SA 3.0',edition:'Perseus'}});
test('partial bank exact payload, text fingerprints and canonical object order',async()=>{
 const a=own('a','ὁ λόγος.'),b=own('b','ἡ γυνή.');b.tags=[{concept:'Artículo',evidence:'ἡ',start:0,end:1,reviewStatus:'teacher-ratified'}];b.extra={b:2,a:1};
 const rows=[a,b],bundle=await makeBankPartial(rows,'filtered','2026-12-15T00:00:00Z'),copy=await inspectBankPartial(JSON.parse(JSON.stringify(bundle)));
 assert.deepEqual(copy.texts,rows);assert.equal(copy.scope,'filtered');assert.equal(copy.textHashes[1].id,'b');
 const reordered={...copy,texts:copy.texts.map(t=>Object.fromEntries(Object.entries(t).reverse()))};assert.equal(canonicalBankJson(await inspectBankPartial(reordered)),canonicalBankJson(bundle));
 const modified=M.clone(copy);modified.texts[1].title='Cambio';await assert.rejects(inspectBankPartial(modified),/huella de la copia/);
 const textChanged=M.clone(copy);textChanged.texts[0].text='ὁ θεός.';await assert.rejects(inspectBankPartial(textChanged),/Texto alterado/);
 await assert.rejects(makeBankPartial([a,a]),/Identificador repetido/);
});
test('partial import is additive, preserves exact local documents and distinguishes witnesses',async()=>{
 const s=M.emptyState(),a=own('a','ὁ λόγος.'),x=library('x','ἡ γυνή.','320c');s.texts=[a,x];s.exam.a=M.passage(a);M.saveVersion(s);M.markUsed(s,'2026-12-14T12:00:00Z');
 s.collections.push({id:'c',title:'Conservar',members:['a','x']});
 const before=M.clone(s),same=M.clone(a),colliding={...M.clone(x),title:'Título cambiado'},literal=own('other','ὁ λόγος.'),doc=library('other-doc','ἡ γυνή.','320c'),independent=library('independent','ἡ γυνή.','321a'),fresh=own('new','οἱ μαθηταί.');
 const bundle=await inspectBankPartial(await makeBankPartial([same,colliding,literal,doc,independent,fresh]));
 const plan=planBankPartial(s.texts,bundle.texts);assert.deepEqual([plan.added,plan.existing,plan.conflicts],[2,1,3]);
 assert.throws(()=>applyBankPartial(s,bundle,['x']),/conflicto/);
 const result=applyBankPartial(s,bundle,['new','independent']);assert.equal(result.added,2);assert.deepEqual(result.state.texts,[...before.texts,independent,fresh]);
 assert.deepEqual(s,before);for(const field of ['exam','versions','uses','collections','pauDocuments'])assert.deepEqual(result.state[field],before[field]);
 const again=planBankPartial(result.state.texts,bundle.texts);assert.equal(again.added,0);assert.equal(again.existing,3);
 assert.throws(()=>applyBankPartial(result.state,bundle,['new']),/conflicto/);
});
