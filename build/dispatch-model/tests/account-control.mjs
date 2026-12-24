// Compare the account, assistant and profile code that reads the UI model with
// the code it replaces. Both get the same page, account, replies and faults.
// They must send, sign off, show, store and refuse the same things.
//   node tests/account-control.mjs [--source] [--update]     CASES=6000
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {bounds} from '../bootstrap/account-control.mjs';
import {marker,op,limits} from '../verifier/account-control.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const early=process.argv.includes('--source'),clone=structuredClone,sha=x=>createHash('sha256').update(x).digest('hex');
const uiPath='/artifacts/console-ui-model.json',app=b=>b.assets['/manager-app.js'].bodyText,raw=name=>fs.readFileSync('build/'+name+'.json');
const transport=process.argv.includes('--account-transport');
const combinedViews=process.argv.includes('--combined-account-views'),views=combinedViews||process.argv.includes('--account-views');
if(views||transport)assert.ok(!early&&!process.argv.includes('--update'));
const [parentName,imageName]=transport?['combined-account-views','account-transport']:
 combinedViews?['browser-probes','combined-account-views']:
 views?['combined-live','account-views']:['release-trust','account-control'];
const priorRaw=raw(parentName),prior=JSON.parse(priorRaw);
const imageRaw=early?null:raw(imageName),image=early?null:JSON.parse(imageRaw);
const cut=text=>[text.indexOf(bounds[0]),text.indexOf(bounds[1])],[start,end]=cut(app(prior));
const texts=[app(prior),early?app(prior).slice(0,start)+fs.readFileSync('src/account-control.js','utf8').replace(marker,()=>JSON.stringify(JSON.parse(fs.readFileSync('models/account-control.json'))))+app(prior).slice(end):app(image)];
const configuration=JSON.parse(prior.assets[uiPath].bodyText).configuration,model=early?JSON.parse(fs.readFileSync('models/account-control.json')):JSON.parse(image.assets[sourcePath].bodyText).runtime.accountControl;

// Take the group out of each console, with every function that it calls.
const roots=['delegatedQuery','readOwnAccount','markContact','markLinked','unlinkOidcIdentity','testTemporaryAssistant','observeDelegation','registerAssistantToAccount','generateAndRegisterAgent','setOnboardingStep','renderOnboardingWizard','renderProfileFields','handleAvatarFile','renderAccountView','loadConnectedAgents','delegationResults','privateIdentity'];
const stubs=['el','gql','gqlFull','fetch','config','state','document','bindRow','crypto','Date','pushNotification','commitAccountUpdate','renderAvatarWidgets','renderAccountProgress','saveProfileLocal','FileReader','Image','URL','Blob','AbortSignal','ROLES','releaseDigest','endpoint'];
const body=text=>parse(text,{ecmaVersion:'latest',sourceType:'module'}).body;
function consoleOf(text){
 const names=new Map(),used=new Set(),[from,to]=cut(text);
 for(const n of body(text)){const d=n.declaration??n;if(d.type==='FunctionDeclaration')names.set(d.id.name,d);else if(d.type==='VariableDeclaration')for(const v of d.declarations)if(v.id.type==='Identifier')names.set(v.id.name,d);
  // The listener of this group has no name.
  if(n.type==='ExpressionStatement'&&n.start>=from&&n.end<=to)names.set('(listener)',n)}
 const visit=node=>{
  if(Array.isArray(node))return node.forEach(visit);
  if(!node||typeof node.type!=='string')return;
  if(node.type==='Identifier'){const d=names.get(node.name);if(d&&!stubs.includes(node.name)&&!used.has(d)){used.add(d);visit(d)}return}
  for(const [key,value] of Object.entries(node))if(!((node.type==='MemberExpression'&&key==='property'||node.type==='Property'&&key==='key')&&!node.computed)&&value&&typeof value==='object')visit(value);
 };
 visit([...roots,'(listener)'].map(name=>({type:'Identifier',name})));
 return [...used].sort((a,b)=>a.start-b.start).map(n=>text.slice(n.start,n.end)).join('\n');
}
const make=source=>new Function(...stubs,source+'\nreturn {'+roots.join(',')+'};'),sources=texts.map(consoleOf),inline=JSON.stringify(model),[before,after]=sources.map(make);
assert.equal(sources[1].split(inline).length,2);const ruled=rules=>make(sources[1].replace(inline,()=>JSON.stringify(rules)));

let seed=0;
const random=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
const pick=list=>list[Math.floor(random()*list.length)],chance=p=>random()<p,some=(n,f)=>Array.from({length:Math.floor(random()*(n+1))},(_,i)=>f(i));
const subject='uor://acme/people/kim',ownKey='k'.repeat(43),google='https://accounts.google.com';
const link=i=>({issuer:pick([google,'accounts.google.com','https://id.example']),subject:pick(['s1','s2',undefined]),email:pick(['a@example','A@example','b@example',undefined]),verified:pick([true,true,false,undefined]),kind:pick(['contact','contact','oidc']),providerName:pick(['Google',undefined,'Example'])});
const agent=i=>({agentAlias:'agent-'+i,agentPublicKeyRaw:pick(['p'.repeat(43)+i,undefined]),role:pick(['contributor','operator','steward',undefined]),revoked:chance(.3),provider:pick([undefined,undefined,{providerId:'claude',harnessName:'cli',modelId:'m'},{providerId:'x'},{}])});
const b64u=x=>Buffer.from(x).toString('base64url'),token=claims=>'h.'+b64u(JSON.stringify(claims))+'.s';
const actions=['unlink','unlink','unlink','assistant','assistant','assistant','query','observe','observe','register','generate','step','wizard','profile','photo','account','agents','mark'];
// Faults that reach the rules which random ones hardly ever do.
const crafted={unlink:[{fetch1:'revoked'},{fetch1:'switch'},{fetch1:'late'},{fetch0:'uri'},{fetch0:'duplicate'},{fetch0:'switch'},{commit0:'switch'}],
 assistant:[{fetch1:'role'},{commit1:'status',fetch2:'gone'},{commit0:'switch'},{commit0:'retired'},{fetch0:'duplicate'}]};
// Everything that happens in one case is drawn here, before either side runs.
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
  // Which reply goes wrong, and how.
  faults:steady?{}:chance(.35)&&crafted[what]?pick(crafted[what]):Object.fromEntries(some(2,()=>[pick(['gql','commit','fetch'])+Math.floor(random()*5),pick(['throw','empty','switch','revoked','other','locked','status','data','error','late','drop','duplicate','role','retired','uri','key'])])),
  plan:chance(.92)?{role:'contributor',aliasPrefix:'probe-',timeoutMs:10000}:pick([{role:'operator',aliasPrefix:'probe-',timeoutMs:10000},{role:'contributor',aliasPrefix:'x-',timeoutMs:10000},{role:'contributor',aliasPrefix:'probe-',timeoutMs:9000}]),
  // One reply of every shape for the reader that both checks use.
  reply:{status:pick([200,200,200,401,403,500]),version:pick(['2.0','2.0','2.0','2.0','1.0']),id:chance(.92),error:pick([undefined,undefined,{code:-32001},{code:-32003},{code:-1}]),failed:chance(.1),errors:pick([undefined,undefined,[],[{}]]),data:pick([undefined,{ok:1},{ok:1}])},
  receipt:pick(['identity','assistant','identity','assistant','other','constructor']),checks:pick([null,null,null,['contact']]),result:pick(['good','good','good','other owner','other subject','none']),row:pick(['revoked','revoked','active','absent','twice']),
  names:[pick(['Helper',' spaced ','',undefined]),pick(['q'.repeat(43),'q'.repeat(40),'q'.repeat(39),'',undefined]),pick(['operator','contributor','steward',undefined])],
  step:pick([undefined,0,1,2,4,99,'3','x']),size:[pick([200,640]),pick([200,480])],who:pick([true,true,false]),progress:pick([false,false,true,undefined]),contact:pick([null,google,google]),contactOwner:chance(.8)};
}
class Node{
 constructor(tag,id){this.tag=tag;this.id=id;this.attributes={};this.children=[];this.words='';this.value=''}
 get textContent(){return this.words+this.children.map(c=>c.textContent).join('')}
 set textContent(text){this.words=String(text);this.children=[]}
 set href(value){this.link=value}
 setAttribute(k,v){this.attributes[k]=String(v)}
 removeAttribute(k){delete this.attributes[k]}
 append(...n){this.children.push(...n)}
 replaceChildren(...n){this.words='';this.children=n}
 click(){this.log.push(['click',this.tag,this.download,this.link])}
 getContext(){return {drawImage:(...a)=>this.log.push(['draw',...a.slice(1),this.width,this.height])}}
 toDataURL(...a){return 'photo:'+a.join()}
 view(){return {tag:this.tag,id:this.id,type:this.type,className:this.className??'',value:this.value,hidden:this.hidden,src:this.src,words:this.words,attributes:Object.fromEntries(Object.entries(this.attributes).sort()),children:this.children.map(c=>c.view())}}
}
async function observe(factory,w){
 const log=[],nodes=new Map(),state=clone(w.state),account={subject,publicKeyRaw:ownKey,linkedIdentities:clone(w.links),agents:clone(w.agents),revoked:false},count={},listeners=[];
 const node=(tag,id)=>Object.assign(new Node(tag,id),{log}),el=id=>{if(!id||w.missing.includes(id))return null;if(!nodes.has(id))nodes.set(id,node('#',id));return nodes.get(id)};
 for(const id of w.filled)if(el(id))el(id).value='typed';
 let serial=0,now=1e12;
 const fault=kind=>w.faults[kind+(count[kind]=(count[kind]??-1)+1)];
 // A fault may also change the page's own session.
 const session=how=>{if(how==='switch')state.issuance={certificate:{subject:'uor://acme/people/lee'}};if(how==='locked')state.sessionLocked=true;if(how==='late')now+=6e5;if(how==='throw')throw Error('fault')};
 const reply=how=>{const a=clone(account);if(how==='other')a.subject='uor://acme/people/lee';if(how==='revoked')a.revoked=true;if(how==='drop')a.linkedIdentities=a.linkedIdentities.slice(1);if(how==='duplicate'){a.agents=[...a.agents,...a.agents];a.linkedIdentities=[...a.linkedIdentities,...a.linkedIdentities]}if(how==='role')a.agents.forEach(x=>{x.role='operator'});if(how==='retired')a.agents.forEach(x=>{x.revoked=true});if(how==='key')a.publicKeyRaw='other';return a};
 const encoder=new TextEncoder();
 const world={el,state,config:configuration,ROLES:{contributor:'Contributor',operator:'Operator'},
  gql:async(...a)=>{log.push(['gql',...a]);const how=fault('gql');session(how);if(how==='empty')return null;return {userAccount:{found:how!=='status',account:reply(how)}}},
  gqlFull:async(...a)=>{log.push(['gqlFull',...a]);const how=fault('gql');session(how);if(how==='empty')return {data:{},meta:{}};return {data:{whoAmI:{authenticated:w.who},userAgents:how==='data'?{}:{agents:reply(how).agents}},meta:how==='error'?{}:{'uor/authenticatedActor':{claims:[{issuer:google,subject:'live'}]}}}},
  commitAccountUpdate:async change=>{log.push(['commit',clone(change)]);const how=fault('commit');session(how);if(how!=='status')Object.assign(account,clone(change));if(how==='empty')return null;return {account:reply(how),onboardingProgress:{identitiesLinked:true}}},
  fetch:async(url,{signal,...init})=>{
   log.push(['fetch',url,init,signal]);const how=fault('fetch');session(how);
   if(w.what==='query'){const {status,version,id,error,failed,errors,data}=w.reply;return {status,json:async()=>({jsonrpc:version,id:id?JSON.parse(init.body).id:'x',error,result:{isError:failed||undefined,structuredContent:{errors,data}}})}}
   const {id,params:{arguments:{query,variables}}}=JSON.parse(init.body),bearer=init.headers.authorization.slice(7),json=(status,value)=>({status,json:async()=>value}),denied=(status,code)=>json(status,{jsonrpc:'2.0',id,...how==='error'?{}:{error:{code:how==='data'?-1:code}}});
   if(how==='empty')return json(200,null);if(how==='other')return json(200,{jsonrpc:'2.0',id:'x'});if(how==='gone')return denied(401,-32001);if(how==='status')return denied(pick500(count.fetch),-32001);
   let who,own=null;
   if(bearer.startsWith('uor1.')){const key=JSON.parse(Buffer.from(bearer.split('.')[1],'base64url')).publicKeyRaw;own=account.agents.find(a=>a.agentPublicKeyRaw===key);if(!own||own.revoked&&how!=='revoked')return denied(401,-32001);if(variables.ns&&how!=='role')return denied(403,-32003);who=subject+'/agents/'+own.agentAlias}
   else{if(!account.linkedIdentities.some(x=>x.verified&&x.subject===w.target.subject)&&how!=='revoked')return denied(401,-32001);who=subject}
   if(how==='uri')who='uor://other';
   const data={whoAmI:{authenticated:how!=='duplicate',uri:who},userAgents:{agents:how==='drop'?[]:account.agents}};
   return json(200,{jsonrpc:'2.0',id,result:{...how==='error'?{isError:true}:{},structuredContent:{...how==='data'?{errors:[{message:'x'}]}:{},data}}});
  },
  document:{createElement:tag=>node(tag),addEventListener:(name,f)=>listeners.push([name,f])},bindRow:(n,name,row)=>{log.push(['bind',name,clone(row)]);n.attributes.row=name},
  pushNotification:(...a)=>log.push(['notify',...a]),renderAvatarWidgets:()=>log.push(['widgets']),renderAccountProgress:()=>log.push(['progress']),saveProfileLocal:()=>log.push(['save',clone(state.profile)]),
  crypto:{randomUUID:()=>{serial++;return sha('uuid'+serial).slice(0,36)},subtle:{generateKey:async(...a)=>{log.push(['generate',...a]);return {publicKey:'public',privateKey:'private'}},exportKey:async(kind)=>kind==='jwk'?{x:'t'.repeat(43)}:new Uint8Array(kind==='spki'?44:48).fill(7),sign:async(...a)=>{log.push(['sign',a[0],a[1],Buffer.from(a[2]).toString()]);return new Uint8Array(64).fill(3).buffer}}},
  Date:class extends Date{constructor(){super(now)}static now(){return now}},AbortSignal:{timeout:ms=>'timeout '+ms},URL:{createObjectURL:b=>b},Blob:class{constructor(parts,options){this.text=parts.join('');this.type=options.type}},releaseDigest:x=>'blake3:'+Buffer.from(blake3(x)).toString('hex'),
  FileReader:class{readAsDataURL(f){this.result=f;this.onload()}},Image:class{constructor(){[this.width,this.height]=w.size}set src(x){log.push(['image',x]);this.onload()}}};
 const page=factory(...stubs.map(name=>world[name])),marker=x=>world.releaseDigest(encoder.encode(JSON.stringify(x))),identity=page.privateIdentity(),provider=x=>x==='accounts.google.com'?google:x;
 const proof=token(w.claims),digestOf=x=>marker([provider(x.issuer),x.subject]);let out;
 if(w.changed)for(const [name,f] of listeners){log.push(['on',name]);const n=el(w.changed);if(n){n.value='changed';f({target:n})}}
 try{
  switch(w.what){
   case 'unlink':{
    if(w.held!=='none')page.delegationResults.set('linked',{owner:w.held==='other owner'?'x':identity,subject:w.held==='other subject'?'x':digestOf(w.target),proof:marker(w.proofMatches?proof:'x')});
    if(el('proof'))el('proof').value=w.given?' '+proof+' ':'';out=await page.unlinkOidcIdentity(clone(w.target),'proof');break}
   case 'assistant':out=[page.testTemporaryAssistant(w.plan).then(x=>x,e=>'refused '+e.message),page.testTemporaryAssistant(w.plan).then(x=>x,e=>'refused '+e.message)];out=await Promise.all(w.steady?out:out);break;
   case 'observe':{
    const key='o'.repeat(43),own={agentAlias:'probe-1',agentPublicKeyRaw:key,role:'contributor',revoked:w.row!=='active'};
    if(w.row!=='absent')account.agents.push(own);if(w.row==='twice')account.agents.push(clone(own));
    if(w.result!=='none')page.delegationResults.set(w.receipt,{owner:w.result==='other owner'?'x':identity,subject:w.result==='other subject'&&w.links[0]?digestOf(w.links[0]):'gone',agent:marker(['probe-1',key])});
    const checks=w.checks??(w.receipt==='identity'?['contact','link','session','unlink']:['register','authorized','isolation','revoked']);
    out=await page.observeDelegation({id:'J-32',execution:{receipt:w.receipt,checks}});break}
   case 'query':out=await page.delegatedQuery('b',parentName==='release-trust'&&factory===before?model.requests.foreign:'foreign',{ns:'n'},w.given?undefined:5);break;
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
    page.markContact(answer,w.target.issuer,w.target.email);page.markLinked(answer,clone(w.target),proof)}
  }
 }catch(error){out=w.what==='query'?'refused':'refused '+error.message}
 return {out,log,results:[...page.delegationResults],state,page:[...nodes].sort(([a],[b])=>a<b?-1:1).map(([,n])=>n.view())};
}
const pick500=n=>[500,503,404,429,400][n%5];
const total=Number(process.env.CASES??8000),worlds=[],expected=[],kinds={},outcomes={};
for(let i=0;i<total;i++){
 seed=i;const w=world(),old=await observe(before,w),want=JSON.stringify(old);
 const got=JSON.stringify(await observe(after,w));
 if(got!==want){const a=JSON.parse(want),b=JSON.parse(got);for(const k of Object.keys(a))assert.deepEqual(b[k],a[k],'case '+i+' '+w.what+' '+k)}
 if(transport&&w.what==='query'){
   // Both controllers take a request name. Catch a harness that accidentally
   // sends the old raw GraphQL parameter to both of them.
   const requests=old.log.filter(([event])=>event==='fetch');
   assert.equal(requests.length,1);
   const [,url,init]=requests[0],body=JSON.parse(init.body);
   assert.equal(url,'/mcp');
   assert.deepEqual([init.method,init.credentials,init.cache,init.redirect],['POST','omit','no-store','error']);
   assert.equal(init.headers.authorization,'Bearer b');
   assert.equal(body.method,'tools/call');
   assert.deepEqual(body.params,{name:'execute_graphql',arguments:{query:model.requests.foreign,variables:{ns:'n'}}});
 }
 worlds.push(w);expected.push(want);kinds[w.what]=(kinds[w.what]??0)+1;
 const text=typeof old.out==='string'?old.out:Array.isArray(old.out)?old.out[0]:old.out===null?'nothing':old.out?.detail??'done';const name=w.what+': '+text.replace(/probe-\w+/,'probe-*');outcomes[name]=(outcomes[name]??0)+1;
}
// Every rule and value matters: change one, and some case gives another result.
const leaves=[];(function walk(x,path){if(x&&typeof x==='object')for(const k of Object.keys(x))walk(x[k],[...path,k]);else leaves.push(path)})(model,[]);
const silent=[];let decide=0;
for(const path of leaves.filter(p=>transport?p[0]==='transport':views?['display','initialsLength'].includes(p[0]):p[0]!=='type')){
 const text=path.join('.'),value=path.reduce((v,k)=>v[k],model),changes=[];
 const put=v=>{const m=clone(model);path.slice(0,-1).reduce((x,k)=>x[k],m)[path.at(-1)]=v;changes.push([text,m])};
 // Each check in a step or rule is one case of its own.
 if(path[0]==='steps'){const [error,...rules]=value.split('|');if(error)put([error+'x',...rules].join('|'));rules.forEach((r,i)=>{const m=clone(model);m.steps[path[1]]=[error,...rules.filter((_,j)=>j!==i),'!present none'].join('|');changes.push([text+' without '+r,m])})}
 else if(path[0]==='rules'){const m=clone(model),rows=m.rules[path[1]];rows[path[2]]='!present none';changes.push([text+' without '+value,m])}
 else if(path.at(-1)==='when')put(value.startsWith('!')?value.slice(1):'!'+value);
 else put(typeof value==='number'?value+1:typeof value==='boolean'?!value:value+'x');
 for(const [name,m] of changes){
  const other=ruled(m);let found=false;for(const [i,w] of worlds.entries()){let got;try{got=JSON.stringify(await observe(other,w))}catch{got=null}if(got!==expected[i]){found=true;break}}
  if(found)decide++;else silent.push(name);
 }
}
if(transport){
 assert.equal(sha(priorRaw),'5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8');
 assert.equal(sha(imageRaw),'d9ba3c6fff5b801f009492400f43cf9b8ea8f0416109d1c65023471b6b1f3e2d');
 assert.deepEqual(silent,[]);
 assert.equal(decide,17);
 console.log('Same account results',total,kinds,'transport substitutions detected',decide);
 process.exit(0);
}
if(views){
 assert.equal(sha(priorRaw),combinedViews?'b758f28b790325862095517dd5e28c0ed40b21789695fa9e3eefd6fcdf5cd708':'6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be');
 assert.equal(sha(imageRaw),combinedViews?'5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8':'9657d6bb650d4e4c2d146d3eeb9618987a1699fbd9a6fa45b8863b597c9f9b9f');
 assert.deepEqual(silent,[]);
 // Check the rendered initials for each editable length and the avatar fallback.
 const profile=clone(worlds.find(w=>w.what==='profile')??world());
 profile.what='profile';
 profile.missing=[];
 Object.assign(profile.state.profile,{displayName:'Taylor',avatarDataUrl:''});
 for(const initialsLength of [1,2,3,4]){
   const render=ruled({...model,initialsLength});
   for(const photo of ['', 'data:image/png;base64,AA==']){
     profile.state.profile.avatarDataUrl=photo;
     const {page}=await observe(render,profile);
     const [image,letters]=model.display.avatar.map(id=>page.find(n=>n.id===id));
     assert.equal(letters.hidden,!!photo);
     assert.equal(image.hidden,!photo);
     if(photo)assert.equal(image.src,photo);
     else assert.equal(letters.words,'TAYL'.slice(0,initialsLength));
   }
 }
 console.log('Same account results',total,kinds,'display substitutions detected',decide);
 process.exit(0);
}
// The compiler reproduces its image, edits the one open number and refuses
// every other change to the rules.
let built=null;
if(!early){
 const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText),{assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
 const expectedSource=image.manifest.sourceBlake3,run=await boot(host,wasmBytes,assets),compile=async(value,view='edit')=>(await run({action:'rebuild_workspace',context:{expectedSource,view,edits:[{op,value}]}})),refused=[],[low,high]=limits;
 for(const value of [low-1,high+1,low+.5,String(low),null]){const r=await compile(value);assert.ok(r.isError,String(value));refused.push(r.structuredContent.code)}
 for(const value of limits)assert.ok(!(await compile(value)).isError);
 const child=(await compile(256,'bundle')).structuredContent.bundle,size=JSON.parse(child.assets[sourcePath].bodyText).runtime.accountControl;
 assert.deepEqual(size,{...model,photoPixels:256});
 const other=make(consoleOf(app(child))),photo=worlds.find(w=>w.what==='photo'&&w.given),seen=await observe(other,photo);
 assert.deepEqual(seen.log.find(x=>x[0]==='draw').slice(-2),[256,256]);
 const changes={'an operator as the test assistant':m=>{m.steps.plan=m.steps.plan.replace('contributor','operator')},'no check on the owner':m=>{m.steps.current=m.steps.current.replace('|same account.subject own.subject','')},
  'a photo above the bound':m=>{m.photoPixels=high+1},'other evidence':m=>{m.readbacks.identity.evidence.pop()},'another request':m=>{m.requests.account+=' '},'another role':m=>{m.assistants.roles.push('maintainer')}},refusedModels={};
 for(const [name,change] of Object.entries(changes)){
  const source=JSON.parse(image.assets[sourcePath].bodyText);change(source.runtime.accountControl);
  const r=await (await boot(host,wasmBytes,new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(source))})))({action:'rebuild_workspace',context:{view:'bundle'}});
  assert.equal(r.structuredContent.code,'BAD_CONTROLLER_PROJECTION',name);refusedModels[name]=r.structuredContent.code;
 }
 // Every function of the group, for the independent review. A change to one in
 // the library and in the served file is refused.
 const row=runtimeReview(image).callbacks.modules.flatMap(m=>m.rows).find(r=>r.entry==='delegationResults'),text=app(image),[from,to]=cut(text),lines=text.split('\n');
 assert.equal(row.classification.category,'model-target');
 const functions=body(text).filter(n=>n.start>=from&&n.end<=to&&n.type!=='VariableDeclaration').map(n=>({name:n.id?.name??'change listener',bytes:Buffer.byteLength(text.slice(n.start,n.end)),sha256:sha(text.slice(n.start,n.end)),callbacks:row.callbacks.filter(c=>{const at=lines.slice(0,c.line-1).reduce((k,l)=>k+l.length+1,0)+c.column;return at>=n.start&&at<n.end}).length}));
 assert.equal(functions.reduce((n,f)=>n+f.callbacks,0),row.callbacks.length);
 const libraryPath='/artifacts/prism-runtime-library.json';let guarded=0;
 for(const n of body(text).filter(n=>n.start>=from&&n.end<=to&&n.type==='FunctionDeclaration')){
  const head=text.slice(n.start,n.body.start+1),lib=JSON.parse(image.assets[libraryPath].bodyText),at=lib.drivers.controller.findIndex(p=>typeof p==='string'&&p.includes(head));
  lib.drivers.controller[at]=lib.drivers.controller[at].replace(head,()=>head+'void 7;');
  assert.throws(()=>runtimeReview({...image,assets:{...image.assets,'/manager-app.js':{...image.assets['/manager-app.js'],bodyText:text.replace(head,()=>head+'void 7;')},[libraryPath]:{...image.assets[libraryPath],bodyText:JSON.stringify(lib)}}}),/Changed account helper/,n.id.name);guarded++;
 }
 built={bytes:imageRaw.length,change:imageRaw.length-priorRaw.length,edit:{op,range:limits,refused},refusedModels,callbacks:{before:43,after:row.callbacks.length},functions,changedFunctionsRefused:guarded};
}
const report={type:'prism.account-control.comparison.v1',before:sha(priorRaw),after:early?null:sha(imageRaw),cases:total,kinds,outcomes:Object.fromEntries(Object.entries(outcomes).sort()),rules:{decide,silent},...built};
assert.deepEqual(silent,[]);
const evidence='../../docs/evidence/account-control.json';
if(process.argv.includes('--update'))fs.writeFileSync(evidence,JSON.stringify(report,null,1)+'\n');else if(!early&&!process.env.CASES)assert.deepEqual(report,JSON.parse(fs.readFileSync(evidence)));
console.log(JSON.stringify(report,null,1));
