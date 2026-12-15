import {test,expect} from '@playwright/test';
test('Dropbox recovery uses actual academic IndexedDB, verified ZIP and durable journal across reopening',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/browser-tests/blank.html');
 const report=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),N=await import('/src/notebooks-model.mjs'),{createEditorWorkspace}=await import('/src/workspace-editor.mjs'),{openNotebooks}=await import('/src/notebooks-store.mjs');
  const {openDropboxJournal,syncScope}=await import('/src/dropbox-journal.mjs'),{describeAcademic}=await import('/src/dropbox-plan.mjs');
  const {createDropboxTransport,dropboxContentHash,DROPBOX_FILE}=await import('/src/dropbox-transport.mjs'),{createDropboxSync}=await import('/src/dropbox-sync.mjs'),{createAcademicSyncAdapter}=await import('/src/dropbox-local.mjs');
  const scope=await syncScope('fixture-app','fixture-account'),date='2026-12-15T00:00:00Z';
  let workspace=createEditorWorkspace(localStorage,navigator.locks),journal=await openDropboxJournal(),local,sync,remote=null,revision=0,uploads=0,interrupt=false;
  const fetcher=async(url,request)=>{
   const args=JSON.parse(request.headers['Dropbox-API-Arg']);if(args.path!==DROPBOX_FILE)throw Error('wrong path');
   if(url.endsWith('/download')){
    if(!remote)return Response.json({error:{'.tag':'path',path:{'.tag':'not_found'}}},{status:409});
    return new Response(remote.blob,{headers:{'Dropbox-API-Result':JSON.stringify(remote.metadata)}});
   }
   if(remote?args.mode?.update!==remote.metadata.rev:args.mode!=='add')return Response.json({error:{'.tag':'path',path:{reason:{'.tag':'conflict'}}}},{status:409});
   const blob=request.body,metadata={rev:'r'+(++revision),size:blob.size,content_hash:await dropboxContentHash(blob),path_lower:DROPBOX_FILE};
   remote={blob,metadata};uploads++;
   if(interrupt){interrupt=false;throw Error('lost response after write');}
   return Response.json(metadata);
  };
  const transport=createDropboxTransport({accessToken:async()=>'synthetic',fetcher});
  const setup=async()=>{if(!await workspace.acquire())throw Error('workspace lock unavailable');await workspace.read();local=createAcademicSyncAdapter({workspace});sync=createDropboxSync({scope,journal,transport,local});};
  try{
   await setup();
   const s=(await workspace.flush()).state,t=M.makeText({id:'a',title:'Ficha original',text:'ὁ λόγος.'});M.addText(s,t);s.exam.a=M.passage(t);M.saveVersion(s);M.markUsed(s,date);workspace.write(s);await workspace.flush();
   const db=await openNotebooks(),notebook=N.newNotebook('Cuaderno original');
   try{N.addNotebookEntry(notebook,t);await db.save(notebook);}finally{db.close();}
   const before=await local.read(),review=await sync.preview();
   if(review.action!=='upload')throw Error('expected initial upload');
   interrupt=true;let lost=false;try{await sync.start(review);}catch{lost=true;}
   const prepared=(await journal.get(scope)).pending?.phase;
   await workspace.close();journal.close();
   workspace=createEditorWorkspace(localStorage,navigator.locks);journal=await openDropboxJournal();await setup();
   const done=await sync.resume(),afterFirst=await local.read(),firstUploads=uploads,firstRemote=await transport.read();
   // Independent changes: local bank title, remote exam and new diary revision.
   const edited=M.clone(afterFirst.workspace);edited.texts[0].title='Edición local';workspace.write(edited);await workspace.flush();
   const other=M.clone(firstRemote.snapshot);other.workspace.exam.title='Examen remoto';
   const b=other.notebooks[0],content=M.clone(b.revisions.at(-1).content);content.title='Cuaderno remoto';
   const next=N.newRevision(content,b.headId,null,date);b.revisions.push(next);b.headId=next.id;
   await transport.publish(other,firstRemote.revision);
   const merge=await sync.preview(),merged=await sync.start(merge),after=await local.read(),cloud=await transport.read(),receipt=await journal.get(scope);
   // CAS on the notebook inventory: deliberately write a new revision
   // between snapshot and import, then prove it is not overwritten.
   const expected=after.notebooks,db2=await openNotebooks();let stale=false;
   try{
    const current=await db2.get(notebook.id),n=M.clone(current.content);n.title='Edición posterior';
    await db2.save(n,current.id);
    try{await db2.importAll(cloud.snapshot.notebooks,{expected});}catch(e){stale=/han cambiado desde la revisión/.test(e.message);}
    const preserved=(await db2.get(notebook.id)).content.title;
    return {lost,prepared,done:done.action,firstUploads,firstExact:JSON.stringify(afterFirst)===JSON.stringify(before),merge:merge.action,merged:merged.action,
     afterHash:(await describeAcademic(after)).sha256,remoteHash:cloud.checkpoint.sha256,receiptHash:receipt.checkpoint.checkpoint.sha256,pending:receipt.pending,priorTitle:receipt.recovery.before.workspace.texts[0].title,
     text:after.workspace.texts[0].title,exam:after.workspace.exam.title,notebook:after.notebooks[0].revisions.at(-1).content.title,versions:JSON.stringify(after.workspace.versions)===JSON.stringify(before.workspace.versions),uses:JSON.stringify(after.workspace.uses)===JSON.stringify(before.workspace.uses),stale,preserved};
   }finally{db2.close();}
  }finally{await workspace.close();journal.close();}
 });
 expect(report).toMatchObject({lost:true,prepared:'prepared',done:'upload',firstUploads:1,firstExact:true,merge:'merge',merged:'merge',pending:null,priorTitle:'Edición local',text:'Edición local',exam:'Examen remoto',notebook:'Cuaderno remoto',versions:true,uses:true,stale:true,preserved:'Edición posterior'});
 expect(report.afterHash).toBe(report.remoteHash);expect(report.receiptHash).toBe(report.remoteHash);
});
