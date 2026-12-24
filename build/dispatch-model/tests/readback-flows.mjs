// Verification for --readback-flows built on combined-browser (72effce9):
// pins, worker invariance, callback inventory delta, substitution sensitivity
// across all 33 flows, readbackPut write-refusal controls, native/--portable
// compiler-guard refusals, and tampered-helper refusals.
//   node tests/readback-flows.mjs [--portable]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {flowHelpers,readbackPart} from '../verifier/journey-readback.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';

const clone=structuredClone;
const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>'blake3:'+sha(x);
const raw=name=>fs.readFileSync('build/'+name+'.json');
const app=b=>b.assets['/manager-app.js'].bodyText;
const worker='/artifacts/edge-translator-shim.js';

const priorRaw=raw('combined-browser'),prior=JSON.parse(priorRaw);
const imageRaw=raw('readback-flows'),image=JSON.parse(imageRaw);
assert.equal(sha(priorRaw),'72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800');
assert.equal(sha(imageRaw),'eccf7716b625c1ed25f756062a3cd2d6d73d5839d64a42b5e56a7d1c38b6be05');
assert.ok(imageRaw.length<8388608);
assert.equal(sha(image.assets[worker].bodyText),sha(prior.assets[worker].bodyText));

const priorSource=JSON.parse(prior.assets[sourcePath].bodyText);
const source=JSON.parse(image.assets[sourcePath].bodyText);
const lib=JSON.parse(image.assets['/artifacts/prism-runtime-library.json'].bodyText);
const model=source.runtime.journeyReadback;
const {flows,flowWrites}=JSON.parse(fs.readFileSync('models/readback-flows.json','utf8'));
assert.deepEqual(model,{...priorSource.runtime.journeyReadback,flows,flowWrites});
assert.equal(Object.keys(flows).length,33);
assert.deepEqual(Object.keys(flowWrites).sort(),Object.keys(flows).sort());
assert.ok(!app(image).includes('RegExp'),'No runtime RegExp allowed');

// 1. Callback inventory checks: 99 -> 68 (-31), readbackRule..readbackCall (17)
//    and releaseReview (28) byte-identical by [name, sha256], all 68 unreviewed.
const r0=runtimeReview(prior),r1=runtimeReview(image);
const cbRow=r=>r.callbacks.modules.find(m=>m.path==='/manager-app.js').rows.find(x=>x.entry==='recordAccountAction');
const beforeRow=cbRow(r0),afterRow=cbRow(r1);
assert.equal(beforeRow.callbacks.length,99);
assert.equal(afterRow.callbacks.length,68);
assert.equal(afterRow.mixed,0);
assert.equal(afterRow.model,0);
assert.equal(afterRow.callbacks.filter(c=>c.reviewed).length,0);
assert.deepEqual(afterRow.callbacks.slice(1,18).map(c=>[c.name,c.sha256]),beforeRow.callbacks.slice(1,18).map(c=>[c.name,c.sha256]));
assert.deepEqual(afterRow.callbacks.slice(40).map(c=>[c.name,c.sha256]),beforeRow.callbacks.slice(71).map(c=>[c.name,c.sha256]));

// 2. Load served readback module with injectable rules.
const exported=['recordAccountAction','checkPersonalStatement','recordPersonalCommit','stageAction','requireCurrentReview','assemblyReadback','finishGraphHandoff','checkedParent','observeJourney','summarizeJourneys'];
const given=['state','el','gql','mcpCall','fetch','crypto','sessionStorage','config','performance','setTimeout','AbortSignal','deriveDraftKey','observeDelegation','proposalReview','reviewProtocol','reviewedProposal',
 'admittedReceipt','stageResult','preparedStatement','uorSha256Hex','releaseDigest','confirmedReview'];
const text=app(image),allDecls=new Map();
const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
for(const n of tree.body){
 const d=n.declaration??n;
 for(const name of d.declarations?d.declarations.map(x=>x.id.name):[d.id?.name])allDecls.set(name,d);
}
const picked=new Map(),queue=[...exported],seen=new Set(given);
for(const name of queue){
 if(seen.has(name)||!allDecls.has(name))continue;
 seen.add(name);
 const n=allDecls.get(name);
 if(picked.has(n))continue;
 const code=name==='readback'?'const readback=rules;':text.slice(n.start,n.end);
 picked.set(n,code);
 if(name==='readback')continue;
 for(const id of code.match(/[A-Za-z_$][\w$]*/g))if(allDecls.has(id)&&!seen.has(id)&&/Function|Variable/.test(allDecls.get(id).type))queue.push(id);
}
const code=[...picked].sort(([a],[b])=>a.start-b.start).map(([,c])=>c);
const make=new Function('rules',...given,code.join('\n')+'\nreturn {'+exported+'};');

const KEY='k'.repeat(43),ME='uor://ann',hex=(c,n)=>c.repeat(n),U=c=>hex(c,80),R=c=>hex(c,64),K=c=>'blake3:'+R(c);
const base={version:'1.0.0',revision:R('a')},moved={version:'1.0.1',revision:R('b')};
const promoted=()=>[{status:'promoted',candidateRevision:moved.revision,targetVersion:moved.version},{status:'promoted',candidateRevision:R('c'),targetVersion:'1.0.0'}];
const cfg=()=>({modelKappa:K('1'),consoleVersion:'9.9.9',accountObservation:{reads:3}});
const rpc=(id,structuredContent,rest={})=>({jsonrpc:'2.0',id,result:{structuredContent,...rest}});
const ok=body=>({status:200,body,headers:{}});
const page=()=>({sessionLocked:false,issuance:{certificate:{subject:ME}},custody:{publicKeyRaw:KEY,keyPair:{privateKey:'private'}},
 installedPrisms:[{personal:true,pinned:true,uri:ME+'/prisms/app',launchMode:'app-stage'}],browser:{appStage:null}});
const checks={enrollment:['reload','account','claimed','sameKey'],profile:['reload','account','published','visibility'],launch:['pin','media','transition'],publication:['reload','private','system'],
 release:['manifest','rebuild','stage','submit'],graph:['draft','revision','queue','dismiss']};
const journey=(id,type,receipt)=>({id,execution:{type,receipt,checks:clone(checks[receipt])}});
const identity=digest(canonical([ME,KEY]));

const scenarios=[
 // account enrollment
 ()=>{
  const profile={visibility:'everyone',bio:'b',displayName:'Ann'},account={subject:ME,handle:'ann',publicKeyRaw:KEY,profile},row={found:true,subject:ME,handle:'ann',publicKeyRaw:KEY,account};
  const reply={subject:ME,publicKeyRaw:KEY,rekorLogIndex:5,rekorUuid:U('d'),account:clone(account),enrolled:true,updated:false};
  return {first:[['recordAccountAction','enrollment',reply]],then:[['observeJourney',journey('MJ','account.readback.v1','enrollment'),base]],
   gql:{userAccount:[row],checkHandleAvailability:[{valid:true,available:false,code:'HANDLE_ALREADY_CLAIMED',canonicalUri:ME,handle:'ann'}],whoAmI:[{authenticated:true,uri:ME,publicKeyRaw:KEY}]}};
 },
 // account profile (public)
 ()=>{
  const profile={visibility:'everyone',bio:'b',displayName:'Ann'},u=ME+'/profile',account={subject:ME,handle:'ann',publicKeyRaw:KEY,profile},row={found:true,subject:ME,handle:'ann',publicKeyRaw:KEY,account},view={uri:u,subject:ME,publicKeyRaw:KEY,visibility:'everyone',bio:'b'};
  const reply={subject:ME,publicKeyRaw:KEY,rekorLogIndex:5,rekorUuid:U('d'),account:clone(account),enrolled:false,updated:true};
  return {first:[['recordAccountAction','profile',reply]],then:[['observeJourney',journey('MJ','account.readback.v1','profile'),base]],
   gql:{userAccount:[row],resolveResource:[view]},fetch:[ok(rpc(31,{data:{resolveResource:view}}))]};
 },
 // statement (sealed)
 ()=>{
  const dk='dk',uri=ME+'/prisms/app',modelKappa=K('2');
  const prepared={namespace:ME,prism:'app',uri,version:'1',parentRevision:'p',commitRevision:sha(['uor-ns-rev-v1',ME,'p',modelKappa,'1'].join(':')),modelKappa,visibility:'private',sealed:true,admissible:true,dssePaeBase64:'pae',
   emissionReceipt:{sourceModelKappa:modelKappa,target:uri,graphqlOp:'prepareNamespaceCommitStatement',more:1}};
  const {admissible,dssePaeBase64,...core}=clone(prepared);
  prepared.statement={_type:'https://in-toto.io/Statement/v1',predicateType:'https://uor.foundation/predicates/namespace-commit/v1',subject:[{name:ME+'/prisms/sealed',digest:{sha256:sha('uor-ns-sealed:v1:'+dk)}}],
   predicate:{type:'uor.namespace-commit.v1',...core,cipherB64:'c',mac:'m',nonceHex:'n'}};
  return {then:[['checkPersonalStatement',prepared,{ns:ME,vis:'private',dk,ver:'1',pm:{uri,prism:'app'}}]]};
 },
 // personal launch
 ()=>{
  const uri=ME+'/prisms/app',commit={namespace:ME,prism:'app',uri,version:'1',parentRevision:'p',commitRevision:R('e'),modelKappa:K('2'),visibility:'private',sealed:true};
  const published={...commit,published:true,rekorLogIndex:7,rekorUuid:U('f')},exec={good:true,uri,model:K('2'),wasmSha256:R('7'),umlEventIndex:{go:1},umlStateIndex:{On:2},executionResult:{state:'Off',event:1,nextState:2,nextStateName:'On'}};
  const appObj={uri,checkedMedia:true,html:'<p>',receipt:{sourceModelKappa:K('2')},exec},row={...commit,revision:R('e'),rekorUuid:U('f'),rekorLogIndex:7};
  return {first:[['recordPersonalCommit','me',commit,published,clone(base)]],app:appObj,frame:{sandbox:'',srcdoc:'<p>'},
   then:[['stageAction','app',{wasmSha256:R('7'),modelKappa:K('2')},{uri,event:'go',state:'Off'},'dk'],['observeJourney',journey('MJ','personal.readback.v1','launch'),base]],
   gql:{namespacePrisms:[{namespace:ME,containers:[{...clone(row),revision:R('0'),rekorUuid:U('0')},row]}]},mcp:clone(exec)};
 },
 // personal publication (moved workspace -> exercises checkedParent)
 ()=>{
  const uri=ME+'/prisms/app',commit={namespace:ME,prism:'app',uri,version:'1',parentRevision:'p',commitRevision:R('e'),modelKappa:K('2'),visibility:'private',sealed:true};
  const published={...commit,published:true,rekorLogIndex:7,rekorUuid:U('f')},row={...commit,revision:R('e'),rekorUuid:U('f'),rekorLogIndex:7};
  return {first:[['recordPersonalCommit','me',commit,published,clone(moved)]],
   then:[['observeJourney',journey('MJ','personal.readback.v1','publication'),base]],
   gql:{namespacePrisms:[{namespace:ME,containers:[row]}],workspace:[moved],releaseProposals:[promoted()]}};
 },
 // requireCurrentReview (graph parent)
 ()=>{
  const proposal={candidateUuid:U('9'),expectedRevision:moved.revision,targetVersion:'next '+moved.version,releaseKappa:K('9'),policyA:'x',policyB:'y'};
  return {then:[['requireCurrentReview',proposal,KEY,clone(moved)]],shown:clone(proposal),gql:{workspace:[moved]}};
 },
 // handoff release (exercises assemblyReadback, finishGraphHandoff, inspectHandoff, handoffRelease, handoffCheck, observeHandoff)
 ()=>{
  const operations=[{op:'x'},{op:'t',payload:{kernelBundleBlake3:K('5')}}];
  const statement={expectedRevision:base.revision,targetVersion:'1.0.1',candidateRevision:R('6'),releaseKappa:K('6'),summary:'s',operations,
   stagedArtifacts:[{path:'/kernel/k.wasm',kind:'kernel-head',sha256:R('8'),artifactUuid:U('1')},{path:'/kernel/uor-kernel-bundle.json',kind:'chunk',sha256:R('9'),artifactUuid:U('2')}]};
  const submitted={admitted:true,simdVerified:true,candidateUuid:U('3'),rekorLogIndex:20,candidateRevision:R('6'),releaseKappa:K('6'),targetVersion:'1.0.1'};
  const draft={draftId:'d1',rekorUuid:U('4'),owner:ME,durable:true,sealed:true,expectedRevision:base.revision,artifactManifest:[{a:1},{b:2}]};
  const kept={draftId:'d1',rekorUuid:U('4'),durable:true,sealed:true,owner:ME},list=drafts=>({owner:ME,workspaceRevision:base.revision,drafts,count:drafts.length});
  const row={candidateUuid:U('3'),logIndex:20,proposerUri:ME,status:'approved_ready_to_promote',admission:{eligible:true,admissible:true,predecessorOk:true},expectedRevision:base.revision,targetVersion:'1.0.1',
   candidateRevision:R('6'),releaseKappa:K('6'),summary:'s',operations:clone(operations)};
  return {then:[['assemblyReadback',draft,{receipt:{releaseReady:true,kernel:{sha256:R('8')},bundleBlake3:K('5'),sourceBlake3:K('4')},plan:{uploadCount:3}}],
    ['finishGraphHandoff',draft,statement,submitted,'me',true],['observeJourney',journey('MJ','scm.readback.v1','release'),base]],
   gql:{workspaceDrafts:[list([{draftId:'d0'},kept]),list([{draftId:'d0'}])],releaseProposals:[[{...clone(row),candidateUuid:U('7')},row]],
    dismissWorkspaceDraft:[{deleted:true,durable:true,draftId:'d1',rekorUuid:U('5'),rekorLogIndex:21}],workspace:[base]}};
 },
 // handoff graph (exercises handoffGraph)
 ()=>{
  const operations=[{op:'x'},{op:'t',payload:{kernelBundleBlake3:K('5')}}];
  const statement={expectedRevision:moved.revision,targetVersion:'next '+moved.version,candidateRevision:R('6'),releaseKappa:K('6'),summary:'s',operations};
  const submitted={admitted:true,simdVerified:true,candidateUuid:U('3'),rekorLogIndex:20,candidateRevision:R('6'),releaseKappa:K('6'),targetVersion:statement.targetVersion};
  const draft={draftId:'d1',rekorUuid:U('4'),owner:ME,durable:true,sealed:true,expectedRevision:base.revision,artifactManifest:[{a:1}]};
  const kept={draftId:'d1',rekorUuid:U('4'),durable:true,sealed:true,owner:ME},list=drafts=>({owner:ME,workspaceRevision:moved.revision,drafts,count:drafts.length});
  const row={candidateUuid:U('3'),logIndex:20,proposerUri:ME,status:'ready_to_sign',admission:{eligible:true,admissible:true,predecessorOk:true},expectedRevision:moved.revision,targetVersion:statement.targetVersion,
   candidateRevision:R('6'),releaseKappa:K('6'),summary:'s',operations:clone(operations)};
  return {then:[['finishGraphHandoff',draft,statement,submitted,'me',false],['observeJourney',journey('MJ','scm.readback.v1','graph'),base]],
   gql:{workspaceDrafts:[list([{draftId:'d0'},kept]),list([{draftId:'d0'}])],releaseProposals:[[...promoted(),row]],
    dismissWorkspaceDraft:[{deleted:true,durable:true,draftId:'d1',rekorUuid:U('5'),rekorLogIndex:21}],workspace:[moved]}};
 },
 // continuity (moved workspace -> exercises checkedParent + proposalHead + continuityPost/Call/Direct/Through/Resumed)
 ()=>{
  const direct={data:{workspace:moved}},flowId='flow-a',st={flowId,specVersion:'1.0.0',transitionApplied:true,refused:false,dispatchedStepIds:['one'],steps:[{id:'one',state:'Dispatched'},{id:'two',state:'Queued'}],
   blockedByBarrier:[{stepId:'two',waitingFor:'one',code:'CAUSAL_BARRIER_UNSATISFIED'}],credits:4},seal=digest(canonical(st)),sent={...st,checkpointKappa:seal,emissionReceipt:{outputBlake3:seal,sourceModelKappa:seal},cloudEvent:{a:1}};
  return {then:[['observeJourney',{id:'MJ-38',steps:['/graphql','execute_graphql','prism_flow_run'],execution:{type:'workspace.continuity.v1',flowId,chain:['one','two'],waitMs:3100}},base]],
   gql:{workspace:[moved],releaseProposals:[promoted()]},clock:[10.5,3110.5],
   fetch:[ok(direct),ok(rpc(1,clone(direct))),ok(rpc(2,{flowId,credits:5})),ok(rpc(3,sent)),ok(rpc(4,clone(sent))),ok(rpc(5,{code:'FLOW_CHECKPOINT_SEAL_MISMATCH'},{isError:true}))]};
 },
 // review (with receipt)
 ()=>{
  const operations=[{op:'x'}],row=(c,logIndex)=>({candidateUuid:U(c),logIndex,status:'approved_ready_to_promote',admission:{eligible:true,admissible:true,predecessorOk:true},expectedRevision:moved.revision,
   candidateRevision:R(c),releaseKappa:K(c),targetVersion:'1.0.2',operations:clone(operations),approvals:[{approvalUuid:'a1',logIndex:3}]}),chosen=row('2',11);
  const receipt={candidateUuid:U('2'),releaseKappa:K('2'),approvalUuid:'a1',logIndex:3,parent:moved.revision,target:R('2'),targetVersion:'1.0.2',operations:digest(canonical(operations))};
  return {then:[['observeJourney',{id:'MJ',steps:['/?candidate=preview','#scm','submitReleaseSignature','waitForCausalWrite','preparePromotionStatement'],execution:{type:'release.preview.v1',checks:['queue','preview','approval','promotion'],
    admission:['eligible','admissible','predecessorOk'],states:['ready_to_sign','approved_ready_to_promote'],confirm:'approved_ready_to_promote'}},base]],receipt,
   gql:{workspace:[moved],releaseProposals:[promoted()]},fetch:[ok({data:{releaseProposals:[row('1',10),chosen]}}),
    {status:200,body:null,headers:{'x-uor-candidate-uuid':U('2'),'x-uor-candidate-revision':R('2'),'cache-control':'private, no-store'}}]};
 },
 // parent (same version -> exercises checkedParent live.version === installed.version)
 ()=>({then:[['checkedParent',base,base]]}),
 // summary (including null id preservation)
 ()=>({then:[['summarizeJourneys',{modelKappa:K('1'),userJourneys:[{id:'A'},{id:'B'},{id:'C'}]},[{id:'A',pass:true},{id:'B',pass:true},{id:'C',pass:true}],{source:'s',bundleBlake3:'b'}]]})
].map(fn=>({app:null,frame:null,gql:{},fetch:[],mcp:null,receipt:null,shown:null,clock:[0,3200],state:page(),config:cfg(),dk:'dk',first:[],...fn()}));

async function play(rules,p){
 p=clone(p);const log=[],say=(...x)=>log.push(x),store=new Map(),turn={};let pages=0,fetched=0,ticks=0,api;
 const next=(kind,list)=>{const i=turn[kind]=(turn[kind]??-1)+1;return clone(list?.[Math.min(i,list.length-1)])};
 const world={state:p.state,config:p.config,el:()=>p.frame?{querySelector:()=>({getAttribute:k=>p.frame[k]??null})}:null,
  gql:async(q,v={},o={})=>{say('gql',q,v,o);const name=q.match(/(\w+)(?:\([^)]*\))?\s*(?:\{[^{}]*\})?\s*\}$/)[1];const data=next(name,p.gql[name]);return data===undefined?undefined:{[name]:data}},
  mcpCall:async(...x)=>{say('mcp',...x);return clone(p.mcp)},
  fetch:async(url,init)=>{say('fetch',url,init.body&&JSON.parse(init.body));const r=p.fetch[fetched++];if(!r)throw Error('Network down');return {status:r.status,json:async()=>clone(r.body),headers:{get:k=>r.headers?.[k]??null}}},
  crypto:{randomUUID:()=>String(pages).repeat(36)},sessionStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>{say('store',k,JSON.parse(v));store.set(k,v)},removeItem:k=>{say('remove',k);store.delete(k)}},
  performance:{now:()=>p.clock[ticks++]},setTimeout:(f,ms)=>{say('wait',ms);f()},AbortSignal:{timeout:ms=>'abort '+ms},deriveDraftKey:async()=>p.dk,observeDelegation:async j=>({id:j.id}),
  proposalReview:()=>({graphTarget:v=>{if(typeof v!=='string'||!v)throw Error('Invalid version.');return 'next '+v}}),reviewProtocol:{candidate:{baseVersion:'1.0.0'},policy:{approval:['policyA','policyB','releaseKappa']}},reviewedProposal:id=>id===p.shown?.candidateUuid?clone(p.shown):undefined,
  admittedReceipt:r=>r.releaseReady===true,stageResult:(e,uri,m)=>!!e&&e.good===true&&e.uri===uri&&e.model===m,preparedStatement:x=>{if(!x.statement)throw Error('Prepared statement is missing.');return x.statement},
  uorSha256Hex:async b=>sha(Buffer.from(b)),releaseDigest:b=>digest(Buffer.from(b)),confirmedReview:p.receipt};
 const bootPage=()=>{pages++;api=make(rules,...given.map(k=>world[k]))};
 const run=async list=>{for(const [name,...x] of list){if(name==='stageAction'){if(p.app)p.state.browser.appStage=p.app;x[0]=p.app??{}}try{say('done',name,await api[name](...x.map(v=>v==='me'?identity:v))??null)}catch(e){say('failed',name,e.message)}}};
 bootPage();await run(p.first);if(p.first.length)bootPage();await run(p.then);
 return JSON.stringify({log,store:[...store]});
}
const baseline=[];
for(const p of scenarios)baseline.push(await play(model,p));

// 3. Substitution sensitivity: mutate one concrete step in each of the 33 flows.
const flowMutations=[
 ['recordAccountAction',m=>{m.flows.recordAccountAction[0].try[4].if=false;}],
 ['report',m=>{m.flows.report[1].try[2].return[3].pass=false;}],
 ['readOwnChecked',m=>{m.flows.readOwnChecked[0].step="'bad";}],
 ['accountEnrollment',m=>{m.flows.accountEnrollment[0].do[1]="'bad";}],
 ['accountProfile',m=>{m.flows.accountProfile[1].step="'bad";}],
 ['accountCheck',m=>{m.flows.accountCheck[5].step="'bad";}],
 ['observeAccount',m=>{m.flows.observeAccount[1].do[2].kind="'bad";}],
 ['checkPersonalStatement',m=>{m.flows.checkPersonalStatement[3].step="'bad";}],
 ['recordPersonalCommit',m=>{m.flows.recordPersonalCommit[1].step="'bad";}],
 ['stageAction',m=>{m.flows.stageAction[3].if=['eq',1,2];}],
 ['personalLaunch',m=>{m.flows.personalLaunch[1].step="'bad";}],
 ['personalPublication',m=>{m.flows.personalPublication[2].do[1]="'bad";}],
 ['personalCheck',m=>{m.flows.personalCheck[5].step="'bad";}],
 ['observePersonal',m=>{m.flows.observePersonal[1].do[2].kind="'bad";}],
 ['proposalHead',m=>{m.flows.proposalHead[0].do[1]="'bad";}],
 ['checkedParent',m=>{m.flows.checkedParent[0].then[0].return=[ 'neq','live.revision','installed.revision'];}],
 ['requireCurrentReview',m=>{m.flows.requireCurrentReview[2].step="'bad";}],
 ['assemblyReadback',m=>{m.flows.assemblyReadback[1].if=['eq',1,2];}],
 ['inspectHandoff',m=>{m.flows.inspectHandoff[0].step="'bad";}],
 ['finishGraphHandoff',m=>{m.flows.finishGraphHandoff[2].step="'bad";}],
 ['handoffRelease',m=>{m.flows.handoffRelease[0].step="'bad";}],
 ['handoffGraph',m=>{m.flows.handoffGraph[0].step="'bad";}],
 ['handoffCheck',m=>{m.flows.handoffCheck[4].step="'bad";}],
 ['observeHandoff',m=>{m.flows.observeHandoff[0].do[2].kind="'bad";}],
 ['observeJourney',m=>{m.flows.observeJourney[0].do[1]="'bad";}],
 ['continuityPost',m=>{m.flows.continuityPost[1].step="'bad";}],
 ['continuityCall',m=>{m.flows.continuityCall[3].step="'bad";}],
 ['continuityDirect',m=>{m.flows.continuityDirect[4].step="'bad";}],
 ['continuityThrough',m=>{m.flows.continuityThrough[0].let.seq=['add','seq',2];}],
 ['continuityResumed',m=>{m.flows.continuityResumed[5].step="'bad";}],
 ['observeContinuity',m=>{m.flows.observeContinuity[1].try[0].step="'bad";}],
 ['summarizeJourneys',m=>{m.flows.summarizeJourneys[4].return.total=99;}],
 ['observeReview',m=>{m.flows.observeReview[1].try[0].step="'bad";}]
];
assert.equal(flowMutations.length,33);
const silent=[];let detected=0;
for(const [name,fn] of flowMutations){
 const m=clone(model);fn(m);
 let found=false;
 for(let i=0;i<scenarios.length;i++){
  let got;try{got=await play(m,scenarios[i]);}catch{got='THREW';}
  if(got!==baseline[i]){found=true;break;}
 }
 if(found)detected++;else silent.push(name);
}
assert.deepEqual(silent,[],'Silent flow mutations: '+silent.join(', '));

// 4. Explicit readbackPut write-refusal controls.
let writeRefused=0;
for(const [badKey,re] of [
 ['secret',/Forbidden readback flow write proposalHead\.secret/],
 ['out.nested',/Forbidden readback flow write proposalHead\.out\.nested/]
]){
 const m=clone(model);m.flows.proposalHead=[{let:{[badKey]:1}}];
 const api=make(m,...given.map(k=>({state:{},config:cfg(),sessionStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},crypto:{randomUUID:()=>'0'.repeat(36)}}[k])));
 await assert.rejects(()=>api.requireCurrentReview({},KEY,null),re);
 writeRefused++;
}
{
 const m=clone(model);m.flowWrites.recordAccountAction=[];m.flows.recordAccountAction=[{each:['list',1],then:[{let:{item:1}}]}];
 const api=make(m,...given.map(k=>({state:{},config:cfg(),sessionStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},crypto:{randomUUID:()=>'0'.repeat(36)}}[k])));
 assert.throws(()=>api.recordAccountAction('enrollment',{}),/Forbidden readback flow write recordAccountAction\.item/);
 writeRefused++;
}

// 5. Native & --portable compiler-guard refusals (readbackPart + WASM BAD_CONTROLLER_PROJECTION).
const portable=process.argv.includes('--portable');
const host=await loadHost(image.assets[worker].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const guardChanges=[
 m=>{m.flows.recordAccountAction[0].try[4].if=['eq',1,2];},
 m=>{m.flows.checkedParent[0].then[0].return=['neq','live.revision','installed.revision'];},
 m=>{m.flows.summarizeJourneys[4].return.total=99;},
 m=>{m.flows.observeReview[1].try[0].step="'bad";},
 m=>{m.flowWrites.proposalHead.push('secret');},
 m=>{m.flowWrites.recordAccountAction.push('extra');}
];
for(const alter of guardChanges){
 const s=clone(source);
 alter(s.runtime.journeyReadback);
 assert.throws(()=>readbackPart(s,lib.drivers),/Unreviewed readback rules/);
 const input=new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(s))});
 const r=await (await boot(host,wasmBytes,input,portable))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.equal(r.structuredContent.code,'BAD_CONTROLLER_PROJECTION');
}

// 6. Tampered-helper refusal across every FunctionDeclaration in flowHelpers.
const start=tree.body.findIndex(n=>n.declarations?.[0].id.name==='accountPage');
let guarded=0;
for(const n of tree.body.slice(start,start+flowHelpers.length).filter(n=>n.type==='FunctionDeclaration')){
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
 }),/Changed readback helper/,n.id.name);
 guarded++;
}

console.log(JSON.stringify({
 engine:portable?'portable':'native',
 image:sha(imageRaw),
 bytes:imageRaw.length,
 headroom:8388607-imageRaw.length,
 deltaBytes:imageRaw.length-priorRaw.length,
 callbacks:{before:beforeRow.callbacks.length,after:afterRow.callbacks.length,reviewed:afterRow.callbacks.filter(c=>c.reviewed).length},
 flows:Object.keys(flows).length,
 mutationsDetected:detected,
 silent,
 writeRefused,
 guardRefused:guardChanges.length,
 tamperedHelpersRefused:guarded
}));
