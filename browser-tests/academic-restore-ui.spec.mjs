import {test,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
test('academic restore explicitly preserves prior ZIP and imports verified workspace and notebook',async({page})=>{
 await page.goto('/');await expect(page.getByRole('heading',{name:'Banco de textos'})).toBeVisible();
 const fixture=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),N=await import('/src/notebooks-model.mjs'),{makeAcademicArchive}=await import('/src/academic-backup.mjs');
  const current=(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture()),incoming=M.clone(current);incoming.exam.title='Examen recuperado';
  const t=M.makeText({title:'Ficha recuperada',text:'ὁ λόγος ἐστὶ καλός.'});M.addText(incoming,t);const n=N.newNotebook('Cuaderno recuperado');N.addNotebookEntry(n,t);
  const r=N.newRevision(n),b={schema:N.NOTEBOOK_BACKUP,notebookId:n.id,headId:r.id,revisions:[r],uses:[]};
  const archive=await makeAcademicArchive(incoming,[b],1700000000000);
  return {bytes:Array.from(new Uint8Array(await archive.blob.arrayBuffer())),id:n.id,original:current,incoming};
 });
 await page.getByRole('button',{name:'Historial',exact:true}).click();
 const chooser=page.waitForEvent('filechooser');await page.getByRole('button',{name:'Restaurar copia académica ZIP',exact:true}).click();
 await (await chooser).setFiles({name:'fixture.zip',mimeType:'application/zip',buffer:Buffer.from(fixture.bytes)});
 const d=page.getByRole('dialog');await expect(d.getByRole('heading',{name:'Restaurar copia académica',exact:true})).toBeVisible();
 await expect(d.getByRole('button',{name:'Restaurar copia verificada',exact:true})).toBeDisabled();
 const prior=page.waitForEvent('download');await d.getByRole('button',{name:'Descargar copia previa',exact:true}).click();const saved=await prior;
 const data=await readFile(await saved.path());expect(data.length).toBeGreaterThan(0);
 const original=await page.evaluate(async(bytes)=>{const {inspectAcademicArchive}=await import('/src/academic-backup.mjs');return (await inspectAcademicArchive(new Blob([new Uint8Array(bytes)]))).workspace;},Array.from(data));
 expect(original).toEqual(fixture.original);
 await d.getByLabel('He guardado la copia previa y autorizo sustituir el banco y los exámenes.').check();
 await d.getByRole('button',{name:'Restaurar copia verificada',exact:true}).click();await expect(d).toHaveCount(0);
 const after=await page.evaluate(async(id)=>{const {openNotebooks}=await import('/src/notebooks-store.mjs'),db=await openNotebooks();try{return {workspace:(await (await import('/browser-tests/workspace-fixtures.mjs')).readFixture()),title:(await db.get(id)).content.title};}finally{db.close();}},fixture.id);
 expect(after.workspace).toEqual(fixture.incoming);expect(after.title).toBe('Cuaderno recuperado');
});
