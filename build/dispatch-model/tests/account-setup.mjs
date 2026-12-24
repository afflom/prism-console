// Compare account setup before and after its rules moved into the source model.
//   node tests/account-setup.mjs [sessions] [--rules] [--flows] [part/of]
// --retained compares two emitted flow images exactly, including error text.
// --flows compares the order of work in the model with the image before it.
// Every session runs one operation of both pages with the same answers, faults
// and changes in between, and compares each call, text, stored value and state.
import assert from 'node:assert/strict';
import {createHash,webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {sourcePath} from './runtime.mjs';
import {apart,identityParts} from './setup-apart.mjs';
const args=process.argv.slice(2),N=Number(args.find(a=>/^\d+$/.test(a))??8000),[part,of]=(args.find(a=>/^\d+\/\d+$/.test(a))??'0/1').split('/').map(Number),files=args.filter(a=>a.endsWith('.json'));
const retained=args.includes('--retained');
if(retained)assert.ok(files.length===2&&!args.includes('--flows')&&!args.includes('--rules'),'Give two setup images');
const flows=retained||args.includes('--flows'),[before,after]=files.length===2?files:flows?['build/reader-signing.json','build/setup-flows.json']:['build/identity-exchange.json','build/account-setup.json'];
const clone=structuredClone,read=file=>JSON.parse(readFileSync(file)),old=read(before),next=read(after),sourceOf=b=>JSON.parse(b.assets[sourcePath].bodyText);
const model=sourceOf(next).runtime.accountSetup;
if(retained){
 assert.ok(model?.flows&&sourceOf(old).runtime.accountSetup?.flows);
 assert.ok(part<N&&part<of&&Number.isSafeInteger(N)&&Number.isSafeInteger(of),'Empty setup comparison');
 assert.ok(old.assets['/manager-app.js'].bodyText!==next.assets['/manager-app.js'].bodyText,'Identical pages');
}else assert.ok(model&&(flows?model.flows&&!sourceOf(old).runtime.accountSetup.flows:!sourceOf(old).runtime.accountSetup));
const operations=['renderAccountProgress','accountProgressReceipt','checkHandleLive','hydrateUserAccountFromRekor','enrollNewUserAccount','copyTextWithFeedback','getOidcLinkNonce','commitAccountUpdate','linkOidcIdentity','toggleOnboardingSkip','normalizeHandleLocal','isValidHandleLocal'];
// Everything below these names is replaced, the rest is the served code.
const given=['state','document','el','txt','mkEl','gql','crypto','localStorage','navigator','config','loadExistingCustody','custodyGetAllVaultKeys','custodyPutMeta','recordAccountAction','saveProfileLocal','renderAvatarWidgets','renderAccountView','renderProfileFields','renderOnboardingWizard','renderHome','renderCustodySummary','pushNotification','setOnboardingStep','loadConnectedAgents','signPaeB64','uorSha256Hex','markLinked','markContact','Date'];
const skip=['handoffModel','workspaceGuards','releaseChecks','handoffIdentity','privateHeader','privateUpload','recoveredPrivatePart','committedPrivatePart','confirmedBytes','confirmedHeader','accounts','signing'];
if(flows){skip.splice(skip.indexOf('signing'),1);given.push(...apart,...identityParts)}
function load(bundle,rules){
 const text=bundle.assets['/manager-app.js'].bodyText,all=new Map();
 for(const n of parse(text,{ecmaVersion:'latest',sourceType:'module'}).body){const d=n.declaration??n;all.set(d.id?.name??d.declarations?.[0]?.id?.name,d)}
 const picked=[],queue=[...operations],seen=new Set([...given,...skip]);
 for(const name of queue){if(seen.has(name)||!all.has(name))continue;seen.add(name);const n=all.get(name),code=name==='setup'&&rules?'const setup='+JSON.stringify(rules)+';':text.slice(n.start,n.end);picked.push(code);
  // Model literals are data. Names in their strings are not browser imports.
  if(n.type==='VariableDeclaration'&&n.declarations.length===1){
   const value=n.declarations[0].init;
   if(value&&['ObjectExpression','ArrayExpression'].includes(value.type)){
    try{JSON.parse(text.slice(value.start,value.end));continue}catch{}
   }
  }
  for(const id of code.match(/[A-Za-z_$][\w$]*/g))if(all.has(id)&&!seen.has(id)&&/Function|Variable/.test(all.get(id).type))queue.push(id)}
 const data=picked.filter(c=>c.startsWith('const')||c.startsWith('let')),code=picked.filter(c=>!data.includes(c));
 return new Function(...given,[...data,...code].join('\n')+'\nreturn {'+operations+'};');
}
let seed=1;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n)},one=a=>a[rnd(a.length)],often=(x,...rest)=>rnd(4)?x:one(rest);
const KEY='k'.repeat(43),jwt=claims=>'h.'+Buffer.from(typeof claims==='string'?claims:JSON.stringify(claims)).toString('base64url')+'.s';
const NONCE='nonce:uor.oidc-link.v1:uor://ann:'+KEY;
function account(){
 const link=()=>({issuer:one(['https://accounts.google.com','HTTPS://github.com','accounts.google.com',undefined]),subject:one(['s1','s2',undefined]),providerName:one(['Google','GitHub','',undefined]),email:one(['a@b.co','A@B.co','x@y.zz',undefined]),verified:one([true,false,undefined,'true'])});
 return {subject:often('uor://ann','uor://bob',undefined),publicKeyRaw:often(KEY,'other',undefined),revoked:often(undefined,false,true,'yes'),
  profile:often({displayName:one(['Ann','',undefined]),bio:one(['b','',null,undefined]),link:one(['l','',null]),visibility:one(['private','',undefined]),avatarDataUrl:one(['data:1','',undefined]),orgs:one([['o'],[],'o',undefined]),contacts:one([['c'],null])},null,undefined),
  linkedIdentities:one([undefined,[],[link()],[link(),link()],'x']),onboardingSkips:one([undefined,[],['profile'],['identities','profile']])};
}
const progress=()=>{const p={totalSteps:often(4,3),accountCreated:often(true,false),profileConfigured:one([true,false]),identitiesLinked:one([true,false,'x']),assistantsConnected:one([true,false])};
 p.skippedSteps=one([[],['profile'],['identities'],['profile','identities']]);const fields=['accountCreated','profileConfigured','identitiesLinked','assistantsConnected'],skips=[null,'profile','identities','assistants'];
 p.verifiedSteps=fields.filter(f=>p[f]===true).length+often(0,1);p.completedSteps=fields.filter((f,i)=>p[f]===true||p.skippedSteps.includes(skips[i])).length+often(0,1);return p};
const plain=()=>({custodyUnissued:false,sessionLocked:false,issuance:{certificate:{subject:'uor://ann'}},custody:{publicKeyRaw:KEY,keyPair:{privateKey:'private'}}});
function plan(n){
 seed=n*7919+13;const operation=operations[n%operations.length];
 const p={operation,state:{custodyUnissued:often(false,true),sessionLocked:often(false,true),issuance:often({certificate:{subject:'uor://ann'}},null,{certificate:{}}),custody:often({publicKeyRaw:KEY,keyPair:{privateKey:'private'}},{publicKeyRaw:KEY},null),
   accountReadVersion:rnd(5),progressIdentity:one(['same','other',null]),route:one(['profile','onboarding','home','explore','settings']),
   profile:{displayName:one(['Page','',undefined]),handle:one(['page','',undefined]),bio:one(['pb','',undefined]),link:one(['pl',undefined]),visibility:one(['followers','',undefined]),avatarDataUrl:one(['data:2',undefined]),orgs:one([['po'],undefined]),contacts:one([['pc'],undefined]),providers:one([['pp'],undefined]),extra:1},userAccount:one([null,account(),account()])},
  held:one([null,'same','other']),result:progress(),skips:one([undefined,[],['profile'],['identities'],['profile','identities']]),tabs:often(4,3,0),missing:one([[],[],['home-onboarding-checklist']]),
  fault:one([null,null,null,'throw','empty','status','late','late']),at:1+rnd(4),change:one(['lock','key','subject','read','unissue']),
  answer:{found:often(true,false,undefined),account:often(account(),null),handle:one(['ann','',undefined]),onboardingProgress:often(progress(),undefined),enrolled:often(true,false),updated:often(true,false),subject:'uor://ann',role:one(['owner','',undefined])},
  available:{available:often(true,false,'yes',undefined),valid:often(true,false),handle:often('ann','bob'),canonicalUri:often('uor://ann','uor://bob'),reason:one(['Taken','',undefined])},
  loaded:one(['same',null,'other']),clipboard:one(['ok','ok','none','denied','odd'])};
 if(operation==='commitAccountUpdate'||operation==='linkOidcIdentity')if(rnd(4)){p.answer.updated=true;p.answer.account={...account(),subject:'uor://ann',publicKeyRaw:KEY,profile:{visibility:one(['private','everyone'])}}}
 if(rnd(3)){p.skips=p.result.skippedSteps;p.held='same'}
 if(operation==='linkOidcIdentity'&&rnd(4)){p.state.userAccount={...account(),linkedIdentities:[0,1,2].map(()=>({issuer:one(['https://accounts.google.com','HTTPS://github.com']),subject:one(['s1','s2']),email:one(['A@B.co','x@y.zz']),verified:one([true,false])}))};p.fault=null;p.loaded='same';Object.assign(p.state,plain())}
 if(!rnd(2)){Object.assign(p.state,plain());if(operation.startsWith('enroll')){p.state.custodyUnissued=one([true,false]);p.available={available:true,valid:true,handle:'ann',canonicalUri:'uor://ann'};p.answer.enrolled=true}}
 const claims=often({iss:one(['https://accounts.google.com','accounts.google.com','https://github.com']),sub:one(['s1','s2']),nonce:often(NONCE,'else'),email:one(['A@B.co',' c@d.ee ','',undefined])},{iss:'x'},{sub:'s'},'{',null);
 p.args={renderAccountProgress:[],accountProgressReceipt:[one(['same','same','other',null]),often(p.answer,null)],checkHandleLive:[often(one(['ann','@Ann','uor://ann/x',' ann ','uor://@ann','@uor://ann']),'a','admin','-x','a--b','é',null)],hydrateUserAccountFromRekor:[],
  enrollNewUserAccount:[often('ann','a'),one([' Ann ','',undefined,null])],copyTextWithFeedback:[one(['text','',null,undefined,5]),one([undefined,'key']),one([undefined,'','status'])],getOidcLinkNonce:[],
  commitAccountUpdate:[one([{},{profile:{displayName:'x'}},{agents:[]},{onboardingSkips:['profile'],linkedIdentities:[]},{linkProofs:[1],profile:''}])],
  linkOidcIdentity:[one(['https://accounts.google.com','https://github.com','https://login.microsoftonline.com/x']),one(['a@b.co','A@B.co ','x@y.zz','@b.co','a@.co','a@b.','a b@c.dd','ab.co','a@bco','',null,'a@b.c']),one(['','',undefined,jwt(claims),jwt(claims),jwt(claims),'a.b','h..s'])],
  toggleOnboardingSkip:[one(['profile','identities'])],normalizeHandleLocal:[one(['uor://@x/y','@@x','X/','/','',null,'uor://uor://a',' @a '])],isValidHandleLocal:[one(['ann','uor://admin','a--b','-a','a-'])]}[operation];
 p.full=n%7===0;
 // Now and then an updated account comes back without its profile.
 if(flows&&n%60===7&&p.answer.account){p.answer.account.profile=null;p.args=[{profile:{displayName:'x'}}]}
 return p;
}
async function play(make,p){
 const log=[],say=(...x)=>log.push(JSON.parse(JSON.stringify(x,(k,v)=>v===undefined?'undefined':v instanceof Uint8Array?[...v]:v)));let replies=0;
 const state=clone(p.state),nodes=new Map(),mark=JSON.stringify([state.issuance?.certificate?.subject,state.custody?.publicKeyRaw]);
 const change=()=>{if(p.change==='lock')state.sessionLocked=true;if(p.change==='key'&&state.custody)state.custody={...state.custody,publicKeyRaw:'late'};if(p.change==='subject')state.issuance={certificate:{subject:'uor://late'}};if(p.change==='read')state.accountReadVersion++;if(p.change==='unissue')state.custodyUnissued=!state.custodyUnissued};
 const reply=async value=>{replies++;if(p.fault==='late'&&replies===p.at)change();if(p.fault==='throw'&&replies===p.at)throw Error('Network {down}');return p.fault==='empty'&&replies===p.at?undefined:value};
 const statement=()=>({payloadType:'type',payloadBase64:'payload',extra:1,paeBase64:p.fault==='status'?undefined:'cGFl'}),service=name=>(...x)=>{say(name,...x)};
 const tabs=Array.from({length:p.tabs},(_,i)=>({dataset:{progressField:['accountCreated','profileConfigured','identitiesLinked','assistantsConnected'][i],progressSkip:[undefined,'profile','identities','assistants'][i],progressLabel:'Step '+i},setAttribute(k,v){say('tab',i,k,v)}}));
 const world={state,Date:class extends Date{constructor(){super(1e12)}},document:{querySelectorAll:q=>{say('query',q);return tabs}},el:id=>p.missing.includes(id)?null:{replaceChildren:(...x)=>say('children',id,x)},txt:(...x)=>say('text',...x),mkEl:(...x)=>x,
  gql:async(q,v,o)=>{say('gql',q,v,o);const name=q.match(/\{(\w+)\(/)?.[1]??'userAccount';
   return reply(name==='checkHandleAvailability'?{[name]:p.available}:name.startsWith('prepare')?{[name]:statement()}:{[name]:clone(p.answer)})},
  crypto:{subtle:{generateKey:async(...x)=>{say('generate',...x);return reply({publicKey:'public',privateKey:'fresh'})},exportKey:async(...x)=>{say('export',...x);return new Uint8Array(44).fill(7).buffer},sign:async(a,k,b)=>{if(!k)throw TypeError('No key');say('sign',a,k,new Uint8Array(b));return new Uint8Array([1,2,3]).buffer}}},
  localStorage:{setItem:(...x)=>{say('store',...x);if(p.fault==='status'||p.full)throw Error('full')}},navigator:{clipboard:p.clipboard==='none'?undefined:{writeText:p.clipboard==='odd'?5:async x=>{say('copy',x);if(p.clipboard==='denied')throw Error('Denied {it}')}}},config:{onboarding:{enrolled:'step-2'}},
  loadExistingCustody:async()=>{say('custody');return reply(p.loaded==='same'?state.custody:p.loaded?{publicKeyRaw:'other',keyPair:{privateKey:'p2'}}:null)},custodyGetAllVaultKeys:async(...x)=>{say('vault',...x);return reply(['v'])},custodyPutMeta:async(...x)=>{say('meta',...x);await reply()},
  signPaeB64:async x=>{say('pae',x);return reply('signature')},uorSha256Hex:async b=>{await reply();return 'nonce:'+Buffer.from(b).toString()}};
 const run=make(...given.map(k=>world[k]??service(k)));
 // The identity of the page is a digest. Take it from the page itself.
 const id=x=>x==='same'?identity:x;let identity=null;
 {const probe={...clone(p.state)};const s=make(...given.map(k=>k==='state'?probe:k==='txt'||k==='el'?()=>null:k==='document'?{querySelectorAll:()=>[]}:world[k]??(()=>{})));probe.custodyUnissued=false;probe.progressIdentity='none';s.renderAccountProgress();identity=probe.progressIdentity}
 log.length=0;state.progressIdentity=id(p.state.progressIdentity);state.onboardingProgress=p.held?{owner:id(p.held),result:clone(p.result),skips:p.skips}:null;
 try{say('done',await run[p.operation](...p.args.map(id)))}catch(e){say('failed',e.constructor===Error?e.message:e.constructor.name)}
 return JSON.stringify([log,state],(k,v)=>v===undefined?'undefined':v);
}
const first=load(old),second=load(next);let different=0,sessions=0,reworded=0;
// An updated account without a profile stopped the old page with an engine
// error. The new page refuses it in the words of the receipt check.
const alike=(x,y)=>x===y||flows&&!retained&&x.replace('["failed","TypeError"]','["failed","Account update receipt mismatch."]')===y&&!!++reworded;const ends={};
for(let n=part;n<N;n+=of){
 sessions++;const x=await play(first,plan(n)),y=await play(second,plan(n));
 const log=JSON.parse(x)[0].at(-1),k=plan(n).operation+' '+log[0];ends[k]=(ends[k]??0)+1;
 if(!alike(x,y)&&different++<3){let i=0;while(x[i]===y[i])i++;console.log('session',n,plan(n).operation,plan(n).fault,'\n old',x.slice(Math.max(0,i-200),i+200),'\n new',y.slice(Math.max(0,i-200),i+200))}
}
console.log({sessions,different,...flows?{reworded}:{}});
if(!args.includes('--rules')){console.log(ends);process.exit(different?1:0)}

// ---- change each rule and value in turn
const edits=[];(function visit(x,path){
 // tests/identity-exchange-review.mjs --parent covers the identity check.
 if(flows&&(['interop','sending'].includes(path[0])||path[0]==='flows'&&['interop','exchange'].includes(path[1])||['rules.verdict','rules.coded'].includes(path.join('.'))||path[0]==='codes'))return;
 if(Array.isArray(x)){x.forEach((v,i)=>{if((path[0]==='steps'&&i)||path[0]==='rules')edits.push([[...path,i].join('.')+' '+v,m=>path.reduce((o,k)=>o[k],m).splice(i,1,'!present nothing')]);else visit(v,[...path,i])});return}
 if(x&&typeof x==='object')return Object.entries(x).forEach(([k,v])=>visit(v,[...path,k]));
 edits.push([path.join('.')+' = '+x,m=>{const into=path.slice(0,-1).reduce((o,k)=>o[k],m),k=path.at(-1);into[k]=typeof x==='boolean'?!x:/^(when|from)$/.test(path.at(-2))||path.includes('when')&&path[0]==='texts'?'is nothing 1':flows&&x[0]==="'"&&['flows','values'].includes(path[0])?"'~"+x.slice(1):'~'+x}]);
})(model,[]);
const silent=[],base=[];let tried=0;
for(const [k,[label,edit]] of edits.entries()){
 if(k%of!==part)continue;tried++;const m=clone(model);edit(m);const weak=load(next,m);let seen=false;
 for(let n=0;n<Math.min(N,3000)&&!seen;n++){base[n]??=await play(second,plan(n));let y;try{y=await play(weak,plan(n))}catch(e){y=e.message}seen=y!==base[n]}
 if(!seen)silent.push(label);
}
console.log(tried,'changes to rules and values,',silent.length,'never seen:',silent);
