// OAuth 2 authorization code with PKCE, with no application secret.
// Separate device-local keys: no tokens in academic, analysis or sync ZIPs.
export const DROPBOX_AUTH_PREFIX='kibotos:dropbox-auth:v1:';
export const DROPBOX_SCOPES='files.content.read files.content.write';
const endpoint='https://api.dropboxapi.com/oauth2/token';
const ensure=(ok,msg)=>{if(!ok)throw Error(msg);};
const keyOK=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,200}$/.test(v);
const tokenOK=v=>typeof v==='string'&&v.length>0&&v.length<=16000&&!/[\r\n]/u.test(v);
const accountOK=v=>typeof v==='string'&&v.length>0&&v.length<=400;
const safeHash=v=>/^#(?:bank|library|exam|notebooks|lexicon|history)$/u.test(v)?v:'#history';
const b64url=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/u,'');
const random=()=>b64url(crypto.getRandomValues(new Uint8Array(32)));
const pkce=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{43,128}$/u.test(v);
export function dropboxRedirect(href){
 const u=new URL('./',href);
 ensure(u.protocol==='https:'||(u.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(u.hostname)),'Dropbox requiere una URL HTTPS o localhost.');
 u.search='';u.hash='';return u.href;
}
export function createDropboxAuth({storage=globalThis.localStorage,session=globalThis.sessionStorage,href=()=>globalThis.location.href,replace=url=>globalThis.history.replaceState(null,'',url),fetcher=globalThis.fetch,now=Date.now}={}){
 ensure(storage&&session&&typeof fetcher==='function','Almacenamiento de autorización no disponible.');
 const read=(store,k)=>JSON.parse(store.getItem(DROPBOX_AUTH_PREFIX+k)||'null');
 const write=(store,k,v)=>{store.setItem(DROPBOX_AUTH_PREFIX+k,JSON.stringify(v));};
 const remove=(store,k)=>store.removeItem(DROPBOX_AUTH_PREFIX+k);
 function connection(){
  const c=read(storage,'connection');if(c===null)return null;
  ensure(c&&typeof c.id==='string'&&c.id&&keyOK(c.appKey)&&accountOK(c.accountId)&&tokenOK(c.refreshToken),'Conexión Dropbox local inválida. Desvincula y vuelve a autorizar.');
  return c;
 }
 const publicConnection=c=>c?{id:c.id,appKey:c.appKey,accountId:c.accountId}:null;
 function guard(expected){
  const c=connection();
  ensure(c&&(!expected||(c.id===expected.id&&c.appKey===expected.appKey&&c.accountId===expected.accountId)),'La vinculación de Dropbox ha cambiado. Revisa la cuenta antes de continuar.');
  return c;
 }
 async function requestToken(fields){
  let response;
  try{response=await fetcher(endpoint,{method:'POST',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(30000),body:new URLSearchParams(fields)});}catch{throw Error('No se pudo completar la autorización de Dropbox. Comprueba la red.');}
  const value=await response.json().catch(()=>({}));return {ok:response.ok,status:response.status,value};
 }
 function access(c,result){
  ensure(tokenOK(result.access_token)&&Number.isFinite(result.expires_in)&&result.expires_in>0&&result.expires_in<=864000&&(!result.account_id||result.account_id===c.accountId),'Dropbox devolvió una sesión incompleta o de otra cuenta.');
  return {id:c.id,token:result.access_token,expires:now()+result.expires_in*1000};
 }
 async function begin(appKey){
  ensure(keyOK(appKey),'Introduce la clave pública de la aplicación Dropbox (App key).');
  ensure(!connection(),'Desvincula antes la cuenta actual; su diario se conservará.');
  const redirect=dropboxRedirect(href()),verifier=random(),state=random(),section=safeHash(new URL(href()).hash),createdAt=now();
  const challenge=b64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
  ensure(!connection(),'La conexión ha cambiado antes de autorizar.');
  write(session,'pending',{appKey,redirect,verifier,state,section,createdAt});
  const u=new URL('https://www.dropbox.com/oauth2/authorize');
  u.search=new URLSearchParams({client_id:appKey,response_type:'code',redirect_uri:redirect,state,code_challenge:challenge,code_challenge_method:'S256',token_access_type:'offline',scope:DROPBOX_SCOPES}).toString();
  return u.href;
 }
 async function callback(){
  const u=new URL(href());
  if(!u.searchParams.has('code')&&!u.searchParams.has('error'))return false;
  const redirect=dropboxRedirect(href());let pending;
  try{pending=read(session,'pending');}finally{remove(session,'pending');replace(redirect+safeHash(pending?.section));}
  ensure(pending&&keyOK(pending.appKey)&&pkce(pending.verifier)&&pkce(pending.state)&&pending.state===u.searchParams.get('state')&&pending.redirect===redirect&&Number.isSafeInteger(pending.createdAt)&&now()>=pending.createdAt&&now()-pending.createdAt<=600000,'La autorización de Dropbox no coincide o ha caducado. Vuelve a vincular.');
  ensure(!u.searchParams.has('error'),'Se canceló la autorización de Dropbox.');
  ensure(!connection(),'La conexión cambió durante la autorización.');
  const code=u.searchParams.get('code');ensure(tokenOK(code),'Falta el código de autorización.');
  const result=await requestToken({grant_type:'authorization_code',code,client_id:pending.appKey,code_verifier:pending.verifier,redirect_uri:redirect});
  ensure(result.ok&&tokenOK(result.value.refresh_token)&&accountOK(result.value.account_id),'Dropbox no concedió acceso persistente. Comprueba la clave, permisos y URL de retorno.');
  ensure(!connection(),'La conexión cambió durante la autorización.');
  const c={id:crypto.randomUUID(),appKey:pending.appKey,accountId:result.value.account_id,refreshToken:result.value.refresh_token},s=access(c,result.value);
  // Persist the account only after validating the complete response. A lost
  // session-cache write is recoverable via the refresh token.
  write(storage,'connection',c);try{write(session,'access',s);}catch{}
  return true;
 }
 let renewal=null;
 async function accessToken(expected,{refresh=false}={}){
  const c=guard(expected),cached=read(session,'access');
  if(!refresh&&cached?.id===c.id&&tokenOK(cached.token)&&Number.isFinite(cached.expires)&&cached.expires>now()+60000)return cached.token;
  if(renewal?.id===c.id){const s=await renewal.promise;guard(expected);return s.token;}
  const request=(async()=>{
   const r=await requestToken({grant_type:'refresh_token',refresh_token:c.refreshToken,client_id:c.appKey});
   guard(expected);
   if(!r.ok){
    if(r.status===400&&r.value.error==='invalid_grant'){remove(storage,'connection');remove(session,'access');throw Error('Dropbox retiró el acceso. Vuelve a vincular; el diario local se conserva.');}
    throw Error('No se pudo renovar la sesión de Dropbox ('+r.status+').');
   }
   const s=access(c,r.value);
   try{write(session,'access',s);}catch{}
   return s;
  })();
  renewal={id:c.id,promise:request};
  try{const s=await request;guard(expected);return s.token;}finally{if(renewal?.promise===request)renewal=null;}
 }
 function disconnect(expected){
  // This removes local authorization only; it does not delete remote data,
  // account-level permission, journals or recovery snapshots.
  if(expected)guard(expected);
  remove(storage,'connection');remove(session,'access');remove(session,'pending');
 }
 return {describe:()=>publicConnection(connection()),assertConnection:expected=>{guard(expected);return true;},begin,callback,accessToken,disconnect,redirect:()=>dropboxRedirect(href())};
}
