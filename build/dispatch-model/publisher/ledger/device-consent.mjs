// Build only. Keep the released consent, redirect and code protocol intact.
// Account's active selection is a hint, never proof of identity or consent.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {assembleDevice} from './device-emission.mjs';

function requireSource(ok){if(!ok)throw Error('Unexpected Prism consent source')}
const sha=s=>createHash('sha256').update(s).digest('hex');
const input=path=>readFileSync(new URL(path,import.meta.url),'utf8');
function model(name,digest){
 const json=input('../../models/'+name+'.json');
 requireSource(sha(json)===digest);
 return JSON.parse(json);
}
function selection(){
 const {storage}=model('account-profile','e68ceeca673716857dfbde396ca77bdfa9ecc3f9cd436395989fb6b9bfddd3af');
 const {keys}=model('account-setup','1a43b3d50d4a5ddc5c64c1861cb59427cb06107172d2d9f7c7cf871b1bc63fd9');
 const {custody}=model('recovery-policy','0804ef8a55e2bbd956a9d97fa5452d70931a9d875a16b286b5c798049b18c6ce');
 const {pages}=model('issuer-pages','5f9e0f4fc28100977e819f7162c2a36f681f46c069483b0c2faeb60c3f58511d');
 requireSource(keys.active===storage.activeKey&&pages.consent.script.store===custody.database);
 return {active:keys.active,store:custody.store,version:custody.version,identity:custody.identity};
}

const picker=`
let active,chosen,failed=false,unavailable=false;
const accountLock='uor.sessionLocked.v1';
function locked(){
 try{return localStorage.getItem(accountLock)==='1'}catch{return true}
}
function lockedStatus(){
 stop();
 status.textContent='Unlock the selected Prism account and reopen this request.';
}
window.addEventListener('storage',event=>{
 if(event.key===accountLock&&event.newValue==='1')lockedStatus();
});
keys.disabled=true;
function select(index){
 keys.selectedIndex=index;
 chosen=options[index];
 for(const button of controls)if(actions.some(a=>a.target===button.id&&a.decision===ui.approveDecision))
   button.disabled=!chosen||failed;
 status.textContent=chosen?text.ready:'Choose an enrolled Prism account to continue.';
}
function stop(){
 failed=true;
 select(-1);
 keys.disabled=true;
 status.textContent='Prism account unavailable or changed. Reopen the authorization request.';
}
async function custody(includeEntries){
 const read=op=>new Promise((ok,fail)=>{op.onsuccess=()=>ok(op.result);op.onerror=()=>fail(op.error)});
 const opening=indexedDB.open(text.store,selection.version);
 opening.onupgradeneeded=()=>opening.transaction.abort();
 const db=await read(opening);
 try{
   const tx=db.transaction(selection.store,ui.storeMode);
   const store=tx.objectStore(selection.store);
   const completed=new Promise((ok,fail)=>{tx.oncomplete=ok;tx.onabort=tx.onerror=fail});
   const [current,entries]=await Promise.all([read(store.get(selection.active)),includeEntries?read(store.getAll()):null,completed]);
   return {current,entries};
 }finally{db.close()}
}
async function confirm(){
 if(failed||locked()||!chosen||options[keys.selectedIndex]!==chosen||Date.now()/1000>=until||
   (await custody(false)).current!==active||failed||locked())throw Error();
}
`;

export function assembleConsent(source){
 const base=input('../cloudflare/worker/shim52.mjs');
 requireSource(sha(base)==='0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
 if(source===undefined)source=base;
 requireSource(source===base||source===assembleDevice());
 return lowerConsent(source,base);
}

export function consentTemplate(source){
 requireSource(sha(source)==='ff22ba52fb0daef197a247345c8f10c70dc277915fcce783e9d33e434f16d0ca');
 return lowerConsent(source,source);
}

function lowerConsent(source,base){
 const start=base.indexOf('async function runConsentDialog('),end=base.indexOf('function renderConsent(',start);
 requireSource(start>0&&end>start);
 const original=base.slice(start,end);
 let dialog=original;
 function edit(from,to){
   requireSource(dialog.indexOf(from)>=0&&dialog.indexOf(from)===dialog.lastIndexOf(from));
   dialog=dialog.replace(from,()=>to);
 }
 edit('let busy=false;',`let busy=false;const selection=${JSON.stringify(selection())};${picker}`);
 edit('const{record,subject}=options[keys.selectedIndex];',
   'keys.disabled=true;await confirm();const{record,subject}=chosen;');
 edit('target.searchParams.set(rd.codeParam,','await confirm();target.searchParams.set(rd.codeParam,');
 edit('status.textContent=text.expired;busy=false','if(locked())lockedStatus();else stop();busy=false');
 const read=original.indexOf('const read=op=>'),loop=original.indexOf('for(const record of entries)');
 requireSource(read>0&&loop>read);
 edit(original.slice(read,loop),'if(locked())return lockedStatus();const {current,entries}=await custody(true);active=current;');
 edit('for(const record of entries){','for(const record of entries){if(failed||locked())return lockedStatus();');
 edit('const identity=(await response.json())[ui.replyData]?.[ui.replyField];',
   'if(!response.ok)throw Error();const reply=await response.json();if(reply.errors?.length)throw Error();const identity=reply[ui.replyData]?.[ui.replyField];');
 edit('if(!identity?.[ui.replyOk]||!identity[ui.replyUri])continue;',
   'if(identity?.[ui.replyOk]!==true||!identity[ui.replyUri]||identity[selection.identity]!==publicKeyRaw)continue;');
 edit('}catch{}}if(options.length){for(const control of controls)control.disabled=false;status.textContent=text.ready;return;}}catch{}status.textContent=text.missing;',
 `}catch{unavailable=true;}}
 if(failed||locked())return lockedStatus();
 if(options.length){
   select(options.findIndex(row=>row.record[selection.identity]===active));
   keys.addEventListener('change',event=>{
     if(!busy&&!failed&&event.isTrusted)select(keys.selectedIndex);
   });
   keys.disabled=false;
   return;
 }
 status.textContent=unavailable?'Prism could not verify the enrolled accounts. Try again.':text.missing;
 }catch{stop()}`);
 requireSource(source.split(original).length===2);
 return source.replace(original,()=>dialog);
}
