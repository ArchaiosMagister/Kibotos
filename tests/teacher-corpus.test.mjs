import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.mjs';
import {sha256Text,createCorpusUnit,corpusTokens} from '../src/corpus-units.mjs';
import {validateCorpusUnit,unitVersionKey,prepareAnalysisJob} from '../src/analysis-records.mjs';
import {validateAnalysisBackup,BACKUP_SCHEMA} from '../src/analysis-backup.mjs';
import {buildTeacherInventory,searchTeacherForms,teacherConcordance,TEACHER_LAYER} from '../src/teacher-corpus.mjs';
const sha='a'.repeat(64),urn='urn:cts:greekLit:tlg0540.tlg001.perseus-grc2';
async function fixture(){
 const common={author:'Lisias',work:'Discurso',genre:'prose',canonicalUrn:urn,group:'Docente',heading:'Pasaje',literalMarkers:true};
 async function original(key,ref,paragraphNumber,text,title,scope){
  const hash=await sha256Text(text);return {...common,key,canonicalRef:ref,canonicalRefs:[ref],reference:ref,title,text,scope,paragraphIndex:paragraphNumber-1,sourceAnchor:{kind:'original',paragraphNumber,start:0,end:text.length,sourceLength:text.length,sourceSha256:hash,textSha256:hash}};
 }
 const mixed=await original('lysias:16','16',881,'[16] [ὁ λόγος.] ὁ θεός.','Mixto','mixed-context-and-reading');
 const start=mixed.text.lastIndexOf('ὁ'),text=mixed.text.slice(start),extract={...M.clone(mixed),key:'lysias:16:translation',title:'Extracto',text,scope:'translation-candidate',sourceAnchor:{...mixed.sourceAnchor,kind:'extract',start,parentKey:mixed.key,textSha256:await sha256Text(text)}};
 const other=await original('lysias:17','17',883,'[17] ἡ γυνή.','Lectura','translation-candidate');
 const bis=await original('lysias:17-bis','17',888,'[17 bis] ὁ λόγος.','Contexto','context-with-translation');
 const b={schema:'kibotos/teacher-readings/v1',document:{id:'sha256:'+sha,sha256:sha,filename:'fixture.docx',bytes:100,profile:'cv-2027',redistribution:'local-only'},readings:[mixed,extract,other,bis]};
 const s=M.emptyState();M.importTeacherReadings(s,b);return s;
}
test('original occurrences are unique and extracts map to exact original offsets without double counting',async()=>{
 const s=await fixture(),i=await buildTeacherInventory(s.texts);
 assert.deepEqual(i.counts,{originals:3,translationPassages:2,occurrences:8,translationOccurrences:4,forms:5,translationForms:4});
 assert(i.units.every(u=>u.layer===TEACHER_LAYER&&u.editionSha256===sha));assert.equal(new Set(i.units.map(unitVersionKey)).size,3);
 const original=i.records[0],p=i.projections.find(x=>x.kind==='extract');
 assert.equal(p.originalId,original.textId);assert.equal(p.tokens[0].occurrenceId,original.occurrences[2].id);assert.equal(p.tokens[0].start,0);
 assert.equal(p.tokens[0].originalStart,s.texts[0].text.lastIndexOf('ὁ'));
 const f=i.forms.find(x=>x.form==='ὁ');assert.equal(f.count,3);assert.equal(f.translationCount,1);
 assert.equal(teacherConcordance(i,'ὁ').length,1);assert.equal(teacherConcordance(i,'ὁ',{translationOnly:false}).length,3);
 for(const c of teacherConcordance(i,'ὁ',{translationOnly:false}))assert.equal(c.text.slice(c.start,c.end),c.word);
 assert.equal(searchTeacherForms(i,{query:'λόγος'}).total,0);assert.equal(searchTeacherForms(i,{query:'λόγος',translationOnly:false}).total,1);
 assert.deepEqual((await buildTeacherInventory([...s.texts].reverse())).records,i.records);
 // Changing pedagogical title/tag metadata does not change the unit or occurrence identities.
 const changed=M.clone(s.texts);changed[0].title='Otro título';changed[0].tags=[M.anchorEvidence(changed[0].text,'Artículo','ὁ',0)];
 assert.deepEqual((await buildTeacherInventory(changed)).units,i.units);
 const backup=await validateAnalysisBackup({schema:BACKUP_SCHEMA,createdAt:1,units:await Promise.all(i.units.map(validateCorpusUnit)),jobs:[],runs:[],reviews:[]});
 assert.equal(backup.units.length,3);assert.equal(backup.units[0].id,original.unitId);
 const library=await createCorpusUnit({urn,sha256:sha},'lysias:16','main',s.texts[0].text);assert.notEqual(unitVersionKey(library),original.unitId);
});
test('unanchored old records and missing originals are explicitly excluded; corrupted and cut extracts fail',async()=>{
 const s=await fixture(),old=M.clone(s.texts[2]);old.id='old';delete old.teacherReading.sourceAnchor;
 old.teacherReading.key='lysias:18';old.teacherReading.canonicalRef='18';old.teacherReading.canonicalRefs=['18'];
 let i=await buildTeacherInventory([s.texts[1],s.texts[3],old]);
 assert.deepEqual(i.issues.map(x=>x.reason).sort(),['missing-original','unanchored-legacy']);assert.equal(i.counts.originals,1);assert.equal(i.counts.translationOccurrences,0);
 const bad=M.clone(s.texts);bad[0].text=bad[0].text.replace('λόγος','λόγον');await assert.rejects(buildTeacherInventory(bad),/huella/);
 const cut=M.clone(s.texts),a=cut[1].teacherReading.sourceAnchor;a.start+=1;cut[1].text=cut[1].text.slice(1);a.textSha256=await sha256Text(cut[1].text);
 // Cut within θεός rather than between tokens.
 a.start+=2;cut[1].text=cut[1].text.slice(2);a.textSha256=await sha256Text(cut[1].text);
 await assert.rejects(buildTeacherInventory(cut),/corta una ocurrencia/);
});
