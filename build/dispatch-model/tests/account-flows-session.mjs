// Verification for --account-flows-session (prism.account.control.v7) built on
// issuer-transport (e78f20a3): resolves the stale agents reply race flagged in
// #8#issuecomment-8008078933 with zero JS changes vs v6 (9a772b42).
//   node tests/account-flows-session.mjs [--portable] [--enrollment]     CASES=8000
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {bounds} from '../bootstrap/account-control.mjs';
import {accountControlPart} from '../verifier/account-control.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {enrollmentImage,cutoverImage,readerSigningImage} from '../verifier/signing-journey.mjs';
import {authorityRequests} from './authority-requests.mjs';

const clone=structuredClone;
const sha=x=>createHash('sha256').update(x).digest('hex');
const raw=name=>fs.readFileSync('build/'+name+'.json');
const app=b=>b.assets['/manager-app.js'].bodyText;
const worker='/artifacts/edge-translator-shim.js';

const enrollment=process.argv.includes('--enrollment');
const cutover=enrollment||process.argv.includes('--cutover');
const priorRaw=raw(cutover?'reader-signing':'issuer-transport'),prior=JSON.parse(priorRaw);
const v6Raw=cutover?null:raw('account-flows-policy');
const imageRaw=raw(enrollment?'enrollment':cutover?'cutover':'account-flows-session'),image=JSON.parse(imageRaw);
assert.equal(sha(priorRaw),cutover?readerSigningImage:'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536');
if(!cutover)assert.equal(sha(v6Raw),'9a772b42e5310a9d6c64f08434a14d2d932efa6fe2b61aff1d6b3ebd0c2f30ad');
assert.equal(sha(imageRaw),enrollment?enrollmentImage:cutover?cutoverImage:'990129c22f749ca76ae696eaecd393e03467046524f688a6eaccfac92e00082d');
assert.ok(imageRaw.length<8388608);
assert.equal(sha(image.assets[worker].bodyText),sha(prior.assets[worker].bodyText));

const priorSource=JSON.parse(prior.assets[sourcePath].bodyText);
const source=JSON.parse(image.assets[sourcePath].bodyText);
const lib=JSON.parse(image.assets['/artifacts/prism-runtime-library.json'].bodyText);
const model=source.runtime.accountControl;
const {flows,flowWrites,audienceEvent}=JSON.parse(fs.readFileSync('models/account-flows-session.json','utf8'));
assert.deepEqual(model,{
 ...priorSource.runtime.accountControl,
 type:'prism.account.control.v7',
 flows,flowWrites,audienceEvent
});
assert.deepEqual(authorityRequests(source),authorityRequests(priorSource));

// 1. Callback inventory checks: 59 -> 45, all 45 unreviewed and 100% identical to v6 (9a772b42).
const cbRow=b=>runtimeReview(b).callbacks.modules.find(m=>m.path==='/manager-app.js').rows.find(r=>r.entry==='delegationResults');
const beforeRow=cbRow(prior),afterRow=cbRow(image);
assert.equal(beforeRow.callbacks.length,cutover?45:59);
assert.equal(afterRow.callbacks.length,45);
assert.equal(afterRow.mixed,0);
assert.equal(afterRow.model,0);
const sites=row=>row.callbacks.map(c=>[c.name,c.sha256]);
if(cutover){
 const changed=sites(afterRow).filter(([,digest],i)=>beforeRow.callbacks[i].sha256!==digest).map(([name])=>name);
 assert.deepEqual(changed,['accountPut','accountVal','accountAct','accountSync','accountRun','(anonymous)']);
 const approved=row=>row.callbacks.filter(c=>c.reviewed).map(c=>[c.sha256,c.reviewed]);
 assert.deepEqual(approved(afterRow),approved(beforeRow).filter(([,s])=>!['accountSync','accountRun'].includes(s.owner)));
}else{
 assert.equal(afterRow.callbacks.filter(c=>c.reviewed).length,0);
 assert.deepEqual(sites(afterRow),sites(cbRow(JSON.parse(v6Raw))));
}

// 2. Harness loading.
const cut=text=>[text.indexOf(bounds[0]),text.indexOf(bounds[1])];
const body=text=>parse(text,{ecmaVersion:'latest',sourceType:'module'}).body;
const roots=['delegatedQuery','readOwnAccount','markContact','markLinked','unlinkOidcIdentity','testTemporaryAssistant','observeDelegation','registerAssistantToAccount','generateAndRegisterAgent','setOnboardingStep','renderOnboardingWizard','renderProfileFields','handleAvatarFile','renderAccountView','loadConnectedAgents','delegationResults','privateIdentity'];
const stubs=['el','gql','gqlFull','fetch','config','state','document','bindRow','crypto','Date','pushNotification','commitAccountUpdate','renderAvatarWidgets','renderAccountProgress','saveProfileLocal','FileReader','Image','URL','Blob','AbortSignal','ROLES','releaseDigest','endpoint'];
const configuration=JSON.parse(prior.assets['/artifacts/console-ui-model.json'].bodyText).configuration;

function consoleOf(text){
 const names=new Map(),used=new Set(),[from,to]=cut(text);
 for(const n of body(text)){
  const d=n.declaration??n;
  if(d.type==='FunctionDeclaration')names.set(d.id.name,d);
  else if(d.type==='VariableDeclaration')for(const v of d.declarations)if(v.id.type==='Identifier')names.set(v.id.name,d);
  if(n.type==='ExpressionStatement'&&n.start>=from&&n.end<=to)names.set('(listener)',n);
 }
 const visit=node=>{
  if(Array.isArray(node))return node.forEach(visit);
  if(!node||typeof node.type!=='string')return;
  if(node.type==='Identifier'){const d=names.get(node.name);if(d&&!stubs.includes(node.name)&&!used.has(d)){used.add(d);visit(d);}return;}
  for(const [key,value] of Object.entries(node)){
   if(!((node.type==='MemberExpression'&&key==='property'||node.type==='Property'&&key==='key')&&!node.computed)&&value&&typeof value==='object')visit(value);
  }
 };
 visit([...roots,'(listener)'].map(name=>({type:'Identifier',name})));
 return [...used].sort((a,b)=>a.start-b.start).map(n=>text.slice(n.start,n.end)).join('\n');
}
const make=srcText=>new Function(...stubs,srcText+'\nreturn {'+roots.join(',')+'};');
const sources=[app(prior),app(image)].map(consoleOf);
const inline=JSON.stringify(model);
assert.equal(sources[1].split(inline).length,2);
const [before,after]=sources.map(make);
const ruled=rules=>make(sources[1].replace(inline,()=>JSON.stringify(rules)));

let seed=0;
const random=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
const pick=list=>list[Math.floor(random()*list.length)],chance=p=>random()<p,some=(n,f)=>Array.from({length:Math.floor(random()*(n+1))},(_,i)=>f(i));
const subject='uor://acme/people/kim',ownKey='k'.repeat(43),google='https://accounts.google.com';
const link=i=>({issuer:pick([google,'accounts.google.com','https://id.example']),subject:pick(['s1','s2',undefined]),email:pick(['a@example','A@example','b@example',undefined]),verified:pick([true,true,false,undefined]),kind:pick(['contact','contact','oidc']),providerName:pick(['Google',undefined,'Example'])});
const agent=i=>({agentAlias:'agent-'+i,agentPublicKeyRaw:pick(['p'.repeat(43)+i,undefined]),role:pick(['contributor','operator','steward',undefined]),revoked:chance(.3),provider:pick([undefined,undefined,{providerId:'claude',harnessName:'cli',modelId:'m'},{providerId:'x'},{}])});
const b64u=x=>Buffer.from(x).toString('base64url'),token=claims=>'h.'+b64u(JSON.stringify(claims))+'.s';
const actions=['unlink','unlink','unlink','assistant','assistant','assistant','query','observe','observe','register','generate','step','wizard','profile','photo','account','agents','mark'];
const crafted={
 unlink:[{fetch1:'revoked'},{fetch1:'switch'},{fetch1:'late'},{fetch0:'uri'},{fetch0:'duplicate'},{fetch0:'switch'},{commit0:'switch'}],
 assistant:[{fetch1:'role'},{commit1:'status',fetch2:'gone'},{commit0:'switch'},{commit0:'retired'},{fetch0:'duplicate'}],
 register:[{gql0:'empty'},{gql0:'switch'},{gql0:'duplicate'},{commit0:'switch'},{commit0:'drop'}],
 generate:[{gql0:'empty'},{gql0:'switch'},{commit0:'switch'}]
};
function world(){
 const what=pick(actions),own={issuer:google,subject:'t',email:'t@example',verified:true,kind:'oidc',providerName:'Google'},sure=what==='unlink'&&chance(.7);
 const links=[...some(4,link),...sure?[own]:[]],agents=[...some(3,agent),...chance(.05)?[{agentAlias:'same',agentPublicKeyRaw:'t'.repeat(43),role:'contributor',revoked:true}]:[]],target=sure?own:pick([...links,...links,link(0)]),steady=chance(.45);
 const locked=chance(steady?0:.1),certificate=chance(steady?1:.93);
 return {what,links,agents,target,steady,
  state:{sessionLocked:locked,custody:chance(.97)?{publicKeyRaw:ownKey,keyPair:pick([{privateKey:'private'},{privateKey:'private'},{},undefined])}:null,issuance:certificate?{certificate:{subject},claims:pick([undefined,[{issuer:google,subject:'g1'}],[{issuer:'https://id.example'},{subject:'only'}]])}:null,
   liveActorClaims:pick([undefined,[],[{issuer:google,subject:'g2'}]]),vaultKeys:some(3,i=>({publicKeyRaw:i?String(i).repeat(43):ownKey})),onboardingStep:pick([undefined,1,3,9]),selectedOidcProvider:pick([google,undefined,'https://id.example']),
   profile:{displayName:pick(['Guest','Kim','',undefined]),handle:pick(['Guest','Kim_A','',undefined]),bio:pick(['','Hello']),link:pick(['','https://x.example']),visibility:pick([undefined,'everyone','private']),orgs:some(2,i=>'org'+i),contacts:some(2,i=>'c'+i),avatarDataUrl:pick([undefined,'data:x'])},
   userAccount:pick([undefined,{linkedIdentities:links,agents},{linkedIdentities:links,agents},{linkedIdentities:'none'}]),userAgentsList:pick([agents,agents,[]])},
  missing:some(3,()=>pick(['onb-handle-input','onb-visibility-select','prof-prev-img','prof-visibility-select','acct-agents-list','onb-linked-list','onb-tab-2','onb-progress-pill','proof'])),
  filled:some(3,()=>pick(['onb-handle-input','onb-bio-input','onb-link-input','onb-display-name-input'])),
  changed:pick([null,'onb-visibility-select','prof-visibility-select','other']),
  claims:pick([{exp:1e9+600},{exp:1e9+600},{exp:1e9+16},{exp:1e9+15},{exp:1e9+14},null,{}]),given:chance(steady?.95:.8),held:pick(['own','own','own','own','own','other owner','other subject','none']),proofMatches:chance(.93),
  faults:steady?{}:chance(.35)&&crafted[what]?pick(crafted[what]):Object.fromEntries(some(2,()=>[pick(['gql','commit','fetch'])+Math.floor(random()*5),pick(['throw','empty','switch','revoked','other','locked','status','data','error','late','drop','duplicate','role','retired','uri','key'])])),
  plan:chance(.92)?{role:'contributor',aliasPrefix:'probe-',timeoutMs:10000}:pick([{role:'operator',aliasPrefix:'probe-',timeoutMs:10000},{role:'contributor',aliasPrefix:'x-',timeoutMs:10000},{role:'contributor',aliasPrefix:'probe-',timeoutMs:9000}]),
  reply:{status:pick([200,200,200,401,403,500]),version:pick(['2.0','2.0','2.0','2.0','1.0']),id:chance(.92),error:pick([undefined,undefined,{code:-32001},{code:-32003},{code:-1}]),failed:chance(.1),errors:pick([undefined,undefined,[],[{}]]),data:pick([undefined,{ok:1},{ok:1}])},
  receipt:pick(['identity','assistant','identity','assistant','other','constructor']),checks:pick([null,null,null,['contact']]),result:pick(['good','good','good','other owner','other subject','none']),row:pick(['revoked','revoked','active','absent','twice']),
  names:[pick(['Helper',' spaced ','',undefined]),pick(['q'.repeat(43),'q'.repeat(40),'q'.repeat(39),'',undefined]),pick(['operator','contributor','steward',undefined])],
  step:pick([undefined,0,1,2,4,99,'3','x']),size:[pick([200,640]),pick([200,480])],who:pick([true,true,false]),progress:pick([false,false,true,undefined]),contact:pick([null,google,google]),contactOwner:chance(.8)};
}
class Node{
 constructor(tag,id){this.tag=tag;this.id=id;this.attributes={};this.children=[];this.words='';this.value='';}
 get textContent(){return this.words+this.children.map(c=>c.textContent).join('');}
 set textContent(text){this.words=String(text);this.children=[];}
 set href(value){this.link=value;}
 setAttribute(k,v){this.attributes[k]=String(v);}
 removeAttribute(k){delete this.attributes[k];}
 append(...n){this.children.push(...n);}
 replaceChildren(...n){this.words='';this.children=n;}
 click(){this.log.push(['click',this.tag,this.download,this.link]);}
 getContext(){return {drawImage:(...a)=>this.log.push(['draw',...a.slice(1),this.width,this.height])};}
 toDataURL(...a){return 'photo:'+a.join();}
 view(){return {tag:this.tag,id:this.id,type:this.type,className:this.className??'',value:this.value,hidden:this.hidden,src:this.src,words:this.words,attributes:Object.fromEntries(Object.entries(this.attributes).sort()),children:this.children.map(c=>c.view())};}
}
const pick500=n=>[500,503,404,429,400][n%5];
async function observe(factory,w,onFault){
 const log=[],nodes=new Map(),state=clone(w.state),account={subject,publicKeyRaw:ownKey,linkedIdentities:clone(w.links),agents:clone(w.agents),revoked:false},count={},listeners=[];
 const node=(tag,id)=>Object.assign(new Node(tag,id),{log}),el=id=>{if(!id||w.missing.includes(id))return null;if(!nodes.has(id))nodes.set(id,node('#',id));return nodes.get(id);};
 for(const id of w.filled)if(el(id))el(id).value='typed';
 let serial=0,now=1e12;
 const fault=kind=>w.faults[kind+(count[kind]=(count[kind]??-1)+1)];
 const session=how=>{
  if(how==='switch')state.issuance={certificate:{subject:'uor://acme/people/lee'}};
  if(how==='locked')state.sessionLocked=true;
  if(how==='late')now+=6e5;
  if(onFault)onFault(how,state);
  if(how==='throw')throw Error('fault');
 };
 const reply=how=>{const a=clone(account);if(how==='other')a.subject='uor://acme/people/lee';if(how==='revoked')a.revoked=true;if(how==='drop')a.linkedIdentities=a.linkedIdentities.slice(1);if(how==='duplicate'){a.agents=[...a.agents,...a.agents];a.linkedIdentities=[...a.linkedIdentities,...a.linkedIdentities];}if(how==='role')a.agents.forEach(x=>{x.role='operator';});if(how==='retired')a.agents.forEach(x=>{x.revoked=true;});if(how==='key')a.publicKeyRaw='other';return a;};
 const env={el,state,config:configuration,ROLES:{contributor:'Contributor',operator:'Operator'},
  gql:async(...a)=>{log.push(['gql',...a]);const how=fault('gql');session(how);if(how==='empty')return null;return {userAccount:{found:how!=='status',account:reply(how)}};},
  gqlFull:async(...a)=>{log.push(['gqlFull',...a]);const how=fault('gql');session(how);if(how==='empty')return {data:{},meta:{}};return {data:{whoAmI:{authenticated:w.who},userAgents:how==='data'?{}:{agents:reply(how).agents}},meta:how==='error'?{}:{'uor/authenticatedActor':{claims:[{issuer:google,subject:'live'}]}}};},
  commitAccountUpdate:async change=>{log.push(['commit',clone(change)]);const how=fault('commit');session(how);if(how!=='status')Object.assign(account,clone(change));if(how==='empty')return null;return {account:reply(how),onboardingProgress:{identitiesLinked:true}};},
  fetch:async(url,{signal,...init})=>{
   log.push(['fetch',url,init,signal]);const how=fault('fetch');session(how);
   if(w.what==='query'){const {status,version,id,error,failed,errors,data}=w.reply;return {status,json:async()=>({jsonrpc:version,id:id?JSON.parse(init.body).id:'x',error,result:{isError:failed||undefined,structuredContent:{errors,data}}})};}
   const {id,params:{arguments:{variables}}}=JSON.parse(init.body),bearer=init.headers.authorization.slice(7),json=(status,value)=>({status,json:async()=>value}),denied=(status,code)=>json(status,{jsonrpc:'2.0',id,...how==='error'?{}:{error:{code:how==='data'?-1:code}}});
   if(how==='empty')return json(200,null);if(how==='other')return json(200,{jsonrpc:'2.0',id:'x'});if(how==='gone')return denied(401,-32001);if(how==='status')return denied(pick500(count.fetch),-32001);
   let who,own=null;
   if(bearer.startsWith('uor1.')){const key=JSON.parse(Buffer.from(bearer.split('.')[1],'base64url')).publicKeyRaw;own=account.agents.find(a=>a.agentPublicKeyRaw===key);if(!own||own.revoked&&how!=='revoked')return denied(401,-32001);if(variables.ns&&how!=='role')return denied(403,-32003);who=subject+'/agents/'+own.agentAlias;}
   else{if(!account.linkedIdentities.some(x=>x.verified&&x.subject===w.target.subject)&&how!=='revoked')return denied(401,-32001);who=subject;}
   if(how==='uri')who='uor://other';
   const data={whoAmI:{authenticated:how!=='duplicate',uri:who},userAgents:{agents:how==='drop'?[]:account.agents}};
   return json(200,{jsonrpc:'2.0',id,result:{...how==='error'?{isError:true}:{},structuredContent:{...how==='data'?{errors:[{message:'x'}]}:{},data}}});
  },
  document:{createElement:tag=>node(tag),addEventListener:(name,f)=>listeners.push([name,f])},bindRow:(n,name,row)=>{log.push(['bind',name,clone(row)]);n.attributes.row=name;},
  pushNotification:(...a)=>log.push(['notify',...a]),renderAvatarWidgets:()=>log.push(['widgets']),renderAccountProgress:()=>log.push(['progress']),saveProfileLocal:()=>log.push(['save',clone(state.profile)]),
  crypto:{randomUUID:()=>{serial++;return sha('uuid'+serial).slice(0,36);},subtle:{generateKey:async(...a)=>{log.push(['generate',...a]);return {publicKey:'public',privateKey:'private'};},exportKey:async(kind)=>kind==='jwk'?{x:'t'.repeat(43)}:new Uint8Array(kind==='spki'?44:48).fill(7),sign:async(...a)=>{log.push(['sign',a[0],a[1],Buffer.from(a[2]).toString()]);return new Uint8Array(64).fill(3).buffer;}}},
  Date:class extends Date{constructor(){super(now);}static now(){return now;}},AbortSignal:{timeout:ms=>'timeout '+ms},URL:{createObjectURL:b=>b},Blob:class{constructor(parts,options){this.text=parts.join('');this.type=options.type;}},releaseDigest:x=>'blake3:'+Buffer.from(blake3(x)).toString('hex'),
  FileReader:class{readAsDataURL(f){this.result=f;this.onload();}},Image:class{constructor(){[this.width,this.height]=w.size;}set src(x){log.push(['image',x]);this.onload();}}};
 const page=factory(...stubs.map(name=>env[name])),encoder=new TextEncoder(),marker=x=>env.releaseDigest(encoder.encode(JSON.stringify(x))),identity=page.privateIdentity(),provider=x=>x==='accounts.google.com'?google:x;
 const proof=token(w.claims),digestOf=x=>marker([provider(x.issuer),x.subject]);let out;
 if(w.changed)for(const [name,f] of listeners){log.push(['on',name]);const n=el(w.changed);if(n){n.value='changed';f({target:n});}}
 try{
  switch(w.what){
   case 'unlink':{
    if(w.held!=='none')page.delegationResults.set('linked',{owner:w.held==='other owner'?'x':identity,subject:w.held==='other subject'?'x':digestOf(w.target),proof:marker(w.proofMatches?proof:'x')});
    if(el('proof'))el('proof').value=w.given?' '+proof+' ':'';out=await page.unlinkOidcIdentity(clone(w.target),'proof');break;}
   case 'assistant':page.delegationResults.set('assistant',{owner:'stale'});out=[page.testTemporaryAssistant(w.plan).then(x=>x,e=>'refused '+e.message),page.testTemporaryAssistant(w.plan).then(x=>x,e=>'refused '+e.message)];out=await Promise.all(out);break;
   case 'observe':{
    const key='o'.repeat(43),own={agentAlias:'probe-1',agentPublicKeyRaw:key,role:'contributor',revoked:w.row!=='active'};
    if(w.row!=='absent')account.agents.push(own);if(w.row==='twice')account.agents.push(clone(own));
    if(w.result!=='none')page.delegationResults.set(w.receipt,{owner:w.result==='other owner'?'x':identity,subject:w.result==='other subject'&&w.links[0]?digestOf(w.links[0]):'gone',agent:marker(['probe-1',key])});
    const checks=w.checks??(w.receipt==='identity'?['contact','link','session','unlink']:['register','authorized','isolation','revoked']);
    out=await page.observeDelegation({id:'J-32',execution:{receipt:w.receipt,checks}});break;}
   case 'query':out=await page.delegatedQuery('b','foreign',{ns:'n'},w.given?undefined:5);break;
   case 'register':out=await page.registerAssistantToAccount(...w.names);break;
   case 'generate':out=await page.generateAndRegisterAgent(w.names[0],w.names[2]);break;
   case 'step':page.setOnboardingStep(w.step);break;
   case 'wizard':page.renderOnboardingWizard();break;
   case 'profile':page.renderProfileFields();break;
   case 'photo':page.handleAvatarFile(w.given?'file':null);break;
   case 'account':page.renderAccountView();break;
   case 'agents':out=page.loadConnectedAgents();log.push(['sync',clone(state.userAgentsList)]);await out;out=null;break;
   case 'mark':{
    const answer={account:clone(account),onboardingProgress:{identitiesLinked:w.progress}};
    if(w.contact)page.delegationResults.set('contact',{owner:w.contactOwner?identity:'x',provider:w.contact});page.delegationResults.set('identity',{owner:'x'});
    page.markContact(answer,w.target.issuer,w.target.email);page.markLinked(answer,clone(w.target),proof);}
  }
 }catch(error){out=w.what==='query'?'refused':'refused '+error.message;}
 return {out,log,results:[...page.delegationResults],state,page:[...nodes].sort(([a],[b])=>a<b?-1:1).map(([,n])=>n.view())};
}

// 3. Explicit agents session-handoff assertions (#8#issuecomment-8008078933).
const testAgent={agentAlias:'prior-agent',agentPublicKeyRaw:'p'.repeat(43),role:'contributor',revoked:false};
const newAgent={agentAlias:'new-session-agent',agentPublicKeyRaw:'n'.repeat(43),role:'operator',revoked:false};
const newClaim={issuer:'https://id.example',subject:'new-session-claim'};
const agentsBase=()=>({
 ...world(),
 what:'agents',steady:true,who:true,faults:{},
 agents:[testAgent],
 state:{sessionLocked:false,custody:{publicKeyRaw:ownKey,keyPair:{privateKey:'private'}},issuance:{certificate:{subject}},liveActorClaims:[],userAgentsList:[]}
});
// 3a. Same-session success writes the 1 agent & 1 live claim.
{
 const res=await observe(after,agentsBase());
 assert.deepEqual(res.state.userAgentsList,[testAgent]);
 assert.deepEqual(res.state.liveActorClaims,[{issuer:google,subject:'live'}]);
}
// 3b. Switch with empty state discards stale reply before either write.
{
 const w={...agentsBase(),faults:{gql0:'switch'}};
 const res=await observe(after,w);
 assert.deepEqual(res.state.userAgentsList,[]);
 assert.deepEqual(res.state.liveActorClaims,[]);
}
// 3c. Switch with populated new-session data preserves new-session data verbatim.
{
 const w={...agentsBase(),faults:{gql0:'switch'}};
 const res=await observe(after,w,(how,st)=>{if(how==='switch'){st.userAgentsList=[newAgent];st.liveActorClaims=[newClaim];}});
 assert.deepEqual(res.state.userAgentsList,[newAgent]);
 assert.deepEqual(res.state.liveActorClaims,[newClaim]);
}
// 3d. Lock (empty and populated state) discards stale reply before either write.
{
 const w={...agentsBase(),faults:{gql0:'locked'}};
 const rEmpty=await observe(after,w);
 assert.deepEqual(rEmpty.state.userAgentsList,[]);
 assert.deepEqual(rEmpty.state.liveActorClaims,[]);
 const rPop=await observe(after,w,(how,st)=>{if(how==='locked'){st.userAgentsList=[newAgent];st.liveActorClaims=[newClaim];}});
 assert.deepEqual(rPop.state.userAgentsList,[newAgent]);
 assert.deepEqual(rPop.state.liveActorClaims,[newClaim]);
}
// 3e. Switch + rejected gqlFull preserves populated new-session data in catch.
{
 const w={...agentsBase(),faults:{gql0:'throw'}};
 const res=await observe(after,w,(how,st)=>{if(how==='throw'){st.issuance={certificate:{subject:'uor://acme/people/lee'}};st.userAgentsList=[newAgent];st.liveActorClaims=[newClaim];}});
 assert.deepEqual(res.state.userAgentsList,[newAgent]);
 assert.deepEqual(res.state.liveActorClaims,[newClaim]);
}
// 3f. Signed-out or locked at entry makes zero gqlFull calls and clears userAgentsList.
for(const st of [
 {sessionLocked:true,custody:{publicKeyRaw:ownKey,keyPair:{privateKey:'private'}},issuance:{certificate:{subject}},liveActorClaims:[newClaim],userAgentsList:[newAgent]},
 {sessionLocked:false,custody:{publicKeyRaw:ownKey,keyPair:{privateKey:'private'}},issuance:null,liveActorClaims:[newClaim],userAgentsList:[newAgent]}
]){
 const res=await observe(after,{...agentsBase(),state:st});
 assert.equal(res.log.filter(e=>e[0]==='gqlFull').length,0);
 assert.deepEqual(res.state.userAgentsList,[]);
 assert.deepEqual(res.state.liveActorClaims,[newClaim]);
}

// 4. Differential check (8,000 cases + replaceAgent collision); agents stale/no-identity cases
//    are expected intentional improvements over e78f20a3.
const total=Number(process.env.CASES??8000),worlds=[],expected=[],kinds={};
let sessionImproved=0;
for(let i=0;i<total;i++){
 seed=i;const w=world(),old=await observe(before,w),want=JSON.stringify(old);
 const cur=await observe(after,w),got=JSON.stringify(cur);
 const isImprovedAgents=w.what==='agents'&&(!w.state.issuance?.certificate?.subject||!w.state.custody?.publicKeyRaw||['switch','locked','throw'].includes(w.faults.gql0));
 if(got!==want){
  if(isImprovedAgents){sessionImproved++;continue;}
  const a=JSON.parse(want),b=JSON.parse(got);
  for(const k of Object.keys(a))assert.deepEqual(b[k],a[k],'case '+i+' '+w.what+' '+k);
  assert.fail('case '+i+' '+w.what+' mismatch');
 }
 worlds.push(w);expected.push(want);kinds[w.what]=(kinds[w.what]??0)+1;
}
// Deterministic replaceAgent collision + explicit agents handoff worlds for substitution sensitivity.
{
 const existing={agentAlias:'agent-0',agentPublicKeyRaw:'p'.repeat(43)+'0',role:'contributor',revoked:false};
 const w={...world(),what:'register',steady:true,faults:{},
  state:{...world().state,sessionLocked:false,custody:{publicKeyRaw:ownKey,keyPair:{privateKey:'private'}},issuance:{certificate:{subject}},userAccount:{linkedIdentities:[],agents:[existing]}},
  agents:[existing],names:['agent-0','q'.repeat(43),'operator']};
 const want=JSON.stringify(await observe(before,w));
 assert.equal(JSON.stringify(await observe(after,w)),want,'replaceAgent case mismatch');
 worlds.push(w);expected.push(want);
}
const extraAgents=[
 [{...agentsBase(),faults:{gql0:'switch'}},null],
 [{...agentsBase(),faults:{gql0:'throw'}},(how,st)=>{if(how==='throw'){st.issuance={certificate:{subject:'uor://acme/people/lee'}};st.userAgentsList=[newAgent];}}],
 [{...agentsBase(),state:{...agentsBase().state,issuance:null}},null]
];
for(const [w,hook] of extraAgents){worlds.push(w);expected.push(JSON.stringify(await observe(after,w,hook)));}

// 5. Substitution sensitivity across all 11 flows + agents session guards.
const mutations=[];
const add=(name,fn)=>{const m=clone(model);fn(m);mutations.push([name,m]);};
add('readOwn.check',m=>{m.flows.readOwn[0].check='same';});
add('readOwn.return',m=>{m.flows.readOwn[4].return='reply';});
add('readOwn.gql',m=>{m.flows.readOwn[1].do[1]="'session";});
add('contact.if',m=>{m.flows.contact[0].if[1]="'linked";});
add('contact.setResult',m=>{m.flows.contact[0].then[0].do[1]="'linked";});
add('linked.delResult',m=>{m.flows.linked[1].do[1]="'contact";});
add('linked.if',m=>{m.flows.linked[2].if[1]="'contact";});
add('linked.setResult',m=>{m.flows.linked[2].then[0].do[1]="'contact";});
add('unlink.takeField.trim',m=>{m.flows.unlink[0].do[2].trim=false;});
add('unlink.takeField.clear',m=>{m.flows.unlink[0].do[2].clear=false;});
add('unlink.checkListed',m=>{m.flows.unlink[5].check='same';});
add('unlink.ifLive',m=>{m.flows.unlink[7].if[0]='or';});
add('unlink.proofGuard',m=>{m.flows.unlink[7].if[2][2][2].proof="'bad";});
add('unlink.checkRemoved',m=>{m.flows.unlink[11].check='same';});
add('unlink.delLinked',m=>{m.flows.unlink[13].if[2]=false;});
add('unlink.notify',m=>{m.flows.unlink[14].do[2]="'done";});
add('signQuery.prefix',m=>{m.flows.signQuery[0].let.text[1]="'bad.";});
add('signQuery.check',m=>{m.flows.signQuery[2].check='listed';});
add('signQuery.sep',m=>{m.flows.signQuery[3].do[1][2]="':";});
add('assistant.checkPlan',m=>{m.flows.assistant[1].check='unlocked';});
add('assistant.busy',m=>{m.flows.assistant[2].do[1]=false;});
add('assistant.delResult',m=>{m.flows.assistant[3].do[1]="'contact";});
add('assistant.checkUnused',m=>{m.flows.assistant[4].try[5].check='same';});
add('assistant.checkAdded',m=>{m.flows.assistant[4].try[6].try[2].check='same';});
add('assistant.checkRead',m=>{m.flows.assistant[4].try[6].try[4].check='same';});
add('assistant.checkIsolated',m=>{m.flows.assistant[4].try[6].try[6].check='same';});
add('assistant.revokePatch',m=>{m.flows.assistant[4].try[6].finally[2].then[0].do[1].agents[3][2][2].revoked=false;});
add('assistant.revokedIf',m=>{m.flows.assistant[4].try[8].if[1]="'granted";});
add('assistant.setResult',m=>{m.flows.assistant[4].try[8].then[0].do[1]="'contact";});
add('assistant.checkInactive',m=>{m.flows.assistant[5].check='same';});
add('assistant.checkConfirmed',m=>{m.flows.assistant[6].check='same';});
add('observe.check',m=>{m.flows.observe[1].try[1].check='same';});
add('observe.ownerGuard',m=>{m.flows.observe[1].try[3].if[0]='and';});
add('observe.mustSame',m=>{m.flows.observe[1].try[5].must[0]='neq';});
add('observe.mustIs',m=>{m.flows.observe[1].try[6].must[1]="'contact";});
add('observe.pass',m=>{m.flows.observe[1].try[8].return.pass=false;});
add('observe.catchPass',m=>{m.flows.observe[1].catch[0].return.pass=true;});
add('register.roleFallback',m=>{m.flows.register[0].let.role[3]="'operator";});
add('register.checkKey',m=>{m.flows.register[1].check='same';});
add('register.checkRoster',m=>{m.flows.register[5].check='listed';});
add('register.keepAgent',m=>{m.flows.register[7].then[0].if[1]="'contact";});
add('register.checkReplace',m=>{m.flows.register[7].then[0].else[0].check='listed';});
add('register.checkRegistered',m=>{m.flows.register[10].check='same';});
add('register.notify',m=>{m.flows.register[11].do[2][1]="'unlinked";});
add('generate.checkUnlocked',m=>{m.flows.generate[1].check='same';});
add('generate.roleFallback',m=>{m.flows.generate[2].let.role[3]="'operator";});
add('generate.tailBytes',m=>{m.flows.generate[6].let.pubRaw[2]=16;});
add('generate.checkSame1',m=>{m.flows.generate[7].check='listed';});
add('generate.checkSame2',m=>{m.flows.generate[9].check='listed';});
add('generate.download',m=>{m.flows.generate[12].do[1].agentAlias='other';});
add('agents.ownerGuard',m=>{m.flows.agents[1].if=['locked'];});
add('agents.staleReplyGuard',m=>{m.flows.agents[3].try[1].if=['locked'];});
add('agents.catchStaleGuard',m=>{m.flows.agents[3].catch[0].if=['locked'];});
add('agents.claims',m=>{m.flows.agents[3].try[3].if[1]='agents';});
add('agents.list',m=>{m.flows.agents[3].try[4].if[0]='or';});
add('agents.render',m=>{m.flows.agents[5].do[0]='delResult';});
add('audienceEvent.type',m=>{m.audienceEvent.type='input';});
add('audienceEvent.flow',m=>{m.audienceEvent.flow='contact';});
add('captureAudience.target',m=>{m.flows.captureAudience[0].if[1]="'other";});

const hooks=new Map([[worlds.length-2,extraAgents[1][1]]]);
const silent=[];let decided=0;
for(const [name,m] of mutations){
 const other=ruled(m);let found=false;
 for(const [i,w] of worlds.entries()){
  let got;try{got=JSON.stringify(await observe(other,w,hooks.get(i)));}catch{got=null;}
  if(got!==expected[i]){found=true;break;}
 }
 if(found)decided++;else silent.push(name);
}
assert.deepEqual(silent,[],'Silent mutations: '+silent.join(', '));

// 6. Explicit accountPut write-refusal controls.
let writeRefused=0;
for(const [badPath,re] of [
 ['state.custody',/Forbidden account state write state\.custody/],
 ['state.sessionLocked',/Forbidden account state write state\.sessionLocked/],
 ['evidence.steps',/Forbidden account flow write observe\.evidence\.steps/],
 ['secret',/Forbidden account flow write observe\.secret/]
]){
 const m=clone(model);m.flows.observe=[{let:{[badPath]:1}}];
 const p=ruled(m)(...stubs.map(n=>({el:()=>null,state:{},config:configuration,ROLES:{},document:{createElement:()=>new Node('div'),addEventListener:()=>{}},releaseDigest:()=>''}[n])));
 await assert.rejects(()=>p.observeDelegation({id:'J-32',execution:{receipt:'identity',checks:[]}}),re);
 writeRefused++;
}

// Release the differential corpus before loading the kernel.
worlds.length=expected.length=0;hooks.clear();
if(cutover)console.error(total,"sessions,",sessionImproved,"stale replies improved,",decided,"model mutations detected,",writeRefused,"write refusals");

// 7. Compiler guard & editable bounds (native or --portable).
const portable=process.argv.includes('--portable');
const host=await loadHost(image.assets[worker].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const expectedSource=image.manifest.sourceBlake3;
const run=await boot(host,wasmBytes,assets,portable);
for(const [op,good,bad] of [
 ['setProfilePhotoSize',[96,320],[95,321,96.5,'96',null]],
 ['setProfileInitials',[1,4],[0,5,1.5,'2',null]]
]){
 for(const v of good)assert.ok(!(await run({action:'rebuild_workspace',context:{expectedSource,view:'edit',edits:[{op,value:v}]}})).isError,op+'='+v);
 for(const v of bad)assert.ok((await run({action:'rebuild_workspace',context:{expectedSource,view:'edit',edits:[{op,value:v}]}})).isError,op+'='+v);
}
const guardChanges=[
 m=>{m.flows.readOwn[0].check='same';},
 m=>{m.flows.unlink[0].do[2].clear=false;},
 m=>{m.flows.assistant[4].try[6].finally[2].then[0].do[1].agents[3][2][2].revoked=false;},
 m=>{m.flows.observe[1].catch[0].return.pass=true;},
 m=>{m.flows.register[0].let.role[3]="'operator";},
 m=>{m.flows.agents[1].if=['locked'];},
 m=>{m.flows.agents[3].try[1].if=['locked'];},
 m=>{m.flowWrites.state.push('custody');},
 m=>{m.flowWrites.flows.observe.push('secret');},
 m=>{m.audienceEvent.type='input';}
];
for(const alter of guardChanges){
 const s=clone(source);alter(s.runtime.accountControl);
 assert.throws(()=>accountControlPart(s,lib.drivers),/Unreviewed account rules/);
 const input=new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(s))});
 const r=await (await boot(host,wasmBytes,input,portable))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.equal(r.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
}

if(cutover)console.error(guardChanges.length,"altered models refused");
// 8. Tampered-helper refusal across every FunctionDeclaration in delegationResults.
const text=app(image),[from,to]=cut(text);
let guarded=0;
for(const n of body(text).filter(n=>n.start>=from&&n.end<=to&&n.type==='FunctionDeclaration')){
 const head=text.slice(n.start,n.body.start+1);
 const l=clone(lib);
 const at=l.drivers.controller.findIndex(p=>typeof p==='string'&&p.includes(head));
 assert.ok(at>=0,'Missing function in controller library: '+n.id.name);
 l.drivers.controller[at]=l.drivers.controller[at].replace(head,()=>head+'void 7;');
 assert.throws(()=>runtimeReview({
  ...image,
  assets:{
   ...image.assets,
   '/manager-app.js':{...image.assets['/manager-app.js'],bodyText:text.replace(head,()=>head+'void 7;')},
   '/artifacts/prism-runtime-library.json':{...image.assets['/artifacts/prism-runtime-library.json'],bodyText:JSON.stringify(l)}
  }
 }),/Changed account helper/,n.id.name);
 guarded++;
}

console.log(JSON.stringify({
 engine:portable?'portable':'native',
 image:sha(imageRaw),
 bytes:imageRaw.length,
 headroom:8388607-imageRaw.length,
 deltaBytes:imageRaw.length-priorRaw.length,
 callbacks:{before:beforeRow.callbacks.length,after:afterRow.callbacks.length,...cutover?{retained:afterRow.callbacks.filter(c=>c.reviewed).length}:{identicalToV6:true}},
 cases:total,
 sessionImproved,
 explicitSessionTests:6,
 mutationsDetected:decided,
 silent,
 writeRefused,
 guardRefused:guardChanges.length,
 tamperedHelpersRefused:guarded
}));
