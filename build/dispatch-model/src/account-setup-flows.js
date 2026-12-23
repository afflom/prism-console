// Generic model-driven runner for runtime.accountSetup.flows.
// Zero nested closures, zero domain rules in setupVal, strict flowWrites
// allowlists in setupPut (state, profile, and per-flow locals), and
// setupRun serves as its own internal no-return sentinel.
function setupPut(flow,facts,path,value){
if(path.startsWith('state.')){
const field=path.slice(6);
if(!setup.flowWrites.state.includes(field))throw Error('Forbidden setup state write '+path);
state[field]=value;
return;
}
if(path.startsWith('profile.')){
const field=path.slice(8);
if(!setup.flowWrites.profile.includes(field))throw Error('Forbidden setup state write '+path);
state.profile[field]=value;
return;
}
if(path.includes('.')||!(setup.flowWrites.flows[flow]||[]).includes(path))throw Error('Forbidden setup flow write '+flow+'.'+path);
facts[path]=value;
}
function setupVal(expr,facts){
if(typeof expr==='string')return expr[0]==="'"?expr.slice(1):graphValue(facts,expr);
if(!expr||typeof expr!=='object')return expr;
if(!Array.isArray(expr)){
const out={};
for(const key of Object.keys(expr))out[key]=setupVal(expr[key],facts);
return out;
}
if(!expr.length)return [];
const op=expr[0];
if(op==='and'){
let last=true;
for(let i=1;i<expr.length;i++){last=setupVal(expr[i],facts);if(!last)return last;}
return last;
}
if(op==='or'){
let last;
for(let i=1;i<expr.length;i++){last=setupVal(expr[i],facts);if(last)return last;}
return last;
}
if(op==='nullish'){
const a=setupVal(expr[1],facts);
return a??setupVal(expr[2],facts);
}
if(op==='if')return setupVal(setupVal(expr[1],facts)?expr[2]:expr[3],facts);
if(op==='find'||op==='filter'||op==='some'||op==='map'){
const list=setupVal(expr[1],facts),name=setupVal(expr[2],facts),body=expr[3];
if(!Array.isArray(list))return op==='some'?false:op==='map'?[]:undefined;
const had=Object.hasOwn(facts,name),prev=facts[name];
try{
if(op==='find'){for(const x of list){facts[name]=x;if(setupVal(body,facts))return x;}return undefined;}
if(op==='filter'){const out=[];for(const x of list){facts[name]=x;if(setupVal(body,facts))out.push(x);}return out;}
if(op==='some'){for(const x of list){facts[name]=x;if(setupVal(body,facts))return true;}return false;}
const out=[];for(const x of list){facts[name]=x;out.push(setupVal(body,facts));}return out;
}finally{if(had)facts[name]=prev;else delete facts[name];}
}
const vals=[];
for(let i=1;i<expr.length;i++)vals.push(setupVal(expr[i],facts));
const [a,b,c]=vals;
switch(op){
case'list':return vals;
case'not':return !a;
case'bool':return Boolean(a);
case'eq':return a===b;
case'neq':return a!==b;
case'neNull':return a!=null;
case'add':return a+b;
case'sub':return a-b;
case'str':return String(a);
case'trim':return String(a||'').trim();
case'lower':return String(a||'').trim().toLowerCase();
case'len':return a.length;
case'indexOf':return a.indexOf(b);
case'lastIndexOf':return a.lastIndexOf(b);
case'strIncludes':return a.includes(b);
case'includes':return Array.isArray(a)&&a.includes(b);
case'isArray':return Array.isArray(a);
case'hasOwn':return Object.hasOwn(a,b);
case'at':return a?.[b];
case'atIdx':return Array.isArray(a)?a.at(b):undefined;
case'prop':return a[b];
case'entries':return Object.entries(a);
case'fromEntries':return Object.fromEntries(a);
case'merge':return Object.assign({},...vals);
case'append':return [...a,b];
case'copyArr':return [...a];
case'range':{const out=[];for(let i=a;i<b;i++)out.push(i);return out;}
case'graphVal':return graphValue(a,b);
case'isoNow':return new Date().toISOString();
case'b64uTail':return b64u(new Uint8Array(a).slice(-b));
case'b64d':return b64d(a);
case'b64e':return b64e(new Uint8Array(a));
case'identity':return privateIdentity();
case'setupIs':return setupIs(a,b);
case'setupText':return setupText(a,b);
case'setupOwner':return setupOwner();
case'setupEnvelope':return setupEnvelope(a,b,c);
case'setupProviders':return setupProviders(a);
case'journeyText':return journeyText(a,b);
case'isValidHandle':return isValidHandleLocal(a);
case'progressMatches':return progressMatches(a,b,c);
case'decodeJwt':return decodeJwtPayloadUnsafe(a);
case'providerName':return providerName(a);
case'queryTabs':return Array.from(document.querySelectorAll(a));
case'mkEl':return mkEl(a,b,c);
}
throw Error('Unknown setup value '+op);
}
function setupAct(act,vals){
const [a,b,c]=vals;
switch(act){
case'flow':return setupRun(a,{...b});
case'syncFlow':return setupSync(a,{...b});
case'txt':txt(a,b);return;
case'setAttr':a.setAttribute(b,c);return;
case'replaceChildren':el(a)?.replaceChildren(...b);return;
case'gql':return gql(a,b,c);
case'genKey':return crypto.subtle.generateKey(a,b,c);
case'exportKey':return crypto.subtle.exportKey(a,b);
case'sign':return crypto.subtle.sign(a,b,c);
case'vaultKeys':return custodyGetAllVaultKeys(a,b);
case'loadCustody':return loadExistingCustody();
case'putMetas':{const jobs=[];for(const [k,v] of a)jobs.push(custodyPutMeta(k,v));return Promise.all(jobs);}
case'localSet':try{localStorage.setItem(a,b);}catch{}return;
case'signPae':return signPaeB64(a);
case'sha256':return uorSha256Hex(UOR_TE.encode(a));
case'recordAction':recordAccountAction(a,b);return;
case'saveProfile':saveProfileLocal();return;
case'renderWidgets':renderAvatarWidgets();return;
case'renderAccount':renderAccountView();return;
case'renderRoute':({profile:renderProfileFields,onboarding:renderOnboardingWizard,home:renderHome})[a]?.();return;
case'renderCustody':renderCustodySummary();return;
case'renderProfile':renderProfileFields();return;
case'renderWizard':renderOnboardingWizard();return;
case'notify':pushNotification(a,b);return;
case'setStep':setOnboardingStep(a);return;
case'loadAgents':return loadConnectedAgents();
case'markLinked':markLinked(a,b,c);return;
case'markContact':markContact(a,b,c);return;
case'push':a.push(b);return;
case'incReadVersion':state.accountReadVersion++;return;
}
throw Error('Unknown setup action '+act);
}
function setupSync(target,facts,flow){
const name=typeof target==='string'?target:flow;
const steps=typeof target==='string'?setup.flows[target]:target;
if(typeof target==='string')Object.assign(facts,{setup,state,config});
for(const row of steps){
if(row.if&&!setupVal(row.if,facts)){
if(row.else){const r=setupSync(row.else,facts,name);if(r!==setupSync)return r;}
continue;
}
if(row.try){
try{
const r=setupSync(row.try,facts,name);
if(r!==setupSync)return r;
}catch(error){
if(row.catch){const r=setupSync(row.catch,{...facts,error},name);if(r!==setupSync)return r;}
if(!row.catch||row.rethrow)throw error;
}
continue;
}
if(row.each){
const list=setupVal(row.each,facts);
for(const item of list){
setupPut(name,facts,'item',item);
const r=setupSync(row.then,facts,name);
if(r!==setupSync)return r;
}
continue;
}
if(row.then){const r=setupSync(row.then,facts,name);if(r!==setupSync)return r;}
if(row.let)for(const key of Object.keys(row.let))setupPut(name,facts,key,setupVal(row.let[key],facts));
if(row.step)setupStep(setupVal(row.step,facts),setupVal(row.with,facts));
if(row.do){
const args=[];
for(let i=1;i<row.do.length;i++)args.push(setupVal(row.do[i],facts));
const out=setupAct(row.do[0],args);
if(row.as)setupPut(name,facts,row.as,out);
}
if(Object.hasOwn(row,'return'))return setupVal(row.return,facts);
}
return setupSync;
}
async function setupRun(target,facts,flow){
const name=typeof target==='string'?target:flow;
const steps=typeof target==='string'?setup.flows[target]:target;
if(typeof target==='string')Object.assign(facts,{setup,state,config});
for(const row of steps){
if(row.if&&!setupVal(row.if,facts)){
if(row.else){const r=await setupRun(row.else,facts,name);if(r!==setupRun)return r;}
continue;
}
if(row.try){
try{
const r=await setupRun(row.try,facts,name);
if(r!==setupRun)return r;
}catch(error){
if(row.catch){const r=await setupRun(row.catch,{...facts,error},name);if(r!==setupRun)return r;}
if(!row.catch||row.rethrow)throw error;
}
continue;
}
if(row.each){
const list=setupVal(row.each,facts);
for(const item of list){
setupPut(name,facts,'item',item);
const r=await setupRun(row.then,facts,name);
if(r!==setupRun)return r;
}
continue;
}
if(row.then){const r=await setupRun(row.then,facts,name);if(r!==setupRun)return r;}
if(row.let)for(const key of Object.keys(row.let))setupPut(name,facts,key,setupVal(row.let[key],facts));
if(row.step)setupStep(setupVal(row.step,facts),setupVal(row.with,facts));
if(row.do){
const args=[];
for(let i=1;i<row.do.length;i++)args.push(setupVal(row.do[i],facts));
let out=setupAct(row.do[0],args);
if(out&&typeof out.then==='function')out=await out;
if(out===setupRun)out=undefined;
if(row.as)setupPut(name,facts,row.as,out);
}
if(Object.hasOwn(row,'return'))return setupVal(row.return,facts);
}
return setupRun;
}
function renderAccountProgress(){setupSync('renderAccountProgress',{});}
function accountProgressReceipt(owner,answer){setupSync('accountProgressReceipt',{owner,answer});}
async function checkHandleLive(value){return setupRun('checkHandleLive',{value});}
async function hydrateUserAccountFromRekor(){return setupRun('hydrateUserAccountFromRekor',{});}
async function enrollNewUserAccount(name,display){return setupRun('enrollNewUserAccount',{name,display});}
async function getOidcLinkNonce(){return setupRun('getOidcLinkNonce',{});}
async function commitAccountUpdate(change){return setupRun('commitAccountUpdate',{change});}
async function linkOidcIdentity(selected,address,proof=''){return setupRun('linkOidcIdentity',{selected,address,proof});}
async function toggleOnboardingSkip(name){return setupRun('toggleOnboardingSkip',{name});}
