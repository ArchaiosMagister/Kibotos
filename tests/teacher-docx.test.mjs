import test from 'node:test';
import assert from 'node:assert/strict';
import {deflateRawSync} from 'node:zlib';
import * as M from '../src/model.mjs';
import * as N from '../src/notebooks-model.mjs';
import {docxDirectory,readDocxParts,crc32,DOCX_MAX_XML} from '../src/docx-zip.mjs';
import {parseParagraphSelection,parseDocxGlossary,selectDocxPassage,makeDocxReading} from '../src/teacher-docx.mjs';
// Minimal real ZIP headers; test stored and deflated parts without external deps.
function zip(parts,method=8){
 const local=[],central=[];let offset=0;
 for(const [name,text] of parts){
  const n=Buffer.from(name),raw=Buffer.from(text),payload=method===8?deflateRawSync(raw):raw,c=crc32(raw),h=Buffer.alloc(30),d=Buffer.alloc(46);
  h.writeUInt32LE(0x04034b50,0);h.writeUInt16LE(20,4);h.writeUInt16LE(method,8);h.writeUInt32LE(c,14);h.writeUInt32LE(payload.length,18);h.writeUInt32LE(raw.length,22);h.writeUInt16LE(n.length,26);
  d.writeUInt32LE(0x02014b50,0);d.writeUInt16LE(20,4);d.writeUInt16LE(20,6);d.writeUInt16LE(method,10);d.writeUInt32LE(c,16);d.writeUInt32LE(payload.length,20);d.writeUInt32LE(raw.length,24);d.writeUInt16LE(n.length,28);d.writeUInt32LE(offset,42);
  local.push(h,n,payload);central.push(d,n);offset+=h.length+n.length+payload.length;
 }
 const directory=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(parts.length,8);end.writeUInt16LE(parts.length,10);end.writeUInt32LE(directory.length,12);end.writeUInt32LE(offset,16);
 return Buffer.concat([...local,directory,end]);
}
const parts=[['[Content_Types].xml','<Types/>'],['word/document.xml','<p>ὁ λόγος</p>'],['word/styles.xml','<styles/>']];
test('bounded OOXML ZIP parts: stored, deflated, CRC, duplicate and macro rejection',async()=>{
 for(const method of [0,8])assert.deepEqual(await readDocxParts(zip(parts,method)),Object.fromEntries(parts));
 const bad=zip(parts,0),e=docxDirectory(bad).get('word/document.xml');e.payload[0]^=1;await assert.rejects(readDocxParts(bad),/CRC/);
 assert.throws(()=>docxDirectory(zip([...parts,parts[1]])),/duplicada/);
 assert.throws(()=>docxDirectory(zip([...parts,['word/vbaProject.bin','macro']])),/macros/);
 assert.throws(()=>docxDirectory(zip([...parts,['../bad','x']])),/Ruta/);
 assert.throws(()=>docxDirectory(zip([parts[0],['word/document.xml','x'.repeat(DOCX_MAX_XML+1)]])),/demasiado grande/);
 assert.throws(()=>docxDirectory(Buffer.from('not a zip')),/Tamaño/);
});
const parsed={
 document:{filename:'docente.docx',bytes:123,sha256:'a'.repeat(64),redistribution:'local-only'},warnings:[],
 paragraphs:[
 {number:1,text:'Título',underlines:[]},
 {number:2,text:'ὁ λόγος καὶ ὁ θεός.',underlines:[{start:2,end:7,text:'λόγος'},{start:12,end:13,text:'ὁ'}]},
 {number:3,text:'ἡ γυνή.',underlines:[{start:2,end:4,text:'γυ'}]},
 {number:4,text:'λόγος: palabra · θεός: dios',underlines:[]},
 {number:5,text:'A\nβίος: —\nγυνή — mujer',underlines:[]},
 {number:6,text:'Analiza las palabras subrayadas.',underlines:[]}
 ]
};
test('explicit paragraph selection, marks and glossary; no invented words or questions',async()=>{
 assert.deepEqual(parseParagraphSelection('2–3, 5',6),[2,3,5]);
 assert.throws(()=>parseParagraphSelection('2,4',6,{contiguous:true}),/continuo/);
 assert.throws(()=>parseParagraphSelection('2–3,3',6),/repetido/);
 assert.throws(()=>parseParagraphSelection('7',6),/fuera/);
 const p=selectDocxPassage(parsed,{textSelection:'2–3',glossSelection:'4–5',questionSelection:'6'});
 assert.equal(p.text,parsed.paragraphs[1].text+'\n'+parsed.paragraphs[2].text);
 assert.deepEqual(p.glossary,[{entry:'λόγος',meaning:'palabra'},{entry:'θεός',meaning:'dios'},{entry:'γυνή',meaning:'mujer'}]);
 assert.equal(p.ignoredGlosses.length,1);assert.equal(p.questionParagraphs[0].text,parsed.paragraphs[5].text);
 assert(p.warnings.some(x=>x.includes('parcialmente subrayadas')));
 assert.deepEqual(p.marks,[1,3]);
 assert.throws(()=>selectDocxPassage(parsed,{textSelection:'2–3',glossSelection:'3'}),/compartir/);
 const t=await makeDocxReading(parsed,{textSelection:'2–3',glossSelection:'4–5',questionSelection:'6'},{title:'Texto docente',author:'Lisias',syntax:'ὁ θεός'});
 assert.deepEqual(M.passage(t).marks,p.marks);assert.deepEqual(M.passage(t).glossary,p.glossary);assert.equal(M.passage(t).syntax,'ὁ θεός');
 const notebook=N.newNotebook('Cuaderno de prueba'),card=N.addNotebookEntry(notebook,t);
 assert.deepEqual(card.passage.marks,p.marks);assert.deepEqual(card.passage.glossary,p.glossary);assert.deepEqual(card.passage.source.docxImport,t.docxImport);assert.deepEqual(card.questions,[]);
 const state=M.emptyState();M.addText(state,t);
 assert.throws(()=>M.addText(state,{...M.clone(t),id:M.id()}),/ya presente/);
 const edit=M.clone(t);edit.author='Otro';assert.throws(()=>M.updateText(state,edit),/inmutable/);
 const changed=M.clone(t);changed.docxImport.marks=[];assert.throws(()=>M.validateText(changed),/incongruentes/);
 const snapshot=M.passage(t);M.replacePassageText(snapshot,'ὁ ἄνθρωπος.');assert.equal(snapshot.source.text,t.text);assert.deepEqual(snapshot.marks,[]);assert.deepEqual(snapshot.glossary,[]);
});
