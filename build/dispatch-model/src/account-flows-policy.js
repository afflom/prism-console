// Generic model-driven runner for runtime.accountControl.flows (v6).
// Zero domain rules in accountVal, allowlisted writes in accountPut,
// explicit takeField effects in accountAct, and zero nested closures.
function accountPut(flow,facts,path,value){
if(path.startsWith('state.')){
const field=path.slice(6);
if(!accounts.flowWrites.state.includes(field))throw Error('Forbidden account state write '+path);
state[field]=value;
return;
}
if(path.includes('.')||!(accounts.flowWrites.flows[flow]||[]).includes(path))throw Error('Forbidden account flow write '+flow+'.'+path);
facts[path]=value;
}
function accountVal(expr,facts){
if(typeof expr==='string')return expr[0]==="'"?expr.slice(1):graphValue(facts,expr);
if(!expr||typeof expr!=='object')return expr;
if(!Array.isArray(expr)){
const out={};
for(const key of Object.keys(expr))out[key]=accountVal(expr[key],facts);
return out;
}
if(!expr.length)return [];
const op=expr[0];
if(op==='and'){
let last=true;
for(let i=1;i<expr.length;i++){last=accountVal(expr[i],facts);if(!last)return last;}
return last;
}
if(op==='or'){
let last;
for(let i=1;i<expr.length;i++){last=accountVal(expr[i],facts);if(last)return last;}
return last;
}
if(op==='if')return accountVal(accountVal(expr[1],facts)?expr[2]:expr[3],facts);
if(op==='at'){
let cur=accountVal(expr[1],facts);
for(let i=2;i<expr.length;i++)cur=cur?.[accountVal(expr[i],facts)];
return cur;
}
if(op==='find'||op==='count'||op==='filter'||op==='some'||op==='every'||op==='map'){
const list=accountVal(expr[1],facts),name=accountVal(expr[2],facts),body=expr[3];
if(!Array.isArray(list))return op==='count'?0:op==='some'||op==='every'?false:op==='map'?[]:undefined;
const had=Object.hasOwn(facts,name),prev=facts[name];
try{
if(op==='find'){for(const x of list){facts[name]=x;if(accountVal(body,facts))return x;}return undefined;}
if(op==='count'){let n=0;for(const x of list){facts[name]=x;if(accountVal(body,facts))n++;}return n;}
if(op==='filter'){const out=[];for(const x of list){facts[name]=x;if(accountVal(body,facts))out.push(x);}return out;}
if(op==='some'){for(const x of list){facts[name]=x;if(accountVal(body,facts))return true;}return false;}
if(op==='every'){for(const x of list){facts[name]=x;if(!accountVal(body,facts))return false;}return true;}
const out=[];for(const x of list){facts[name]=x;out.push(accountVal(body,facts));}return out;
}finally{if(had)facts[name]=prev;else delete facts[name];}
}
const vals=[];
for(let i=1;i<expr.length;i++)vals.push(accountVal(expr[i],facts));
const [a,b]=vals;
switch(op){
case'list':return vals;
case'not':return !a;
case'eq':return a===b;
case'neq':return a!==b;
case'gt':return a>b;
case'add':return a+b;
case'sub':return a-b;
case'cat':return vals.join('');
case'trim':return String(a||'').trim();
case'isArray':return Array.isArray(a);
case'includes':return Array.isArray(a)&&a.includes(b);
case'merge':return {...a,...b};
case'clone':return structuredClone(a);
case'sameId':return sameIdentity(a,b);
case'sameRec':return sameRecord(a,b);
case'identity':return privateIdentity();
case'locked':return accountLocked();
case'busy':return checkingAssistant;
case'provider':return providerName(a);
case'idDigest':return identityDigest(a);
case'marker':return accountMarker(a);
case'is':return accountIs(a,b);
case'text':return accountText(a,b);
case'roleLabel':return ROLES[a]||a;
case'getResult':return delegationResults.get(a);
case'nowSec':return Math.floor(Date.now()/1000);
case'isoNow':return new Date().toISOString();
case'uuid':return crypto.randomUUID().slice(0,a);
case'jwt':return decodeJwtPayloadUnsafe(a);
case'b64u':return b64u(new Uint8Array(a));
case'b64uJson':return b64u(UOR_TE.encode(JSON.stringify(a)));
case'b64uTail':return b64u(new Uint8Array(a).slice(-b));
case'b64e':return b64e(new Uint8Array(a));
case'append':return [...a,b];
}
throw Error('Unknown account value '+op);
}
function accountAct(act,vals){
const [a,b,c,d]=vals;
switch(act){
case'gql':return gql(accounts.requests[a],b,c);
case'gqlFull':return gqlFull(accounts.requests[a],b,c);
case'commit':return commitAccountUpdate(a);
case'query':return delegatedQuery(a,b,c,d);
case'flow':return accountRun(a,{...b});
case'setResult':delegationResults.set(a,b);return;
case'delResult':delegationResults.delete(a);return;
case'takeField':{const node=el(a),raw=node?.value??'',out=b?.trim?raw.trim():raw;if(node&&b?.clear)node.value='';return out;}
case'setAudience':pendingAudience.set(a,b);return;
case'notify':pushNotification(a,b);return;
case'setBusy':checkingAssistant=a;return;
case'genKey':return crypto.subtle.generateKey(a,b,c);
case'exportKey':return crypto.subtle.exportKey(a,b);
case'sign':return crypto.subtle.sign(a,b,UOR_TE.encode(c));
case'push':a.push(b);return;
case'download':{const link=document.createElement('a');link.href=URL.createObjectURL(new Blob([JSON.stringify(a,null,2)],{type:'application/json'}));link.download=b;link.click();return;}
case'renderAccount':renderAccountView();return;
}
throw Error('Unknown account action '+act);
}
function accountSync(target,facts,flow){
const name=typeof target==='string'?target:flow;
const steps=typeof target==='string'?accounts.flows[target]:target;
if(typeof target==='string')Object.assign(facts,{accounts,state});
for(const row of steps){
if(row.if&&!accountVal(row.if,facts))continue;
if(row.then)accountSync(row.then,facts,name);
if(row.let)for(const key of Object.keys(row.let))accountPut(name,facts,key,accountVal(row.let[key],facts));
if(row.do){
const args=[];
for(let i=1;i<row.do.length;i++)args.push(accountVal(row.do[i],facts));
const out=accountAct(row.do[0],args);
if(row.as)accountPut(name,facts,row.as,out);
}
}
}
async function accountRun(target,facts,flow){
const name=typeof target==='string'?target:flow;
const steps=typeof target==='string'?accounts.flows[target]:target;
if(typeof target==='string')Object.assign(facts,{accounts,state});
for(const row of steps){
if(row.if&&!accountVal(row.if,facts)){
if(row.else){const r=await accountRun(row.else,facts,name);if(r!==accountRun)return r;}
continue;
}
if(row.try){
try{
const r=await accountRun(row.try,facts,name);
if(r!==accountRun)return r;
}catch(error){
if(!row.catch)throw error;
const r=await accountRun(row.catch,facts,name);if(r!==accountRun)return r;
}finally{
if(row.finally){const r=await accountRun(row.finally,facts,name);if(r!==accountRun)return r;}
}
continue;
}
if(row.each){
const list=accountVal(row.each,facts);
for(const item of list){
accountPut(name,facts,'item',item);
const r=await accountRun(row.then,facts,name);
if(r!==accountRun)return r;
}
continue;
}
if(row.then){const r=await accountRun(row.then,facts,name);if(r!==accountRun)return r;}
if(row.let)for(const key of Object.keys(row.let))accountPut(name,facts,key,accountVal(row.let[key],facts));
if(row.check)accountStep(row.check,accountVal(row.with,facts));
if(row.must)requireMatch(accountVal(row.must,facts));
if(row.do){
const args=[];
for(let i=1;i<row.do.length;i++)args.push(accountVal(row.do[i],facts));
let out=accountAct(row.do[0],args);
if(out&&typeof out.then==='function')out=await out;
if(row.as)accountPut(name,facts,row.as,out);
}
if(Object.hasOwn(row,'return'))return accountVal(row.return,facts);
}
return accountRun;
}
async function readOwnAccount(identity){return accountRun('readOwn',{identity});}
function markContact(reply,issuer,email){accountSync('contact',{reply,issuer,email});}
function markLinked(reply,link,token){accountSync('linked',{reply,link,token});}
async function unlinkOidcIdentity(link,inputId){await accountRun('unlink',{link,inputId});}
async function testTemporaryAssistant(plan){return accountRun('assistant',{plan});}
async function observeDelegation({id,execution:{receipt,checks}}){return accountRun('observe',{id,receipt,checks});}
async function registerAssistantToAccount(name,rawKey,wanted){return accountRun('register',{name,rawKey,wanted});}
async function generateAndRegisterAgent(name,wanted){return accountRun('generate',{name,wanted});}
async function loadConnectedAgents(){await accountRun('agents',{});}
