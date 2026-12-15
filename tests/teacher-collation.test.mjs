import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.mjs';
import {sha256Text} from '../src/corpus-units.mjs';
import {buildTeacherInventory} from '../src/teacher-corpus.mjs';
import {collateTeacherInventory} from '../src/teacher-collation.mjs';
const docSha='a'.repeat(64),editionSha='b'.repeat(64),lysias='urn:cts:greekLit:tlg0540.tlg001.perseus-grc2',plato='urn:cts:greekLit:tlg0059.tlg022.perseus-grc2';
async function make(urn,key,refs,paragraph,text,scope='translation-candidate'){
 const hash=await sha256Text(text),author=urn===lysias?'Lisias':'Platón';
 return {key,title:key,author,work:'Obra',genre:'prose',canonicalUrn:urn,canonicalRef:refs[0],canonicalRefs:refs,reference:refs.join('–'),group:'Docente',heading:'',literalMarkers:true,text,scope,paragraphIndex:paragraph-1,sourceAnchor:{kind:'original',paragraphNumber:paragraph,start:0,end:text.length,sourceLength:text.length,sourceSha256:hash,textSha256:hash}};
}
async function fixture(){
 const readings=[await make(lysias,'lysias:17',['17'],1,'[17] ὁ λόγος.'),await make(lysias,'lysias:17-bis',['17'],2,'[17 bis] ἡ γυνή.','context-with-translation'),await make(plato,'protagoras:320c',['320c','320d'],3,'[320c] ὁ θεός. [320d] ὁ λόγος.')];
 const s=M.emptyState();M.importTeacherReadings(s,{schema:'kibotos/teacher-readings/v1',document:{id:'sha256:'+docSha,sha256:docSha,filename:'fixture.docx',bytes:100,profile:'cv-2027',redistribution:'local-only'},readings});
 const source=urn=>({urn,sha256:editionSha,edition:'Fixture',url:'https://example.invalid/fixture.xml'});
 const data=[{source:source(lysias),license:'CC BY-SA 4.0',parts:[{ref:'17',text:'ὁ λόγος ἡ γυνή.'}]},{source:source(plato),license:'CC BY-SA 4.0',parts:[{ref:'320c',text:'ὁ θεός.'},{ref:'320d',text:'ὁ λόγος.'}]}];
 return {s,data};
}
test('collation uses shared canonical components and original token identities; reference markers bind multisection text',async()=>{
 const {s,data}=await fixture(),i=await buildTeacherInventory(s.texts),c=await collateTeacherInventory(i,data);
 assert.equal(c.rows.length,2);assert.equal(c.summary.originals,3);assert.equal(c.summary.local,8);assert.equal(c.summary.remote,8);assert.equal(c.summary.literal,8);assert.equal(c.summary.translation,6);assert.equal(c.summary.matchedTranslation,6);
 assert.equal(new Set(c.rows.flatMap(r=>r.pairs.map(p=>p.occurrenceId))).size,8);
 assert.deepEqual(c.rows[0].refs,['17']);assert.equal(c.rows[0].records.length,2);
 assert.deepEqual(c.rows[1].pairs.map(p=>p.ref),['320c','320c','320d','320d']);
 assert(c.rows.every(r=>r.status==='complete'));
 const after=M.clone(data);after[1].parts[0].text='ὁ λόγος.';after[1].parts[1].text='ὁ θεός.';
 const altered=await collateTeacherInventory(i,after);assert.equal(altered.summary.matched,6);assert.equal(altered.summary.unmatchedLocal,2);assert.equal(altered.summary.unmatchedRemote,2);
 assert.deepEqual(altered.rows[1].pairs.map(p=>p.word),['ὁ','ὁ']);
});
test('collation does not force repetitions, guess missing refs, or treat normalization as literal',async()=>{
 const {s,data}=await fixture(),i=await buildTeacherInventory(s.texts);
 data[0].parts[0].text='ὁ ὁ λόγος ἡ γυνή.';const repeat=await collateTeacherInventory(i,data);
 assert.equal(repeat.rows[0].counts.matched,3);assert.equal(repeat.rows[0].counts.unmatchedLocal,1);
 data[0].parts[0].text='Ὁ λόγος ἡ γυνή.';const v=await collateTeacherInventory(i,data);
 assert.equal(v.rows[0].counts.caseVariant,1);assert.equal(v.rows[0].counts.normalized,1);
 data[1].parts.pop();const missing=await collateTeacherInventory(i,data);
 assert(missing.issues.some(x=>x.reason==='missing-library-reference'));assert.equal(missing.rows.length,1);
});
