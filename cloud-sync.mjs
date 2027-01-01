/** Public GitHub Pages adapter. Firebase handles Google identity; no service-account credentials. */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut as firebaseSignOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js';
import { getFirestore, collection, doc, getDocsFromServer, runTransaction, serverTimestamp, Bytes } from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js';
const config=window.ANIME_FIREBASE_CONFIG;
if(!config?.apiKey||config.projectId!=='anime-color-studio'||config.authDomain!=='anime-color-studio.firebaseapp.com')throw new Error('Firebase non configurato');
const app=initializeApp(config),auth=getAuth(app),db=getFirestore(app);
auth.languageCode='it';
const CHUNK=524288,MAX=4*CHUNK,MAX_REV=1_000_000_000;
let account=null,initialized=false,loginBusy=false,resolveFirst,rejectFirst,catalogPromise;
const firstState=new Promise((res,rej)=>{resolveFirst=res;rejectFirst=rej}),listeners=new Set();
onAuthStateChanged(auth,user=>{
 const previous=account;
 account=user?.uid||null;
 if(!initialized){initialized=true;resolveFirst(account);}
 if(previous!==account){for(const callback of listeners){try{callback(account,previous)}catch{}}}
},error=>{if(!initialized){initialized=true;rejectFirst(error)}});
export class CloudError extends Error{constructor(code,status,detail={}){super(code);this.code=code;this.status=status;this.detail=detail}}
export async function restoreSession(){await firstState;return currentAccount()}
export function currentAccount(){return auth.currentUser?.uid||null}
export function subscribeAccountChanges(callback){listeners.add(callback);return()=>listeners.delete(callback)}
function session(){const u=currentAccount();if(!u)throw new CloudError('sign_in_required',401);return u;}
function requireAccount(who){if(currentAccount()!==who)throw new CloudError('account_changed',409);}
function levelCatalog(){
 if(!catalogPromise)catalogPromise=fetch(new URL('./artworks.json',import.meta.url),{cache:'no-cache'}).then(async response=>{
   if(!response.ok)throw new CloudError('catalog_unavailable',503);
   const list=await response.json();if(!Array.isArray(list)||list.length!==300||new Set(list.map(x=>x.id)).size!==300)throw new CloudError('catalog_invalid',503);
   return new Map(list.map((item,index)=>[item.id,index+1]));
 }).catch(e=>{catalogPromise=null;throw e;});
 return catalogPromise;
}
async function numberFor(id){const n=(await levelCatalog()).get(id);if(!n)throw new CloudError('level_not_found',404);return n;}
const path=(uid,n)=>doc(db,'users',uid,'levels',String(n));
const chunkPath=(uid,n,i)=>doc(db,'users',uid,'levels',String(n),'chunks',String(i));
function asError(e){if(e instanceof CloudError)return e;const code=e?.code||'cloud_unavailable';if(code==='permission-denied')return new CloudError('permission_denied',403);if(code==='unauthenticated')return new CloudError('sign_in_required',401);if(code==='resource-exhausted')return new CloudError('cloud_quota',429);return new CloudError(code,503);}
function meta(d){return {id:d.id,w:d.w,h:d.h,percent:d.percent,colors:d.colors,complete:d.complete,revision:d.revision,updatedAt:d.updatedAt?.seconds||Math.floor(Date.now()/1000)}}
function validatePNG(bytes,w,h){if(bytes.length<45||![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))throw new CloudError('png_required',415);const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);if(v.getUint32(8)!==13||String.fromCharCode(...bytes.slice(12,16))!=='IHDR'||v.getUint32(16)!==w||v.getUint32(20)!==h)throw new CloudError('invalid_dimensions',400);}
export async function renderSignIn(container,{onSignedIn=()=>{},onError=()=>{}}={}){
 await firstState;
 if(loginBusy)return;
 container.replaceChildren();
 const button=document.createElement('button');button.type='button';button.className='google-login-button';button.setAttribute('aria-label','Accedi con Google');
 const logo=document.createElementNS('http://www.w3.org/2000/svg','svg');logo.setAttribute('viewBox','0 0 48 48');logo.setAttribute('width','19');logo.setAttribute('height','19');logo.setAttribute('aria-hidden','true');
 for(const [d,fill] of [['M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36a12 12 0 1 1 7.9-21l5.7-5.7A20 20 0 1 0 44 24c0-1.2-.1-2.4-.4-3.5Z','#FFC107'],['m6.3 14.7 6.6 4.8A12 12 0 0 1 31.9 15l5.7-5.7A20 20 0 0 0 6.3 14.7Z','#EA4335'],['M24 44c5.2 0 10-2 13.5-5.4l-6.2-5.2A12 12 0 0 1 12.8 28l-6.5 5A20 20 0 0 0 24 44Z','#34A853'],['M43.6 20.5H42V20H24v8h11.3a12 12 0 0 1-4 5.4l6.2 5.2A20 20 0 0 0 44 24c0-1.2-.1-2.4-.4-3.5Z','#4285F4']]){const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d',d);p.setAttribute('fill',fill);logo.append(p);}
 button.append(logo,document.createTextNode('Accedi con Google'));button.style.cssText='display:flex;align-items:center;gap:12px;min-height:44px;background:white;color:#1f1f1f;border:1px solid #747775;border-radius:22px;padding:10px 20px;font:500 14px system-ui;cursor:pointer';container.append(button);
 button.addEventListener('click',async()=>{
   if(loginBusy)return;loginBusy=true;button.disabled=true;
   try{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});const result=await signInWithPopup(auth,provider);
     if(!result.user?.uid)throw new CloudError('sign_in_required',401);account=result.user.uid;container.replaceChildren();await onSignedIn(account);
   }catch(e){button.disabled=false;onError(e)}finally{loginBusy=false}
 });
}
export async function signOut(){await firebaseSignOut(auth);account=null;}
export async function progressSummary(expectedUid=currentAccount()){
 const uid=session();requireAccount(expectedUid);try{
   const map=await levelCatalog();requireAccount(uid);
   const snaps=await getDocsFromServer(collection(db,'users',uid,'levels'));requireAccount(uid);
   return snaps.docs.map(s=>s.data()).filter(d=>map.get(d.id)===d.level).map(meta).sort((a,b)=>map.get(a.id)-map.get(b.id));
 }catch(e){throw asError(e)}
}
export async function getDrawing(id,expectedUid=currentAccount()){
 const uid=session();requireAccount(expectedUid);try{const n=await numberFor(id);requireAccount(uid);
   const rec=await runTransaction(db,async tx=>{
     requireAccount(uid);const item=await tx.get(path(uid,n));if(!item.exists())throw new CloudError('drawing_not_found',404);
     const d=item.data();if(d.id!==id||d.level!==n||d.bytes<1||d.bytes>MAX)throw new CloudError('invalid_data',400);
     const parts=await Promise.all([0,1,2,3].map(i=>tx.get(chunkPath(uid,n,i))));
     const bytes=new Uint8Array(d.bytes);let offset=0;
     for(const snap of parts){if(!snap.exists())throw new CloudError('incomplete_drawing',409);const p=snap.data();if(p.revision!==d.revision||!(p.data instanceof Bytes))throw new CloudError('revision_conflict',409);const a=p.data.toUint8Array();if(a.length>CHUNK||offset+a.length>d.bytes)throw new CloudError('invalid_data',400);bytes.set(a,offset);offset+=a.length;}
     if(offset!==d.bytes)throw new CloudError('invalid_data',400);validatePNG(bytes,d.w,d.h);return {...meta(d),blob:new Blob([bytes],{type:'image/png'})};
   });requireAccount(uid);return rec;
 }catch(e){throw asError(e)}
}
export async function saveDrawing(id,record,expectedRevision,expectedUid=currentAccount()){
 const uid=session();requireAccount(expectedUid);
 if(!(record?.blob instanceof Blob)||record.blob.type!=='image/png')throw new CloudError('png_required',415);
 if(record.blob.size>MAX)throw new CloudError('drawing_too_large',413);
 const n=await numberFor(id),p=Number(record.percent),colors=Math.min(64,Number(record.colors||0)),w=Number(record.w),h=Number(record.h);
 if(![expectedRevision,p,colors,w,h].every(Number.isInteger)||expectedRevision<0||expectedRevision>=MAX_REV||p<0||p>100||colors<0||colors>64||w<1||w>2048||h<1||h>2048)throw new CloudError('invalid_metadata',400);
 const bytes=new Uint8Array(await record.blob.arrayBuffer());validatePNG(bytes,w,h);requireAccount(uid);
 const chunkData=[0,1,2,3].map(i=>Bytes.fromUint8Array(bytes.slice(i*CHUNK,(i+1)*CHUNK)));
 try{
   const result=await runTransaction(db,async tx=>{
     requireAccount(uid);const ref=path(uid,n),snap=await tx.get(ref),old=snap.exists()?snap.data():null;
     if(old&&old.id!==id)throw new CloudError('catalog_mismatch',409);
     if((old?.revision||0)!==expectedRevision)throw new CloudError('revision_conflict',409,{revision:old?.revision||0});
     if(n>1){const prev=await tx.get(path(uid,n-1));if(!prev.exists()||prev.data().complete!==true)throw new CloudError('level_locked_in_cloud',423);}
     requireAccount(uid);
     const complete=!!(old?.complete||record.complete);
     const d={id,level:n,w,h,percent:p,colors,complete,revision:expectedRevision+1,bytes:bytes.length,updatedAt:serverTimestamp()};
     tx.set(ref,d);chunkData.forEach((v,i)=>tx.set(chunkPath(uid,n,i),{revision:d.revision,data:v}));
     return {...d,updatedAt:Math.floor(Date.now()/1000)};
   });
   requireAccount(uid);return result;
 }catch(e){throw asError(e)}
}
export function drawingKey(id,owner=currentAccount()){return owner?'cloud:'+owner+':paint:'+id:'paint:'+id;}
