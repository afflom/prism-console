// Compare the journey readbacks before and after their rules moved into the
// source model.
//   node tests/journey-readback.mjs [sessions] [--rules] [part/of] [before after]
// A session starts from a complete run of one readback. The first part damages
// every value of the page, the replies and the kept marks in turn, and changes
// the page during each request. The second part does up to three of these at
// random. Both versions get the same session. Each request, result, note,
// message and stored value is compared.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {sourcePath} from './runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const args=process.argv.slice(2),N=Number(args.find(a=>/^\d+$/.test(a))??12000),[part,of]=(args.find(a=>/^\d+\/\d+$/.test(a))??'0/1').split('/').map(Number),files=args.filter(a=>a.endsWith('.json'));
const [before,after]=files.length===2?files:['build/issuer-transport.json','build/journey-readback.json'];
const clone=structuredClone,read=file=>JSON.parse(readFileSync(file)),old=read(before),next=read(after),sourceOf=b=>JSON.parse(b.assets[sourcePath].bodyText);
const model=sourceOf(next).runtime.journeyReadback;assert.ok(model&&!sourceOf(old).runtime.journeyReadback);
const exported=['recordAccountAction','checkPersonalStatement','recordPersonalCommit','stageAction','requireCurrentReview','assemblyReadback','finishGraphHandoff','checkedParent','observeJourney','summarizeJourneys'];
// Everything below these names is replaced, the rest is the served code.
const given=['state','el','gql','mcpCall','fetch','crypto','sessionStorage','config','performance','setTimeout','AbortSignal','deriveDraftKey','observeDelegation','proposalReview','reviewProtocol','reviewedProposal',
 'admittedReceipt','stageResult','preparedStatement','uorSha256Hex','releaseDigest','confirmedReview'];
const skip=['handoffModel','signing','accounts'];
function load(bundle,rules){
 const text=bundle.assets['/manager-app.js'].bodyText,all=new Map();
 for(const n of parse(text,{ecmaVersion:'latest',sourceType:'module'}).body){const d=n.declaration??n;for(const name of d.declarations?d.declarations.map(x=>x.id.name):[d.id?.name])all.set(name,d)}
 const picked=new Map(),queue=[...exported],seen=new Set(given);
 for(const name of queue){if(seen.has(name)||!all.has(name))continue;seen.add(name);const n=all.get(name);if(picked.has(n))continue;
  const code=name==='readback'&&rules?'const readback=rules;':text.slice(n.start,n.end);picked.set(n,code);
  if(name==='readback'||skip.includes(name))continue;
  for(const id of code.match(/[A-Za-z_$][\w$]*/g))if(all.has(id)&&!seen.has(id)&&/Function|Variable/.test(all.get(id).type))queue.push(id)}
 const code=[...picked].sort(([a],[b])=>a.start-b.start).map(([,c])=>c);
 const make=new Function('rules',...given,code.join('\n')+'\nreturn {'+exported+'};');
 return (...x)=>make(rules,...x);
}
let seed=1;const rnd=n=>{seed=(seed*1103515245+12345)%2147483648;return Math.floor(seed/2147483648*n)},one=a=>a[rnd(a.length)];
const sha=x=>createHash('sha256').update(x).digest('hex'),digest=x=>'blake3:'+sha(x);
const KEY='k'.repeat(43),ME='uor://ann',hex=(c,n)=>c.repeat(n),U=c=>hex(c,80),R=c=>hex(c,64),K=c=>'blake3:'+R(c);
const page=()=>({sessionLocked:false,issuance:{certificate:{subject:ME}},custody:{publicKeyRaw:KEY,keyPair:{privateKey:'private'}},
 installedPrisms:[{personal:true,pinned:true,uri:ME+'/prisms/app',launchMode:'app-stage'}],browser:{appStage:null}});
const base={version:'1.0.0',revision:R('a')},moved={version:'1.0.1',revision:R('b')};
const promoted=()=>[{status:'promoted',candidateRevision:moved.revision,targetVersion:moved.version},{status:'promoted',candidateRevision:R('c'),targetVersion:'1.0.0'}];
const config=()=>({modelKappa:K('1'),consoleVersion:'9.9.9',accountObservation:{reads:3}});
const checks={enrollment:['reload','account','claimed','sameKey'],profile:['reload','account','published','visibility'],launch:['pin','media','transition'],publication:['reload','private','system'],
 release:['manifest','rebuild','stage','submit'],graph:['draft','revision','queue','dismiss']};
const journey=(id,type,receipt)=>({id,execution:{type,receipt,checks:clone(checks[receipt])}});
const rpc=(id,structuredContent,rest={})=>({jsonrpc:'2.0',id,result:{structuredContent,...rest}});
const ok=body=>({status:200,body,headers:{}});
// Complete runs. "first" acts before the reload of the page.
const stories={
 account(){
  const receipt=one(['enrollment','profile']),visibility=one(['everyone','private','followers']),profile={visibility,bio:'b',displayName:'Ann'},u=ME+'/profile';
  const account={subject:ME,handle:'ann',publicKeyRaw:KEY,profile},row={found:true,subject:ME,handle:'ann',publicKeyRaw:KEY,account},view={uri:u,subject:ME,publicKeyRaw:KEY,visibility,bio:'b'};
  const reply={subject:ME,publicKeyRaw:KEY,rekorLogIndex:5,rekorUuid:U('d'),account:clone(account),enrolled:receipt==='enrollment',updated:receipt==='profile'};
  return {first:[['recordAccountAction',receipt,reply],...rnd(3)?[]:[['recordAccountAction',one(['enrollment','profile','other']),clone(reply)]]],then:[['observeJourney',journey('MJ',"account.readback.v1",receipt),base]],
   gql:{userAccount:[row],checkHandleAvailability:[{valid:true,available:false,code:'HANDLE_ALREADY_CLAIMED',canonicalUri:ME,handle:'ann'}],whoAmI:[{authenticated:true,uri:ME,publicKeyRaw:KEY}],resolveResource:[view]},
   fetch:[visibility==='everyone'?ok(rpc(31,{data:{resolveResource:view}})):{status:403,headers:{},body:{jsonrpc:'2.0',id:31,error:{code:-32003,message:'UNAUTHORIZED_USER_DISCOVERY_FORBIDDEN: user profile is private'}}}]};
 },
 personal(){
  const receipt=one(['launch','publication']),uri=ME+'/prisms/app',commit={namespace:ME,prism:'app',uri,version:'1',parentRevision:'p',commitRevision:R('e'),modelKappa:K('2'),visibility:'private',sealed:true};
  const published={...commit,published:true,rekorLogIndex:7,rekorUuid:U('f')},exec={good:true,uri,model:K('2'),wasmSha256:R('7'),umlEventIndex:{go:1},umlStateIndex:{On:2},executionResult:{state:'Off',event:1,nextState:2,nextStateName:'On'}};
  const system=one([base,moved]),app={uri,checkedMedia:true,html:'<p>',receipt:{sourceModelKappa:K('2')},exec};
  const row={...commit,revision:R('e'),rekorUuid:U('f'),rekorLogIndex:7};
  return {first:[['recordPersonalCommit','me',commit,published,clone(system)]],app,frame:{sandbox:'',srcdoc:'<p>'},
   then:[...receipt==='launch'||!rnd(4)?[['stageAction','app',{wasmSha256:R('7'),modelKappa:K('2')},{uri,event:'go',state:'Off'},'dk']]:[],['observeJourney',journey('MJ','personal.readback.v1',receipt),base]],
   gql:{namespacePrisms:[{namespace:ME,containers:[{...clone(row),revision:R('0'),rekorUuid:U('0')},row]}],workspace:[system],releaseProposals:[promoted()]},mcp:one([clone(exec),{structuredContent:clone(exec)}])};
 },
 statement(){
  const vis=one(['private','public','shared']),dk=vis==='private'||vis==='shared'&&rnd(2)?'dk':vis==='public'&&rnd(2)?'dk':null,sealed=vis==='private'||vis==='shared'&&!!dk,uri=ME+'/prisms/app',modelKappa=K('2');
  const prepared={namespace:ME,prism:'app',uri,version:'1',parentRevision:'p',commitRevision:sha(['uor-ns-rev-v1',ME,'p',modelKappa,'1'].join(':')),modelKappa,visibility:vis,sealed,admissible:true,dssePaeBase64:'pae',
   emissionReceipt:{sourceModelKappa:modelKappa,target:uri,graphqlOp:'prepareNamespaceCommitStatement',more:1}};
  const {admissible,dssePaeBase64,...core}=clone(prepared);
  prepared.statement={_type:'https://in-toto.io/Statement/v1',predicateType:'https://uor.foundation/predicates/namespace-commit/v1',subject:[{name:sealed?ME+'/prisms/sealed':uri,digest:{sha256:sha(sealed?'uor-ns-sealed:v1:'+dk:'uor-ns-commit:v1:'+ME)}}],
   predicate:{type:'uor.namespace-commit.v1',...core,...sealed?{cipherB64:'c',mac:'m',nonceHex:'n'}:{prismModel:{a:1}}}};
  return {then:[['checkPersonalStatement',prepared,{ns:ME,vis,dk,ver:one([undefined,'1','']),pm:one([undefined,null,{},{uri},{prism:'app'},{uri,prism:'app'}])}]]};
 },
 current(){
  const staged=rnd(2),head=staged?base:one([base,moved]),proposal={candidateUuid:U('9'),expectedRevision:head.revision,targetVersion:staged?'1.0.1':'next '+head.version,releaseKappa:K('9'),policyA:'x',policyB:'y',...staged?{stagedArtifacts:[{a:1}]}:one([{},{stagedArtifacts:[]}])};
  return {then:[['requireCurrentReview',proposal,KEY,one([undefined,clone(head)])]],shown:clone(proposal),gql:{workspace:[head]}};
 },
 handoff(){
  const release=rnd(2),blocked=release&&!rnd(4),live=release?base:one([base,moved]),sealed=release?true:rnd(5)>0,operations=[{op:'x'},{op:'t',payload:{kernelBundleBlake3:K('5')}}];
  const statement={expectedRevision:live.revision,targetVersion:release?'1.0.1':'next '+live.version,candidateRevision:R('6'),releaseKappa:K('6'),summary:'s',operations,...release?{stagedArtifacts:[{path:'/kernel/k.wasm',kind:'kernel-head',sha256:R('8'),artifactUuid:U('1')},
   {path:'/kernel/uor-kernel-bundle.json',kind:'chunk',sha256:R('9'),artifactUuid:U('2')}]}:{}};
  const submitted={admitted:true,simdVerified:true,candidateUuid:U('3'),rekorLogIndex:20,candidateRevision:R('6'),releaseKappa:K('6'),targetVersion:statement.targetVersion};
  const draft={draftId:'d1',rekorUuid:U('4'),owner:ME,durable:true,sealed,expectedRevision:one([live.revision,R('a')]),artifactManifest:[{a:1},{b:2}]};
  const kept={draftId:'d1',rekorUuid:U('4'),durable:true,sealed,owner:ME},list=drafts=>({owner:ME,workspaceRevision:live.revision,drafts,count:drafts.length});
  const row={candidateUuid:U('3'),logIndex:20,proposerUri:ME,status:one(['ready_to_sign','approved_ready_to_promote']),admission:{eligible:true,admissible:true,predecessorOk:true},expectedRevision:live.revision,targetVersion:statement.targetVersion,
   candidateRevision:R('6'),releaseKappa:K('6'),summary:'s',operations:clone(operations)};
  const queue=[{...clone(row),candidateUuid:U('7')},...live===moved?promoted():[],row];
  return {then:[...release?[['assemblyReadback',draft,{receipt:{releaseReady:!blocked,kernel:{sha256:R('8')},bundleBlake3:K('5'),sourceBlake3:K('4')},plan:{uploadCount:3}}]]:[],
    ...blocked?[]:[['finishGraphHandoff',draft,statement,submitted,'me',!!release]],['observeJourney',journey('MJ','scm.readback.v1',release?'release':'graph'),base]],
   gql:{workspaceDrafts:[list([{draftId:'d0'},kept]),list([{draftId:'d0'}])],releaseProposals:[queue],dismissWorkspaceDraft:[{deleted:true,durable:true,draftId:'d1',rekorUuid:U('5'),rekorLogIndex:21}],workspace:[live]}};
 },
 continuity(){
  const live=one([base,moved]),direct={data:{workspace:live}},flowId='flow-a',state={flowId,specVersion:'1.0.0',transitionApplied:true,refused:false,dispatchedStepIds:['one'],steps:[{id:'one',state:'Dispatched'},{id:'two',state:'Queued'}],
   blockedByBarrier:[{stepId:'two',waitingFor:'one',code:'CAUSAL_BARRIER_UNSATISFIED'}],credits:4},seal=digest(canonical(state)),sent={...state,checkpointKappa:seal,emissionReceipt:{outputBlake3:seal,sourceModelKappa:seal},cloudEvent:{a:1}};
  const flag=one([{},{isError:false}]);
  return {then:[['observeJourney',{id:'MJ-38',steps:['/graphql','execute_graphql','prism_flow_run'],execution:{type:one(['workspace.continuity.v1','workspace.continuity.v1','workspace.continuity.v1','delegation.readback.v1']),flowId,chain:['one','two'],waitMs:one([3100,5000,10000])}},base]],
   gql:{workspace:[live],releaseProposals:[promoted()]},clock:[10.5,one([3110.5,3012.4,3010.5,5010])],
   fetch:[ok(direct),ok(rpc(1,clone(direct),flag)),ok(rpc(2,{flowId,credits:5},flag)),ok(rpc(3,sent,flag)),ok(rpc(4,clone(sent),flag)),ok(rpc(5,{code:'FLOW_CHECKPOINT_SEAL_MISMATCH'},{isError:true}))]};
 },
 review(){
  const live=one([base,moved]),operations=[{op:'x'}],given=rnd(4)>0,row=(c,logIndex)=>({candidateUuid:U(c),logIndex,status:'approved_ready_to_promote',admission:{eligible:true,admissible:true,predecessorOk:true},expectedRevision:given?live.revision:base.revision,
   candidateRevision:R(c),releaseKappa:K(c),targetVersion:'1.0.2',operations:clone(operations),approvals:[{approvalUuid:'a1',logIndex:3},{approvalUuid:'a2',logIndex:4}]}),chosen=row('2',one([11,'9']));
  const receipt=given?{candidateUuid:U('2'),releaseKappa:K('2'),approvalUuid:'a1',logIndex:3,parent:live.revision,target:R('2'),targetVersion:'1.0.2',operations:digest(canonical(operations))}:null;
  return {then:[['observeJourney',{id:'MJ',steps:['/?candidate=preview','#scm','submitReleaseSignature','waitForCausalWrite','preparePromotionStatement'],execution:{type:'release.preview.v1',checks:['queue','preview','approval','promotion'],
    admission:['eligible','admissible','predecessorOk'],states:['ready_to_sign','approved_ready_to_promote'],confirm:'approved_ready_to_promote'}},base]],receipt,
   gql:{workspace:[live],releaseProposals:[promoted()]},fetch:[ok({data:{releaseProposals:[row('1',10),null,chosen,{...row('3',99),status:'promoted'}]}}),
    {status:200,body:null,headers:{'x-uor-candidate-uuid':given||Number(chosen.logIndex)>10?U('2'):U('1'),'x-uor-candidate-revision':given||Number(chosen.logIndex)>10?R('2'):R('1'),'cache-control':'private, no-store'}}]};
 },
 parent(){const live=one([base,moved]);return {then:[['checkedParent',live,base]],gql:{releaseProposals:[promoted()]}}},
 summary(){
  const ids=['A','B','C'],results=ids.map(id=>({id,pass:true}));
  return {then:[['summarizeJourneys',{modelKappa:K('1'),userJourneys:ids.map(id=>({id}))},results,{source:'s',bundleBlake3:'b'}]]};
 }
};
const names=Object.keys(stories),changes=['lock','key','subject','out','stage','entry','mark'];
// Damage one value somewhere under x. Without a choice, pick both at random.
function places(x,path=[],out=[]){if(x&&typeof x==='object')for(const k of Object.keys(x)){out.push([...path,k]);places(x[k],[...path,k],out)}return out}
const options=9;
function damage(x,place,option){
 const all=places(x);if(!all.length||place>=all.length)return false;const path=all[place??rnd(all.length)],k=path.at(-1),into=path.slice(0,-1).reduce((o,p)=>o[p],x),v=into[k];
 const other=typeof v==='string'?[v+'x',v.slice(1),v.toUpperCase(),'',R('a'),'uor://uor','private']:typeof v==='number'?[v+1,v-1,-1,v+.5,String(v),v+9000]:typeof v==='boolean'?[!v,!v,String(v),1]:Array.isArray(v)?[[],v.slice(1),[...v].reverse(),[...clone(v),clone(v.at(-1))],[...clone(v),null],{length:v.length}]:[{},[],{...v,extra:1}];
 const what=option??[0,1,2,2,2][rnd(5)];if(what>1&&option!==undefined&&what-2>=other.length)return false;
 if(what===0){if(Array.isArray(into))into.splice(k,1);else delete into[k]}else into[k]=what===1?null:other[option===undefined?rnd(other.length):what-2];
 return true;
}
// Two replies never share a value.
const apart=x=>Array.isArray(x)?x.map(apart):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[k,apart(v)])):x;
const complete=name=>({name,app:null,frame:null,gql:{},fetch:[],mcp:null,receipt:null,shown:null,clock:[0,3200],state:page(),config:config(),dk:'dk',first:[],...apart(stories[name]())});
// Keep the operation names. Damage only their arguments. The account policy is
// served with the page. It is an object or missing.
function spoilt(p,part,...choice){
 if(part==='config'){if(choice[0]===0){delete p.config.accountObservation;return choice[1]===0}return damage(p.config.accountObservation,choice[0]&&choice[0]-1,choice[1])}
 if(part!=='then'&&part!=='first')return damage(p[part],...choice);
 const box=p[part].map(call=>call.slice(1)),done=damage(box,...choice);
 p[part].forEach((call,i)=>call.splice(1,call.length,...Array.isArray(box[i])?box[i]:[]));return done;
}
function plan(n){
 seed=n*7919+13;for(let i=0;i<3;i++)rnd(2);
 const p=complete(names[n%names.length]),kinds=rnd(4);
 for(let i=0;i<kinds;i++){
  if(!rnd(4)){p.change={at:1+rnd(8),what:one(changes)};continue}
  if(!rnd(9)){p.dk=one([null,'']);continue}
  if(p.first.length&&!rnd(5)){p.spoil=[1+rnd(1e6)];continue}
  const parts=['state','then','then','gql','gql','fetch','fetch','app','frame','mcp','receipt','shown','first','config','clock'].filter(k=>p[k]&&places(p[k]).length);
  spoilt(p,one(parts));
 }
 return p;
}
// Runs with a consistent change in more than one value, or with an extra one.
// Only one condition can refuse each of them.
const consistent={
 account:[p=>p.gql.userAccount[0].account.revoked=true,p=>p.fetch[0].body.error={code:1},p=>{const r=p.first[0][2];r.account.profile=null;delete p.gql.userAccount[0].account.profile},
  p=>{for(const r of [p.gql.userAccount[0],p.gql.userAccount[0].account])r.handle='bob'},p=>{p.state.custody.publicKeyRaw='';for(const r of [p.first[0][2],p.first[0][2].account])r.publicKeyRaw=''},
  p=>p.gql.userAccount[0].account.profile=null,p=>{p.stay=true}],
 personal:[p=>{p.stay=true},
  // Another key opened the app.
  p=>{const {custody}=p.state;p.early=x=>x.custody={...custody,publicKeyRaw:'other'};p.late=x=>x.custody=custody},
  p=>{p.copied=true},p=>p.first[0][3].visibility=p.first[0][2].visibility='public',p=>p.first[0][3].sealed=p.first[0][2].sealed=false,
  ...[['namespace','uor://bob'],['uri','uor://ann/prisms/other'],['sealed',false],['visibility','shared'],['modelKappa','k'],['commitRevision','r'],['prism','other']].map(([k,v])=>p=>{
   for(const r of [p.first[0][2],p.first[0][3],p.gql.namespacePrisms[0].containers[1]])if(k in r)r[k]=v;if(k==='commitRevision')p.gql.namespacePrisms[0].containers[1].revision=v}),
  ...['version','revision'].map(k=>p=>{delete p.first[0][4][k];delete p.gql.workspace[0][k]}),p=>{const l=p.gql.namespacePrisms[0];l.containers={length:2,filter:1}},
  ...[[{uri:'uor://ann/prisms/two'}],[{modelKappa:K('3')}]].map(([more])=>p=>{const {containers}=p.gql.namespacePrisms[0];const mark=p.first[0];for(const r of [mark[2],mark[3],containers[1]])Object.assign(r,more,more.uri?{prism:'two'}:{})
    ;if(more.uri)p.state.installedPrisms.push({...p.state.installedPrisms[0],uri:more.uri})}),
  p=>{p.late=x=>x.installedPrisms=[]},p=>{p.empty=true;p.late=x=>x.installedPrisms.push(null)},p=>{p.late=x=>x.browser.appStage=null},p=>{const s=p.then.find(r=>r[0]==='stageAction');if(s){delete s[3].event;delete p.app.exec.executionResult.event;p.app.exec.umlEventIndex={undefined:1};p.app.exec.executionResult.event=1}},
  ...['event','nextState'].map(k=>p=>{p.app.exec.executionResult[k]='1';p.app.exec.umlEventIndex.go=p.app.exec.executionResult.event;p.app.exec.umlStateIndex.On=p.app.exec.executionResult.nextState;p.mcp=clone(p.app.exec)}),
  p=>{p.state.custody=null}],
 statement:[p=>{const [,s,a]=p.then[0];a.ns=s.namespace=s.statement.predicate.namespace='uor://bob'},
  p=>{const [,s,a]=p.then[0];s.uri=s.statement.predicate.uri=ME+'/prisms/two';a.pm={uri:s.uri}},...[['modelKappa','k'],['version',''],['parentRevision',''],['namespace','uor://bob'],['visibility','other']].map(([k,v])=>p=>{const [,s,a]=p.then[0];s[k]=s.statement.predicate[k]=v;
    if(k==='modelKappa')s.emissionReceipt.sourceModelKappa=s.statement.predicate.emissionReceipt.sourceModelKappa=v;if(k==='visibility')a.vis=v;if(a.ver)a.ver=v;
    s.commitRevision=s.statement.predicate.commitRevision=sha(['uor-ns-rev-v1',a.ns,s.parentRevision,s.modelKappa,s.version].join(':'))}),
  ...[['sourceModelKappa',K('4')],['target','uor://ann/x'],['graphqlOp','other']].map(([k,v])=>p=>{const [,s]=p.then[0];s.emissionReceipt[k]=s.statement.predicate.emissionReceipt[k]=v}),
  p=>{const [,s]=p.then[0];s.uri=s.statement.predicate.uri=s.emissionReceipt.target=s.statement.predicate.emissionReceipt.target=ME+'/prisms/two';p.then[0][2].pm={uri:s.uri};if(!s.sealed)s.statement.subject[0].name=s.uri},
  p=>{const [,s]=p.then[0];s.commitRevision=s.statement.predicate.commitRevision=R('0')},p=>{p.then[0][1].paeBase64='x'},p=>{p.then[0][1].statement.predicate.prismModel={a:1}},
  p=>{const [,s,a]=p.then[0];a.dk=null;if(s.sealed)s.statement.subject[0].digest.sha256=sha('uor-ns-sealed:v1:null')},p=>{const [,s]=p.then[0];s.sealed=s.statement.predicate.sealed=!s.sealed;const {predicate,subject}=s.statement;
    if(s.sealed){delete predicate.prismModel;Object.assign(predicate,{cipherB64:'c',mac:'m',nonceHex:'n'});subject[0]={name:ME+'/prisms/sealed',digest:{sha256:sha('uor-ns-sealed:v1:'+p.then[0][2].dk)}}}
    else{for(const k of ['cipherB64','mac','nonceHex'])delete predicate[k];predicate.prismModel={a:1};subject[0]={name:s.uri,digest:{sha256:sha('uor-ns-commit:v1:'+ME)}}}},
  p=>{const [,s,a]=p.then[0],text=x=>JSON.parse(JSON.stringify(x).replaceAll('uor://ann','uor://uor'));p.then[0][1]=text(s);p.then[0][2]=text(a);p.state=text(p.state);const n=p.then[0][1];
    n.commitRevision=n.statement.predicate.commitRevision=sha(['uor-ns-rev-v1','uor://uor','p',n.modelKappa,n.version].join(':'));if(!n.sealed)n.statement.subject[0].digest.sha256=sha('uor-ns-commit:v1:uor://uor')}],
 current:[p=>{p.then[0][1].policyA=p.shown.policyA=''},p=>{p.then[0][1].policyA=p.shown.policyA=5}],
 handoff:[p=>{p.state.custody=null},p=>{p.state.custody=null;for(const r of p.then)if(r[0]==='finishGraphHandoff')r[4]=null},p=>{const last=p.then.at(-2);if(last[0]==='finishGraphHandoff'){last[3].candidateUuid=U('4');for(const r of p.gql.releaseProposals[0])if(r.candidateUuid===U('3'))r.candidateUuid=U('4')}},
  p=>p.gql.dismissWorkspaceDraft[0].rekorUuid=U('4'),p=>p.gql.dismissWorkspaceDraft[0].rekorUuid=U('3'),p=>{const d=p.gql.workspaceDrafts[0];d.drafts.push(clone(d.drafts[1]));d.count++},
  p=>{const f=p.then.findIndex(r=>r[0]==='finishGraphHandoff');if(f>0)p.then.splice(f,1)},p=>{const f=p.then.findIndex(r=>r[0]==='assemblyReadback');if(f===0)p.then.splice(f,1)},
  p=>{const f=p.then.find(r=>r[0]==='finishGraphHandoff');if(f)f[2].stagedArtifacts={length:2}},p=>{const f=p.then.findIndex(r=>r[0]==='finishGraphHandoff');if(f>0){p.then[f]=['finishGraphHandoff',...p.then[f].slice(1,-1),false];p.then.splice(1,0,p.then.splice(f,1)[0])}}],
 continuity:[p=>p.then[0][1].execution.waitMs=10001,p=>p.then[0][1].execution.chain=['one','one'],p=>p.then[0][1].execution.chain='ab',...[1,2,3,4,5].map(i=>p=>p.fetch[i].body.error={code:1}),p=>p.fetch[0].body.errors=[1]],
 review:[p=>p.fetch[0].body.errors=[1],p=>{const q=p.fetch[0].body.data.releaseProposals;q.push(clone(q[2]))},p=>{const q=p.fetch[0].body.data.releaseProposals;q.push({candidateUuid:q[2].candidateUuid,status:'old'})},
  p=>{for(const r of p.fetch[0].body.data.releaseProposals)if(r)r.status='ready_to_sign'},p=>{const [a]=p.fetch[0].body.data.releaseProposals[2].approvals;p.fetch[0].body.data.releaseProposals[2].approvals.push(clone(a))}],
 summary:[p=>{p.then[0][1].userJourneys=[];p.then[0][2]=[]},p=>p.then[0][1].userJourneys.push({id:'A'}),p=>p.then[0][2].push({id:'A',pass:true}),p=>p.then[0][2].push({id:'Z',pass:true}),p=>p.then[0][2].pop()]
};
// Every value of several complete runs, damaged in each way on its own.
function* each(name){
 const starts=new Map();
 for(let variant=0;variant<200&&starts.size<12;variant++){
  const start=()=>{seed=variant*104729+names.indexOf(name)*31+7;for(let i=0;i<3;i++)rnd(2);return complete(name)},text=JSON.stringify(start());
  if(!starts.has(text))starts.set(text,start);
 }
 for(const start of starts.values()){
  yield start;
  for(const shift of consistent[name]??[])yield ()=>{const p=start();shift(p);return p};
  for(const dk of [null,''])yield ()=>({...start(),dk});
  for(const what of changes)for(let at=1;at<9;at++)yield ()=>({...start(),change:{at,what}});
  if(start().first.length)for(let i=0;i<8;i++)for(let j=0;j<options;j++)yield ()=>({...start(),spoil:[1,i,j]});
  for(const part of ['state','then','gql','fetch','app','frame','mcp','receipt','shown','first','config','clock']){
   const size=part==='config'?2:places(start()[part]).length;
   for(let i=0;i<size;i++)for(let j=0;j<options;j++)yield ()=>{const p=start();return spoilt(p,part,i,j)?p:null};
  }
 }
}
const plain=x=>JSON.parse(JSON.stringify(x===undefined?null:x,(k,v)=>v===undefined?'undefined':v)),sorted=x=>JSON.parse(canonical(plain(x)));
// How the page names its own visitor.
const identity=digest(canonical([ME,KEY]));
async function play(make,p){
 const {early,late,...rest}=p;p={...clone(rest),early,late};const log=[],say=(...x)=>log.push(sorted(x)),store=new Map(),turn={};let calls=0,api,pages=0,fetched=0,ticks=0;
 const state=p.state;state.browser??={};
 const change=()=>{const {what}=p.change;if(what==='lock')state.sessionLocked=true;if(what==='key'&&state.custody)state.custody={...state.custody,publicKeyRaw:'late'};if(what==='subject')state.issuance={certificate:{subject:'uor://late'}};
  if(what==='out'){state.custody=null;state.issuance=null}if(what==='stage')api.stageAction({uri:'x'},null,{},null);
  if(what==='entry')try{api.assemblyReadback({durable:true,sealed:true,artifactManifest:[1,2],draftId:'new'},{receipt:{kernel:{}},plan:{uploadCount:2}})}catch{}
  if(what==='mark')for(const [k,v] of store)store.set(k,v.replace(/"page":"./,'"page":"z'))};
 const step=()=>{if(++calls===p.change?.at)change()};
 const next=(kind,list)=>{const i=turn[kind]=(turn[kind]??-1)+1;return clone(list?.[Math.min(i,list.length-1)])};
 const world={state,config:p.config,el:id=>{assert.equal(id,'browser-stage');return p.frame?{querySelector:q=>{assert.equal(q,'iframe');return {getAttribute:k=>p.frame[k]??null}}}:null},
  gql:async(q,v={},o={})=>{say('gql',q,v,o);step();const name=q.match(/(\w+)(?:\([^)]*\))?\s*(?:\{[^{}]*\})?\s*\}$/)[1];const data=next(name,p.gql[name]);return data===undefined?undefined:{[name]:data}},
  mcpCall:async(...x)=>{say('mcp',...x);step();return clone(p.mcp)},
  fetch:async(url,init)=>{say('fetch',url,{...init,body:init.body&&JSON.parse(init.body)});step();const r=p.fetch[fetched++];if(!r)throw Error('Network down');return {status:r.status,json:async()=>clone(r.body),headers:{get:k=>r.headers?.[k]??null}}},
  crypto:{randomUUID:()=>String(pages).repeat(36)},sessionStorage:{getItem:k=>{say('load',k);return store.get(k)??null},setItem:(k,v)=>{say('store',k,JSON.parse(v));store.set(k,v)},removeItem:k=>{say('remove',k);store.delete(k)}},
  performance:{now:()=>p.clock[ticks++]},setTimeout:(f,ms)=>{say('wait',ms);f()},AbortSignal:{timeout:ms=>'abort '+ms},deriveDraftKey:async()=>{say('key');step();return p.dk},observeDelegation:async(j,t)=>{say('delegation',j.id);return {id:j.id}},
  proposalReview:()=>({graphTarget:v=>{if(typeof v!=='string'||!v)throw Error('Invalid version.');return 'next '+v}}),reviewProtocol:{candidate:{baseVersion:'1.0.0'},policy:{approval:['policyA','policyB','releaseKappa']}},reviewedProposal:id=>id===p.shown?.candidateUuid?clone(p.shown):undefined,
  admittedReceipt:r=>r.releaseReady===true,stageResult:(e,uri,m)=>!!e&&e.good===true&&e.uri===uri&&e.model===m,preparedStatement:x=>{if(!x.statement)throw Error('Prepared statement is missing.');return x.statement},
  uorSha256Hex:async b=>{step();return sha(Buffer.from(b))},releaseDigest:b=>digest(Buffer.from(b)),confirmedReview:p.receipt};
 const boot=()=>{pages++;api=make(...given.map(k=>{assert.ok(k in world,k);return world[k]}))};
 const run=async list=>{for(const [i,[name,...x]] of list.entries()){
  if(list===p.then){if(!i)p.early?.(state);if(i===list.length-1)p.late?.(state)}
  if(name==='stageAction'){if(p.app)p.state.browser.appStage=p.app;x[0]=p.copied?clone(p.app):p.app??{}}
  const given=x.map(v=>v==='me'?identity:v);
  try{say('done',name,await api[name](...given)??null)}catch(e){say('failed',name,e.constructor===Error?e.message:'broken');if(name!=='observeJourney'&&name!=='assemblyReadback')continue}}};
 boot();await run(p.first);
 if(p.spoil){const [from,...choice]=p.spoil;seed=from;for(const [k,v] of store){const x={mark:JSON.parse(v)};damage(x,...choice);store.set(k,JSON.stringify(x.mark??null))}}
 if(p.first.length&&!p.stay)boot();
 await run(p.then);
 return {log,store:[...store].map(([k,v])=>[k,JSON.parse(v)])};
}
// Both versions refuse. The old one stopped on a missing value with an engine
// error where the new one names the check, or it asked for more before it did.
const verdict=x=>x.log.filter(r=>(r[0]==='done'||r[0]==='failed')&&r[1]!=='stageAction').map(r=>r[0]==='failed'?[r[1],false]:[r[1],r[2]&&typeof r[2]==='object'&&'pass' in r[2]?r[2].pass:r[2]]);
const engine=/Cannot read|not iterable|is not a function|not a constructor|Cannot convert/;
const broken=x=>x.log.some(r=>r[0]==='failed'&&r[2]==='broken'||r[0]==='done'&&engine.test(r[2]?.detail));
// A version or flow name of the wrong type is refused before it is used. A
// negative log position no longer counts as an account receipt.
const sooner=(x,y)=>/"Invalid version\."/.test(JSON.stringify(x.log.at(-1)))||/Invalid journey policy/.test(y.log.at(-1)[2]?.detail);
const first=load(old),second=load(next);let different=0,sessions=0,earlier=0;const ends={};
async function compare(n,p){
 sessions++;const x=await play(first,p),y=await play(second,p);
 const last=x.log.filter(r=>r[0]==='done'||r[0]==='failed').at(-1),k=p.name+' '+(last[0]==='failed'?'refused':last[2]?.pass??(last[2]===null?'nothing':'value'));ends[k]=(ends[k]??0)+1;
 const a=JSON.stringify(x),b=JSON.stringify(y);if(a===b)return;
 // An empty row in the list of installed apps or approvals always refuses.
 if(verdict(y).at(-1)[1]!==true&&(p.empty||p.state.installedPrisms?.includes?.(null)||/"approvals":\[[^\]]*null/.test(JSON.stringify(p.fetch)))){earlier++;return}
 if(p.name==='account'&&p.first.some(r=>r[2]?.rekorLogIndex<0)&&y.store.length<=x.store.length){earlier++;return}
 if(JSON.stringify(verdict(x))===JSON.stringify(verdict(y))&&(broken(x)||sooner(x,y))){earlier++;return}
 if(different++<(args.includes('--all')?1e9:4)){let i=0;while(a[i]===b[i])i++;console.log('session',n,p.name,JSON.stringify(p.change??null),'\n old',a.slice(Math.max(0,i-300),i+300),'\n new',b.slice(Math.max(0,i-300),i+300))}
}
if(!args.includes('--rules')){
 let row=0;
 for(const name of names)for(const make of each(name)){if(row++%of!==part)continue;const p=make();if(p)await compare(name+' '+row,p)}
 for(let n=part;n<N;n+=of)await compare(n,plan(n));
 console.log({sessions,different,earlier});console.log(ends);process.exit(different?1:0);
}

// ---- the shapes accept what the patterns they replace accepted
const patterns={page:/^[^]{36}$/,record:/^[a-f0-9]{80}$/,revision:/^[a-f0-9]{64}$/,kappa:/^blake3:[a-f0-9]{64}$/,name:/^[a-z][a-z0-9-]{0,47}$/,filled:/^[^]/};
const all=parse(next.assets['/manager-app.js'].bodyText,{ecmaVersion:'latest',sourceType:'module'}).body,script=next.assets['/manager-app.js'].bodyText;
const shapeCode=['graphValue','readbackShape','readbackRule'].map(name=>{const n=all.find(n=>n.id?.name===name);return script.slice(n.start,n.end)}).join('\n');
const like=shapes=>{const rule=new Function('readback',shapeCode+'\nreturn readbackRule')({shapes});return (value,name)=>rule({value},'like value '+name)};
// Every length up to 90, every character of the first page of Unicode at the
// start, in the middle and at the end, other prefixes, and other types.
const samples=name=>{
 const start=name==='kappa'?'blake3:':'',size={page:36,record:80,revision:64,kappa:64,name:48,filled:1}[name],list=[null,undefined,0,36,true,[],['a'.repeat(size)],{length:size}];
 for(let n=0;n<=90;n++)list.push(start+'a'.repeat(n),'a'.repeat(n));
 for(let c=0;c<256;c++)for(const at of new Set([0,size>>1,size-1]))list.push(start+'a'.repeat(at)+String.fromCharCode(c)+'a'.repeat(size-1-at));
 for(let at=0;at<size;at++)for(const c of ['g','A','~','-','0','\n','\u0430','\ud83d'])list.push(start+'a'.repeat(at)+c+'a'.repeat(size-1-at));
 for(const tail of ['\n','\r','\u2028','\ud83d\ude00','\0'])list.push(start+'a'.repeat(size)+tail,start+'a'.repeat(size-1)+tail,start+tail+'a'.repeat(size-1));
 for(const p of ['BLAKE3:','blake3','lake3:','~blake3:','blake3::','sha256:'])list.push(p+'a'.repeat(size));
 return list;
};
const corpus=Object.keys(patterns).flatMap(name=>samples(name).map(value=>[value,name,typeof value==='string'&&patterns[name].test(value)]));
const wrong=shapes=>{const is=like(shapes);return corpus.filter(([value,name,want])=>is(value,name)!==want).length};
assert.deepEqual(Object.keys(model.shapes),Object.keys(patterns));assert.equal(wrong(model.shapes),0);
console.log(corpus.length,'values, the shapes agree with the patterns');

// ---- change each rule and value in turn
const edits=[];(function visit(x,path){
 if(Array.isArray(x)&&path[0]==='rules'){x.forEach((v,i)=>edits.push([[...path,i].join('.')+' '+v,'.'+[...path,i].join('.'),m=>path.reduce((o,k)=>o[k],m).splice(i,1)]));return}
 if(x&&typeof x==='object')return Object.entries(x).forEach(([k,v])=>visit(v,[...path,k]));
 edits.push([path.join('.')+' = '+x,'.'+path.join('.'),m=>{const into=path.slice(0,-1).reduce((o,k)=>o[k],m),k=path.at(-1);into[k]=typeof x==='boolean'?!x:typeof x==='number'?x+1:
  // The other characters of a name refuse any addition to its first one.
  k==='first'&&path[0]==='shapes'?x.slice(1):'~'+x}]);
})(model,[]);
// Note which values each run reads. Only those runs can show a changed value,
// and a condition is read only when all the conditions before it hold.
const runs=names.flatMap(name=>[...each(name)]),readers=new Map(),known=new Map();let current;
const watch=(x,path='')=>x&&typeof x==='object'?new Proxy(x,{get:(o,k)=>typeof k==='symbol'||!Object.hasOwn(o,k)?o[k]:watch(o[k],path+'.'+k)}):(readers.has(path)||readers.set(path,[]),readers.get(path).at(-1)===current||readers.get(path).push(current),x);
const watched=load(next,watch(model)),result=async(make,p)=>{try{return JSON.stringify(await play(make,p))}catch(e){return e.message}};
for(current=0;current<runs.length;current++){const p=runs[current]();if(p)await result(watched,p)}
const silent=[];let tried=0;
for(const [k,[label,path,edit]] of edits.entries()){
 if(k%of!==part)continue;tried++;const m=clone(model);edit(m);
 if(path.startsWith('.shapes.')){if(!wrong(m.shapes))silent.push(label);continue}
 const weak=load(next,m),using=readers.get(path)??[],step=[7919,7907,7901].find(n=>using.length%n)??1;let seen=false;
 for(let i=0;i<using.length&&!seen;i++){const at=using[i*step%using.length],p=runs[at]();if(!known.has(at))known.set(at,await result(second,p));seen=await result(weak,p)!==known.get(at)}
 if(!seen)silent.push(label);
}
// Another condition refuses every run that these refuse. The others stay for a
// clear reading of the model, as in the functions they replace.
const repeats=new Set([
 // The comparison after it fails on the same missing value, or cannot read it.
 'stage.1','stage.2','index.2','files.0','staged.0','staged.1','draft.1','approved.0','policy.3','published.0','assembled.0',
 // The stored binding or parent has the value already.
 'container.3','container.4','container.5','system.1',
 // Every expected journey passed exactly once.
 'complete.1','complete.3','complete.4',
 // The queue readback just before it checks the same owner.
 'unmoved.0'].map(name=>'rules.'+name));
const missed=silent.filter(label=>!repeats.has(label.split(' ')[0])&&!label.startsWith('texts.account '));
console.log(tried,'changes to rules and values,',silent.length-missed.length,'repeat another condition');
assert.deepEqual(missed,[],'Changes that no run shows');
