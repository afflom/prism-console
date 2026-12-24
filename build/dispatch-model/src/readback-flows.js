// Generic model-driven runner for runtime.journeyReadback.flows.
// Zero domain rules in readbackVal, strict flowWrites allowlist in
// readbackPut (no dotted local writes), and readbackRun serves as its own
// internal no-return sentinel.
function readbackPut(flow,facts,path,value){
if(path.includes('.')||!(readback.flowWrites[flow]||[]).includes(path))throw Error('Forbidden readback flow write '+flow+'.'+path);
facts[path]=value;
}
function readbackVal(expr,facts){
if(typeof expr==='string')return expr[0]==="'"?expr.slice(1):graphValue(facts,expr);
if(!expr||typeof expr!=='object')return expr;
if(!Array.isArray(expr)){
const out={};
for(const key of Object.keys(expr))out[key]=readbackVal(expr[key],facts);
return out;
}
if(!expr.length)return [];
const op=expr[0];
if(op==='and'){
let last=true;
for(let i=1;i<expr.length;i++){last=readbackVal(expr[i],facts);if(!last)return last;}
return last;
}
if(op==='or'){
let last;
for(let i=1;i<expr.length;i++){last=readbackVal(expr[i],facts);if(last)return last;}
return last;
}
if(op==='if')return readbackVal(readbackVal(expr[1],facts)?expr[2]:expr[3],facts);
if(op==='find'||op==='count'||op==='filter'||op==='map'){
const list=readbackVal(expr[1],facts),name=readbackVal(expr[2],facts),body=expr[3];
if(op==='map'&&!Array.isArray(list))throw TypeError('Expected array');
if(!Array.isArray(list))return op==='count'?0:undefined;
const had=Object.hasOwn(facts,name),prev=facts[name];
try{
if(op==='find'){for(const x of list){facts[name]=x;if(readbackVal(body,facts))return x;}return undefined;}
if(op==='count'){let n=0;for(const x of list){facts[name]=x;if(readbackVal(body,facts))n++;}return n;}
if(op==='filter'){const out=[];for(const x of list){facts[name]=x;if(readbackVal(body,facts))out.push(x);}return out;}
const out=[];for(const x of list){facts[name]=x;out.push(readbackVal(body,facts));}return out;
}finally{if(had)facts[name]=prev;else delete facts[name];}
}
const vals=[];
for(let i=1;i<expr.length;i++)vals.push(readbackVal(expr[i],facts));
const [a,b,c]=vals;
switch(op){
case'list':return vals;
case'not':return !a;
case'eq':return a===b;
case'neq':return a!==b;
case'gt':return a>b;
case'add':return a+b;
case'sub':return a-b;
case'floor':return Math.floor(a);
case'cat':return vals.join('');
case'isStr':return typeof a==='string';
case'isUndef':return a===undefined;
case'prop':return a[b];
case'hasOwn':return a instanceof Map?a.has(b):a!=null&&Object.hasOwn(a,b);
case'at':return a instanceof Map?a.get(b):a?.[b];
case'atIdx':return Array.isArray(a)?a.at(b):undefined;
case'includes':return Array.isArray(a)&&a.includes(b);
case'keys':return a instanceof Map?[...a.keys()]:a?Object.keys(a):[];
case'entries':return a?Object.entries(a):[];
case'merge':return Object.assign({},...vals);
case'omit':{const out={...a};if(Array.isArray(b))for(const k of b)delete out[k];return out;}
case'range':{const out=[];for(let i=a;i<b;i++)out.push(i);return out;}
case'distinctList':{const out=[],s=new Set();if(Array.isArray(a))for(const x of a)if(!s.has(x)){s.add(x);out.push(x);}return out;}
case'distinctSize':return new Set(Array.isArray(a)?a:[a]).size;
case'tally':{const out=new Map();for(const x of a){const k=x[b];out.set(k,(out.get(k)||0)+1);}return out;}
case'maxBy':{if(!Array.isArray(a)||!a.length)return undefined;let best=a[0];for(let i=1;i<a.length;i++)if(Number(a[i][b])>Number(best[b]))best=a[i];return best;}
case'headersOf':{const out={};for(const [k,h] of Object.entries(b||{}))out[k]=a.headers.get(h);return out;}
case'iframeAttr':return el(a)?.querySelector(b)?.getAttribute(c);
case'json':return JSON.stringify(a);
case'parse':return JSON.parse(a);
case'nowPerf':return performance.now();
case'sameRec':return sameRecord(a,b);
case'graphVal':return graphValue(a,b);
case'marker':return accountMarker(a);
case'slot':return accountSlot(a);
case'readSlot':return readbackSlot(a);
case'page':return accountPage;
case'stage':return stageObservation;
case'getHandoff':return handoffActions.get(a);
case'identity':return privateIdentity();
case'confirmed':return confirmedReview;
case'is':return readbackIs(a,b);
case'text':return readbackText(a,b);
case'pick':return readbackPick(a,b);
case'init':return readbackInit(a);
case'rpc':return readbackCall(a,b,c);
case'stageRes':return stageResult(a,b,c);
case'prepStmt':return preparedStatement(a);
case'privBind':return privateBinding(a);
case'draftOpts':return draftOptions(a);
case'reviewed':return reviewedProposal(a);
case'admitted':return admittedReceipt(a);
case'graphTarget':return proposalReview().graphTarget(a);
}
throw Error('Unknown readback value '+op);
}
function readbackAct(act,vals){
const [a,b,c,d]=vals;
switch(act){
case'flow':return readbackRun(a,{...b});
case'ask':return readbackAsk(a,b,c);
case'send':return readbackSend(a,b);
case'fetchOpen':return fetch(a,b);
case'replyJson':return a.json();
case'mcp':return mcpCall(a,b,c);
case'sha256':return uorSha256Hex(UOR_TE.encode(a));
case'draftKey':return deriveDraftKey();
case'sleep':return new Promise(r=>setTimeout(r,a));
case'sessionSet':sessionStorage.setItem(a,b);return;
case'sessionRemove':sessionStorage.removeItem(a);return;
case'setStage':stageObservation=a;return;
case'setHandoff':handoffActions.set(a,b);return;
case'setKey':a[b]=c;return;
case'push':a.push(b);return;
case'callJourney':{
const readers={delegation:observeDelegation,handoff:observeHandoff,personal:observePersonal,account:observeAccount,review:observeReview};
return (readers[readback.kinds[a]]??observeContinuity)(b,c,d);
}
}
throw Error('Unknown readback action '+act);
}
function readbackSync(target,facts,flow){
const name=typeof target==='string'?target:flow;
const steps=typeof target==='string'?readback.flows[target]:target;
if(typeof target==='string')Object.assign(facts,{readback,state,config,reviewProtocol});
for(const row of steps){
if(row.if&&!readbackVal(row.if,facts)){
if(row.else){const r=readbackSync(row.else,facts,name);if(r!==readbackSync)return r;}
continue;
}
if(row.try){
try{
const r=readbackSync(row.try,facts,name);
if(r!==readbackSync)return r;
}catch(error){
if(!row.catch)throw error;
const r=readbackSync(row.catch,{...facts,error},name);if(r!==readbackSync)return r;
}
continue;
}
if(row.each){
const list=readbackVal(row.each,facts);
for(const item of list){
readbackPut(name,facts,'item',item);
const r=readbackSync(row.then,facts,name);
if(r!==readbackSync)return r;
}
continue;
}
if(row.then){const r=readbackSync(row.then,facts,name);if(r!==readbackSync)return r;}
if(row.let)for(const key of Object.keys(row.let))readbackPut(name,facts,key,readbackVal(row.let[key],facts));
if(row.step)readbackStep(readbackVal(row.step,facts),readbackVal(row.with,facts));
if(row.do){
const args=[];
for(let i=1;i<row.do.length;i++)args.push(readbackVal(row.do[i],facts));
const out=readbackAct(row.do[0],args);
if(row.as)readbackPut(name,facts,row.as,out);
}
if(Object.hasOwn(row,'return'))return readbackVal(row.return,facts);
}
return readbackSync;
}
async function readbackRun(target,facts,flow){
const name=typeof target==='string'?target:flow;
const steps=typeof target==='string'?readback.flows[target]:target;
if(typeof target==='string')Object.assign(facts,{readback,state,config,reviewProtocol});
for(const row of steps){
if(row.if&&!readbackVal(row.if,facts)){
if(row.else){const r=await readbackRun(row.else,facts,name);if(r!==readbackRun)return r;}
continue;
}
if(row.try){
try{
const r=await readbackRun(row.try,facts,name);
if(r!==readbackRun)return r;
}catch(error){
if(!row.catch)throw error;
const r=await readbackRun(row.catch,{...facts,error},name);if(r!==readbackRun)return r;
}
continue;
}
if(row.each){
const list=readbackVal(row.each,facts);
for(const item of list){
readbackPut(name,facts,'item',item);
const r=await readbackRun(row.then,facts,name);
if(r!==readbackRun)return r;
}
continue;
}
if(row.then){const r=await readbackRun(row.then,facts,name);if(r!==readbackRun)return r;}
if(row.let)for(const key of Object.keys(row.let))readbackPut(name,facts,key,readbackVal(row.let[key],facts));
if(row.step)readbackStep(readbackVal(row.step,facts),readbackVal(row.with,facts));
if(row.do){
const args=[];
for(let i=1;i<row.do.length;i++)args.push(readbackVal(row.do[i],facts));
let out=readbackAct(row.do[0],args);
if(out&&typeof out.then==='function')out=await out;
if(out===readbackRun)out=undefined;
if(row.as)readbackPut(name,facts,row.as,out);
}
if(Object.hasOwn(row,'return'))return readbackVal(row.return,facts);
}
return readbackRun;
}
function recordAccountAction(kind,reply){readbackSync('recordAccountAction',{kind,reply});}
async function observeAccount(journey){return readbackRun('observeAccount',{journey});}
async function checkPersonalStatement(prepared,ask){return readbackRun('checkPersonalStatement',{prepared,ask});}
function recordPersonalCommit(owner,prepared,published,systemBefore){readbackSync('recordPersonalCommit',{owner,prepared,published,systemBefore});}
function stageAction(app,prior,args,dk){readbackSync('stageAction',{app,prior,args,dk});}
async function observePersonal(journey,target){return readbackRun('observePersonal',{journey,target});}
async function proposalHead(){return readbackRun('proposalHead',{});}
async function checkedParent(live,installed){return readbackRun('checkedParent',{live,installed});}
async function requireCurrentReview(proposal,key,parent){await readbackRun('requireCurrentReview',{proposal,key,parent});}
function assemblyReadback(draft,{receipt,plan}){readbackSync('assemblyReadback',{draft,receipt,plan});}
async function inspectHandoff(entry,dismissed){return readbackRun('inspectHandoff',{entry,dismissed});}
async function finishGraphHandoff(draft,statement,submitted,owner,release){await readbackRun('finishGraphHandoff',{draft,statement,submitted,owner,release});}
async function observeHandoff(journey,target){return readbackRun('observeHandoff',{journey,target});}
async function observeJourney(journey,target){return readbackRun('observeJourney',{journey,target});}
async function observeContinuity({id,steps,execution},target){return readbackRun('observeContinuity',{id,steps,execution,target});}
function summarizeJourneys(model,results,cp){return readbackSync('summarizeJourneys',{model,results,cp});}
async function observeReview({id,execution:plan,steps},target,receipt){return readbackRun('observeReview',{id,plan,steps,target,receipt});}
