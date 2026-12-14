import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const x=JSON.parse(await readFile(new URL('../data/pau/cv-archive-inventory.json',import.meta.url)));
test('historical inventory is not an exam archive and preserves three 2025 sessions',()=>{
 assert.equal(x.records.length,35);assert.equal(new Set(x.records.map(r=>r.id)).size,35);
 assert.deepEqual(x.records.filter(r=>r.year===2025).map(r=>r.session),['ordinary','extraordinary','extra-dana']);
 assert.equal(x.records.filter(r=>r.examLink).length,8);
 assert.equal(x.records.filter(r=>r.sha256).length,2);
 assert.equal(x.records.find(r=>r.id==='cv-2020-ordinary').month,'Julio');
 assert.equal(x.records.find(r=>r.id==='cv-2020-extraordinary').month,'Septiembre');
 assert.equal(x.records.filter(r=>r.year===2010&&r.discovery==='secondary-index-only').length,2);
 assert(x.records.every(r=>!('text' in r)&&!('passages' in r)));
});
