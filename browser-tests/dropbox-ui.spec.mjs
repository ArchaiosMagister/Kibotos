import {test,expect} from '@playwright/test';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {readSaved} from './workspace-fixtures.mjs';
const BLOCK=4*1024*1024,FILE='/kibotos-academic-v1.zip';
function contentHash(bytes){
 const blocks=[];for(let i=0;i<bytes.length;i+=BLOCK)blocks.push(createHash('sha256').update(bytes.subarray(i,i+BLOCK)).digest());
 return createHash('sha256').update(Buffer.concat(blocks)).digest('hex');
}
test('manual Dropbox UI reviews before uploading, resumes a lost reply and blocks incompatible edits',async({page})=>{
 test.setTimeout(120000);
 let remote=null,revision=0,uploads=0,reads=0,loseReply=true;
 const cors={'access-control-allow-origin':'*','access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization,content-type,dropbox-api-arg','access-control-expose-headers':'Dropbox-API-Result'};
 // Use an actual HTTP fixture, not intercepted CORS responses (the latter
 // were inconsistent in WebKit). Only the URL is redirected by test code;
 // the browser still performs the real fetch and preflight with production
 // request options, headers and binary body. No Dropbox credentials or traffic.
 const serverErrors=[];
 const server=createServer(async(req,res)=>{
  const reply=(status,value,headers={})=>{
   res.writeHead(status,{...cors,Connection:'close',...headers});res.end(value);
  };
  const json=(status,value)=>reply(status,JSON.stringify(value),{'Content-Type':'application/json'});
  try{
   if(req.method==='OPTIONS'){reply(204);return;}
   expect(req.method).toBe('POST');
   const args=JSON.parse(req.headers['dropbox-api-arg']);expect(args.path).toBe(FILE);expect(req.headers.authorization).toBe('Bearer fixture-access');
   if(req.url==='/2/files/download'){
    reads++;if(!remote){json(409,{error:{'.tag':'path',path:{'.tag':'not_found'}}});return;}
    reply(200,remote.bytes,{'Dropbox-API-Result':JSON.stringify(remote.metadata),'Content-Type':'application/octet-stream','Content-Length':String(remote.bytes.length)});return;
   }
   expect(req.url).toBe('/2/files/upload');expect(args.autorename).toBe(false);expect(args.strict_conflict).toBe(true);
   const chunks=[];for await(const chunk of req)chunks.push(chunk);
   if(remote?args.mode?.update!==remote.metadata.rev:args.mode!=='add'){json(409,{error:{'.tag':'path',path:{reason:{'.tag':'conflict'}}}});return;}
   const bytes=Buffer.concat(chunks);expect(bytes.length).toBeGreaterThan(0);
   remote={bytes,metadata:{rev:'r'+(++revision),size:bytes.length,content_hash:contentHash(bytes),path_lower:FILE}};uploads++;
   if(loseReply){loseReply=false;res.destroy();return;}
   json(200,remote.metadata);
  }catch(e){serverErrors.push(String(e));if(!res.headersSent)json(500,{error:'fixture-error'});else res.destroy();}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 const origin='http://127.0.0.1:'+server.address().port;
 try{
 await page.addInitScript(origin=>{
  const real=globalThis.fetch.bind(globalThis);
  globalThis.fetch=(input,init)=>{
   const url=typeof input==='string'?input:input instanceof URL?input.href:input.url;
   if(url.startsWith('https://content.dropboxapi.com/2/files/'))return real(origin+new URL(url).pathname,init);
   return real(input,init);
  };
 },origin);
 await page.goto('/#history');await expect(page.getByRole('heading',{name:'Historial académico',exact:true})).toBeVisible();
 expect(reads).toBe(0);
 await page.getByRole('button',{name:'Configurar y sincronizar',exact:true}).click();
 let d=page.getByRole('dialog');await expect(d.getByLabel('Clave pública de aplicación (App key)',{exact:true})).toBeVisible();
 expect(await d.getByLabel('URL de retorno',{exact:true}).inputValue()).toBe(new URL('./',page.url()).href);
 await d.getByRole('button',{name:'Cerrar',exact:true}).click();
 const original=await page.evaluate(async()=>{
  const M=await import('/src/model.mjs'),{readFixture,saveFixture}=await import('/browser-tests/workspace-fixtures.mjs'),{DROPBOX_AUTH_PREFIX}=await import('/src/dropbox-auth.mjs');
  const s=await readFixture(),t=M.makeText({id:'private-fixture',title:'Ficha privada',text:'ὁ λόγος.'});M.addText(s,t);s.exam.a=M.passage(t);M.saveVersion(s);M.markUsed(s,'2026-12-15T00:00:00Z');await saveFixture(s);
  localStorage.setItem(DROPBOX_AUTH_PREFIX+'connection',JSON.stringify({id:'fixture-connection',appKey:'fixture-app',accountId:'dbid:fixture',refreshToken:'fixture-refresh'}));
  sessionStorage.setItem(DROPBOX_AUTH_PREFIX+'access',JSON.stringify({id:'fixture-connection',token:'fixture-access',expires:Date.now()+3600000}));
  return s;
 });
 await page.reload();await expect(page.getByRole('heading',{name:'Historial académico',exact:true})).toBeVisible();expect(reads).toBe(0);
 const open=async()=>{await page.getByRole('button',{name:'Configurar y sincronizar',exact:true}).click();const d=page.getByRole('dialog');await expect(d.getByRole('heading',{name:'Sincronización Dropbox'})).toBeVisible();return d;};
 d=await open();await d.getByRole('button',{name:'Revisar sincronización',exact:true}).click();
 try{await expect(d.getByRole('heading',{name:'Subir cambios locales',exact:true})).toBeVisible();}catch(e){throw Error('Dropbox fixture: '+await d.innerText()+' · server: '+serverErrors.join('; '),{cause:e});}expect(uploads).toBe(0);
 await d.getByRole('button',{name:'Confirmar sincronización',exact:true}).click();await expect(d.getByText(/No se pudo confirmar la operación con Dropbox/)).toBeVisible();expect(uploads).toBe(1);
 await d.getByRole('button',{name:'Cerrar',exact:true}).click();await page.reload();await expect(page.getByRole('heading',{name:'Historial académico',exact:true})).toBeVisible();
 d=await open();await expect(d.getByText(/Hay una operación pendiente: Operación preparada/)).toBeVisible();
 await d.getByRole('button',{name:'Reanudar sincronización',exact:true}).click();await expect(d.getByText(/Sincronización confirmada/)).toBeVisible();
 await expect(d.getByText(/Última sincronización confirmada:/)).toBeVisible();expect(uploads).toBe(1);expect(await readSaved(page)).toEqual(original);
 const dl=page.waitForEvent('download');await d.getByRole('button',{name:'Descargar copia previa de la última sincronización',exact:true}).click();const backup=await readFile(await (await dl).path());
 const verified=await page.evaluate(async bytes=>{
  const {inspectAcademicArchive}=await import('/src/academic-backup.mjs'),x=await inspectAcademicArchive(new Blob([new Uint8Array(bytes)]));return {workspace:x.workspace,notebooks:x.notebooks};
 },Array.from(backup));expect(verified.workspace).toEqual(original);expect(verified.notebooks).toEqual([]);
 await d.getByRole('button',{name:'Cerrar',exact:true}).click();
 // Independent edits of the same active exam. The UI must not expose a
 // blind overwrite or perform a new upload.
 const edited=await page.evaluate(async bytes=>{
  const {inspectAcademicArchive,makeAcademicArchive}=await import('/src/academic-backup.mjs'),{readFixture,saveFixture}=await import('/browser-tests/workspace-fixtures.mjs');
  const cloud=await inspectAcademicArchive(new Blob([new Uint8Array(bytes)]));cloud.workspace.exam.title='Examen remoto';
  const local=await readFixture();local.exam.title='Examen local';await saveFixture(local);
  const x=await makeAcademicArchive(cloud.workspace,cloud.notebooks);return Array.from(new Uint8Array(await x.blob.arrayBuffer()));
 },Array.from(remote.bytes));
 const bytes=Buffer.from(edited);remote={bytes,metadata:{rev:'r'+(++revision),size:bytes.length,content_hash:contentHash(bytes),path_lower:FILE}};
 await page.reload();await expect(page.getByRole('heading',{name:'Historial académico',exact:true})).toBeVisible();d=await open();
 await d.getByRole('button',{name:'Revisar sincronización',exact:true}).click();await expect(d.getByRole('heading',{name:'Conflictos que requieren revisión',exact:true})).toBeVisible();
 await expect(d.getByText('El examen activo se ha editado en los dos dispositivos.',{exact:true})).toBeVisible();
 await expect(d.getByRole('button',{name:'Confirmar sincronización',exact:true})).toHaveCount(0);expect(uploads).toBe(1);expect((await readSaved(page)).exam.title).toBe('Examen local');
 await d.getByText('Vinculación',{exact:true}).click();page.once('dialog',x=>x.accept());await d.getByRole('button',{name:'Desvincular este dispositivo',exact:true}).click();
 await expect(d.getByLabel('Clave pública de aplicación (App key)',{exact:true})).toBeVisible();expect(uploads).toBe(1);expect((await readSaved(page)).exam.title).toBe('Examen local');
 expect(serverErrors).toEqual([]);
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
