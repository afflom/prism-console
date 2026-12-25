// Release candidate only. The signed Account controller remains the input.
// Verify the exact selected account, without appointing, replacing or switching
// a user based on key order, profile labels or an unavailable network response.
import {createHash} from 'node:crypto';

const locks=`
const accountLock='uor.sessionLocked.v1';
let accountRead=0,accountIssue=false,priorSubject;
function lockedOnDevice(){
 try{return localStorage.getItem(accountLock)==='1'}catch{return true}
}
function lockAccount(){
 accountRead++;
 state.sessionLocked=true;
 state._whoRefreshed=null;
 renderCustodySummary();
 renderAccountView();
}
if(lockedOnDevice())state.sessionLocked=true;
window.addEventListener('storage',event=>{
 if(event.key===accountLock&&event.newValue==='1')lockAccount();
});
function accountLockChanged(locked){
 if(locked){
  lockAccount();
  localStorage.setItem(accountLock,'1');
 }else{
  const wasLocked=state.sessionLocked;
  localStorage.removeItem(accountLock);
  state.sessionLocked=false;
  if(wasLocked&&state.custody)refreshSelectedAccount(state.custody,accountRead);
 }
}
function accountUnavailable(){
 if(state.sessionLocked)return;
 accountIssue=true;
 state.issuance=null;
 state.custodyUnissued=true;
 renderCustodySummary();
}
function verificationStatus(){
 if(!accountIssue||!state.custodyUnissued||state.sessionLocked)return;
 txt('noti-custody-text','Account verification unavailable');
 txt('acct-role-pill','Unverified');
 txt('acct-identity-summary','Check the selected device key and use Sign In / Unlock to retry.');
}
async function refreshSelectedAccount(chosen,attempt){
 const store=config.accountProfile.storage,raw=chosen.publicKeyRaw;
 const current=()=>attempt===accountRead&&state.custody===chosen&&!state.sessionLocked&&!lockedOnDevice();
 try{
  if(!current()||await custodyGet(store.activeKey)!==raw||!current())throw Error();
  const w=await gql('{ whoAmI }',{},{requireAuth:true}),who=w?.whoAmI;
  if(!current()||await custodyGet(store.activeKey)!==raw||!current())throw Error();
  if(who?.authenticated!==true||!who.uri||who.publicKeyRaw!==raw||who.isDelegatedAgent||
     priorSubject&&priorSubject!==who.uri)throw Error();
  const certObj={certificate:{subject:who.uri,publicKey:{alg:'Ed25519',raw}},role:who.role||'contributor',claims:w?._meta?.['uor/authenticatedActor']?.claims||[]};
  state.issuance=certObj;state.custodyUnissued=false;accountIssue=false;
  renderCustodySummary();
  await custodyPutMeta(store.vaultIssuance+raw,certObj);
  if(!current())return;
  syncPersonalPrismsIntoDrawer().catch(()=>{});
  hydrateUserAccountFromRekor().catch(()=>{});
  if(state.route==='account'||state.route==='onboarding')loadConnectedAgents().catch(()=>{});
 }catch{if(current())accountUnavailable()}
}
`;

const restore=`
 if(attempt!==accountRead)throw Error('Account changed.');
 state.vaultKeys=keys;
 if(!activeId&&!keys.length){renderCustodySummary();return null}
 const chosen=keys.find(k=>k.publicKeyRaw===activeId);
 if(!chosen){
  state.custody=null;state.issuance=null;state.custodyUnissued=true;
  renderCustodySummary();renderAccountView();accountUnavailable();
  throw Error('Select an available device key in Account.');
 }
 const chosenIss=await custodyGet(store.vaultIssuance+activeId);
 if(attempt!==accountRead||await custodyGet(store.activeKey)!==activeId||attempt!==accountRead)
   throw Error('Account changed.');
 state.custody=chosen;
 priorSubject=[chosenIss,iss].find(row=>row?.certificate?.publicKey?.raw===activeId&&row.certificate.subject)?.certificate.subject;
 accountIssue=false;
 state.issuance=null;
 state.anchor=anc?.publicKeyRaw===activeId?anc:null;
 state.custodyUnissued=!state.issuance;
 renderCustodySummary();
 if(!state.sessionLocked&&!lockedOnDevice()){
  await refreshSelectedAccount(chosen,attempt);
  if(attempt!==accountRead||state.sessionLocked||lockedOnDevice()||
     await custodyGet(store.activeKey)!==activeId||attempt!==accountRead)
    throw Error('Account changed.');
 }
 return chosen;
}
`;

export function assembleAccountRestore(source){
 if(createHash('sha256').update(source).digest('hex')!=='f09d55cf976dfba2322d714a327d56bbfd7f52d12f6e6ee7a9c31cd544095a8f')
   throw Error('Unexpected Account application');
 return lower(source,'application');
}

// Match the same reviewed fragments before release generation.
export function accountTemplate(source,part){
 const pins={
   vault:'6270ec9917d91b9708521ee93faf8df6ad3cac2ff950903dde4e5bb08c986196',
   profile:'6a6afc1a8be37368028e010d2b6dc27a59a3f5095c2c7a9f51948a3d9486f1ec',
   requests:'b1b406a2675abbe230cb3d9bb117698bfd7531e9859a9d488710d1decaa2d31f',
   startup:'75bad2efa03a0390dca661c7242b3e4cc35ce8de28aaca9b153ebd1056bf543f'
 };
 if(createHash('sha256').update(source).digest('hex')!==pins[part])throw Error('Unexpected Account template');
 return lower(source,part);
}
function lower(source,part){
 const app=part==='application';
 const edit=(old,value)=>{
   if(source.split(old).length!==2)throw Error('Unexpected Account layout');
   source=source.replace(old,()=>value);
 };
 if(app||part==='vault'){
 // Look up the selected record even when the catalog omits its identifier.
 // Preserve all original transaction safeguards on the key creation path.
 edit('if(!db){if(next)throw failure;return [];}','if(!db)throw failure;');
 edit("const old=store.get(legacy),index=store.get('vault-index');",
   "const old=store.get(legacy),active=store.get(config.accountProfile.storage.activeKey),index=store.get('vault-index');");
 edit('for(const id of new Set(ids)){','for(const id of new Set(!next&&active.result?[...ids,active.result]:ids)){');
 edit('if(!key&&id===first?.publicKeyRaw)return;','if(!key&&(id===first?.publicKeyRaw||!next&&active.result))return;');
 }
 if(app||part==='profile'){
 edit('function renderCustodySummary(){',
   'function renderCustodySummary(){renderAccountSummary();verificationStatus()}function renderAccountSummary(){');
 edit('async function loadExistingCustody(){',locks+'async function loadExistingCustody(){\n const attempt=++accountRead;');
 const a=source.indexOf(' state.vaultKeys=keys;'),b=app?source.indexOf('async function buildBearer()'):source.length;
 if(a<0||b<a)throw Error('Unknown Account restore function');
 edit(source.slice(a,b),restore);
 if(!app)edit('async function loadExistingCustody(){',
   'async function loadExistingCustody(unlock=false){if(unlock){localStorage.removeItem(accountLock);state.sessionLocked=false;}');
 }
 if(app||part==='requests'){
 if(!app)edit('session(locked){if(locked){','session(locked){accountLockChanged(locked);if(locked){');
 edit('async function buildBearer(){','async function buildBearer(){if(state.sessionLocked||lockedOnDevice())return null;');
 edit('async function signPaeB64(a){',"async function signPaeB64(a){if(state.sessionLocked||lockedOnDevice())throw Error('Unlock the account.');");
 edit('const b=c?await buildBearer().catch(()=>null):null;if(b)g.authorization=b;',
   "const owner=state.custody,b=c?await buildBearer().catch(()=>null):null;if(f.requireAuth&&!b||b&&(owner!==state.custody||state.sessionLocked||lockedOnDevice()))throw Error('Unlock the selected account.');if(b)g.authorization=b;");
 edit('f.checkStream?.(true);state.custodyUnissued=true;renderCustodySummary();',
   'f.checkStream?.(true);accountUnavailable();');
 edit('if(e.status===401&&g.authorization&&!f.requireAuth){','if(e.status===401&&g.authorization&&!f.requireAuth&&owner===state.custody){');
 }
 if(app){
 // Sign In reuses a saved key even while issuer validation is pending.
 edit('"if":[["present found.publicKeyRaw","!present state.custodyUnissued"]],"return":"found"',
   '"if":[["present found.publicKeyRaw"]],"return":"found"');
 edit('(state)["sessionLocked"]=p0;(drawerRequest)["session"](p0);',
   'accountLockChanged(p0);(drawerRequest)["session"](p0);');
 edit('case "reloadKey":{(state)["sessionLocked"]=false;',
   'case "reloadKey":{localStorage.removeItem(accountLock);(state)["sessionLocked"]=false;');
 }
 if(app||part==='startup')edit('loadExistingCustody().catch(()=>{});applyRoute(routeFromHash());',
   'loadExistingCustody().catch(accountUnavailable);applyRoute(routeFromHash());');
 return source;
}
