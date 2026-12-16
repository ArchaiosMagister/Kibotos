import {test,expect} from '@playwright/test';
test('academic ZIP includes exact workspace and every notebook diary; all-diary merge is atomic',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const report=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),N=await import('/src/notebooks-model.mjs'),{openNotebooks}=await import('/src/notebooks-store.mjs'),{makeAcademicArchive,inspectAcademicArchive}=await import('/src/academic-backup.mjs'),{getZip}=await import('/src/export-docx.mjs');
  const workspace=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture()),a=N.newNotebook('A'),b=N.newNotebook('B'),t=M.makeText({title:'Ficha de prueba',text:'ὁ λόγος ἐστὶ καλός.'});M.addText(workspace,t);
  N.addNotebookEntry(a,t);N.addNotebookEntry(b,t);
  const db=await openNotebooks();
  try{
   const a1=await db.save(a),b1=await db.save(b);a.title='A revisado';const a2=await db.save(a,a1.id);await db.registerUse(a.id,a2.id);
   const backups=await db.exportAll(),archive=await makeAcademicArchive(workspace,backups,1700000000000),restored=await inspectAcademicArchive(archive.blob);
   const exact=JSON.stringify(restored.workspace)===JSON.stringify(workspace)&&JSON.stringify(restored.notebooks)===JSON.stringify(backups);
   const again=await db.importAll(restored.notebooks);
   const Zip=await getZip(),z=await Zip.loadAsync(await archive.blob.arrayBuffer());z.file('workspace.json','{}');const broken=await z.generateAsync({type:'blob'});
   let tamper=false;try{await inspectAcademicArchive(broken);}catch{tamper=true;}
   // A valid but divergent incoming diary after a new notebook must roll back
   // the whole IndexedDB transaction, including that first notebook.
   const c=N.newNotebook('C'),c1=N.newRevision(c),newBackup={schema:N.NOTEBOOK_BACKUP,notebookId:c.id,headId:c1.id,revisions:[c1],uses:[]};
   const divergent=N.newRevision({...a,title:'Rama divergente'},a1.id);
   const clash={schema:N.NOTEBOOK_BACKUP,notebookId:a.id,headId:divergent.id,revisions:[a1,divergent],uses:[]};
   let conflict=false;try{await db.importAll([newBackup,clash]);}catch{conflict=true;}
   const rolledBack=(await db.get(c.id))===null;
   const inserted=await db.importAll([newBackup]);const after=await db.exportAll();
   return {exact,again,tamper,conflict,rolledBack,inserted,notebooks:after.length,entries:restored.manifest.entries.length,aRevisions:restored.notebooks.find(x=>x.notebookId===a.id).revisions.length,aUses:restored.notebooks.find(x=>x.notebookId===a.id).uses.length};
  }finally{db.close();}
 });
 expect(report.exact).toBe(true);expect(report.entries).toBe(3);expect(report.aRevisions).toBe(2);expect(report.aUses).toBe(1);
 expect(report.again).toEqual({notebooks:2,added:0,uses:0,advanced:0});expect(report.tamper).toBe(true);expect(report.conflict).toBe(true);expect(report.rolledBack).toBe(true);expect(report.inserted.added).toBe(1);expect(report.notebooks).toBe(3);
});
