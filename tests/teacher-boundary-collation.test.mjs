import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.mjs';
import {sha256Text} from '../src/corpus-units.mjs';
import {buildTeacherInventory} from '../src/teacher-corpus.mjs';
import {collateTeacherInventory} from '../src/teacher-collation.mjs';
import {teacherBoundaryCandidates} from '../src/teacher-boundary-collation.mjs';
const urn='urn:cts:greekLit:tlg0540.tlg001.perseus-grc2',sha='a'.repeat(64);
async function fixture(a='ὁ λόγος καὶ θεός.',b='ἡ γυνή.'){
 const readings=[];
 for(const [i,text] of [a,b].entries()){
  const ref=String(16+i),hash=await sha256Text(text);
  readings.push({key:'lysias:'+ref,title:ref,author:'Lisias',work:'Discurso',genre:'prose',canonicalUrn:urn,canonicalRef:ref,canonicalRefs:[ref],reference:ref,scope:'translation-candidate',paragraphIndex:i,group:'Fixture',heading:'',literalMarkers:false,text,sourceAnchor:{kind:'original',paragraphNumber:i+1,start:0,end:text.length,sourceLength:text.length,sourceSha256:hash,textSha256:hash}});
 }
 const s=M.emptyState();M.importTeacherReadings(s,{schema:'kibotos/teacher-readings/v1',document:{id:'sha256:'+sha,sha256:sha,filename:'fixture.docx',bytes:100,profile:'cv-2027',redistribution:'local-only'},readings});
 const edition={source:{urn,sha256:'b'.repeat(64),edition:'Fixture',url:'https://example.invalid/fixture.xml'},license:'CC BY-SA 4.0',parts:[{ref:'16',text:'ὁ λόγος.'},{ref:'17',text:'καὶ θεός. ἡ γυνή.'}]};
 const inventory=await buildTeacherInventory(s.texts),report=await collateTeacherInventory(inventory,[edition]);
 return {inventory,edition,report};
}
test('candidate adjacent boundary shifts are anchored between strict matches and kept separate',async()=>{
 const {inventory,edition,report}=await fixture(),before=M.clone(report),b=teacherBoundaryCandidates(inventory,[edition],report);
 assert.equal(report.summary.matched,4);assert.deepEqual(report,before);
 assert.deepEqual(b.summary,{candidates:2,translationCandidates:2,crossReference:2,translationCrossReference:2,gaps:1});
 assert.deepEqual(b.gaps[0].candidates.map(p=>[p.word,p.declaredRef,p.sourceRef,p.status]),[['καὶ','16','17','boundary-proposal'],['θεός','16','17','boundary-proposal']]);
 const strict=new Set(report.rows.flatMap(r=>r.pairs.map(p=>p.occurrenceId)));assert(b.gaps[0].candidates.every(p=>!strict.has(p.occurrenceId)));
});
test('no relaxed pair from ambiguous repetitions, unanchored prefix, or non-adjacent references',async()=>{
 let {inventory,edition,report}=await fixture('ὁ λόγος καὶ καὶ θεός.');
 let b=teacherBoundaryCandidates(inventory,[edition],report);assert.deepEqual(b.gaps[0].candidates.map(p=>p.word),['θεός']);
 ({inventory,edition,report}=await fixture('καὶ θεός.','ἡ γυνή.'));
 assert.equal(teacherBoundaryCandidates(inventory,[edition],report).summary.candidates,0);
 ({inventory,edition,report}=await fixture());edition.parts.splice(1,0,{ref:'16a',text:'ἄλλος.'});
 assert.equal(teacherBoundaryCandidates(inventory,[edition],report).summary.candidates,0);
});
