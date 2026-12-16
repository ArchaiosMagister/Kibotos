import test from 'node:test';
import assert from 'node:assert/strict';
import {consult,contrast} from '../src/eulexis.mjs';
import {storageName} from '../lexicon-core/lexicon-storage.mjs';
test('Eulexis keeps homographs, accents and exact forms separate from contextual readings',()=>{
 const rows=[{lemma:'τίς',exact:false},{lemma:'τις',exact:true},{lemma:'τίς',exact:true}];
 const readings=[{lemma:'τίς'.normalize('NFD')}];
 assert.deepEqual(contrast(rows,readings).map(x=>[x.shared,x.exact]),[[true,true],[false,true],[true,false]]);
 assert.equal(rows[0].shared,undefined);
 assert.equal(readings.length,1);
});
test('private Eulexis install is scoped and rejects unrelated files',async()=>{
 const db=app=>storageName('eulexis','https://example.org/'+app+'/lexicon-core/eulexis-worker.mjs');
 assert.notEqual(db('Kibotos'),db('Scrinium'));
 await assert.rejects(consult('import',{file:new Blob(['{}'])}),/paquete/);
});
