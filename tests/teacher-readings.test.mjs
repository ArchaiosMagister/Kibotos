import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.mjs';
const sha='a'.repeat(64),urn='urn:cts:greekLit:tlg0540.tlg001.perseus-grc2';
const fixture=()=>({schema:'kibotos/teacher-readings/v1',document:{id:'sha256:'+sha,sha256:sha,filename:'fixture.docx',bytes:100,profile:'cv-2027',redistribution:'local-only'},readings:['translation-candidate','context-with-translation','mixed-context-and-reading'].map((scope,i)=>({key:'lysias:'+(6+i),title:'Ejemplo '+i,author:'Lisias',work:'Discurso',reference:String(6+i),text:'ὁ λόγος.',genre:'prose',canonicalUrn:urn,canonicalRef:String(6+i),scope,paragraphIndex:i,group:'p'+i,heading:'',literalMarkers:false}))});
test('private readings preserve independent witnesses, scope and ids',()=>{
 const s=M.emptyState();M.addText(s,M.makeText({title:'Otro',text:'ὁ λόγος.'}));const b=fixture();
 assert.deepEqual(M.importTeacherReadings(s,b),{added:3,existing:0,candidates:1,context:1,mixed:1});
 assert.equal(s.texts.length,4);assert.deepEqual(s.texts.slice(1).map(M.isTranslationEligible),[true,false,false]);
 const ids=s.texts.map(t=>t.id);const t=M.clone(s.texts[1]);t.title='Revisado';t.difficulty='B';M.updateText(s,t);
 assert.equal(M.importTeacherReadings(s,b).existing,3);assert.deepEqual(s.texts.map(t=>t.id),ids);assert.equal(s.texts[1].title,'Revisado');
 assert.throws(()=>M.updateText(s,{...t,text:'ἄλλος λόγος.'}));assert.throws(()=>M.updateText(s,{...t,teacherReading:{...t.teacherReading,scope:'context-with-translation'}}));
 const copy=JSON.stringify(s);b.readings[2].text='ἄλλος λόγος.';assert.throws(()=>M.importTeacherReadings(s,b));assert.equal(JSON.stringify(s),copy);
});
test('invalid references, repeated keys and absent private source rejected atomically',()=>{
 const s=M.emptyState(),b=fixture();b.readings[1].canonicalRef='99';assert.throws(()=>M.importTeacherReadings(s,b));assert.equal(s.texts.length,0);
 const c=fixture();c.readings[1].key=c.readings[0].key;assert.throws(()=>M.importTeacherReadings(s,c));assert.throws(()=>M.makeText({origin:'teacher',title:'Inválido',text:'λόγος'}));
});

import {verifyTeacherBundle,teacherCorpusGroups} from '../src/teacher-readings.mjs';
import {sha256Text} from '../src/corpus-units.mjs';
test('K07 exact teacher originals, canonical references and anchored translation extract',async()=>{
 const b=fixture(),original=b.readings[2];b.readings=[original];original.key='lysias:16';original.canonicalRef='16';original.reference='16';original.canonicalRefs=['16'];original.text='[16] [ὁ λόγος.] ἡ γυνή.';original.paragraphIndex=880;
 const hash=await sha256Text(original.text),start=original.text.indexOf('ἡ γυνή.');
 original.sourceAnchor={kind:'original',paragraphNumber:881,start:0,end:original.text.length,sourceLength:original.text.length,sourceSha256:hash,textSha256:hash};
 const suffix={...M.clone(original),key:'lysias:16:translation',scope:'translation-candidate',text:original.text.slice(start),sourceAnchor:{...original.sourceAnchor,kind:'extract',start,parentKey:original.key,textSha256:await sha256Text(original.text.slice(start))}};
 b.readings.push(suffix);const verified=await verifyTeacherBundle(b),s=M.emptyState();
 assert.equal(M.importTeacherReadings(s,verified).added,2);assert.deepEqual(s.texts.map(M.isTranslationEligible),[false,true]);
 assert.deepEqual(s.texts[1].teacherReading.sourceAnchor,suffix.sourceAnchor);
 assert.equal(teacherCorpusGroups(s.texts)[0].originals,1);assert.equal(teacherCorpusGroups(s.texts)[0].extracts,1);assert.equal(teacherCorpusGroups(s.texts)[0].candidates,1);
 assert.equal(M.importTeacherReadings(s,verified).existing,2);
 const bad=M.clone(b);bad.readings[1].text='ἡ γυνή!';await assert.rejects(verifyTeacherBundle(bad),/extracto no coincide/);
 const forged=M.clone(b);forged.readings[0].sourceAnchor.sourceSha256=forged.readings[0].sourceAnchor.textSha256='b'.repeat(64);forged.readings[1].sourceAnchor.sourceSha256='b'.repeat(64);await assert.rejects(verifyTeacherBundle(forged),/Huella literal/);
 const lone=M.clone(b);lone.readings.shift();await assert.rejects(verifyTeacherBundle(lone),/extracto no coincide/);
 const duplicate=M.clone(b);duplicate.readings.push({...M.clone(original),key:'lysias:16-other'});await assert.rejects(verifyTeacherBundle(duplicate),/Párrafo original duplicado/);
});
