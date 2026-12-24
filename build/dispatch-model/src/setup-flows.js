async function deskRun(name,facts,plan=desk){
Object.assign(facts,{editor,state,desk:plan,authoring:config.authoring,protocol:reviewProtocol,all:facts});
for(const row of plan.flows[name]){
if(row.if&&!deskWays([row.if].flat(),facts))continue;
if(row.by){
const next=row.of.find(flow=>graphValue(facts,row.by)[flow]);
if(next)return deskRun(next,facts,plan);
continue;
}
for(const item of row.each?deskValue(row.each,facts):[facts.item]){
facts.item=item;
for(const [path,value] of Object.entries(row.let??{}))deskPut(facts,path,deskValue(value,facts));
if(row.check){
const [rule,more]=[row.check].flat(),known=more?{...facts,...deskValue(more,facts)}:facts;
if(plan===desk)deskStep(rule,known);else(plan===setup?setupStep:journeyStep)(rule,known,row.at&&deskValue(row.at,facts));
}
if(!row.do)continue;
const [act,...given]=[row.do].flat();
let out;
try{
out=await deskAct(act,given.map(value=>deskValue(value,facts)),facts);
}catch(error){
if(!row.caught&&!row.refuse&&!row.failed)throw error;
Object.assign(facts,{error:error.message,failure:error});
if(row.caught||row.failed)await deskRun(row.caught||row.failed,facts,plan);
if(row.refuse)throw deskRefusal(row.refuse,error);
if(row.failed)throw error;
}finally{
if(row.after)await deskRun(row.after,facts,plan);
}
if(row.as)deskPut(facts,row.as,out);
}
if(Object.hasOwn(row,'return'))return deskValue(row.return,facts);
}
}
function deskValue(value,facts){
if(typeof value==='string')return value[0]==="'"?value.slice(1):value[0]==='='?JSON.parse(value.slice(1)):graphValue(facts,value);
if(!Array.isArray(value)){
const made={};
for(const [key,part] of Object.entries(value)){
const one=deskValue(part,facts),spare=key.endsWith('?');
if(!spare||one!=null)made[spare?key.slice(0,-1):key]=one;
}
return made;
}
const [name,...parts]=value;
if(name==='these')return Object.fromEntries(parts.map(key=>[key,facts[key]]));
if(name==='with'){
const own={...facts},last=parts.pop();
for(const part of parts)Object.assign(own,deskValue(part,own));
return deskValue(last,own);
}
if(name==='map')return deskValue(parts[0],facts).map(row=>deskValue(parts[1],{...facts,row}));
if(name==='rows'){
const [list,ways]=parts.slice(0,2).map(part=>deskValue(part,facts));
return list?.filter(row=>{
const own={...facts,row};
return deskWays(ways,parts[2]?{...own,...deskValue(parts[2],own)}:own);
});
}
const all=parts.map(part=>deskValue(part,facts)),[a,b,c]=all;
switch(name){
case'list':return all;
case'or':return all.find(Boolean)??all.at(-1);
case'else':return a??b;
case'not':return !a;
case'same':return sameRecord(a,b);
case'holds':return deskWays(a,b??facts);
case'flag':return Boolean(a);
case'differs':return a!==b;
case'has':return a!=null&&Object.hasOwn(a,b);
case'at':return a!=null&&Object.hasOwn(a,b)?a[b]:undefined;
case'isList':return Array.isArray(a);
case'find':return a?.find(row=>row[b]===c);
case'last':return a.at(-1);
case'pluck':return a.map(row=>row[b]);
case'includes':return a.includes(b);
case'keys':return new Set(all.flatMap(one=>Object.keys(one)));
case'join':return Object.assign({},...all);
case'without':{const {[b]:_,...rest}=a;return rest;}
case'text':return all.map(String).join('');
case'trim':return a.trim();
case'lower':return a?.toLowerCase()??'';
case'copy':return structuredClone(a);
case'frozen':return Object.freeze({...a});
case'many':return Array.isArray(a)?a:[];
case'size':return a.length;
case'unique':return [...new Set(a.filter(Boolean))];
case'concat':return all.flat();
case'flat':return a.flat();
case'entries':return Object.entries(a);
case'only':return Object.fromEntries(Object.keys(b).map(key=>[key,a[key]]));
case'ranked':return [...a].sort((x,y)=>c.indexOf(x[b])-c.indexOf(y[b]));
case'sorted':{
const log=row=>Number(proposalLogIndex(row)||0),by={log:(x,y)=>log(x)-log(y),version:(x,y)=>cmpSemver(x.targetVersion,y.targetVersion)}[b];
return a.sort((x,y)=>c*by(x,y));
}
case'most':return Math.max(a,b);
case'sum':return a+b;
case'integer':return Number.isSafeInteger(a);
case'newer':return cmpSemver(a,b)>0;
case'after':return a.slice(b,c);
case'split':return String(a).split(b);
case'number':return Number(a);
case'spelled':return typeof a==='string'&&a.length===b&&[...a].every(x=>c.includes(x));
case'json':return JSON.stringify(a,null,b);
case'parse':return JSON.parse(a);
case'canon':return canonJsonStr(a);
case'encoded':return UOR_TE.encode(a);
case'decoded':return new TextDecoder().decode(a);
case'bytes':return b64d(a);
case'digest':return releaseDigest(a instanceof Uint8Array?a:UOR_TE.encode(a));
case'measured':return measured(a);
case'valid':return WebAssembly.validate(a);
case'report':return deskReport(a,facts);
case'within':return a.filter(one=>b!=null&&Object.hasOwn(b,one));
case'options':return Array.from(el(a).options,option=>option.value);
case'open':return Array.from(el(a).querySelectorAll(b)).filter(item=>!item.disabled);
case'field':return el(a).value;
case'entry':return el(a)?.value;
case'shown':return all.find(id=>el(id));
case'keeps':return b.some(text=>el(a)?.textContent.includes(text));
case'worded':return journeyText(a,facts);
case'message':return journeyText(facts.desk.messages[a],facts);
case'headers':return draftOptions(a);
case'identity':return privateIdentity();
case'owner':return journeyOwner();
case'scope':return scmNamespaceScope;
case'actionable':return actionableProposal(a);
case'visible':return visibleProposals();
case'reviewed':return reviewedProposal(a);
case'ruling':return reviewDecision(a,config.scmReview.quorum);
case'touching':return a.filter(op=>b.some(row=>changeKey(row)===changeKey(op)));
case'statement':return preparedStatement(a);
case'partLimit':return partitionPlan.limit;
case'pieces':return stageParts(a,b,c);
case'base64':return b64e(a);
case'chosen':return selectedFields();
case'recalled':return sessionStorage.getItem(a);
case'linked':return checkpointSource(a,b,c);
case'confirmed':return confirmedRevision(a,b);
}
return setupValue(name,all,facts);
}
async function deskAct(act,given,facts){
const {desk:plan}=facts,[a,b,c,d]=given;
if(Object.hasOwn(plan.flows,act))return deskRun(act,given.length?a:facts,plan);
switch(act){
case'call':return mcpCall(plan.method,...given);
case'keyed':return mcpCall(plan.method,a,draftOptions(b));
case'store':return draftRequest({name:desk.drafts,arguments:a});
case'key':return deriveDraftKey();
case'sha256':return uorSha256Hex(a);
case'transition':return checkTransitions(a,b);
case'request':return journeyAsk(...given);
case'settle':return journeyWrite(a,b,c&&((n,of)=>journeyStatus(el(facts.status))(c,{...facts,n,of})));
case'together':return Promise.all(b.map(item=>waitForCausalWrite(()=>deskRun(a,{...c,item},plan),{controller:c.controller})));
case'note':return journeyStatus(el(a))(b,facts);
case'notice':return pushNotification(a,b);
case'log':return console[a](b,facts.failure);
case'stop':throw Error(a);
case'confirm':return confirm(a);
case'custody':return loadExistingCustody();
case'newKey':return newCustodyKey(a,b);
case'saveKey':return custodyGetAllVaultKeys(a,b);
case'summary':return renderCustodySummary();
case'sign':return signedEnvelope(a,b,c);
case'head':return proposalHead();
case'reload':return loadPlatformData();
case'prisms':return refreshPersonalNamespacePrisms(a);
case'startPrisms':return void refreshPersonalNamespacePrisms();
case'keepScope':return void(scmNamespaceScope=a);
case'confirmReview':return void(confirmedReview=a&&Object.freeze(a));
case'checkReview':return checkedReviewStatement(a,b,c);
case'checkPart':return proposalReview().countersign(a,b,c);
case'requireCurrent':return requireCurrentReview(a,b,c);
case'checkCommit':return checkPersonalStatement(a,b);
case'recordCommit':return recordPersonalCommit(...given);
case'handoff':return reviewHandoff(a,text=>journeyStatus(el(facts.status))('progress',{text}));
case'readback':return assemblyReadback(a,b);
case'finish':return finishGraphHandoff(...given);
case'authorize':return proposalReview().authorize(a,b,proposalHead,()=>{
const current=privateIdentity();
journeyStep(d,{...facts,current});
return {...b,vars:c,signer:current};
},(pae,proved)=>{
facts.proved=proved;
return signPaeB64(pae);
});
case'hide':{const node=el(a);if(node)node.hidden=b;return;}
case'mark':return void el(a)?.classList.toggle('btn-primary',b);
case'views':return el(a).replaceChildren(...(c??[]).flatMap(row=>journeyView(plan.views[b],row)));
case'addCard':return el(a)?.prepend(...journeyView(plan.views[b],c));
case'dropCards':for(const card of [...el(a)?.children??[]])if((card.querySelector(b)?.textContent||'').startsWith(c))card.remove();return;
case'remember':return sessionStorage.setItem(a,b);
case'forget':return sessionStorage.removeItem(a);
case'write':return txt(a,b);
case'fill':return void(el(a).value=b);
case'allow':return void(el(a).disabled=!b);
case'offer':for(const option of el(a).options)option.disabled=!b.includes(option.value);return;
case'hold':for(const item of a)item.disabled=b;return;
case'label':return deskLabel(a,b,facts);
case'say':return deskLabel(desk.places.status,a,facts);
case'show':return deskShow(a);
case'graph':return showWorkspaceGraph(a.graph,a);
case'menus':return restoreMenus(a);
case'select':return selectService(a);
case'destination':return machineField(a);
case'draw':return drawMachine(...given);
case'composition':return editor.composition();
case'contract':return showContract();
case'service':return serviceField(a);
case'checkGraph':return checkedGraphOperations(...given);
case'checkPlan':return checkPrivatePlan(...given);
case'pins':return resumePins(a,b);
case'sendHandoff':return sendHandoff(...given);
}
return setupAct(act,given,facts);
}
function setupValue(name,[a,b,c],facts){
switch(name){
case'meets':return journeyIs(a,b??facts);
case'either':return a?b:c;
case'less':return a-b;
case'place':return a.indexOf(b);
case'lastPlace':return a.lastIndexOf(b);
case'numbered':return a.map((value,index)=>({value,index}));
case'pairs':return a.map((name,i)=>[name,b?.[i]]);
case'fields':return Object.fromEntries(a);
case'seconds':return Math.floor(Date.now()/1000);
case'time':return new Date().toISOString();
case'random':return b64u(crypto.getRandomValues(new Uint8Array(a)));
case'coded':return typeof a==='string'&&a.length===Math.ceil(b*4/3)&&b64u(b64uD(a))===a;
case'said':return journeyText(facts.desk.texts[a],facts);
case'holder':return setupOwner();
case'handle':return isValidHandleLocal(a);
case'claims':return decodeJwtPayloadUnsafe(a);
case'provider':return providerName(a);
case'providers':return setupProviders(a);
case'progressed':return progressMatches(a,b,c);
case'decides':return identityFacts(a,b);
case'lettered':return spelled(a,b);
case'elsewhere':return elsewhere(a,b);
case'peerAddress':return peerAddress(a,b);
}
throw Error('Unknown editor value '+name);
}
async function setupAct(act,[a,b,c],{desk:plan}){
switch(act){
case'ask':return (await gql(plan.queries[a],b,c?{requireAuth:c}:undefined))?.[plan.replies[a]];
case'gather':return Promise.all(a.map(({query,ask,open,spare,skip})=>skip?null:spare?gql(query,ask,open).catch(()=>null):gql(query,ask,open)));
case'bearer':return buildBearer();
case'send':{const reply=await fetch(a,b);return {status:reply.status,body:await reply.json()};}
case'signNew':return setupEnvelope(a,b64e(new Uint8Array(await crypto.subtle.sign(c,b.keyPair.privateKey,b64d(a.paeBase64)))),b.publicKeyRaw);
case'putMeta':return Promise.all(a.map(([key,value])=>custodyPutMeta(key,value)));
case'keep':return localStorage.setItem(a,b);
case'receipt':return accountProgressReceipt(a,b);
case'record':return recordAccountAction(a,b);
case'linked':return markLinked(a,b,c);
case'contact':return markContact(a,b,c);
case'agents':return loadConnectedAgents();
case'onboarding':return setOnboardingStep(config.onboarding[a]);
case'render':return ({progress:renderAccountProgress,saved:saveProfileLocal,avatars:renderAvatarWidgets,account:renderAccountView,custody:renderCustodySummary,profile:renderProfileFields,onboarding:renderOnboardingWizard,home:renderHome})[a]();
}
throw Error('Unknown editor act '+act);
}
function renderAccountProgress(){
const tabs=Array.from(document.querySelectorAll(setup.progress.tabs)),facts={desk:setup,state,tabs:tabs.map(({dataset},number)=>({dataset,number}))},{changes,pill,steps,start}=deskValue(setup.values.progress,facts);
for(const [path,value] of Object.entries(changes))deskPut(facts,path,value);
txt(setup.progress.pill,pill);
steps.forEach(({marks},i)=>Object.entries(marks).forEach(([name,value])=>tabs[i].setAttribute(name,value)));
el(setup.progress.list)?.replaceChildren(...steps.map(({look,text})=>mkEl('span',look,text)));
txt(setup.progress.start,start);
}
function accountProgressReceipt(owner,answer){
const facts={desk:setup,state,owner,answer};
for(const [path,value] of Object.entries(deskValue(setup.values.receipt,facts)))deskPut(facts,path,value);
renderAccountProgress();
}
async function checkHandleLive(value){
return deskRun('checkHandle',{value},setup);
}
async function hydrateUserAccountFromRekor(){
return deskRun('readAccount',{},setup);
}
async function enrollNewUserAccount(handle,name){
return deskRun('enroll',{handle,name},setup);
}
async function getOidcLinkNonce(){
return deskRun('linkNonce',{},setup);
}
async function commitAccountUpdate(change){
return deskRun('update',{change},setup);
}
async function linkOidcIdentity(issuer,contact,proof=''){
return deskRun('link',{issuer,contact,proof},setup);
}
async function toggleOnboardingSkip(step){
return deskRun('skip',{step},setup);
}
async function runCrossOsUserInteropCheck(){
return deskRun('interop',{policy:identityPolicy},setup);
}
