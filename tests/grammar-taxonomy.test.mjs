import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {TAGS} from '../src/model.mjs';
const t=JSON.parse(fs.readFileSync(new URL('../data/grammar-taxonomy.json',import.meta.url),'utf8'));
test('taxonomía provisional completa sin duplicados',()=>{const concepts=t.categories.flatMap(x=>x.concepts);assert.equal(new Set(concepts).size,concepts.length);assert.deepEqual([...concepts].sort(),[...TAGS].sort());assert.equal(t.status,'provisional-unratified');});
