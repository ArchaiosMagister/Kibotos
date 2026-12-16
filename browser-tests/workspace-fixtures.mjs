// Test-only helpers, deliberately excluded from the PWA release allowlist.
// The function is self-contained so Playwright can serialize it into an
// already-loaded page, including offline and GitHub Pages project paths.
export async function savedWorkspace(){
 const {openWorkspaceStore}=await import(new URL('src/workspace-store.mjs',location.href).href);
 const db=await openWorkspaceStore();
 try{
  const snapshot=await db.read();
  if(!snapshot)throw Error('Missing durable academic workspace in test');
  return snapshot.state;
 }finally{db.close();}
}
export async function readFixture(){
 const {openWorkspaceStore}=await import('/src/workspace-store.mjs'),db=await openWorkspaceStore();
 try{
  const snapshot=await db.read();
  if(!snapshot)throw Error('Missing test workspace');
  return snapshot.state;
 }finally{db.close();}
}
export async function saveFixture(state){
 const {openWorkspaceStore}=await import('/src/workspace-store.mjs'),db=await openWorkspaceStore();
 try{
  const snapshot=await db.read();
  if(!snapshot)throw Error('Missing test workspace');
  await db.commit(snapshot.revision,state);
 }finally{db.close();}
}
// Do not mistake optimistic DOM changes for a durable commit.
export async function waitSaved(page){
 await page.waitForFunction(()=>!document.getElementById('workspace-status')?.textContent.includes('Guardando cambios en IndexedDB'));
 const status=await page.locator('#workspace-status').textContent();
 if(status?.includes('guardado fallido'))throw Error(status);
}
export async function readSaved(page){
 await waitSaved(page);return page.evaluate(savedWorkspace);
}
