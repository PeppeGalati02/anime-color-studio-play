/** Browser client. No credentials in source, no fake login, no Google API scopes. */
const API='/api';
let account=null, googleReady=null, loginBusy=false;
export class CloudError extends Error {
  constructor(code,status,detail={}){super(code);this.code=code;this.status=status;this.detail=detail}
}
async function request(path,options={}){
  const res=await fetch(API+path,{...options,credentials:'same-origin',cache:'no-store'});
  if(!res.ok){
    let detail={};try{detail=await res.json()}catch{}
    throw new CloudError(detail.error||'cloud_unavailable',res.status,detail);
  }
  return res;
}
function googleScript(){
  if(window.google?.accounts?.id)return Promise.resolve();
  if(googleReady)return googleReady;
  googleReady=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';script.async=true;script.defer=true;
    script.onload=()=>window.google?.accounts?.id?resolve():reject(new Error('Google non disponibile'));
    script.onerror=()=>reject(new Error('Google non disponibile'));
    document.head.append(script);
  }).catch(e=>{googleReady=null;throw e});
  return googleReady;
}
export async function restoreSession(){
  const m=await (await request('/auth/me')).json(); account=m.signedIn?m.account:null;return account;
}
export function currentAccount(){return account}
/** Call after explicit user action in a visible button area. No silent auto-selection. */
export async function renderSignIn(container,{onSignedIn=()=>{},onError=()=>{}}={}){
  if(loginBusy)return; loginBusy=true;
  try {
    const config=await (await request('/auth/config',{method:'POST'})).json();
    await googleScript();
    container.replaceChildren();
    window.google.accounts.id.initialize({
      client_id:config.clientId,nonce:config.nonce,auto_select:false,ux_mode:'popup',
      callback:async response=>{
        try{
          if(typeof response?.credential!=='string')throw new Error('Dati Google mancanti');
          const result=await (await request('/auth/google',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({credential:response.credential})})).json();
          if(!result.signedIn||!result.account)throw new Error('Accesso non confermato');
          account=result.account;container.replaceChildren();await onSignedIn(account);
        }catch(e){onError(e)}
      }
    });
    window.google.accounts.id.renderButton(container,{theme:'outline',size:'large',text:'signin_with',locale:'it'});
  }catch(e){onError(e)}finally{loginBusy=false}
}
export async function signOut(){
  await request('/auth/logout',{method:'POST'});account=null;window.google?.accounts?.id?.disableAutoSelect();
}
export async function progressSummary(){
  const before=account;if(!before)throw new CloudError('sign_in_required',401);
  const data=await (await request('/progress',{headers:{'X-Expected-Account':before}})).json();
  if(account!==before)throw new CloudError('account_changed',409);
  return data.levels||[];
}
export async function getDrawing(id){
  const before=account;if(!before)throw new CloudError('sign_in_required',401);
  const r=await request('/drawing/'+encodeURIComponent(id),{headers:{'X-Expected-Account':before}});
  const blob=await r.blob();if(account!==before)throw new CloudError('account_changed',409);
  return {blob,w:Number(r.headers.get('X-Drawing-Width')),h:Number(r.headers.get('X-Drawing-Height')),percent:Number(r.headers.get('X-Drawing-Percent')),colors:Number(r.headers.get('X-Drawing-Colors')),complete:r.headers.get('X-Drawing-Complete')==='1',revision:Number(r.headers.get('ETag')?.replaceAll('"',''))};
}
/** Explicitly opt in in the caller; never automatically upload a guest drawing. */
export async function saveDrawing(id,record,expectedRevision){
  const before=account;if(!before)throw new CloudError('sign_in_required',401);
  if(!record?.blob||record.blob.type!=='image/png')throw new CloudError('png_required',415);
  if(record.blob.size>2*1024*1024)throw new CloudError('drawing_too_large',413);
  const data=await (await request('/drawing/'+encodeURIComponent(id),{
    method:'PUT',headers:{'Content-Type':'image/png','X-Expected-Revision':String(expectedRevision),'X-Drawing-Percent':String(record.percent),'X-Drawing-Colors':String(record.colors||0),'X-Drawing-Complete':record.complete?'1':'0','X-Expected-Account':before},body:record.blob
  })).json();
  if(account!==before)throw new CloudError('account_changed',409);
  return data;
}
/** Use distinct IndexedDB keys. Guest keys remain original to preserve existing art. */
export function drawingKey(id,owner=account){return owner?'cloud:'+owner+':paint:'+id:'paint:'+id}
