// Verification for --account-setup-flows built on combined-browser (72effce9):
// pins, worker invariance, callback inventory delta (52 -> 44, zero closures),
// 8,000-session differential parity against 72effce9, substitution sensitivity
// across all 9 flows, setupPut write-refusal controls, native/--portable
// compiler-guard refusals, and tampered-helper refusals.
//   node tests/account-setup-flows.mjs [--portable]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {accountSetupPart,flowHelpers} from '../verifier/account-setup.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';

const clone=structuredClone;
const sha=x=>createHash('sha256').update(x).digest('hex');
const raw=name=>fs.readFileSync('build/'+name+'.json');
const app=b=>b.assets['/manager-app.js'].bodyText;
const worker='/artifacts/edge-translator-shim.js';

const priorRaw=raw('combined-browser'),prior=JSON.parse(priorRaw);
const imageRaw=raw('account-setup-flows'),image=JSON.parse(imageRaw);
assert.equal(sha(priorRaw),'72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800');
assert.equal(sha(imageRaw),'f826a3377133809ac6a9ad4b2834c08afcadbfea43379ecfd9e12c4c4e284495');
assert.ok(imageRaw.length<8388608);
assert.equal(sha(image.assets[worker].bodyText),sha(prior.assets[worker].bodyText));
assert.ok(!app(image).includes('RegExp'),'No runtime RegExp allowed');

const priorSource=JSON.parse(prior.assets[sourcePath].bodyText);
const source=JSON.parse(image.assets[sourcePath].bodyText);
const lib=JSON.parse(image.assets['/artifacts/prism-runtime-library.json'].bodyText);
const model=source.runtime.accountSetup;
const {flows,flowWrites}=JSON.parse(fs.readFileSync('models/account-setup-flows.json','utf8'));
assert.deepEqual(model,{...priorSource.runtime.accountSetup,flows,flowWrites});
assert.equal(Object.keys(flows).length,9);
assert.deepEqual(Object.keys(flowWrites.flows).sort(),Object.keys(flows).sort());

// 1. Callback inventory checks: 52 -> 44 (-8), mixed=0, model=0, all 44 unreviewed,
//    and indices 0..26 and 37..39 byte-identical by [name, sha256].
const cbRow=b=>runtimeReview(b).callbacks.modules.find(m=>m.path==='/manager-app.js').rows.find(r=>r.entry==='runCrossOsUserInteropCheck');
const beforeRow=cbRow(prior),afterRow=cbRow(image);
assert.equal(beforeRow.callbacks.length,52);
assert.equal(afterRow.callbacks.length,44);
assert.equal(afterRow.mixed,0);
assert.equal(afterRow.model,0);
assert.equal(afterRow.callbacks.filter(c=>c.reviewed).length,0);
assert.deepEqual(afterRow.callbacks.slice(0,27).map(c=>[c.name,c.sha256]),beforeRow.callbacks.slice(0,27).map(c=>[c.name,c.sha256]));
const midAt=b=>b.callbacks.findIndex(c=>c.name==='copyTextWithFeedback');
assert.deepEqual(afterRow.callbacks.slice(midAt(afterRow),midAt(afterRow)+3).map(c=>[c.name,c.sha256]),beforeRow.callbacks.slice(midAt(beforeRow),midAt(beforeRow)+3).map(c=>[c.name,c.sha256]));

// 2. Differential check (8,000 sessions using exact tests/account-setup.mjs harness).
const operations=['renderAccountProgress','accountProgressReceipt','checkHandleLive','hydrateUserAccountFromRekor','enrollNewUserAccount','copyTextWithFeedback','getOidcLinkNonce','commitAccountUpdate','linkOidcIdentity','toggleOnboardingSkip','normalizeHandleLocal','isValidHandleLocal'];
const given=['state','document','el','txt','mkEl','gql','crypto','localStorage','navigator','config','loadExistingCustody','custodyGetAllVaultKeys','custodyPutMeta','recordAccountAction','saveProfileLocal','renderAvatarWidgets','renderAccountView','renderProfileFields','renderOnboardingWizard','renderHome','renderCustodySummary','pushNotification','setOnboardingStep','loadConnectedAgents','signPaeB64','uorSha256Hex','markLinked','markContact','Date'];
const skip=['handoffModel','workspaceGuards','releaseChecks','handoffIdentity','privateHeader','privateUpload','recoveredPrivatePart','committedPrivatePart','confirmedBytes','confirmedHeader','accounts','signing'];
function load(bundle,rules){
 const text=app(bundle),all=new Map();
 for(const n of parse(text,{ecmaVersion:'latest',sourceType:'module'}).body){const d=n.declaration??n;all.set(d.id?.name??d.declarations?.[0]?.id?.name,d);}
 const picked=[],queue=[...operations],seen=new Set([...given,...skip]);
 for(const name of queue){if(seen.has(name)||!all.has(name))continue;seen.add(name);const n=all.get(name),code=name==='setup'&&rules?'const setup='+JSON.stringify(rules)+';':text.slice(n.start,n.end);picked.push(code);
  for(const id of code.match(/[A-Za-z_$][\w$]*/g))if(all.has(id)&&!seen.has(id)&&/Function|Variable/.test(all.get(id).type))queue.push(id);}
 const data=picked.filter(c=>c.startsWith('const')||c.startsWith('let')),code=picked.filter(c=>!data.includes(c));
 return new Function(...given,[...data,...code].join('\n')+'\nreturn {'+operations+'};');
}
let seed=1;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n);},one=a=>a[rnd(a.length)],often=(x,...rest)=>rnd(4)?x:one(rest);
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
 p.verifiedSteps=fields.filter(f=>p[f]===true).length+often(0,1);p.completedSteps=fields.filter((f,i)=>p[f]===true||p.skippedSteps.includes(skips[i])).length+often(0,1);return p;};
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
 if(operation==='commitAccountUpdate'||operation==='linkOidcIdentity')if(rnd(4)){p.answer.updated=true;p.answer.account={...account(),subject:'uor://ann',publicKeyRaw:KEY,profile:{visibility:one(['private','everyone'])}};}
 if(rnd(3)){p.skips=p.result.skippedSteps;p.held='same';}
 if(operation==='linkOidcIdentity'&&rnd(4)){p.state.userAccount={...account(),linkedIdentities:[0,1,2].map(()=>({issuer:one(['https://accounts.google.com','HTTPS://github.com']),subject:one(['s1','s2']),email:one(['A@B.co','x@y.zz']),verified:one([true,false])}))};p.fault=null;p.loaded='same';Object.assign(p.state,plain());}
 if(!rnd(2)){Object.assign(p.state,plain());if(operation.startsWith('enroll')){p.state.custodyUnissued=one([true,false]);p.available={available:true,valid:true,handle:'ann',canonicalUri:'uor://ann'};p.answer.enrolled=true;}}
 const claims=often({iss:one(['https://accounts.google.com','accounts.google.com','https://github.com']),sub:one(['s1','s2']),nonce:often(NONCE,'else'),email:one(['A@B.co',' c@d.ee ','',undefined])},{iss:'x'},{sub:'s'},'{',null);
 p.args={renderAccountProgress:[],accountProgressReceipt:[one(['same','same','other',null]),often(p.answer,null)],checkHandleLive:[often(one(['ann','@Ann','uor://ann/x',' ann ','uor://@ann','@uor://ann']),'a','admin','-x','a--b','é',null)],hydrateUserAccountFromRekor:[],
  enrollNewUserAccount:[often('ann','a'),one([' Ann ','',undefined,null])],copyTextWithFeedback:[one(['text','',null,undefined,5]),one([undefined,'key']),one([undefined,'','status'])],getOidcLinkNonce:[],
  commitAccountUpdate:[one([{},{profile:{displayName:'x'}},{agents:[]},{onboardingSkips:['profile'],linkedIdentities:[]},{linkProofs:[1],profile:''}])],
  linkOidcIdentity:[one(['https://accounts.google.com','https://github.com','https://login.microsoftonline.com/x']),one(['a@b.co','A@B.co ','x@y.zz','@b.co','a@.co','a@b.','a b@c.dd','ab.co','a@bco','',null,'a@b.c']),one(['','',undefined,jwt(claims),jwt(claims),jwt(claims),'a.b','h..s'])],
  toggleOnboardingSkip:[one(['profile','identities'])],normalizeHandleLocal:[one(['uor://@x/y','@@x','X/','/','',null,'uor://uor://a',' @a '])],isValidHandleLocal:[one(['ann','uor://admin','a--b','-a','a-'])]}[operation];
 return p;
}
async function play(make,p){
 const log=[],say=(...x)=>log.push(JSON.parse(JSON.stringify(x,(k,v)=>v===undefined?'undefined':v instanceof Uint8Array?[...v]:v)));let replies=0;
 const state=clone(p.state);
 const change=()=>{if(p.change==='lock')state.sessionLocked=true;if(p.change==='key'&&state.custody)state.custody={...state.custody,publicKeyRaw:'late'};if(p.change==='subject')state.issuance={certificate:{subject:'uor://late'}};if(p.change==='read')state.accountReadVersion++;if(p.change==='unissue')state.custodyUnissued=!state.custodyUnissued;};
 const reply=async value=>{replies++;if(p.fault==='late'&&replies===p.at)change();if(p.fault==='throw'&&replies===p.at)throw Error('Network {down}');return p.fault==='empty'&&replies===p.at?undefined:value;};
 const statement=()=>({payloadType:'type',payloadBase64:'payload',extra:1,paeBase64:p.fault==='status'?undefined:'cGFl'}),service=name=>(...x)=>{say(name,...x);};
 const tabs=Array.from({length:p.tabs},(_,i)=>({dataset:{progressField:['accountCreated','profileConfigured','identitiesLinked','assistantsConnected'][i],progressSkip:[undefined,'profile','identities','assistants'][i],progressLabel:'Step '+i},setAttribute(k,v){say('tab',i,k,v);}}));
 const world={state,Date:class extends Date{constructor(){super(1e12);}},document:{querySelectorAll:q=>{say('query',q);return tabs;}},el:id=>p.missing.includes(id)?null:{replaceChildren:(...x)=>say('children',id,x)},txt:(...x)=>say('text',...x),mkEl:(...x)=>x,
  gql:async(q,v,o)=>{say('gql',q,v,o);const name=q.match(/\{(\w+)\(/)?.[1]??'userAccount';
   return reply(name==='checkHandleAvailability'?{[name]:p.available}:name.startsWith('prepare')?{[name]:statement()}:{[name]:clone(p.answer)});},
  crypto:{subtle:{generateKey:async(...x)=>{say('generate',...x);return reply({publicKey:'public',privateKey:'fresh'});},exportKey:async(...x)=>{say('export',...x);return new Uint8Array(44).fill(7).buffer;},sign:async(a,k,b)=>{say('sign',a,k,new Uint8Array(b));return new Uint8Array([1,2,3]).buffer;}}},
  localStorage:{setItem:(...x)=>{say('store',...x);if(p.fault==='status')throw Error('full');}},navigator:{clipboard:p.clipboard==='none'?undefined:{writeText:p.clipboard==='odd'?5:async x=>{say('copy',x);if(p.clipboard==='denied')throw Error('Denied {it}');}}},config:{onboarding:{enrolled:'step-2'}},
  loadExistingCustody:async()=>{say('custody');return reply(p.loaded==='same'?state.custody:p.loaded?{publicKeyRaw:'other',keyPair:{privateKey:'p2'}}:null);},custodyGetAllVaultKeys:async(...x)=>{say('vault',...x);return reply(['v']);},custodyPutMeta:async(...x)=>{say('meta',...x);await reply();},
  signPaeB64:async x=>{say('pae',x);return reply('signature');},uorSha256Hex:async b=>{await reply();return 'nonce:'+Buffer.from(b).toString();}};
 const run=make(...given.map(k=>world[k]??service(k)));
 const id=x=>x==='same'?identity:x;let identity=null;
 {const probe={...clone(p.state)};const s=make(...given.map(k=>k==='state'?probe:k==='txt'||k==='el'?()=>null:k==='document'?{querySelectorAll:()=>[]}:world[k]??(()=>{})));probe.custodyUnissued=false;probe.progressIdentity='none';s.renderAccountProgress();identity=probe.progressIdentity;}
 log.length=0;state.progressIdentity=id(p.state.progressIdentity);state.onboardingProgress=p.held?{owner:id(p.held),result:clone(p.result),skips:p.skips}:null;
 try{say('done',await run[p.operation](...p.args.map(id)));}catch(e){say('failed',e.constructor===Error?e.message:e.constructor.name);}
 return JSON.stringify([log,state],(k,v)=>v===undefined?'undefined':v);
}
const first=load(prior),second=load(image);
const total=Number(process.env.CASES??8000);
for(let n=0;n<total;n++){
 const p=plan(n);
 assert.equal(await play(second,p),await play(first,p),'session '+n+' '+p.operation);
}

// 3. Substitution sensitivity across all 9 flows.
const samples=[];for(let n=0;n<240;n++)samples.push(plan(n));
const baseline=[];for(const p of samples)baseline.push(await play(second,p));
const mutations=[
 ['renderAccountProgress',m=>{m.flows.renderAccountProgress[6].do[1]="'bad";}],
 ['accountProgressReceipt',m=>{m.flows.accountProgressReceipt[1].let['state.onboardingProgress']=null;}],
 ['checkHandleLive',m=>{m.flows.checkHandleLive[5].do[1]="'bad";}],
 ['hydrateUserAccountFromRekor',m=>{m.flows.hydrateUserAccountFromRekor[2].then[0].do[1]="'accountProgressReceipt";}],
 ['enrollNewUserAccount',m=>{m.flows.enrollNewUserAccount[1].step="'signedIn";}],
 ['getOidcLinkNonce',m=>{m.flows.getOidcLinkNonce[1].step="'active";}],
 ['commitAccountUpdate',m=>{m.flows.commitAccountUpdate[1].step="'signedIn";}],
 ['linkOidcIdentity',m=>{m.flows.linkOidcIdentity[4].then[1].step="'email";}],
 ['toggleOnboardingSkip',m=>{m.flows.toggleOnboardingSkip[1].if=['eq',1,2];}]
];
assert.equal(mutations.length,9);
const silent=[];let detected=0;
for(const [name,fn] of mutations){
 const m=clone(model);fn(m);const weak=load(image,m);let found=false;
 for(let i=0;i<samples.length;i++){
  let got;try{got=await play(weak,samples[i]);}catch{got='THREW';}
  if(got!==baseline[i]){found=true;break;}
 }
 if(found)detected++;else silent.push(name);
}
assert.deepEqual(silent,[],'Silent flow mutations: '+silent.join(', '));

// 4. Explicit setupPut write-refusal controls.
let writeRefused=0;
for(const [badPath,re] of [
 ['state.sessionLocked',/Forbidden setup state write state\.sessionLocked/],
 ['profile.extra',/Forbidden setup state write profile\.extra/],
 ['secret',/Forbidden setup flow write getOidcLinkNonce\.secret/],
 ['owner.nested',/Forbidden setup flow write getOidcLinkNonce\.owner\.nested/]
]){
 const m=clone(model);
 if(badPath==='state.sessionLocked')m.flowWrites.state=m.flowWrites.state.filter(k=>k!=='sessionLocked');
 m.flows.getOidcLinkNonce=[{let:{[badPath]:1}}];
 const api=load(image,m)(...given.map(k=>({state:{profile:{}},config:{},document:{querySelectorAll:()=>[]},txt:()=>{},mkEl:(...a)=>a,el:()=>null}[k])));
 await assert.rejects(()=>api.getOidcLinkNonce(),re);
 writeRefused++;
}

// 5. Native & --portable compiler-guard refusals (accountSetupPart + WASM BAD_CONTROLLER_PROJECTION).
const portable=process.argv.includes('--portable');
const host=await loadHost(image.assets[worker].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const guardChanges=[
 m=>{m.flows.renderAccountProgress[6].do[1]="'bad";},
 m=>{m.flows.checkHandleLive[5].do[1]="'bad";},
 m=>{m.flows.enrollNewUserAccount[1].step="'signedIn";},
 m=>{m.flows.commitAccountUpdate[1].step="'signedIn";},
 m=>{m.flowWrites.state.push('evil');},
 m=>{m.flowWrites.profile.push('evil');}
];
for(const alter of guardChanges){
 const s=clone(source);alter(s.runtime.accountSetup);
 assert.throws(()=>accountSetupPart(s,lib.drivers),/Unreviewed setup rules/);
 const input=new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(s))});
 const r=await (await boot(host,wasmBytes,input,portable))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.equal(r.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
}

// 6. Tampered-helper refusal across every FunctionDeclaration in flowHelpers.
const text=app(image),tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
const names=new Set(flowHelpers.map(([n])=>n));
let guarded=0;
for(const n of tree.body.filter(n=>n.type==='FunctionDeclaration'&&names.has(n.id.name))){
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
 }),/Changed (setup helper|handle consumer|progress consumer)/,n.id.name);
 guarded++;
}

console.log(JSON.stringify({
 engine:portable?'portable':'native',
 image:sha(imageRaw),
 bytes:imageRaw.length,
 headroom:8388607-imageRaw.length,
 deltaBytes:imageRaw.length-priorRaw.length,
 callbacks:{before:beforeRow.callbacks.length,after:afterRow.callbacks.length,reviewed:afterRow.callbacks.filter(c=>c.reviewed).length},
 cases:total,
 flows:Object.keys(flows).length,
 mutationsDetected:detected,
 silent,
 writeRefused,
 guardRefused:guardChanges.length,
 tamperedHelpersRefused:guarded
}));
