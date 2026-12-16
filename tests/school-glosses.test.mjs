import test from 'node:test';
import assert from 'node:assert/strict';
import {historicalVocabulary,schoolEntry,schoolCitation,lookupGlosses,addGlossaryRows,filterTeacherEvidence} from '../src/grammar-search.mjs';
import {blankExam,makeText,passage} from '../src/model.mjs';
import {newNotebook,addNotebookEntry} from '../src/notebooks-model.mjs';
import {documentXML,notebookDocumentXML} from '../src/export-docx.mjs';
const source={schema:'kibotos/vocabulary-2020-21/v1',items:[{row:2,entry:'πόλις, εως, ἡ',category:'sust',refs:['1','',''],forms:'πόλεις',frequency:2,gloss:{es:'ciudad',va:'ciutat'}}],supplement:[{lemma:'ὁ',tag:'l',gloss:{es:'el, la',va:'el, la'}}]};
test('literal inventory and supplement have distinct provenance and search both languages',()=>{
 const original=structuredClone(source),book=historicalVocabulary(source);
 assert.equal(book.items.length,1);assert.equal(book.supplement.length,1);
 assert.equal(book.lookup('ὁ','l-s---mn-')[0].supplement,true);
 assert.deepEqual(book.lookup('ὁ','p-s---mn-'),[]);
 assert.deepEqual(lookupGlosses(book,'ciutat','es'),[{entry:'πόλις, πόλεως (ἡ)',meaning:'ciudad',row:2}]);
 assert.equal(lookupGlosses(book,'πόλεις','va')[0].meaning,'ciutat');
 assert.deepEqual(source,original);
 assert.throws(()=>historicalVocabulary({...source,supplement:[...source.supplement,...source.supplement]}));
 assert.throws(()=>historicalVocabulary({...source,items:[{...source.items[0],gloss:{es:'ciudad'}}]}));
});
test('school corrections retain the original citation and respect morphology',()=>{
 for(const [entry,correct] of [['μέλι, ιτος, ἡ','μέλι, μέλιτος (τό)'],['ἀριθμός, οῦ, τό','ἀριθμός, ἀριθμοῦ (ὁ)'],['μέγας, μεγάλη, μέγαν','μέγας, μεγάλη, μέγα'],['γαστήρ, τρός, ὁ','γαστήρ, γαστρός (ἡ)']]){
  const item={entry};assert.equal(schoolEntry(item),correct);assert.equal(item.entry,entry);
 }
 assert.equal(schoolCitation('ταχύς','a-s---mn-'),'ταχύς, ταχεῖα, ταχύ');
 assert.equal(schoolCitation('ἀκριβής','a-s---fn-'),'ἀκριβής, ἀκριβές');
 assert.equal(schoolCitation('πατήρ','n-s---fn-'),null);
});
test('same-word filters intersect primary anchors before matching exact lemma',()=>{
 const tags=['Artículo','Acusativo'],e=(concept,start)=>({concept,primary:{start,end:start+1},originalOccurrenceId:start});
 const rows=[e(tags[0],1),e(tags[1],2),e(tags[1],1)];
 const byId=new Map([[1,{proposals:[{node:{lemma:'ὁ',postag:'l-s---ma-'}}]}]]);
 const options={sameWord:true,mode:'all'};
 assert.deepEqual(filterTeacherEvidence(rows.slice(0,2),tags,options,byId),[]);
 assert.deepEqual(filterTeacherEvidence(rows,tags,{...options,lemma:'ὁ'.normalize('NFD')},byId),[rows[0],rows[2]]);
 assert.deepEqual(filterTeacherEvidence(rows,tags,{...options,lemma:'ὅ'},byId),[]);
});
test('only chosen glosses enter independent exam and notebook exports',()=>{
 const book=historicalVocabulary(source),t=makeText({title:'Ficha',text:'ἡ πόλις.'});
 const e=blankExam('greek2','va'),n=newNotebook('Prova','greek2','va');
 e.a=passage(t);e.b=passage(t);e.type='review';const x=addNotebookEntry(n,t);
 const selected=lookupGlosses(book,'ciudad','va');
 for(const p of [e.a,x.passage])addGlossaryRows(p,[...selected,...selected]);
 assert.equal(e.a.glossary.length,1);assert.equal(e.b.glossary.length,0);
 const xml=documentXML(e);assert.match(xml,/Grec II · Repàs/);assert.match(xml,/Text A · Ficha/);
 for(const doc of [xml,notebookDocumentXML(n)]){
  assert.match(doc,/πόλις, πόλεως \(ἡ\): ciutat/);assert.doesNotMatch(doc,/ciudad|el, la|Suplemento/);
 }
});
