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
test('contrast keeps analyses separate, with syncretism, voice, accents and unknowns',()=>{
 const rows=[{lemma:'λύω',exact:true,readings:['aor ind act 3rd sg','pres ind act 1st sg','aor ind act 1st sg','aor ind act 1st sg unknown'].map(tag=>({tag,exact:true}))}];
 const [result]=contrast(rows,[{lemma:'λύω',postag:'v1saia---'}]);
 assert.deepEqual(result.readings.map(r=>r.match),['compatible','partial','different','different']);
 assert.equal(rows[0].readings[0].match,undefined);
 const match=(tag,postag)=>contrast([{lemma:'τίς',readings:[{tag}]}],[{lemma:'τὶς',postag}])[0].readings[0].match;
 assert.equal(match('masc/fem nom sg','p-s---fn-'),'compatible');
 assert.equal(match('masc/fem nom sg','p-s---na-'),'different');
 assert.equal(match('pres ind mp 3rd sg','v3spip---'),'compatible');
 assert.equal(match('pres ind mp 3rd sg','v3spia---'),'different');
 assert.equal(match('nom sg','n-s---mn-'),'partial');
 assert.equal(match('pres ind act 1st sg','n-s---mn-'),'different');
 assert.equal(match('masc nom sg','v-sppamn-'),'partial');
});
test('a particle versus conjunction is a partial comparison, not a confirmed match',()=>{
 const [c]=contrast([{lemma:'δέ',readings:[{tag:'indeclform (particle)',exact:true}]}],[{lemma:'δέ',postag:'c--------'}]);
 assert.equal(c.readings[0].match,'partial');
});
