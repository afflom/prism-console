import {proposalEditorImage} from '../verifier/editor-choices.mjs';
import {decisionImage} from '../verifier/proposal-decisions.mjs';
const integrated=process.argv.includes('--proposal-editor');
// Compare the model-driven signing journeys with the reviewed code that they
// replace. Both consoles get the same drafts, proposals and replies, and the
// same altered ones. They must send, sign, show and refuse the same things.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {readerSigningImage,readerMediaImage,marker} from '../verifier/signing-journey.mjs';
import {setupFlowsImage} from '../verifier/setup-flows.mjs';
import {editorChoicesImage} from '../verifier/editor-choices.mjs';
import {combinedEnrollmentImage} from '../verifier/signing-journey.mjs';
import {identityParts,setupParts} from './setup-apart.mjs';
import {child as flowChild,parent as flowParent,signingRules,signingText} from '../bootstrap/signing-flows.mjs';
const flag=name=>process.argv.includes('--'+name),portable=flag('portable'),engine=portable?'portable':'native',clone=structuredClone;
const sha=x=>createHash('sha256').update(x).digest('hex'),b64=x=>Buffer.from(x).toString('base64'),digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const read=name=>fs.readFileSync('build/'+name+'.json'),app=bundle=>bundle.assets['/manager-app.js'].bodyText;
// --source compares the source file before the compiler has built an image.
// --combined takes the integrated #8 image of the day, without and with it.
// --flows takes the order of work in the model, against the image before it.
// --setup-flows runs signing on the interpreter after account setup joined it.
// --editor-choices also takes what a signature is checked against, and which
// edits conflict, against the combined image before it.
const choices=integrated||flag('editor-choices'),later=choices||flag('setup-flows'),joint=later||flag('reader-signing');
if(joint)assert.ok(!flag('source')&&!flag('combined')&&!flag('flows'),'Choose one signing comparison');
const early=flag('source'),combined=flag('combined'),flows=joint||flag('flows'),name=integrated?'proposal-editor':choices?'editor-choices':later?'setup-flows':joint?'reader-signing':flows?flowChild:combined?'signing-journey-combined':'signing-journey',imageRaw=early?null:read(name);
const priorRaw=read(integrated?'proposal-decisions':choices?'combined-enrollment':joint?'reader-media':flows?flowParent:combined?'clock-effects':'release-selection');
if(joint){
 assert.equal(sha(priorRaw),integrated?decisionImage:choices?combinedEnrollmentImage:readerMediaImage);
 assert.equal(sha(imageRaw),integrated?proposalEditorImage:choices?editorChoicesImage:later?setupFlowsImage:readerSigningImage);
}
const prior=JSON.parse(priorRaw),declared=text=>parse(text,{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>n.type==='ExportNamedDeclaration'?n.declaration:n);
const model=early&&flows?signingRules(JSON.parse(prior.assets[sourcePath].bodyText).runtime.signingJourney):early?JSON.parse(fs.readFileSync('models/signing-journey.json')):JSON.parse(JSON.parse(imageRaw).assets[sourcePath].bodyText).runtime.signingJourney;
const inline=JSON.stringify(model);
const texts=[app(prior),null];
if(early&&flows){
 const was=JSON.stringify(JSON.parse(prior.assets[sourcePath].bodyText).runtime.signingJourney),halves=texts[0].split(was);
 assert.equal(halves.length,2);
 texts[1]=signingText([halves[0],marker,halves[1]]).join('').replace(marker,()=>inline);
}else if(early){
 const start=texts[0].indexOf('async function waitForCausalWrite('),end=texts[0].indexOf('export async function loadPlatformData('),old=texts[0].slice(start,end);
 const kept=Object.fromEntries(declared(old).map(n=>[n.id?.name,old.slice(n.start,n.end)]));
 texts[1]=texts[0].slice(0,start)+fs.readFileSync('src/signing-journey.js','utf8').replace(/@(\w+)@/g,(_,n)=>kept[n]).replace(marker,()=>inline)+texts[0].slice(end);
}else texts[1]=app(JSON.parse(imageRaw));

// Admission reads the console in staged parts of about 38,000 characters. A part
// that names both requests must also name the confirmation between them, wherever
// the parts are cut. The replaced code left one gap of 400 characters.
const between=(text,[first,next]=['submitReleaseSignature','preparePromotionStatement'])=>{
 const at=word=>[...text.matchAll(new RegExp(word,'g'))].map(m=>m.index),marks=['waitForCausalWrite','waitForRekor','causalConfirm'].flatMap(at);let pairs=0;
 for(const x of at(first))for(const y of at(next)){const [low,high]=[Math.min(x,y),Math.max(x,y)];pairs++;if(!marks.some(m=>m>low&&m<high))return false}
 return pairs>0;
};
assert.ok(flows||!between(texts[0]));assert.ok(between(texts[1]),'A cut could separate the requests from their confirmation');
assert.ok(!between(texts[1].replaceAll('causalConfirm ','')));

// 1. The compiler reproduces its image, and Prism edits the one open number.
let run,edited=null,refusedEdits=[],child,compile;const refusedModels={};
// Skip compiler reproduction in explicit partitions.
if(!early&&!process.argv.some(a=>a.startsWith('--part='))){
 const image=JSON.parse(imageRaw),host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {wasmBytes,assets}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
 run=await boot(host,wasmBytes,assets,portable);
 compile=async context=>{const r=await run({action:'rebuild_workspace',context});if(r.isError)throw Error(r.structuredContent.code);return r.structuredContent};
 const expectedSource=image.manifest.sourceBlake3,edit={op:'setWriteAttempts',value:3};
 assert.equal(sha(JSON.stringify((await compile({expectedSource,view:'bundle'})).bundle)),sha(imageRaw));
 child=(await compile({expectedSource,view:'bundle',edits:[edit]})).bundle;
 fs.writeFileSync('build/'+name+'-'+engine+'.json',JSON.stringify(child));
 assert.deepEqual(JSON.parse(child.assets[sourcePath].bodyText).runtime.signingJourney,{...model,attempts:3});
 for(const change of [0,7,-1,1.5,'3',null,true,{},[]].map(value=>({...edit,value})).concat([{...edit,path:'/x'},{...edit,control:'plan'}])){
  const r=await run({action:'rebuild_workspace',context:{expectedSource,view:'edit',edits:[change]}});
  assert.ok(r.isError,JSON.stringify(change));refusedEdits.push(r.structuredContent.code);
 }
 for(const value of [1,5])await compile({expectedSource,view:'edit',edits:[{...edit,value}]});
 // The limits share one table. Each keeps its own range and its own place.
 const source=JSON.parse(image.assets[sourcePath].bodyText),{runtime}=source;
 for(const [op,low,high,read] of [['setDraftFrameLimit',65536,98304,r=>r.draftSigning.maxBytes],['setReviewPartLimit',1024,38500,r=>r.handoffReview.limits.partBytes],['setReleaseRefresh',60,300,r=>r.releaseSelection.refreshSeconds],...runtime.edgeCalls?[['setStreamKeepalive',15000,30000,r=>r.edgeCalls.streamKeepaliveMs]]:[]]){
  for(const value of portable?[low-1]:[low-1,high+1,low+.5,String(low)])await assert.rejects(compile({expectedSource,view:'edit',edits:[{op,value}]}),undefined,op+' '+value);
  // The portable engine is slow, so it stops at the edit itself.
  if(portable)await compile({expectedSource,view:'edit',edits:[{op,value:high}]});
  else for(const value of [low,high]){const {checkpoint,...reply}=await compile({expectedSource,view:'bundle',edits:[{op,value}]});assert.equal(read(JSON.parse(reply.bundle.assets[sourcePath].bodyText).runtime),value,op)}
 }
 // The compiler refuses other rules even when the source carries them.
 for(const [text,change] of (portable?list=>list.slice(0,2):list=>list)(Object.entries({
  'approval is not needed':m=>{m.steps.quorum=m.steps.quorum.replace('|is ruling.promotable true','')},'another request':m=>{m.requests.deploy+=' '},'more tries than allowed after a failure':m=>{m.retry.stop=50},
  'a hidden proposal':m=>{m.queue.filters.eligible.push('present none')},'another statement type':m=>{m.staging.predicate+='x'}}))){
  const other=structuredClone(source);change(other.runtime.signingJourney);const next=new Map(assets);next.set(sourcePath,{body:Buffer.from(JSON.stringify(other))});
  const r=await (await boot(host,wasmBytes,next,portable))({action:'rebuild_workspace',context:{view:'bundle'}});
  assert.ok(r.isError,text);refusedModels[text]=r.structuredContent.code;
 }
}

// 2. Take the journeys out of each console with everything they call. The
// network, the page, the account key and the three neighbouring reviews with
// their own tests are replaced by recorders.
const roots=['loadPlatformData','refreshScmDrafts','refreshPersonalNamespacePrisms','setScmNamespaceScope','dismissScmDraft','signAndSubmitDraft','signAndPublishPersonalDraft','signAndPromoteProposal','signReviewedRow','queueControls','reviewDecision',...flows?['ensureLocalCustodyKey','reviewedProposal']:[]];
const stubs=['el','gql','mcpCall','config','state','document','bindRow','crypto','confirm','setTimeout','console','pushNotification','loadExistingCustody','signPaeB64','reviewHandoff','checkedGraphOperations','assemblyReadback','proposalReview','checkedReviewStatement','finishGraphHandoff','checkPersonalStatement','recordPersonalCommit','mergePersonalPrisms',...flows?['custodyGetAllVaultKeys','renderCustodySummary']:[]];
// The readback flows name these. Signing reads none of them.
if(choices)stubs.push('endpoint','accountPage','ROLES');
// Signing calls none of the acts of account setup and the identity check.
if(later)stubs.push('localStorage','recordAccountAction',...new Set([...identityParts,...setupParts].filter(name=>![...stubs,'privateIdentity','accountMarker','localStorage','recordAccountAction'].includes(name))));
function consoleOf(script){
 const names=new Map(),used=new Set();
 for(const item of declared(script)){
  if(item?.type==='FunctionDeclaration')names.set(item.id.name,item);
  else if(item?.type==='VariableDeclaration')for(const d of item.declarations)if(d.id.type==='Identifier')names.set(d.id.name,item);
 }
 const visit=node=>{
  if(Array.isArray(node))return node.forEach(visit);
  if(!node||typeof node.type!=='string')return;
  if(node.type==='Identifier'){const item=names.get(node.name);if(item&&!stubs.includes(node.name)&&!used.has(item)){used.add(item);visit(item)}return}
  for(const [key,value] of Object.entries(node)){
   if((node.type==='MemberExpression'&&key==='property'||node.type==='Property'&&key==='key')&&!node.computed)continue;
   if(value&&typeof value==='object')visit(value);
  }
 };
 visit(roots.map(name=>({type:'Identifier',name})));
 return [...used].sort((a,b)=>a.start-b.start).map(n=>script.slice(n.start,n.end)).join('\n');
}
const build=source=>{const make=new Function(...stubs,'suppliedRules',source+'\nreturn {'+roots.join(',')+(flows?',confirmed:()=>confirmedReview,scope:()=>scmNamespaceScope':'')+'};');return (world,suppliedRules)=>make(...stubs.map(name=>world[name]),suppliedRules)};
const sources=texts.map(consoleOf),[before,after]=sources.map(build);
const constant=(text,name)=>{const n=declared(text).find(n=>n.type==='VariableDeclaration'&&n.declarations[0].id.name===name);return new Function('return '+text.slice(n.declarations[0].init.start,n.declarations[0].init.end))()};
const protocol=constant(texts[0],'reviewProtocol'),configuration={scmReview:{pageSize:3,quorum:1},display:{proposals:{rebase:'needs_rebase',visible:['ready_to_sign','approved_ready_to_promote']}}};
// The later console reads more of its configuration from the page model.
if(flows){const {display,...others}=JSON.parse(prior.assets['/artifacts/console-ui-model.json'].bodyText).configuration;Object.assign(configuration,{...others,scmReview:configuration.scmReview,display:{...display,...configuration.display}})}

// 3. The records of one account, one queue and one release.
const id=n=>String(n).padStart(80,'0'),type=protocol.policy.payloadType,subject='uor://acme/team/people/kim',revision='r'.repeat(64),key='key-1',baseVersion=protocol.candidate.baseVersion;
const envelope=s=>{const p=Buffer.from(JSON.stringify(s));return {payloadType:type,payloadBase64:b64(p),paeBase64:b64(Buffer.concat([Buffer.from('DSSEv1 '+type.length+' '+type+' '+p.length+' '),p]))}};
const operations=[{op:'add_node',prism:'otel',payload:{id:'a'}},{op:'link',prism:'otel',uri:'uor://otel/b'}];
const admission={eligible:true,admissible:true,contradictions:[],scaleInvariant:true,antiPatternHits:0};
const proposal=(n,more={})=>({candidateUuid:id(n),status:'ready_to_sign',targetVersion:'1.53.0',expectedRevision:revision,candidateRevision:'c'+n,releaseKappa:'blake3:k'+n,proposerUri:'uor://p/'+n%2,logIndex:100+n,summary:'Change '+n,operations,stagedArtifacts:[],approvals:[],blockers:[],admission,...more});
const parts=[{kind:'kernel-head',artifactUuid:id(51)},{kind:'chunk',artifactUuid:id(52)},{kind:'kernel',artifactUuid:id(53)},{kind:'chunk',artifactUuid:id(54)},{kind:'chunk',artifactUuid:''}];
const draft=(n,more={})=>({draftId:'release-'+n,targetLayer:'system',expectedRevision:revision,sealed:true,durable:true,summary:'Draft '+n,rekorLogIndex:n,operations,kind:'graph',...more});
const files={'/index.html':{contentType:'text/html',bodyText:'<p>Hello</p>'.repeat(20)},'/media/layers.mp3':{contentType:'audio/mpeg',bodyBase64:b64(Buffer.alloc(300,7))}};
const bundle={wasmBase64:b64(Buffer.alloc(64,1)),assets:files,manifest:{modelKappa:'blake3:model'}};
const release={bundle,receipt:{parentRevision:revision,kernel:{sha256:'5'.repeat(64),blake3:'blake3:kernel'},outputs:Object.fromEntries(Object.entries(files).map(([p,a])=>[p,digest(a.bodyBase64?Buffer.from(a.bodyBase64,'base64'):a.bodyText)])),bundleBlake3:digest(JSON.stringify(bundle))}};
const facts={
 state:{sessionLocked:false,custodyUnissued:false,dnd:false,issuance:{certificate:{subject}},custody:{keyPair:{privateKey:'private-1'},publicKeyRaw:key}},
 workspace:{uri:'uor://prism',version:baseVersion,revision},
 proposals:[proposal(1),proposal(2,{targetVersion:'1.54.0'}),proposal(3,{status:'promoted',logIndex:undefined,rekorLogIndex:7,candidateRevision:revision,expectedRevision:'older'}),proposal(4,{status:'approved_ready_to_promote',stagedArtifacts:parts,approvals:[{approverUri:'uor://a'},{approverUri:'uor://a'}]})],
 queue:{filter:undefined,order:undefined,query:undefined},pick:0,
 signing:{stagedArtifacts:[]},countersign:envelope({part:1}),approval:envelope({kind:'approval'}),promotion:envelope({kind:'promotion'}),
 approved:{approved:true,candidateUuid:id(1),releaseKappa:'blake3:k1',approvalUuid:id(71),rekorLogIndex:700},later:{status:'approved_ready_to_promote',approvals:[{approverUri:'uor://a'}]},
 deployed:{targetVersion:'1.53.0',rekorLogIndex:900,promotionUuid:id(90)},
 drafts:{owner:subject,workspaceRevision:revision,count:3,drafts:[draft(1),draft(2,{sealed:false,bundleRebuild:true,rekorLogIndex:undefined,stagedDraftArtifacts:[{complete:true},{complete:false}],modelKappa:'blake3:0123456789abcdef0123',needsRebase:true}),draft(3,{targetLayer:'personal',targetNamespace:'uor://acme/team/people',defaultVisibility:'shared'})]},
 prisms:{containers:[{prism:'notes',uri:'uor://acme/notes',version:'0.2.0',visibility:'private',sealed:true,rekorLogIndex:4},{uri:'uor://acme/plain'}],version:'0.3.0',revision:'abcdef0123456789'},
 commit:{...envelope({commit:1}),dssePaeBase64:b64('commit pae')},
 published:{published:true,uri:'uor://acme/fresh',prism:'fresh',version:'0.4.0',visibility:'private',sealed:true,rekorLogIndex:12},
 submitted:{candidateUuid:id(99),releaseKappa:'blake3:new'},graph:draft(5),personal:draft(6,{targetLayer:'personal',prismModel:{prism:'fresh',version:'0.4.0'},operations:[]}),
 build:draft(7,{bundleRebuild:true,targetVersion:'1.53.0'}),release,part:{},stage:{artifactUuid:id(80)},head:{prepared:true},
 options:{},confirm:true,sealed:true,scope:'personal',faults:{}
};
const quiet=['scm-sign-status','scm-drafts-status','scm-personal-status','scm-scope-label','scm-scope-personal-btn','scm-rev-pill'];
class Node{
 constructor(tag,id,log){Object.assign(this,{tag,id,attributes:{},children:[],listeners:{},classes:{},log});this.words=''}
 get textContent(){return this.words+this.children.map(c=>c.textContent).join('')}
 set textContent(text){this.words=String(text);this.children=[];if(this.id&&quiet.includes(this.id))this.log.push([this.id,this.words])}
 get classList(){return {toggle:(name,on)=>{this.classes[name]=on}}}
 setAttribute(name,value){this.attributes[name]=String(value)}
 append(...nodes){nodes.forEach(n=>{n.parent=this});this.children.push(...nodes)}
 prepend(...nodes){nodes.forEach(n=>{n.parent=this});this.children.unshift(...nodes)}
 replaceChildren(...nodes){this.words='';this.children=[];this.append(...nodes)}
 remove(){this.parent.children=this.parent.children.filter(c=>c!==this)}
 querySelector(tag){for(const c of this.children){if(c.tag===tag)return c;const found=c.querySelector(tag);if(found)return found}return null}
 addEventListener(name,fn){this.listeners[name]=fn}
 view(){return [this.tag,this.words,this.type,this.className,this.value,this.selected,this.disabled,this.hidden,Object.entries(this.attributes).sort(),Object.entries(this.classes).sort(),this.row,this.children.map(c=>c.view())]}
}
const lists=['scm-proposals-list','scm-drafts-list','scm-personal-drafts-list','scm-personal-prisms-list','scm-personal-panel','scm-scope-system-btn'];
async function observe(make,input,journey){
 // A changed rule can start a flow that never ends. Stop it there.
 const f=clone(input),log=[];log.push=(...rows)=>{if(log.length>4000)throw Error('Endless flow');return Array.prototype.push.apply(log,rows)};
 const page=Object.fromEntries([...quiet,...lists].filter(name=>name!==f.faults.missing).map(name=>[name,new Node('div',name,log)])),count={};
 for(const [name,value] of [['scm-validity-filter',f.queue?.filter],['scm-sort',f.queue?.order],['scm-search',f.queue?.query]])if(value!==undefined)page[name]={value};
 if(f.faults.words)page['scm-personal-status'].words=f.faults.words;
 const fail=name=>{const n=count[name]=(count[name]??0)+1,bad=f.faults.calls?.find(x=>x.call===name&&n>x.at&&n<=x.at+x.repeat);
  if(f.faults.lock?.call===name&&n===f.faults.lock.at){if(f.faults.lock.key){f.state.custody.publicKeyRaw='key-2'}else f.state.sessionLocked=true}
  if(f.faults.requeue?.call===name&&n===f.faults.requeue.at)f.proposals=f.proposals.map(p=>({...p,summary:'Changed'}));
  // A reload of the queue while a signature is pending, as another tab causes.
  if(f.faults.swap?.call===name&&n===f.faults.swap.at)f.state.lastProposals=f.state.lastProposals.map(p=>({...p,...f.faults.swap.row}));
  if(bad)throw Error(bad.text)};
 let signed=0,approvedNow=false;
 // Staged parts are signed side by side. Let each outside call take one turn
 // of the event loop, so that their order does not depend on inner awaits.
 const turn=()=>f.pick===3?new Promise(setImmediate):undefined;
 const world={el:name=>page[name]??null,config:configuration,state:f.state,console:{error:(...a)=>log.push(['console.error',a[0],a[1]?.message]),warn:(...a)=>log.push(['console.warn',a[0],a[1]?.message])},
  document:{createElement:tag=>new Node(tag,'',log)},bindRow:(node,port,context)=>{node.row=[port,Object.fromEntries(Object.entries(context).map(([k,v])=>[k,v instanceof Node?['node',v.tag,v.id]:v]))]},
  crypto:{subtle:{sign:async(kind,k,data)=>{fail('seal');return Buffer.from(sha([kind,k,Buffer.from(data).toString()].join()))},digest:async(_,data)=>createHash('sha256').update(data).digest(),
    generateKey:async(...a)=>{log.push(['generate',...a]);fail('generate');return {publicKey:'public',privateKey:'private'}},exportKey:async(...a)=>{log.push(['export',...a]);return Buffer.alloc(44,5)}}},
  custodyGetAllVaultKeys:async(next,active)=>{log.push(['vault',clone(next),active]);fail('vault');return [next]},renderCustodySummary:()=>log.push(['summary',clone(f.state)]),
  confirm:text=>{log.push(['confirm',text]);return f.confirm},setTimeout:(fn,ms)=>{log.push(['wait',ms]);if(f.pick===3)setImmediate(fn);else fn()},pushNotification:(...a)=>log.push(['notice',...a]),
  loadExistingCustody:async()=>{log.push(['custody']);fail('custody');return f.state.custody},
  signPaeB64:async pae=>{log.push(['sign',pae]);const k=f.state.custody?.publicKeyRaw;await turn();fail('sign');return b64(k+':'+ ++signed)},
  gql:async(query,values={},options={})=>{
   log.push(['gql',query,clone(values),clone(options)]);await turn();
   const name=query.match(/\b(releaseSigningPayloads|prepareArtifactCountersignStatement|countersignReleaseArtifact|prepareReleaseApprovalStatement|submitReleaseSignature|preparePromotionStatement|deployApprovedRelease|dismissWorkspaceDraft|namespacePrisms|prepareNamespaceCommitStatement|publishNamespaceCommit|stageReleaseArtifact|prepareKernelHead|prepareGraphDeltaStatement|submitGraphDelta|workspaceDrafts|releaseProposals|workspace)\b(?=[({ ]| *\{)/)[1];
   const all=query.includes('releaseProposals'),field=all?'releaseProposals':name;fail(field);
   if(field==='workspace'&&count.workspace===f.faults.moved?.at)f.workspace={...f.workspace,...f.faults.moved.to};
   if(f.faults.empty===field)return f.faults.none?null:{};
   if(all&&f.faults.twice&&count.releaseProposals===2)f.proposals=[...f.proposals,...f.proposals];
   if(all)return {workspace:{...f.workspace,...count.releaseProposals===2?f.faults.parent:{}},releaseProposals:f.proposals?.map(p=>({...p,...approvedNow?f.later:{},...count.releaseProposals===2?f.faults.fresh:{}}))};
   if(field==='submitReleaseSignature')approvedNow=!query.includes('nothing');
   if(field==='prepareKernelHead'){
    const v=values,blob=v.bt,predicate={kernelSha256:v.ks,kernelBlake3:v.kb,kernelBundleBlake3:v.kbb,bytes:v.b,version:v.v,blobTagSha256:blob,kernelChunks:v.kc,requiredChunkTags:v.rt,emissionReceipt:'e',admissionSealSha256:'s',...f.head.predicate};
    const statement={_type:protocol.envelope,predicateType:'https://uor.foundation/predicates/staged-edge-kernel-head/v1',subject:[{name:protocol.namespace,digest:{sha256:'headtag'}},{name:'blob',digest:{sha256:blob}}],predicate,...f.head.statement};
    const {paeBase64,...e}=envelope(statement);
    if(f.faults.head)return {[field]:{tagSha256:'headtag',statement,...e,...{old:{paeBase64},both:{paeBase64,dssePaeBase64:paeBase64},differ:{paeBase64:'other',dssePaeBase64:paeBase64}}[f.faults.head],...f.head}};
    return {[field]:{tagSha256:'headtag',statement,...e,dssePaeBase64:paeBase64,...f.head,statement:f.head.shown??statement}};
   }
   return {[field]:{workspace:f.workspace,releaseSigningPayloads:f.signing&&{...f.signing,stagedArtifacts:f.signing.stagedArtifacts?.length===0&&f.pick===3?f.proposals[3]?.stagedArtifacts:f.signing.stagedArtifacts},prepareArtifactCountersignStatement:f.countersign,countersignReleaseArtifact:true,
    prepareReleaseApprovalStatement:f.approval,submitReleaseSignature:f.approved,preparePromotionStatement:f.promotion,deployApprovedRelease:f.deployed,dismissWorkspaceDraft:true,namespacePrisms:f.prisms,
    prepareNamespaceCommitStatement:f.commit,publishNamespaceCommit:f.published,stageReleaseArtifact:f.faults.records?{artifactUuid:count.stageReleaseArtifact===f.faults.records?undefined:id(800+count.stageReleaseArtifact)}:f.stage,prepareGraphDeltaStatement:envelope({delta:canonical(values)}),submitGraphDelta:f.submitted,workspaceDrafts:f.drafts}[field]};
  },
  mcpCall:async(method,{name,arguments:a},options)=>{
   log.push(['mcp',method,name,a,options]);fail('encode');
   const bytes=Buffer.from(a.contentBase64,'base64'),blake=digest(bytes),tagSha256=sha(a.path+a.chunkIndex);
   const statement={subject:[{digest:{sha256:tagSha256}}],predicate:{path:a.path,chunkIndex:a.chunkIndex,chunkCount:a.chunkCount,rawBytes:bytes.length,blake3:blake,...f.part.predicate}};
   const {paeBase64,payloadBase64}=envelope(statement),chunk={path:a.path,blake3:blake,tagSha256,payloadBase64,dssePaeBase64:paeBase64,emissionReceipt:'r'+a.chunkIndex,admissionSealSha256:'a',...f.part.chunk};
   if(f.part.none)return {structuredContent:{chunks:[]}};
   return f.part.bare?{chunks:[chunk]}:{structuredContent:{chunks:[chunk]}};
  },
  reviewHandoff:async(d,progress)=>{log.push(['review',d.draftId]);progress('Reading {the} revision…');fail('review');return f.release},
  checkedGraphOperations:async(ops,r)=>{log.push(['graph',clone(ops),Boolean(r)]);if(f.faults.edit)f.build.summary=f.graph.summary='Changed while open';fail('graph');return f.faults.graph?[...ops,{op:'added'}]:ops},
  assemblyReadback:(d,r)=>{log.push(['readback',d.draftId,Boolean(r)])},
  proposalReview:()=>({graphTarget:v=>v===baseVersion?'1.53.0':v,countersign:async(prep,selected,row)=>{log.push(['countersign',Object.isFrozen(prep),prep.payloadBase64,selected.candidateUuid,row.artifactUuid]);await turn();fail('countersignCheck')},
   authorize:async(prep,intent,head,current,sign)=>{const now=current(),parent=await head();log.push(['authorize',Object.isFrozen(prep),prep.payloadBase64,clone(intent),clone(now),parent]);fail('authorize');return sign(prep.paeBase64,{verified:prep.payloadBase64})}}),
  checkedReviewStatement:async(prep,row,kind)=>{log.push(['statement',Object.isFrozen(prep),prep.payloadBase64,row.candidateUuid,kind]);fail(kind);return {releaseKappa:row.releaseKappa,predecessorRevision:row.expectedRevision,targetRevision:row.candidateRevision,targetVersion:row.targetVersion}},
  finishGraphHandoff:async(d,statement,reply,owner,r)=>{log.push(['finish',d.draftId,statement,reply,owner,Boolean(r)]);fail('finish')},
  checkPersonalStatement:async(prep,vars)=>{log.push(['personal',prep.payloadBase64,clone(vars)]);fail('personalCheck');return f.faults.owner??digest(canonical([f.state.issuance?.certificate?.subject,f.state.custody?.publicKeyRaw]))},
  recordPersonalCommit:(owner,prep,reply,...more)=>log.push(['recorded',owner,prep.payloadBase64,reply,...flows?more:[]]),mergePersonalPrisms:items=>{log.push(['merge',items]);fail('merge')}
 };
 let out,api;
 try{
  api=make(world);const uuid=f.proposals?.[f.pick]?.candidateUuid??id(f.pick+1);
  const event=()=>{const button=new Node('button','',log);button.disabled=Boolean(f.faults.disabled);return {isTrusted:!f.faults.script,currentTarget:button}};
  const value=await {
   queue:()=>api.loadPlatformData(),
   page:async()=>{await api.loadPlatformData();await new Promise(setImmediate);const nav=page['scm-proposals-list'].children.at(-1);for(const n of [1,1,0]){log.push(['page',nav.view(),page['scm-proposals-list'].children.length]);await page['scm-proposals-list'].children.at(-1).children[n].listeners.click();await new Promise(setImmediate)}},
   sign:async()=>{await api.loadPlatformData();const e=event();await api.signReviewedRow(e,f.faults.row??f.state.lastProposals[f.pick]);log.push(['button',e.currentTarget.disabled])},
   promote:async()=>{await api.loadPlatformData();return api.signAndPromoteProposal(uuid)},
   drafts:()=>api.refreshScmDrafts(f.options),prisms:()=>api.refreshPersonalNamespacePrisms(f.options),
   scope:async()=>{await api.setScmNamespaceScope(f.scope);await new Promise(setImmediate)},
   dismiss:()=>f.sealed===undefined?api.dismissScmDraft('d-1'):api.dismissScmDraft('d-1',f.sealed),
   pick:async()=>{await api.loadPlatformData();return [api.reviewedProposal(),api.reviewedProposal(id(2)),api.reviewedProposal(id(3))]},
   refilter:async()=>{
    await api.loadPlatformData();await page['scm-proposals-list'].children.at(-1).children[1].listeners.click();
    for(const [name,value] of Object.entries(f.faults.choose))page[name]={value};
    await api.loadPlatformData();
   },
   key:async()=>{const made=await api.ensureLocalCustodyKey();return [made.publicKeyRaw,f.state]},
   submit:()=>api.signAndSubmitDraft(f.graph),build:()=>api.signAndSubmitDraft(f.build),personal:()=>api.signAndSubmitDraft(f.personal),
   publish:async()=>{await api.refreshScmDrafts();if(f.faults.custody)f.state.custody=f.faults.custody;f.drafts={...f.drafts,drafts:[]};if(f.faults.listed)f.prisms.containers.push({uri:f.published.uri});return api.signAndPublishPersonalDraft(f.faults.bare?{...f.personal,draftId:undefined}:{...f.personal,draftId:'release-3'},f.faults.visibility)}
  }[journey]();
  out={value:value===undefined?null:clone(value)};
 }catch(error){out={error:error.message}}
 for(let n=f.pick===3?9:1;n--;)await new Promise(setImmediate);
 return {...out,log,page:Object.fromEntries(Object.entries(page).filter(([,n])=>n.view).map(([k,n])=>[k,n.view()])),state:[f.state?.lastWorkspace,f.state?.lastProposals],...flows?{kept:[api.confirmed(),api.scope()]}:{}};
}
// A reload of the queue refreshes the drafts beside it. Their order against
// the rest depends on how many turns each awaits, so both are compared alone.
// Two such refreshes can overlap, so with --flows their lines are sorted. The
// drafts journey compares the order of one.
const beside=r=>['scm-drafts-status','scm-scope-personal-btn','scm-personal-status','scm-scope-label','merge'].includes(r[0])||r[0]==='gql'&&/workspaceDrafts|namespacePrisms/.test(r[1]);
// A change of scope starts a reload of the personal list next to the rest.
const reload=r=>['scm-personal-status','merge'].includes(r[0])||r[0]==='gql'&&r[1].includes('namespacePrisms');
const arrange=(out,journey)=>['queue','page','sign','promote','refilter','pick'].includes(journey)?{...out,log:[...out.log.filter(r=>!beside(r)),['beside'],...flows?out.log.filter(beside).map(r=>JSON.stringify(r)).sort():out.log.filter(beside)]}:flows&&journey==='drafts'?{...out,log:[...out.log.filter(r=>!reload(r)),['reload'],...out.log.filter(reload)]}:out;
const comparable=JSON.stringify;
function* places(value,path=[]){
 if(path.length)yield path;
 if(!value||typeof value!=='object')return;
 for(const key of Object.keys(value))yield* places(value[key],[...path,key]);
}
const variants=v=>[undefined,null,typeof v==='string'?v+'x':typeof v==='number'?v+1:typeof v==='boolean'?!v:Array.isArray(v)?[...v,...v.slice(0,1)]:{},...(typeof v==='number'?[String(v),0]:typeof v==='string'?['',7]:Array.isArray(v)?[[],[...v].reverse()]:typeof v==='boolean'?['true']:[])];
const altered=(facts,path,value)=>{
 const next={...facts};let at=next;
 for(const [i,key] of path.entries()){
  if(i===path.length-1){if(value===undefined&&!Array.isArray(at))delete at[key];else at[key]=value;break}
  at[key]=Array.isArray(at[key])?[...at[key]]:{...(at[key]??{})};at=at[key];
 }
 return next;
};
const share=process.argv.find(a=>a.startsWith('--part='))?.slice(7),[part,shares]=(share??'0/1').split('/').map(Number);
const totals={same:0,accepted:0,refused:0},words=[],apart=[],reached=new Map(),samples=[];
async function compare(input,journey,label){
 // The first partition compares. Others need only the new answers.
 const b=arrange(await observe(after,input,journey),journey),a=flows&&part>0?b:arrange(await observe(before,input,journey),journey),error=a.error;
 // A record that the old code could not even read stops it with an engine
 // message, which names whatever was read first. Everything else must match.
 const unreadable=/Cannot (read properties|destructure property '\w+') of [^"]+?(\(reading '\w+'\)|as it is (undefined|null)\.)|[^":]+ is not (a function|iterable)( \([^"]*\))?|Invalid character|The string to be decoded is not correctly encoded\./g;
 const refusedAlike=()=>{const pieces=comparable(a).split(new RegExp(unreadable.source)).filter((_,i)=>i%6===0);if(pieces.length<2)return false;
  let rest=comparable(b);for(const [i,piece] of pieces.entries()){const at=rest.indexOf(piece);if(i?at<1||at>160||rest.slice(0,at).includes('"'):at!==0)return false;rest=rest.slice(at+piece.length)}return true};
 // The next step, which is replaced here, refuses a receipt that is not text.
 // An account address that is not text stops both, in other engine words.
 const known=flows&&label==='own head without a record'&&!a.error&&b.error==='Failed staging chunk kernel-head.json'||flows&&label==="queue.query = {}"&&a.error&&b.error||label==='submitted.candidateUuid = 7'||label==='state.issuance.certificate.subject = 7'&&a.error&&b.error||flows&&/^release\.receipt\.outputs = (undefined|null)$/.test(label)&&a.error&&b.error;
 if(known&&comparable(a)!==comparable(b))apart.push([journey+' '+label,a.error,b.error]);
 if(comparable(a)!==comparable(b)&&!known){
  if(refusedAlike())words.push([journey+' '+label,a.error,b.error]);
  else if(flag('explain')){
   console.log('#',journey,label,'\n A',a.error,'\n B',b.error);
   for(let i=0;i<Math.max(a.log.length,b.log.length);i++)if(JSON.stringify(a.log[i])!==JSON.stringify(b.log[i])){console.log('  log',i,JSON.stringify(a.log[i])?.slice(0,500),'\n    ',JSON.stringify(b.log[i])?.slice(0,500));break}
   if(comparable(a.log)===comparable(b.log))for(const k in a.page)if(JSON.stringify(a.page[k])!==JSON.stringify(b.page[k])){const [p,q]=[a,b].map(x=>JSON.stringify(x.page[k]));let i=0;while(p[i]===q[i])i++;console.log('  page',k,p.slice(Math.max(0,i-60),i+200),'\n    ',q.slice(Math.max(0,i-60),i+200))}
   totals.differ=(totals.differ??0)+1;if(totals.differ>Number(process.env.SHOW??8))process.exit(1);
  }else assert.deepEqual(b,a,journey+' · '+label);
 }
 totals.same++;totals[error===undefined?'accepted':'refused']++;
 samples.push([input,journey,comparable(b),label,/failed: |error: |changed\./.test(comparable(b.log))||b.error!==undefined]);
 if(!reached.has(b.error))reached.set(b.error,journey+' '+label);
 return b;
}
const J={queue:['workspace','proposals','queue'],page:['queue'],sign:['state','proposals.0','workspace'],promote:['state','workspace','proposals.0','signing','approval','promotion','approved','later','deployed'],
 drafts:['state','drafts'],prisms:['state','prisms'],scope:['state.issuance','scope'],dismiss:['state.custody','sealed'],submit:['state','workspace','graph','submitted','stage'],...flows?{key:['state.custodyUnissued','state.custody']}:{},build:['state.custody','workspace','build','release','stage','submitted'],
 personal:['state','personal','commit','published'],publish:['drafts.drafts.2','commit','published','prisms.containers']};
for(const [journey,bases] of Object.entries(J)){
 const base=await compare(facts,journey,'valid');if(flag('show'))console.log(journey,base.log.filter(r=>quiet.includes(r[0])).map(r=>r[1]).join(' / ').slice(0,1500));assert.equal(base.error,undefined,journey+' '+base.error);
 if(portable)continue;
 for(const root of bases){
  const from=root.split('.'),value=from.reduce((v,k)=>v[k],facts);
  for(const path of [from,...[...places(value)].map(p=>[...from,...p])]){
   if(path.length>7||path.join()==='state')continue;
   const v=path.reduce((o,k)=>o?.[k],facts);
   for(const change of variants(v))await compare(altered(facts,path,change),journey,path.join('.')+' = '+JSON.stringify(change)?.slice(0,60));
  }
 }
 console.log(engine,journey,totals.same,'compared');
}
const at=(...steps)=>steps.reduce((f,[path,value])=>altered(f,path.split('/'),value),facts);
// A proposal with staged parts and one approval, then each reply it depends on.
const staged=at(['pick',3]);assert.equal((await compare(staged,'promote','staged parts')).error,undefined);
if(!portable){
 for(const path of [...places(facts.countersign,['countersign']),...places(facts.proposals[3],['proposals',3])].filter(p=>p.length<6))
  for(const change of variants(path.reduce((o,k)=>o[k],facts)))await compare(altered(staged,path,change),'promote','staged '+path.join('.')+' '+JSON.stringify(change)?.slice(0,40));
 const retry=[...constant(texts[1],'signing').retry.again,'HTTP 400','Refused','HTTP 429 Retry-After: 3','HTTP 503 retry-after: 60'];
 const calls={promote:['releaseSigningPayloads','prepareReleaseApprovalStatement','submitReleaseSignature','preparePromotionStatement','deployApprovedRelease','releaseProposals','approval','promotion','sign','custody','workspace'],
  submit:['workspace','submitGraphDelta','prepareGraphDeltaStatement','graph','authorize','finish','sign','custody','releaseProposals'],build:['stageReleaseArtifact','prepareKernelHead','encode','review','submitGraphDelta','sign'],
  publish:['prepareNamespaceCommitStatement','publishNamespaceCommit','dismissWorkspaceDraft','personalCheck','namespacePrisms','workspaceDrafts','seal','sign','custody'],
  ...flows?{key:['custody','generate','vault']}:{},drafts:['workspaceDrafts','seal'],prisms:['namespacePrisms','seal','merge'],dismiss:['dismissWorkspaceDraft','custody','seal'],queue:['releaseProposals','workspaceDrafts'],sign:['releaseProposals','deployApprovedRelease']};
 for(const [journey,names] of Object.entries(calls))for(const call of names){
  for(const text of retry)for(const [first,repeat] of [[0,1],[0,3],[0,9],[1,2]])await compare(at(['faults/calls',[{call,at:first,repeat,text}]]),journey,call+' fails '+repeat+' after '+first+' '+text);
  for(const none of [true,false])await compare(at(['faults/empty',call],['faults/none',none]),journey,call+' empty');
  for(const n of [1,2,3,4])for(const other of [true,false]){
   await compare(at(['faults/lock',{call,at:n,key:other}]),journey,call+' account changes at '+n);
   await compare({...at(['faults/lock',{call,at:n,key:other}]),pick:3},journey,call+' account changes at '+n+', staged');
  }
  for(const n of [1,2,3,4])await compare(at(['faults/requeue',{call,at:n}]),journey,call+' queue changes at '+n);
 }
 for(const call of ['prepareArtifactCountersignStatement','countersignReleaseArtifact','countersignCheck','sign','workspace'])for(const text of retry)for(const [first,repeat] of [[0,1],[1,1],[2,1],[0,2],[0,4],[1,6],[0,40]])
  await compare({...at(['faults/calls',[{call,at:first,repeat,text}]]),pick:3},'promote','staged '+call+' '+first+' '+repeat+' '+text);
 // The page without one of its elements, or with words that stay.
 for(const missing of [...quiet,...lists])for(const journey of Object.keys(J))await compare(at(['faults/missing',missing]),journey,'without '+missing);
 for(const words of ['Published x','Publish failed: x','Ready'])for(const options of [{},{preserveStatus:true},{preservePersonalStatus:true},undefined])for(const journey of ['drafts','prisms','publish'])await compare(at(['faults/words',words],['options',options]),journey,'words '+words);
 // A single altered record can be caught by a later check as well. These
 // cases differ in one place only that the next check does not read.
 for(const listed of [parts,parts.slice(1),[parts[1]]])await compare(at(['signing/stagedArtifacts',listed]),'promote','listed parts '+listed.length);
 for(const staged_ of [parts.slice(1),[...parts].reverse()])await compare({...at(['signing/stagedArtifacts',staged_]),pick:3},'promote','other parts '+staged_.length);
 for(const more of [{version:undefined},{revision:undefined},{version:''},{revision:'new'}])for(const journey of ['submit','build'])await compare({...facts,workspace:{...facts.workspace,...more}},journey,'workspace '+JSON.stringify(more));
 for(const count of [0,1,2])for(const personal of [0,1,2])await compare(at(['drafts/drafts',[...Array.from({length:count},(_,n)=>draft(n+1,{targetVersion:'1.6'+n})),...Array.from({length:personal},(_,n)=>draft(n+10,{targetLayer:'personal'}))]]),'drafts','lists '+count+' '+personal);
 for(const count of [0,1,2])await compare(at(['prisms/containers',Array.from({length:count},(_,n)=>({prism:'p'+n}))]),'prisms','list '+count);
 for(const lists_ of [{contradictions:['x']},{contradictions:undefined},{eligible:undefined},{admissible:false}])for(const n of [0,3])await compare({...at(['proposals/'+n+'/admission',{...admission,...lists_}]),pick:n},'promote','admission '+JSON.stringify(lists_)+n);
 for(const fresh of [{releaseKappa:'x'},{operations:[]},{operations:undefined},{candidateUuid:id(8)},{status:'ready_to_sign'},{approvals:[]},{expectedRevision:'x'}])for(const pick of [0,3])await compare({...at(['faults/fresh',fresh]),pick},'promote','fresh row '+pick+JSON.stringify(fresh));
 await compare(at(['faults/twice',true]),'promote','fresh row listed twice');
 for(const parent of [{revision:'x'},{revision:undefined}])for(const pick of [0,3])await compare({...at(['faults/parent',parent]),pick},'promote','fresh parent '+pick+JSON.stringify(parent));
 for(const row of [{summary:'Other'},{status:'promoted'},{expectedRevision:'x'},{releaseKappa:'x'},{admission:{...admission,eligible:false}},{admission:{...admission,eligible:false},status:'x'}])for(const pick of [0,3])
  for(const [call,at_] of [['releaseSigningPayloads',1],['countersignReleaseArtifact',4],['countersignReleaseArtifact',1],['prepareReleaseApprovalStatement',1],['approval',1],['submitReleaseSignature',1],['preparePromotionStatement',1],['promotion',1],['workspace',1],['workspace',2],['workspace',5],['releaseProposals',2],['sign',1],['sign',2],['deployApprovedRelease',1]])
   await compare({...at(['faults/swap',{call,at:at_,row}]),pick},'promote','reloaded at '+call+at_+' '+pick+JSON.stringify(row));
 for(const custody of [{keyPair:{privateKey:'private-1'}},{publicKeyRaw:key},{},undefined])for(const journey of ['publish','submit','build','personal','promote','sign'])await compare(at(['state/custody',custody]),journey,'custody '+JSON.stringify(custody));
 // The account of a personal draft is checked again where it is published.
 for(const custody of [{keyPair:{privateKey:'private-1'}},{publicKeyRaw:key}])await compare(at(['faults/custody',custody]),'publish','late custody '+JSON.stringify(custody));
 for(const blockers of [['x'],undefined,'x'])await compare(at(['proposals/0/blockers',blockers]),'promote','blockers '+blockers);
 for(const version of ['0.0.0','',undefined])await compare(at(['prisms/version',version]),'prisms','namespace version '+version);
 for(const more of [{modelKappa:'blake3:0123456789abcdef0123'},{summary:undefined,title:'A title'},{summary:undefined,operations:undefined},{summary:undefined},{prismModel:{prism:'x'}}])for(const targetLayer of ['system','personal'])await compare(at(['drafts/drafts',[draft(1,{targetLayer,...more})]]),'drafts','draft card '+targetLayer+JSON.stringify(more));
 // Queue choices and the review button.
 const many=at(['proposals',Array.from({length:9},(_,n)=>proposal(n+1,{targetVersion:['1.53.0','1.9.0','1.10.2','x',undefined][n%5],status:['ready_to_sign','promoted','needs_rebase','approved_ready_to_promote'][n%4],expectedRevision:n%3?revision:'old',logIndex:[5,3,undefined][n%3],rekorLogIndex:n}))]);
 for(const filter of [undefined,'','eligible','promoted','all','constructor'])for(const order of [undefined,'','newest','oldest','version_desc','other'])for(const query of [undefined,'','CHANGE 2','uor://p/1','zzz'])for(const journey of ['queue','page'])
  await compare({...many,queue:{filter,order,query}},journey,'queue '+[filter,order,query]);
 for(const [name,value] of [['script',true],['disabled',true],['row',proposal(8)],['row',{...proposal(1),summary:'Other'}],['row',proposal(3,{status:'promoted'})]])await compare(at(['faults/'+name,value]),'sign','button '+name);
 // Drafts on an older parent.
 const hop=(from,to,ops,more={})=>proposal(40+Number(to.slice(1)),{status:'promoted',expectedRevision:from,candidateRevision:to,operations:ops,...more}),free=[{op:'add_node',prism:'otel',payload:{id:'z'}}];
 for(const [name,queue,head] of [['one step',[hop('p0','p1',free)],'p1'],['two steps',[hop('p0','p1',free),hop('p1','p2',free)],'p2'],['conflict',[hop('p0','p1',operations)],'p1'],['later conflict',[hop('p0','p1',free),hop('p1','p2',operations.slice(1))],'p2'],
  ['unknown parent',[],'p1'],['two parents',[hop('p0','p1',free),hop('px','p1',free)],'p1'],['cycle',[hop('p2','p1',free),hop('p1','p2',free)],'p1'],['no operations',[hop('p0','p1',undefined)],'p1'],['not promoted',[hop('p0','p1',free,{status:'ready_to_sign'})],'p1'],
  // One thing differs from the edit in the draft, so the two don't conflict.
  ...choices?[['another Prism',{prism:'other'}],['another change',{op:'remove_node'}],['another link',{uri:'uor://otel/c'},1]].map(([name,more,at=0])=>[name,[hop('p0','p1',[{...operations[at],...more}])],'p1']):[]])
  for(const yes of [true,false])for(const journey of ['submit','build'])await compare({...at(['proposals',queue],['workspace/revision',head],['graph/expectedRevision','p0'],['build/expectedRevision','p0'],['confirm',yes])},journey,'rebase '+name+' '+yes);
 for(const change of [{targetVersion:baseVersion},{targetVersion:'1.60.0'},{operations:[],prismModel:{prism:'x',uri:'uor://x',facets:{a:1}}},{operations:undefined,prismModel:{}},{operations:undefined,prismModel:{},draftId:undefined},{operations:undefined},{summary:undefined},{summary:'',draftId:undefined},{expectedRevision:undefined},{kind:'release'},{stagedDraftArtifacts:[{}]},{targetLayer:'personal'},{targetLayer:'personal',defaultVisibility:'shared'}])
  for(const journey of ['submit','build'])await compare({...facts,graph:{...facts.graph,...change},build:{...facts.build,...change}},journey,'draft '+JSON.stringify(change));
 for(const change of [{targetVersion:'1.51.0'},{targetVersion:'1.52.0'},{targetVersion:'1.52.1'},{targetVersion:'2.0.0'}])await compare({...facts,build:{...facts.build,...change}},'build','version '+change.targetVersion);
 await compare(at(['faults/edit',true]),'submit','draft edited while open');await compare(at(['faults/edit',true]),'build','draft edited while open');
 // One changed field in each prepared part and in the prepared kernel head.
 for(const v of ['blake3:x',undefined])await compare(at(['part/predicate',{blake3:v}],['part/chunk',{blake3:v}]),'build','both digests '+v);
 await compare(at(['head/statement',{subject:[{name:protocol.namespace,digest:{sha256:'headtag'}},{name:'blob',digest:{sha256:'x'}}]}]),'build','head package');
 await compare(at(['head/statement',{subject:[{name:'x',digest:{sha256:'headtag'}},{name:'blob',digest:{sha256:sha(model.staging.package+release.receipt.kernel.sha256)}}]}]),'build','head namespace');
 for(const v of [null,''])await compare(at(['head/dssePaeBase64',v]),'build','head without signing bytes '+v);
 for(const [k,v] of Object.entries({path:'/x',chunkIndex:9,chunkCount:9,rawBytes:9,blake3:'x'}))for(const other of [v,undefined,null])await compare(at(['part/predicate',{[k]:other}]),'build','part '+k);
 for(const k of ['blake3','tagSha256','payloadBase64','dssePaeBase64','path','emissionReceipt'])for(const v of ['x',undefined,null,''])await compare(at(['part/chunk',{[k]:v}]),'build','chunk '+k+' '+v);
 for(const k of ['none','bare'])await compare(at(['part/'+k,true]),'build','encoder '+k);
 for(const k of ['kernelSha256','kernelBlake3','kernelBundleBlake3','bytes','version','blobTagSha256','kernelChunks','requiredChunkTags','emissionReceipt'])for(const v of ['x',undefined,null,[],7])await compare(at(['head/predicate',{[k]:v}]),'build','head '+k+' '+v);
 for(const [k,v] of [['_type','x'],['predicateType','x'],['subject',[]],['subject',[{name:'x',digest:{sha256:'headtag'}}]],['subject',undefined],['predicate',{}]])await compare(at(['head/statement',{[k]:v}]),'build','head statement '+k);
 for(const [k,v] of [['prepared',false],['prepared',undefined],['paeBase64','x'],['paeBase64',undefined],['dssePaeBase64',undefined],['dssePaeBase64','x'],['tagSha256','x'],['tagSha256',undefined],['payloadType','x'],['payloadType',undefined],['payloadBase64','x'],['shown',{}]])await compare(at(['head/'+k,v]),'build','head reply '+k+' '+v);
 for(const extra of [{},{listed:true},{bare:true},{owner:'other'},{visibility:'public'},{visibility:'shared'},{visibility:''}])for(const sealed of [true,false])await compare(at(['faults',extra],['personal/sealed',sealed]),'publish','publish '+JSON.stringify(extra)+sealed);
}
if(flows&&!portable){
 // Cases for the order of work, each kept for part 4.
 const own=(label,journey,...steps)=>compare(at(...steps),journey,'own '+label);
 await own('first and named row','pick');await own('changed row','pick',['faults/swap',{call:'releaseProposals',at:1,row:{summary:'Other'}}]);
 for(const [n,choose] of [{'scm-validity-filter':'some'},{'scm-sort':'oldest'},{'scm-search':'c'}].entries())await own('page starts again '+n,'refilter',['queue/filter','all'],['faults/choose',choose]);
 await own('row named by another proposal','promote',['pick',1],['proposals/0/proposal',id(2)]);
 await own('approval receipt with another letter','promote',['approved/approvalUuid','x'+id(71).slice(1)]);
 for(let n=1;n<7;n++)for(const to of [{version:'1.53.0'},{revision:'other'}])for(const pick of [0,3])await own('head moves '+n+pick+Object.keys(to),'promote',['pick',pick],['faults/moved',{at:n,to}]);
 for(const pick of [0,3])await own('valid '+pick,'promote',['pick',pick]);
 for(const [name,value] of [['commit',{error:'Not now'}],['published',{published:false,error:'Not now'}]])await own(name+' with a reason','personal',[name,value]);
 await own('draft with its own namespace','personal',['personal/targetNamespace','uor://other/team']);
 await own('draft with its own visibility','personal',['personal/defaultVisibility','public']);
 await own('draft with a title','personal',['personal/summary',undefined],['personal/title','A title']);
 await own('graph review adds an operation','submit',['faults/graph',true]);
 await own('operations and a model','submit',['graph/prismModel',{prism:'other'}]);
 await own('reply without a wrapper','build',['part/bare',true]);
 await own('a record for each part','build',['faults/records',99]);
 await own('a file of three parts','build',['release/bundle/assets',{'/big.css':{contentType:'text/css',bodyText:'a'.repeat(90000)}}],['release/receipt/outputs',{'/big.css':digest('a'.repeat(90000))}],['faults/records',99]);
 for(const head of ['old','both','differ'])await own('head signing input '+head,'build',['faults/head',head]);
 await own('head without a type','build',['head/payloadType',null]);
 // The old code went on without a record of the kernel head. This one stops.
 await own('head without a record','build',['faults/records',4]);
 for(const manifest of [{},{modelKappa:'blake3:m',compressionModelKappa:'blake3:c'}])await own('manifest '+Object.keys(manifest),'build',['release/bundle/manifest',manifest],['release/receipt/bundleBlake3',digest(JSON.stringify({...bundle,manifest}))]);
}
console.log(engine,JSON.stringify(totals),'other words',words.length);
if(flag('explain'))for(const row of [...words.slice(0,60),['known differences',apart.length],...apart])console.log('  ',...row);

// 4. The model decides. Change one value or leave out one check, and at least
// one case ends differently. Run in one process unless explicitly partitioned.
const decide={changed:0,silent:[],distinct:0};
if(!portable){
 const others=share?[]:Array.from({length:shares-1},(_,i)=>promisify(execFile)(process.execPath,[...process.execArgv,process.argv[1],...process.argv.slice(2).filter(a=>a!=='--update'),'--part='+(i+1)+'/'+shares],{maxBuffer:1e8}));
 assert.equal(sources[1].split(inline).length,2);
 // Reuse one compiled controller. Supply a fresh model per observation, as
 // the old literal did, without compiling a new script for every rule change.
 const injected=sources[1].replace(inline,'suppliedRules');
 // Mutating history traversal can remove cycle detection. A valid rebase
 // visits at most one more head than the number of links. Bound only the
 // altered test programs. Compare the same harness with unchanged rules below.
 let guarded=injected;
 if(flows){
  const runners=declared(injected).filter(n=>n.id?.name==='deskRun');
  assert.equal(runners.length,1);
  const at=runners[0].body.start+1;
  guarded='let walks=0;\n'+injected.slice(0,at)+
   "if(arguments[0]==='walk'&&++walks>arguments[1].history.length+1)throw Error('Mutation exceeded rebase history');"+
   injected.slice(at);
 }
 const runPolicy=build(guarded);
 const policy=change=>{
  const next=clone(model);change(next);
  const serialized=JSON.stringify(next);
  return world=>runPolicy(world,JSON.parse(serialized));
 };
 const set=(m,path,value)=>{path.slice(0,-1).reduce((v,k)=>v[k],m)[path.at(-1)]=value};
 const cases=[];
 (function walk(x,path){
  if(x&&typeof x==='object'){for(const k of Object.keys(x))walk(x[k],[...path,k]);return}
  const name=path.join('.');if(name==='type')return;
  if(path[0]==='steps'){
   const [error,...rules]=x.split('|');
   if(name!=='steps.acyclic')cases.push([name+': words',m=>set(m,path,['x'+error,...rules].join('|'))]);
   // Without the cycle check a cycle never ends. Its words are enough.
   if(name==='steps.acyclic'){cases.push([name+': words',m=>set(m,path,['x'+error,...rules].join('|'))]);return}
   for(const [n,rule] of rules.entries())cases.push([name+': '+rule,m=>set(m,path,rules.length===1?error+'|!present none':[error,...rules.toSpliced(n,1)].join('|'))]);
  }else if(typeof x==='string'&&(path.includes('when')||['access','open'].includes(path.at(-2))||path.includes('filters')))
   cases.push([name+': '+x,m=>set(m,path,'!present none')],[name+': never '+x,m=>set(m,path,'present none')]);
  // A row that returns nothing only ends its flow, so let it go on.
  else if(path.at(-1)==='return'&&x==='')cases.push([name,m=>{delete path.slice(0,-1).reduce((v,k)=>v[k],m).return}]);
  else cases.push([name,m=>set(m,path,typeof x==='number'?['orders','pages'].includes(path[1])?-x:x+1:typeof x==='boolean'?!x:x+'x')]);
 })(model,[]);
 // Equal endings are kept a few times, since each may rest on another rule.
 const seen=new Map(),distinct=samples.filter(([,journey,text,label,error])=>{const key=journey+text+(error||label.startsWith('own ')?label:''),n=(seen.get(key)??0)+1;seen.set(key,n);return n<=5});
 // First note which values each distinct case reads. Only those cases can
 // tell whether a changed value matters.
 const readers=new Map();let reads;
 const watched=(x,path)=>x&&typeof x==='object'?new Proxy(x,{get:(t,k,r)=>{const v=Reflect.get(t,k,r);return typeof k==='string'&&Object.hasOwn(t,k)&&k!=='length'?(v&&typeof v==='object'?watched(v,[...path,k]):(reads.add([...path,k].join('.')),v)):v}}):x;
 const recorder=build(injected),control=policy(()=>{});
 for(const [n,[input,journey]] of distinct.entries()){
  reads=new Set();const traced=watched(model,[]);
  assert.equal(comparable(arrange(await observe(control,input,journey),journey)),distinct[n][2],'Unchanged model drift: '+journey);
  comparable(await observe(world=>recorder(world,traced),input,journey));
  for(const name of reads){if(!readers.has(name))readers.set(name,[]);readers.get(name).push(n)}
 }
 for(const [n,[name,change]] of cases.entries()){
  if(n%shares!==part)continue;
  const other=policy(change);let moved=false;
  const place=name.split(': ')[0],words=place.startsWith('steps.')?JSON.stringify(model.steps[place.slice(6)].split('|')[0]).slice(1,-1):'';
  for(const at of readers.get(place)??[]){
   const [input,journey,want]=distinct[at];
   // Leaving out a check changes nothing where the whole step passes.
   if(words&&!want.includes(words))continue;
   if(comparable(arrange(await observe(other,input,journey),journey))!==want){moved=true;break}
  }
  if(moved)decide.changed++;else decide.silent.push(name);
 }
 decide.distinct=distinct.length;
 if(share){console.log('SHARE '+JSON.stringify(decide));process.exit(0)}
 for(const {stdout} of await Promise.all(others)){
  const other=JSON.parse(stdout.split('SHARE ')[1]);decide.changed+=other.changed;decide.silent.push(...other.silent);
 }
 assert.equal(decide.changed+decide.silent.length,cases.length);
 // Each of these repeats another check, so leaving one out changes nothing.
 assert.deepEqual(decide.silent.sort(),['steps.actionable: is actionable true','steps.draft: present state.custody.keyPair.privateKey','steps.draft: same state.custody.publicKeyRaw signer','steps.selected: same selected.candidateUuid proposal',...flows?[]:['terms.system']]);
}
// 5. The edited child stops after its own number of tries, and says so.
if(!early){
 const limited=build(consoleOf(app(child))),busy=at(['faults/calls',[{call:'submitGraphDelta',at:0,repeat:9,text:'HTTP 503'}]]);
 const tries=async make=>{const {error,log}=await observe(make,busy,'submit');assert.equal(error,'HTTP 503');return [log.filter(r=>r[0]==='gql'&&r[1].includes('submitGraphDelta')).length,log.filter(r=>r[0]==='wait').map(r=>r[1]),log.find(r=>r[1]?.startsWith?.('Confirming SCM submission'))[1]]};
 edited={installed:await tries(after),edited:await tries(limited)};
 assert.deepEqual(edited,{installed:[5,[400,800,1600,3200],'Confirming SCM submission (1/6)...'],edited:[3,[400,800],'Confirming SCM submission (1/3)...']});
 assert.deepEqual(await tries(before),edited.installed);
}
const report={type:'prism.signing-journey.comparison.v1',engine,before:sha(priorRaw),after:early?null:sha(imageRaw),bytes:imageRaw?.length,change:early?null:imageRaw.length-priorRaw.length,
 edit:early?undefined:{op:'setWriteAttempts',value:3,child:sha(JSON.stringify(child)),refused:refusedEdits,tries:edited},refusedModels,
 cases:portable?'valid journeys':'every record',compared:totals.same,accepted:totals.accepted,refused:totals.refused,refusedInOtherWords:words.length,rules:portable?undefined:{deciding:decide.changed,repeatedElsewhere:decide.silent}};
if(flag('update'))fs.writeFileSync('../../docs/evidence/'+name+'-'+engine+'.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,1));
