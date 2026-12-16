import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createDropboxAuth,dropboxRedirect,DROPBOX_AUTH_PREFIX,DROPBOX_SCOPES} from '../src/dropbox-auth.mjs';
function memory(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)};}
function fixture(){
 const storage=memory(),session=memory(),calls=[];let current='https://example.test/Kibotos/#history',time=10000,revoked=false;
 const fetcher=async(url,request)=>{
  assert.equal(url,'https://api.dropboxapi.com/oauth2/token');assert.equal(request.credentials,'omit');assert.equal(request.redirect,'error');
  const fields=Object.fromEntries(request.body);calls.push(fields);assert(!Object.hasOwn(fields,'client_secret'));
  if(revoked)return Response.json({error:'invalid_grant'},{status:400});
  return Response.json(fields.grant_type==='authorization_code'?{refresh_token:'refresh-fixture',account_id:'dbid:fixture',access_token:'access-first',expires_in:3600}:{access_token:'access-renewed',expires_in:3600});
 };
 const auth=createDropboxAuth({storage,session,href:()=>current,replace:v=>{current=v;},fetcher,now:()=>time});
 return {storage,session,calls,auth,url:()=>current,setUrl:v=>{current=v;},advance:n=>{time+=n;},revoke:()=>{revoked=true;}};
}
test('PKCE state, exact project redirect, token refresh and isolated local disconnection',async()=>{
 const f=fixture(),authorize=new URL(await f.auth.begin('fixture-app')),pending=JSON.parse(f.session.getItem(DROPBOX_AUTH_PREFIX+'pending'));
 assert.equal(authorize.origin,'https://www.dropbox.com');assert.equal(authorize.searchParams.get('scope'),DROPBOX_SCOPES);
 assert.equal(authorize.searchParams.get('code_challenge_method'),'S256');assert.equal(authorize.searchParams.get('code_challenge'),createHash('sha256').update(pending.verifier).digest('base64url'));
 assert.equal(authorize.searchParams.get('redirect_uri'),'https://example.test/Kibotos/');assert.equal(authorize.searchParams.get('state'),pending.state);
 f.setUrl('https://example.test/Kibotos/?code=fixture-code&state='+pending.state);
 assert(await f.auth.callback());assert.equal(f.url(),'https://example.test/Kibotos/#history');
 assert.equal(f.session.getItem(DROPBOX_AUTH_PREFIX+'pending'),null);assert.equal(f.calls[0].code_verifier,pending.verifier);
 const c=f.auth.describe();assert.deepEqual(Object.keys(c).sort(),['accountId','appKey','id']);
 assert.equal(await f.auth.accessToken(c),'access-first');
 assert.equal(await f.auth.accessToken(c,{refresh:true}),'access-renewed');
 f.advance(3700000);assert.equal(await f.auth.accessToken(c),'access-renewed');
 f.storage.setItem('atl-v1:dropbox:connection','Scrinium');f.storage.setItem('kibotos:v2:workspace-authority','keep');
 f.auth.disconnect(c);assert.equal(f.auth.describe(),null);assert.equal(f.storage.getItem('atl-v1:dropbox:connection'),'Scrinium');assert.equal(f.storage.getItem('kibotos:v2:workspace-authority'),'keep');
 await assert.rejects(f.auth.accessToken(c),/cambiado/);
});
test('state mismatch, expired request and revoked grant cannot link or replace local data',async()=>{
 for(const expired of [false,true]){
  const f=fixture(),u=new URL(await f.auth.begin('fixture-app'));
  if(expired)f.advance(600001);
  f.setUrl('https://example.test/Kibotos/?code=fixture-code&state='+(expired?u.searchParams.get('state'):'wrong'));
  await assert.rejects(f.auth.callback(),/no coincide o ha caducado/);assert.equal(f.auth.describe(),null);assert.equal(f.calls.length,0);assert(!f.url().includes('code='));
 }
 const f=fixture(),u=new URL(await f.auth.begin('fixture-app'));f.setUrl('https://example.test/Kibotos/?code=x&state='+u.searchParams.get('state'));await f.auth.callback();
 f.revoke();await assert.rejects(f.auth.accessToken(f.auth.describe(),{refresh:true}),/retiró el acceso/);assert.equal(f.auth.describe(),null);
 assert.equal(dropboxRedirect('http://127.0.0.1:8080/Kibotos/index.html?x=1#bank'),'http://127.0.0.1:8080/Kibotos/');
 assert.throws(()=>dropboxRedirect('http://example.test/'),/HTTPS/);
});
