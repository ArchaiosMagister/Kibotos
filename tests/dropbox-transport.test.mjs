import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {emptyState} from '../src/model.mjs';
import {createDropboxTransport,dropboxContentHash,DROPBOX_BLOCK,DROPBOX_FILE,DropboxRevisionConflict,DropboxTransportError} from '../src/dropbox-transport.mjs';
const snap={workspace:emptyState(),notebooks:[]};
const hex=buffer=>createHash('sha256').update(buffer).digest('hex');
test('Dropbox binary block digest matches independent Node implementation, including empty and multiple blocks',async()=>{
 for(const size of [0,5,DROPBOX_BLOCK,DROPBOX_BLOCK+7]){
  const bytes=Buffer.alloc(size,123),hashes=[];
  for(let i=0;i<bytes.length;i+=DROPBOX_BLOCK)hashes.push(createHash('sha256').update(bytes.subarray(i,i+DROPBOX_BLOCK)).digest());
  assert.equal(await dropboxContentHash(new Blob([bytes])),hex(Buffer.concat(hashes)));
 }
});
function fixture(){
 let remote=null,revision=0;const calls=[],refreshes=[];let expire=false,corrupt=false;
 const fetcher=async(url,request)=>{
  const args=JSON.parse(request.headers['Dropbox-API-Arg']);calls.push({url,args,auth:request.headers.Authorization});
  assert.equal(args.path,DROPBOX_FILE);assert.equal(request.credentials,'omit');assert.equal(request.redirect,'error');
  if(expire){expire=false;return new Response('',{status:401});}
  if(url.endsWith('/download')){
   if(!remote)return Response.json({error:{'.tag':'path',path:{'.tag':'not_found'}}},{status:409});
   const blob=corrupt?new Blob(['x'.repeat(remote.meta.size)]):remote.blob;
   return new Response(blob,{headers:{'Dropbox-API-Result':JSON.stringify(remote.meta)}});
  }
  assert.equal(args.autorename,false);assert.equal(args.strict_conflict,true);assert.notEqual(args.mode,'overwrite');
  if(remote?args.mode?.update!==remote.meta.rev:args.mode!=='add')return Response.json({error:{'.tag':'path',path:{reason:{'.tag':'conflict'}}}},{status:409});
  const blob=request.body,meta={rev:'rev'+(++revision),size:blob.size,content_hash:await dropboxContentHash(blob),path_lower:DROPBOX_FILE};
  remote={blob,meta};return Response.json(meta);
 };
 const transport=createDropboxTransport({accessToken:async({refresh})=>{refreshes.push(refresh);return refresh?'renewed':'synthetic';},fetcher,
  makeArchive:async(workspace,notebooks)=>({blob:new Blob([JSON.stringify({workspace,notebooks})])}),
  inspectArchive:async blob=>JSON.parse(await blob.text())});
 return {transport,calls,refreshes,expire(){expire=true;},corrupt(){corrupt=true;}};
}
test('transport confirms exact bytes, strict create/update revisions and refreshes once',async()=>{
 const f=fixture();assert.equal(await f.transport.read(),null);
 const first=await f.transport.publish(snap,null);assert.equal(first.revision,'rev1');
 const remote=await f.transport.read();assert.deepEqual(remote.snapshot,snap);assert.equal(remote.checkpoint.sha256,first.checkpoint.sha256);
 await assert.rejects(f.transport.publish(snap,null),DropboxRevisionConflict);
 const edited=structuredClone(snap);edited.workspace.exam.title='Examen cambiado';
 f.expire();const second=await f.transport.publish(edited,first.revision);assert.equal(second.revision,'rev2');assert(f.refreshes.includes(true));
 assert.deepEqual((await f.transport.read()).snapshot,edited);
 await assert.rejects(f.transport.publish(snap,first.revision),DropboxRevisionConflict);
 f.corrupt();await assert.rejects(f.transport.read(),/huella de la descarga/);
 assert.equal(f.calls.filter(c=>c.args.mode==='overwrite').length,0);
});
test('network failure and forbidden path do not become remote absence',async()=>{
 for(const fetcher of [async()=>{throw Error('offline');},async()=>new Response('',{status:403}),async()=>Response.json({error:{'.tag':'path',path:{'.tag':'restricted_content'}}},{status:409})]){
  const t=createDropboxTransport({accessToken:async()=>'synthetic',fetcher});await assert.rejects(t.read(),DropboxTransportError);
 }
});
