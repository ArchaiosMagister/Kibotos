import test from 'node:test';
import assert from 'node:assert/strict';
import {ACADEMIC_ARCHIVE,ACADEMIC_MAX,validateAcademicManifest} from '../src/academic-backup.mjs';
const m=()=>({schema:ACADEMIC_ARCHIVE,createdAt:1700000000000,entries:[{path:'workspace.json',bytes:100,sha256:'a'.repeat(64)},{path:'notebooks/0001.json',bytes:200,sha256:'b'.repeat(64)}],totalBytes:300});
test('academic archive manifest: strict paths, sizes and total',()=>{
 assert.deepEqual(validateAcademicManifest(m()),m());
 for(const corrupt of [x=>x.entries[1].path='../other.json',x=>x.entries[0].sha256='invalid',x=>x.totalBytes++,x=>x.entries[0].bytes=ACADEMIC_MAX+1,x=>x.entries.push({...x.entries[1]}),x=>x.createdAt=Infinity]){
  const x=m();corrupt(x);assert.throws(()=>validateAcademicManifest(x));
 }
});
