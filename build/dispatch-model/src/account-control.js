const delegationResults=new Map();
let checkingAssistant=false;
const accounts=@prism:accountControl@;
const pendingAudience=new WeakMap();
function accountIs(name,facts){
return journeyIs(accounts.rules[name],facts);
}
function accountStep(name,facts){
const [error,...rules]=accounts.steps[name].split('|');
requireMatch(rules.length&&journeyIs(rules,{...facts,active:privateIdentity(),limits:accounts.limits}),journeyText(error,facts));
}
function accountText(name,facts){
return journeyText(accounts.texts[name],facts);
}
function accountView(name,facts){
const {like=name,control,row}=accounts.rows[name],named={},nodes=accounts.rows[like].views.flatMap(view=>journeyView(view,facts,named));
if(control){
const [change,state,prism,pattern,...rest]=accounts.controls[control];
bindButtonData(named.control,change,state,accounts.prisms+prism,accounts.patterns+pattern,...rest);
}
if(row)bindRow(named.control,row[0],Object.fromEntries(row.slice(1).map(key=>[key,facts[key]])));
return nodes;
}
function accountList(id,name,rows,facts){
el(id)?.replaceChildren(...rows.length?rows.flatMap(row=>accountView(name,row)):accountView(name+'Empty',facts));
}
function accountRole(role){
return ROLES[role]||role||accounts.texts.member;
}
function accountLocked(){
return !state.custody?.keyPair?.privateKey||Boolean(state.sessionLocked);
}
function linkedRows(){
const links=state.userAccount?.linkedIdentities;
return Array.isArray(links)?links.map(link=>({link})):[];
}
async function delegatedQuery(bearer,name,variables={},timeout=accounts.limits.timeoutMs){
const id=crypto.randomUUID();
const response=await fetch('/mcp',{method:'POST',cache:'no-store',credentials:'omit',redirect:'error',headers:{authorization:'Bearer '+bearer,'content-type':'application/json',accept:'application/json'},signal:AbortSignal.timeout(timeout),body:JSON.stringify({jsonrpc:'2.0',id,method:'tools/call',params:{name:'execute_graphql',arguments:{query:accounts.requests[name],variables}}})});
const reply=await response.json(),{status}=response;
accountStep('reply',{reply,id});
const content=reply.result?.structuredContent,data=content?.data;
accountStep(status===200?'accepted':'denied',{reply,content,data,code:accounts.denials[status]??accounts.denials.other});
return {status,data};
}
async function readOwnAccount(identity){
accountStep('unlocked',{identity});
const reply=(await gql(accounts.requests.account,{},{requireAuth:true}))?.userAccount,account=reply?.account;
accountStep('current',{identity,reply,account,own:{subject:state.issuance?.certificate?.subject,key:state.custody?.publicKeyRaw}});
return account;
}
function markContact(reply,issuer,email){
const link=reply?.account?.linkedIdentities?.find(x=>sameIdentity(x,{issuer,email}));
if(accountIs('contact',{link,progress:reply?.onboardingProgress}))delegationResults.set('contact',{owner:privateIdentity(),provider:providerName(issuer)});
}
function markLinked(reply,link,token){
const identity=privateIdentity(),contact=delegationResults.get('contact'),matches=(reply?.account?.linkedIdentities||[]).filter(x=>sameIdentity(x,link)).length;
delegationResults.delete('identity');
if(accountIs('linked',{identity,contact,matches,provider:providerName(link.issuer),progress:reply?.onboardingProgress}))delegationResults.set('linked',{owner:identity,subject:identityDigest(link),proof:accountMarker(token)});
}
async function unlinkOidcIdentity(link,inputId){
const field=el(inputId),token=field?.value.trim()||'';
if(field)field.value='';
const identity=privateIdentity(),linked=delegationResults.get('linked'),account=await readOwnAccount(identity);
const links=account.linkedIdentities||[],kept=links.filter(x=>!sameIdentity(x,link));
accountStep('listed',{removed:links.length-kept.length});
const seconds=()=>Math.floor(Date.now()/1000);
let live=false;
if(token&&accountIs('proven',{link,identity,linked,get subject(){return identityDigest(link)},get proof(){return accountMarker(token)}})){
try{
const claims=decodeJwtPayloadUnsafe(token),reply=await delegatedQuery(token,'session');
live=accountIs('live',{session:reply.data?.whoAmI,account,fresh:claims?.exp>seconds()+accounts.limits.sessionSeconds});
}catch{}
}
accountStep('same',{identity});
const rest=(await commitAccountUpdate({linkedIdentities:kept}))?.account?.linkedIdentities;
accountStep('removed',{identity,exact:Array.isArray(rest)&&!rest.some(x=>sameIdentity(x,link))&&kept.length===rest.length&&kept.every(x=>rest.some(y=>sameIdentity(y,x)))});
if(live){
try{
const {status}=await delegatedQuery(token,'session');
if(accountIs('ended',{status,identity,active:privateIdentity(),fresh:decodeJwtPayloadUnsafe(token).exp>seconds()}))delegationResults.set('identity',{owner:identity,subject:linked.subject});
}catch{}
}
if(link.verified===true)delegationResults.delete('linked');
pushNotification('account',accounts.texts.unlinked);
}
async function testTemporaryAssistant(plan){
const identity=privateIdentity();
accountStep('plan',{identity,plan,busy:checkingAssistant});
checkingAssistant=true;
delegationResults.delete('assistant');
let active=false,alias,key,confirmed=false;
try{
const pair=await crypto.subtle.generateKey('Ed25519',false,['sign','verify']);
key=(await crypto.subtle.exportKey('jwk',pair.publicKey)).x;
alias=plan.aliasPrefix+crypto.randomUUID().slice(0,8);
const own=agent=>agent.agentPublicKeyRaw===key&&agent.agentAlias===alias,held=agents=>Boolean(agents?.some(agent=>own(agent)&&!agent.revoked));
const ask=async(name,variables)=>{
const text='uor1.'+b64u(UOR_TE.encode(JSON.stringify({publicKeyRaw:key,iat:Math.floor(Date.now()/1000)})));
const signature=await crypto.subtle.sign('Ed25519',pair.privateKey,UOR_TE.encode(text));
accountStep('same',{identity});
return delegatedQuery(text+'.'+b64u(new Uint8Array(signature)),name,variables,plan.timeoutMs);
};
const account=await readOwnAccount(identity),agents=account.agents||[];
accountStep('unused',{used:agents.some(a=>a.agentAlias===alias||a.agentPublicKeyRaw===key)});
let passed=false;
try{
active=true;
const added=await commitAccountUpdate({agents:[...agents,{agentAlias:alias,agentPublicKeyRaw:key,role:plan.role,revoked:false,addedAt:new Date().toISOString()}]});
accountStep('added',{added:Boolean(added.account?.agents?.some(agent=>own(agent)&&accountIs('granted',{agent,plan})))});
const {data}=await ask('assistant');
accountStep('read',{session:data?.whoAmI,uri:accountText('agent',{owner:account.subject,alias}),listed:Boolean(data?.userAgents?.agents?.some(own))});
accountStep('isolated',await ask('foreign',{ns:'uor://'+crypto.randomUUID().slice(0,18)}));
passed=true;
}finally{
const now=(await readOwnAccount(identity)).agents||[];
if(held(now)){
await commitAccountUpdate({agents:now.map(agent=>own(agent)?{...agent,revoked:true}:agent)});
active=held((await readOwnAccount(identity)).agents);
}else active=passed;
}
const {status}=await ask('assistant');
if(accountIs('revoked',{active,status,identity,now:privateIdentity()})){
delegationResults.set('assistant',{owner:identity,agent:accountMarker([alias,key])});
confirmed=true;
}
}catch{}finally{checkingAssistant=false}
accountStep('inactive',{held:active,alias});
accountStep('confirmed',{confirmed});
return accounts.texts.checked;
}
async function observeDelegation({id,execution:{receipt,checks}}){
const evidence={steps:[]};
try{
const plan=accounts.readbacks[receipt];
accountStep('observe',{checks,plan});
const result=delegationResults.get(receipt),identity=privateIdentity();
if(!identity||result?.owner!==identity)return null;
const account=await readOwnAccount(identity);
requireMatch(result===delegationResults.get(receipt));
const agents=account.agents?.filter(a=>accountMarker([a.agentAlias,a.agentPublicKeyRaw])===result.agent);
requireMatch(accountIs(receipt,{agents,unlinked:Array.isArray(account.linkedIdentities)&&!account.linkedIdentities.some(x=>x.verified&&identityDigest(x)===result.subject)}));
evidence.steps=structuredClone(plan.evidence);
return {id,pass:true,detail:accounts.texts.observed,evidence};
}catch{return {id,pass:false,detail:accounts.texts.unobserved,evidence}}
}
async function registerAssistantToAccount(name,rawKey,wanted){
const {alias:other,roles}=accounts.assistants,alias=String(name||'').trim()||other,key=String(rawKey||'').trim(),role=roles.includes(wanted)?wanted:roles[0];
accountStep('key',{key});
const known=state.userAccount?.agents,agents=Array.isArray(known)?known.filter(a=>a&&a.agentAlias!==alias&&a.agentPublicKeyRaw!==key):[];
const updated=await commitAccountUpdate({agents:[...agents,{agentAlias:alias,agentPublicKeyRaw:key,role,revoked:false,addedAt:new Date().toISOString()}]});
pushNotification('account',accountText('connected',{alias,role:ROLES[role]||role}));
return updated;
}
async function generateAndRegisterAgent(name,wanted){
const {generated,roles,endpoint}=accounts.assistants,alias=String(name||'').trim()||generated,role=roles.includes(wanted)?wanted:roles[0];
const pair=await crypto.subtle.generateKey('Ed25519',true,['sign','verify']);
const spki=new Uint8Array(await crypto.subtle.exportKey('spki',pair.publicKey)),pkcs8=new Uint8Array(await crypto.subtle.exportKey('pkcs8',pair.privateKey)),pubRaw=b64u(spki.slice(-32));
const upd=await registerAssistantToAccount(alias,pubRaw,role);
const owner=state.issuance?.certificate?.subject||accountText('owner',state),subject=accountText('agent',{owner,alias});
const link=document.createElement('a');
link.href=URL.createObjectURL(new Blob([JSON.stringify({subject,owner,agentAlias:alias,role,publicKeyRaw:pubRaw,privateKeyPkcs8Base64:b64e(pkcs8),endpoint},null,2)],{type:'application/json'}));
link.download=accountText('file',{alias});
link.click();
return {upd,pubRaw,alias,subject};
}
function setOnboardingStep(wanted){
const {tabs}=config.onboarding,step=Math.max(1,Math.min(tabs.length,Number(wanted)||1));
state.onboardingStep=step;
for(const [i,[tabId,panelId]] of tabs.entries()){
const current=i+1===step,tab=el(tabId),panel=el(panelId);
if(tab){
tab.setAttribute('aria-selected',String(current));
if(current)tab.setAttribute('aria-current','step');else tab.removeAttribute('aria-current');
}
if(panel)panel.hidden=!current;
}
txt('onb-progress-pill',accountText('step',{step,count:tabs.length}));
}
document.addEventListener('change',event=>{
const control=event.target;
if(accounts.audience.includes(control.id))pendingAudience.set(control,privateIdentity());
});
function restoreAudience(id){
const control=el(id),owner=privateIdentity(),value=accountText('audience',state);
if(!control||owner&&pendingAudience.get(control)===owner&&control.value!==value)return;
pendingAudience.delete(control);
control.value=value;
}
function renderOnboardingWizard(){
renderAccountProgress();
for(const [id,key,unset] of accounts.fields.onboarding){
const node=el(id),value=state.profile[key];
if(node&&!node.value&&value&&value!==unset)node.value=key==='handle'?normalizeHandleLocal(value):value;
}
restoreAudience(accounts.audience[0]);
for(const [id,issuer] of config.onboarding.issuers)el(id)?.setAttribute('aria-pressed',String(state.selectedOidcProvider===issuer));
accountList('onb-linked-list','setupLink',linkedRows());
accountList('onb-agents-list','setupAgent',(state.userAgentsList||[]).map(agent=>({agent,role:accountRole(agent.role)})));
setOnboardingStep(state.onboardingStep);
}
function renderProfileFields(){
const {profile}=state,{avatarDataUrl}=profile;
for(const [id,key,unset] of accounts.fields.profile){
const node=el(id),value=profile[key];
if(node)node.value=value===unset?'':value||'';
}
restoreAudience(accounts.audience[1]);
for(const [id,key] of accounts.fields.lists)el(id)?.replaceChildren(...profile[key].flatMap((value,index)=>accountView('entry',{value,list:profile[key],index})));
for(const [id,text] of Object.entries(accounts.preview))txt(id,journeyText(text,state));
el('prof-prev-orgs')?.replaceChildren(...profile.orgs.flatMap(value=>accountView('org',{value})));
const image=el('prof-prev-img'),initials=el('prof-prev-initials');
if(!image||!initials)return;
if(avatarDataUrl)image.src=avatarDataUrl;else initials.textContent=journeyText(accounts.preview['prof-prev-name'],state).slice(0,2).toUpperCase();
image.hidden=!avatarDataUrl;
initials.hidden=Boolean(avatarDataUrl);
}
function handleAvatarFile(file){
if(!file)return;
const {photoPixels:pixels,photo:[format,quality]}=accounts,reader=new FileReader();
reader.onload=()=>{
const image=new Image();
image.onload=()=>{
const canvas=document.createElement('canvas'),side=Math.min(image.width,image.height);
canvas.width=canvas.height=pixels;
canvas.getContext('2d').drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,pixels,pixels);
state.profile.avatarDataUrl=canvas.toDataURL(format,quality);
saveProfileLocal();
renderAvatarWidgets();
pushNotification('profile',accounts.texts.photo);
};
image.src=String(reader.result||'');
};
reader.readAsDataURL(file);
}
function renderAccountView(){
const active=state.custody?.publicKeyRaw;
el('acct-vault-list')?.replaceChildren(...state.vaultKeys.flatMap(key=>accountView('key',{key,current:key.publicKeyRaw===active&&!state.sessionLocked})));
const claims=[...state.liveActorClaims||[],...state.issuance?.claims||[]].flatMap(claim=>accountView('claim',{claim,provider:accounts.providers.find(([part])=>claim.issuer?.includes(part))?.[1]}));
const links=linkedRows().flatMap(row=>accountView('link',row));
el('acct-providers-list')?.replaceChildren(...claims.length+links.length?[...claims,...links]:accountView('linkEmpty'));
accountList('acct-agents-list','agent',state.userAgentsList.map(agent=>({agent,role:accountRole(agent.role),harness:['providerId','harnessName','modelId'].map(key=>agent.provider?.[key]).filter(Boolean).join(' / ')})),{locked:accountLocked()});
}
async function loadConnectedAgents(){
let list=[];
if(!accountLocked()){
try{
const {data,meta}=await gqlFull(accounts.requests.assistant,{},{requireAuth:true}),claims=meta?.[accounts.actor]?.claims,agents=data?.userAgents?.agents;
if(Array.isArray(claims))state.liveActorClaims=claims;
if(data?.whoAmI?.authenticated&&Array.isArray(agents))list=agents;
}catch{}
}
state.userAgentsList=list;
renderAccountView();
}
