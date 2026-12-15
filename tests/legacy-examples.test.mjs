import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/model.mjs';
import * as N from '../src/notebooks-model.mjs';
test('RC1 examples may be retired only after exact comparison and reference protection',()=>{
 const make=(i,text)=>M.makeText({title:'Ficha '+i,text,author:'Autor',work:'Obra',reference:String(i),origin:'library',genre:'prose',source:{urn:'urn:cts:greekLit:tlg0540.tlg001.perseus-grc2',url:'https://raw.githubusercontent.com/PerseusDL/canonical-greekLit/rev/file.xml',edition:'Fixture',license:'https://creativecommons.org/licenses/by-sa/4.0/',provider:'perseus'}});
 const examples=['ὁ λόγος.','ὁ θεός.','ἡ γυνή.','οἱ ἄνδρες.','ἡ παιδεία.','τὸ δῶρον.'].map((t,i)=>make(i,t));
 const s=M.emptyState();for(const t of examples)M.addText(s,t);
 M.updateText(s,{...examples[1],title:'Título cambiado'});
 s.exam.a=M.passage(examples[2]);M.saveVersion(s);s.exam=M.blankExam();
 s.collections.push({id:M.id(),title:'Colección',members:[examples[3].id]});
 const n=N.newNotebook('Prueba');const e=N.addNotebookEntry(n,examples[4]);N.discardEntry(n,e.id);const r=N.newRevision(n);
 const own=M.makeText({title:'Propia',text:'ἄνθρωπος.'});M.addText(s,own);
 const before=JSON.stringify(s);
 assert.deepEqual(M.legacyExampleCandidates(s,examples,[{revisions:[r]}]).map(t=>t.id),[examples[0].id,examples[5].id]);
 assert.equal(JSON.stringify(s),before);
});
