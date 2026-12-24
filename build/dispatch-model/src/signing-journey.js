const signing=@prism:signingJourney@;
function journeyIs(rules,facts){
return [rules].flat().every(rule=>rule[0]==='!'?!handoffRule(facts,rule.slice(1)):handoffRule(facts,rule));
}
function journeyStep(name,facts,at=''){
const {steps,terms,staging}=signing,[error,...rules]=steps[name].split('|');
requireMatch(rules.length&&journeyIs(rules,{...facts,terms,staging,protocol:reviewProtocol}),error+at);
}
function journeyText(text,facts){
if(Array.isArray(text))return text.map(part=>journeyText(part,facts)).join('');
if(text.when)return journeyText((journeyIs(text.when,facts)?text.then:text.else)??'',facts);
return text.replace(/\{([\w.]+)(?::(\d+))?(?:([|?])((?:[^{}]|\{[^{}]*\})*))?\}/g,(_,path,size,test,other)=>{
const value=graphValue(facts,path);
return test&&(test==='|'?!value:value==null)?journeyText(other,facts):String(value).slice(0,size);
});
}
function journeyView([tag,view,...children],facts,named={}){
if(view.when&&!journeyIs(view.when,facts))return [];
const node=named[view.id??'']=document.createElement(tag);
for(const key of ['type','className','value','selected'])if(Object.hasOwn(view,key))node[key]=view[key];
for(const [name,value] of Object.entries(view.attributes??{}))node.setAttribute(name,value);
if(view.text!=null)node.textContent=journeyText(view.text,facts);
if(view.json)node.textContent=JSON.stringify(Object.fromEntries(Object.entries(view.json).map(([name,path])=>[name,graphValue(facts,path)])),null,2);
node.append(...children.flatMap(child=>journeyView(child,facts,named)));
if(view.control){
const [change,state,pattern,service,journey]=signing.controls[view.control].split(' '),{prism,patterns,role}=signing.owner;
bindButtonData(node,change,state,prism,patterns+pattern,service,journey,role);
}
if(view.row)bindRow(node,view.row[0],Object.fromEntries(Object.entries(view.row[1]).map(([name,path])=>[name,named[path]??graphValue(facts,path)])));
return [node];
}
function journeyStatus(node){
return (name,facts)=>{if(node)node.textContent=journeyText(signing.messages[name],facts)};
}
async function journeyAsk(name,values={},options={requireAuth:true}){
const request=signing.requests[name];
if(Array.isArray(request)){
const [query,field]=request,data=await gql(query,values,options);
return field?data?.[field]:data;
}
const [kind,field,...parts]=request.replace('causalConfirm ','').split(' '),inputs=[],used=[];
for(const part of parts){
const [,name,value,type,needed]=part.match(/^(\w+):(\w+)([*#]?)(!?)$/);
inputs.push('$'+value+':'+({'*':'JSON','#':'Int'}[type]??'String')+needed);
used.push(name+':$'+value);
}
return (await gql(kind+'('+inputs+'){'+field+'('+used+')}',values,options))?.[field];
}
async function journeyWrite(name,values,onRetry){
const ask=()=>journeyAsk(name,values);
return signing.requests[name].startsWith('causalConfirm ')?waitForCausalWrite(ask,{onRetry}):ask();
}
async function signedEnvelope({payloadType,payloadBase64},pae,publicKeyRaw){
return {payloadType,payloadBase64,signatureBase64:await signPaeB64(pae),publicKeyRaw};
}
function draftOptions(key){
return {requireAuth:true,headers:key?{[signing.terms.keyHeader]:key}:{}};
}
function journeyOwner(){
return state.issuance?.certificate?.subject?.split('/').slice(0,3).join('/');
}
async function waitForCausalWrite(fn,opts={}){
const {attempts,retry:{stop,again,firstMs,longestMs}}=signing;
const ctrl=opts.controller||{credits:1,minCredits:1,maxCredits:1,consecutiveFailures:0};
for(let attempt=1;;attempt++){
try{
const res=await fn(attempt,ctrl);
ctrl.consecutiveFailures=0;
ctrl.credits=Math.min(ctrl.maxCredits,ctrl.credits+1);
return res;
}catch(err){
ctrl.consecutiveFailures++;
const msg=String(err?.message||err||'');
if(!again.some(text=>msg.includes(text))||ctrl.consecutiveFailures>=stop||attempt>=attempts)throw err;
ctrl.credits=Math.max(ctrl.minCredits,Math.floor(ctrl.credits/2));
const after=msg.match(/Retry-After:\s*(\d+)/i),waitMs=after?Math.min(longestMs,Number(after[1])*1000):2**(attempt-1)*firstMs;
opts.onRetry?.(attempt,attempts,msg,ctrl.credits);
await new Promise(resolve=>setTimeout(resolve,waitMs));
}
}
}
async function countersignParts(proposal,selected,parts,signer,note){
const {last,credits:[credits,minCredits,maxCredits]}=signing.staging,at=row=>last.indexOf(row.kind);
const staged=parts.filter(row=>row?.artifactUuid).sort((a,b)=>at(a)-at(b)),controller={credits,minCredits,maxCredits,consecutiveFailures:0};
for(let done=0;done<staged.length;){
const window=Math.max(minCredits,controller.credits),batch=staged.slice(done,done+window);
done+=batch.length;
note('countersign',{window,done,total:staged.length});
await Promise.all(batch.map(row=>waitForCausalWrite(async()=>{
const ask={p:proposal,u:row.artifactUuid},prepared=Object.freeze({...await journeyAsk('countersign',ask)});
journeyStep('countersign',{prepared},row.artifactUuid);
await proposalReview().countersign(prepared,selected,row);
await requireCurrentReview(selected,signer);
return journeyAsk('countersigned',{...ask,d:await signedEnvelope(prepared,prepared.paeBase64,signer)});
},{controller})));
}
}
async function signAndPromoteProposal(proposal){
const selected=structuredClone(reviewedProposal(proposal)),note=journeyStatus(el('scm-sign-status')),{terms}=signing;
const retry=name=>(n,of)=>note(name,{n,of}),current=()=>reviewedProposal(proposal);
try{
await loadExistingCustody();
journeyStep('maintainer',{custody:state.custody});
const signer=state.custody.publicKeyRaw;
note('loading',{proposal});
const payloads=await journeyAsk('signing',{p:proposal,r:terms.role});
journeyStep('payloads',{payloads});
journeyStep('selected',{proposal,selected,current:current(),listed:payloads.stagedArtifacts||[],staged:selected?.stagedArtifacts||[]});
if(Array.isArray(payloads.stagedArtifacts))await countersignParts(proposal,selected,payloads.stagedArtifacts,signer,note);
const row=state.lastProposals.find(x=>x.candidateUuid===proposal||x.proposal===proposal),ruling=row&&reviewDecision(row,config.scmReview.quorum);
const ready=row?.status===terms.ready;
journeyStep('open',{ruling});
if(ready)journeyStep('promotable',{ruling});
journeyStep('actionable',{row,actionable:actionableProposal(row),current:current()});
confirmedReview=null;
let approval;
if(!ready){
note('approve');
const prepared=Object.freeze({...await journeyWrite('approval',{p:proposal},retry('awaitCountersign'))});
if(prepared.paeBase64){
await checkedReviewStatement(prepared,row,'approval');
journeyStep('unchanged',{row,current:current()});
journeyStep('signer',{state,signer});
await requireCurrentReview(selected,signer);
approval=await journeyAsk('approve',{p:proposal,d:await signedEnvelope(prepared,prepared.paeBase64,signer)});
}
}
note('visible');
const prepared=Object.freeze({...await journeyWrite('promotion',{p:proposal},retry('awaitApproval'))});
journeyStep('promotion',{prepared});
const promotion=await checkedReviewStatement(prepared,row,'promotion');
if(!ready){
journeyStep('approved',{approval,proposal,row,receipt:/^[a-f0-9]{80}$/.test(approval?.approvalUuid),indexed:Number.isSafeInteger(approval?.rekorLogIndex)});
confirmedReview=Object.freeze({candidateUuid:proposal,releaseKappa:promotion.releaseKappa,approvalUuid:approval.approvalUuid,logIndex:approval.rekorLogIndex,
parent:promotion.predecessorRevision,target:promotion.targetRevision,targetVersion:promotion.targetVersion,operations:releaseDigest(UOR_TE.encode(canonJsonStr(row.operations)))});
}
journeyStep('stable',{state,signer,row,current:current()});
const queue=await journeyAsk('queue',{},{}),fresh=queue.releaseProposals?.filter(x=>x.candidateUuid===proposal)??[];
journeyStep('quorum',{state,signer,queue,row,count:fresh.length,fresh:fresh[0],unchanged:sameRecord(fresh[0]?.operations,row.operations),ruling:fresh[0]&&reviewDecision(fresh[0],config.scmReview.quorum)});
await requireCurrentReview(selected,signer);
const envelope=await signedEnvelope(prepared,prepared.paeBase64,signer);
const out=await journeyWrite('deploy',{p:proposal,d:envelope},retry('awaitDeploy'));
note('promoted',{out});
pushNotification(terms.channel,journeyText(signing.messages.live,{out}));
await loadPlatformData();
return out;
}catch(err){
note('signingFailed',{error:err.message});
throw err;
}
}
function changeKey(op){return JSON.stringify([op.prism,op.op,op.payload?.id??op.uri??null]);}
function patchSeries(row){const op=row.operations?.[0];return JSON.stringify([row.proposerUri,row.targetVersion,op?.op,op?.prism,op?.payload?.id]);}
function patchNumber(row,rows){return rows.filter(p=>patchSeries(p)===patchSeries(row)&&proposalLogIndex(p)<=proposalLogIndex(row)).length;}
function reviewDecision(row,quorum){
const {queue,terms}=signing,count=new Set((row.approvals??[]).map(a=>a.approverUri).filter(Boolean)).size;
const blocked=!journeyIs(queue.open,row)||queue.empty.some(path=>graphValue(row,path)?.length);
return {count,blocked,promotable:!blocked&&Number.isSafeInteger(quorum)&&quorum>0&&count>=quorum&&row.status===terms.ready,promoted:row.status===terms.promoted};
}
function changedTargets(draft,head,queue){
const targets=new Set(draft.operations.map(changeKey)),seen=new Set(),conflicts=[];
while(head!==draft.expectedRevision){
journeyStep('acyclic',{seen:seen.has(head)});
seen.add(head);
const rows=queue.filter(p=>p.status===signing.terms.promoted&&p.candidateRevision===head);
journeyStep('parent',{count:rows.length,listed:Array.isArray(rows[0]?.operations)});
for(const op of rows[0].operations)if(targets.has(changeKey(op)))conflicts.push(op);
head=rows[0].expectedRevision;
}
return conflicts;
}
function reviewRebase(draft,head,queue){
if(!draft.expectedRevision||head===draft.expectedRevision)return;
const conflicts=changedTargets(draft,head,queue),{errors}=signing;
requireMatch(!conflicts.length,journeyText(errors.conflict,{operations:JSON.stringify(conflicts)}));
requireMatch(confirm(journeyText(errors.rebase,{draft,head,operations:JSON.stringify(draft.operations,null,2)})),errors.cancelled);
}
let queueOffset=0,queueFilter='',queueRequest=0;
function proposalPage(rows,key,size){if(queueFilter!==key){queueOffset=0;queueFilter=key}queueOffset=Math.min(queueOffset,Math.floor(Math.max(0,rows.length-1)/size)*size);return rows.slice(queueOffset,queueOffset+size);}
function queueControls(list){
const nav=document.createElement('nav'),{pageSize}=config.scmReview;
nav.setAttribute('aria-label','Proposal pages');
for(const [text,step] of signing.queue.pages){
const [button]=journeyView(['button',{type:'button',text,control:'page'}],{});
button.disabled=step<0?queueOffset===0:queueOffset+pageSize>=filteredCount;
button.addEventListener('click',async()=>{button.disabled=true;queueOffset+=step*pageSize;await loadPlatformData()});
nav.append(button);
}
list.append(nav);
}
let filteredCount=0;
function visibleProposals(){
const {filters,orders,...normal}=signing.queue,own=(table,key,other)=>Object.hasOwn(table,key)?table[key]:other,filter=el('scm-validity-filter')?.value||normal.filter,order=el('scm-sort')?.value||normal.order;
const query=(el('scm-search')?.value||'').toLowerCase(),[key,way]=own(orders,order,orders[normal.order]);
const rows=state.lastProposals.filter(row=>journeyIs(own(filters,filter,[]),{row,actionable:actionableProposal(row),terms:signing.terms})&&(!query||JSON.stringify(row).toLowerCase().includes(query)));
filteredCount=rows.length;
const log=row=>Number(proposalLogIndex(row)||0),sorts={log:(a,b)=>log(a)-log(b),version:(a,b)=>cmpSemver(a.targetVersion,b.targetVersion)};
return proposalPage(rows.sort((a,b)=>way*sorts[key](a,b)),JSON.stringify([filter,order,query]),config.scmReview.pageSize);
}
let renderedProposals=[];
function reviewedProposal(id){const rows=visibleProposals();if(!sameRecord(rows,renderedProposals))return null;return rows.find(p=>actionableProposal(p)&&(!id||p.candidateUuid===id))||null;}
async function signReviewedRow(event,row){
const button=event.currentTarget;
if(!event.isTrusted||!actionableProposal(row)||state.sessionLocked||button.disabled)return;
button.disabled=true;
const signer=state.custody?.publicKeyRaw;
try{
await loadPlatformData();
journeyStep('row',{state,signer,row,current:reviewedProposal(row.candidateUuid)});
await signAndPromoteProposal(row.candidateUuid);
}catch(error){
el('scm-sign-status').textContent=error.message;
}finally{button.disabled=false}
}
async function deriveDraftKey(){
const subject=state.issuance?.certificate?.subject,key=state.custody?.keyPair?.privateKey;
if(!subject||!key)return null;
const signature=await crypto.subtle.sign('Ed25519',key,UOR_TE.encode(signing.terms.keyLabel+subject));
return b64u(new Uint8Array(await crypto.subtle.digest('SHA-256',signature)));
}
function cmpSemver(a,b){const pa=String(a||'0.0.0').split('.').map(x=>Number(x)||0);const pb=String(b||'0.0.0').split('.').map(x=>Number(x)||0);for(let i=0;i<3;i++){if(pa[i]!==pb[i])return pa[i]- pb[i];}return 0;}
async function dismissScmDraft(id,sealed=true){
const note=journeyStatus(el('scm-drafts-status'));
try{
await loadExistingCustody();
const dk=sealed?await deriveDraftKey().catch(()=>null):null;
note('dismissing',{id});
await journeyAsk('dismiss',{id,dk},draftOptions(dk));
await refreshScmDrafts();
}catch(err){
note('dismissFailed',{error:err.message});
throw err;
}
}
let scmNamespaceScope=signing.terms.system;
function setScmNamespaceScope(scope){
const {personal,system}=signing.terms,own=scope===personal,owner=journeyOwner();
scmNamespaceScope=own?personal:system;
const panel=el('scm-personal-panel');
if(panel)panel.hidden=!own;
el('scm-scope-personal-btn')?.classList.toggle('btn-primary',own);
el('scm-scope-system-btn')?.classList.toggle('btn-primary',!own);
journeyStatus(el('scm-scope-label'))(own?'personalScope':'systemScope',{owner});
if(own)void refreshPersonalNamespacePrisms();
}
export async function refreshPersonalNamespacePrisms(opts={}){
const status=el('scm-personal-status'),note=journeyStatus(status),list=el('scm-personal-prisms-list');
if(!list)return [];
const keep=opts?.preserveStatus&&signing.keep.some(text=>status?.textContent.includes(text));
if(!journeyIs(signing.access,state)){
note('personalSignIn');
list.replaceChildren();
return [];
}
const ns=journeyOwner();
try{
const dk=await deriveDraftKey().catch(()=>null),result=await journeyAsk('prisms',{ns,dk},draftOptions(dk))||{};
const items=Array.isArray(result.containers)?result.containers:[];
if(!keep)note('personalList',{namespace:ns,count:items.length,result});
list.replaceChildren(...items.flatMap(item=>{
journeyStep('entry',{item});
return journeyView(signing.views.prism,{item,status});
}));
mergePersonalPrisms(items);
return items;
}catch(err){
note('personalFailed',{error:err.message});
return [];
}
}
async function signAndPublishPersonalDraft(draft,visibility){
const note=journeyStatus(el('scm-personal-status')||el('scm-drafts-status')),{terms,errors,messages,views}=signing;
try{
await loadExistingCustody();
journeyStep('publisher',{custody:state.custody});
const vis=visibility||draft.defaultVisibility||terms.private,ns=draft.targetNamespace||journeyOwner(),pm=draft.prismModel||null;
const dk=await deriveDraftKey().catch(()=>null),options=draftOptions(dk),facts={draft,visibility:vis,namespace:ns};
if(vis===terms.private)journeyStep('sealed',{key:dk});
note('personalPrepare',facts);
const ask={ns,pm,ops:!pm&&Array.isArray(draft.operations)?draft.operations:null,ver:draft.targetVersion||pm?.version||null,sum:draft.summary||draft.title||null,vis,dk};
const prepared=await journeyAsk('commit',ask,options);
requireMatch(prepared?.dssePaeBase64,prepared?.error||errors.commit);
note('personalSign');
const owner=await checkPersonalStatement(prepared,ask),d=await signedEnvelope(prepared,prepared.dssePaeBase64,state.custody.publicKeyRaw);
journeyStep('owner',{owner,current:privateIdentity()});
note('personalPublish',facts);
const reply=await journeyAsk('publish',{d,ns,did:draft.draftId||null},options);
requireMatch(reply?.published,reply?.error||errors.publish);
recordPersonalCommit(owner,prepared,reply);
if(draft.draftId){
const key=draft.sealed?dk:null;
await journeyAsk('dismiss',{id:draft.draftId,dk:key},draftOptions(key)).catch(e=>console.warn('Draft dismiss warning:',e));
}
note('personalPublished',{...facts,reply});
pushNotification(terms.channel,journeyText(messages.personalNotice,{...facts,reply}));
await refreshScmDrafts({preservePersonalStatus:true});
const listed=await refreshPersonalNamespacePrisms({preserveStatus:true});
if(draft.draftId)for(const card of [...el('scm-personal-drafts-list')?.children??[]])
if((card.querySelector('h4')?.textContent||'').startsWith(draft.draftId+' '))card.remove();
if(!listed.some(x=>x.uri===reply.uri))el('scm-personal-prisms-list')?.prepend(...journeyView(views.published,{item:reply,visibility:vis}));
return reply;
}catch(err){
console.error('Personal publish failed:',err);
note('publishFailed',{error:err.message});
throw err;
}
}
async function stageAsset(path,contentType,bytes,{signer,ready,staged}){
const {limit}=partitionPlan,parts=stageParts(path,bytes,limit),chunks=[],{tool,payloadType,part:kind}=signing.staging,count=parts.length;
for(const [index,data] of parts.entries()){
const at=path+'#'+index;
const reply=await mcpCall('tools/call',{name:tool,arguments:{path,contentType,contentBase64:b64e(data),maxChunkBytes:limit,chunkIndex:index,chunkCount:count}},{requireAuth:true});
const chunk=(reply?.structuredContent||reply)?.chunks?.[0];
journeyStep('chunk',{chunk},at);
const {subject,predicate:part}=preparedStatement({...chunk,payloadType});
journeyStep('part',{part,subject,chunk,path,index,count,...measured(data)});
ready();
const d=await signedEnvelope({payloadType,payloadBase64:chunk.payloadBase64},chunk.dssePaeBase64,signer);
const stored=await journeyWrite('stage',{d}),{path:label,blake3,tagSha256,emissionReceipt,admissionSealSha256}=chunk;
journeyStep('stored',{reply:stored},at);
staged.push({kind,artifactUuid:stored.artifactUuid,predicateSha256:await uorSha256Hex(UOR_TE.encode(canonJsonStr(part))),label,path:label,blake3,tagSha256,emissionReceipt,admissionSealSha256});
chunks.push({tagSha256,blake3});
}
return {contentType,blake3:releaseDigest(bytes),chunks};
}
async function stageRelease({bundle,receipt},version,run,note){
const {signer,ready,staged}=run,{staging}=signing,{sha256,blake3}=receipt.kernel,bytes=b64d(bundle.wasmBase64).length,{manifest}=bundle;
for(const [path,asset] of Object.entries(bundle.assets)){
note('asset',{path});
const file=asset.bodyBase64?b64d(asset.bodyBase64):UOR_TE.encode(asset.bodyText);
journeyStep('asset',{staged:await stageAsset(path,asset.contentType,file,run),expected:receipt.outputs[path]},path);
}
const image=await stageAsset(...staging.bundle,UOR_TE.encode(JSON.stringify(bundle)),run);
journeyStep('bundle',{staged:image,expected:receipt.bundleBlake3});
const blob=await uorSha256Hex(UOR_TE.encode(staging.package+sha256)),tags=image.chunks.map(c=>c.tagSha256);
const wire=await journeyAsk('head',{ks:sha256,kb:blake3,kbb:receipt.bundleBlake3,b:bytes,kc:image.chunks,rt:tags,bt:blob,mk:manifest?.modelKappa||blake3,cmk:manifest?.compressionModelKappa||blake3,v:version});
const prepared=Object.freeze({...wire,payloadType:wire?.payloadType??reviewProtocol.policy.payloadType,paeBase64:wire?.dssePaeBase64??wire?.paeBase64});
journeyStep('headInput',{wire,matching:!wire||!Object.hasOwn(wire,'paeBase64')||wire.paeBase64===prepared.paeBase64});
journeyStep('headReady',{prepared});
const document=preparedStatement(prepared),head=document.predicate;
journeyStep('headStatement',{document,prepared,blob});
const expected={kernelSha256:sha256,kernelBlake3:blake3,kernelBundleBlake3:receipt.bundleBlake3,bytes,version,blobTagSha256:blob,kernelChunks:image.chunks,requiredChunkTags:tags};
journeyStep('head',{expected,head:Object.fromEntries(Object.keys(expected).map(key=>[key,head[key]]))});
ready();
const stored=await journeyAsk('stage',{d:await signedEnvelope(prepared,prepared.paeBase64,signer)}),[kind,path]=staging.head;
staged.unshift({kind,artifactUuid:stored.artifactUuid,predicateSha256:await uorSha256Hex(UOR_TE.encode(canonJsonStr(head))),label:path,path,sha256,blake3,
tagSha256:document.subject[0].digest.sha256,emissionReceipt:head.emissionReceipt,admissionSealSha256:head.admissionSealSha256});
}
async function signAndSubmitDraft(draft){
const selected=structuredClone(draft),note=journeyStatus(el('scm-drafts-status')),{terms,messages}=signing;
try{
await loadExistingCustody();
journeyStep('submitter',{custody:state.custody});
if(draft?.targetLayer===terms.personal)return await signAndPublishPersonalDraft(draft,draft.defaultVisibility||terms.private);
const signer=state.custody.publicKeyRaw;
note('revision');
const live=await journeyAsk('workspace',{},{})||{};
journeyStep('live',{live,draft:selected});
if(draft.bundleRebuild)journeyStep('current',{live,draft:selected});
let operations=Array.isArray(draft.operations)?draft.operations:[];
const model=draft.prismModel;
if(!operations.length&&model){
const prism=model.prism||draft.draftId||terms.name;
operations=[{op:terms.create,prism,uri:model.uri||terms.address+prism,facets:model.facets||{}}];
}
journeyStep('operations',{empty:!operations.length});
if(!draft.bundleRebuild&&draft.expectedRevision&&draft.expectedRevision!==live.revision)reviewRebase(draft,live.revision,await journeyAsk('history',{},{}));
const build=releaseChecks.needsBuild(draft),version=build?draft.targetVersion:live.version,stagedArtifacts=[];
if(!build&&draft.targetVersion)journeyStep('version',{draft,live});
const owner=privateIdentity(),ready=()=>journeyStep('draft',{owner,current:privateIdentity(),state,signer,selected,draft});
journeyStep('account',{owner,state,signer});
const release=build?await reviewHandoff(draft,text=>note('progress',{text})):null;
if(release)assemblyReadback(draft,release);
note('testnet');
operations=await checkedGraphOperations(operations,release);
if(release){
journeyStep('release',{receipt:release.receipt,live,newer:cmpSemver(version,live.version)>0});
await stageRelease(release,version,{signer,ready,staged:stagedArtifacts},note);
}
const vars={expectedRevision:live.revision,summary:draft.summary||journeyText(messages.summary,{draft}),operations,...(stagedArtifacts.length?{stagedArtifacts}:{})};
if(build||draft.targetVersion&&cmpSemver(draft.targetVersion,live.version)>0)vars.targetVersion=version;
note('delta',{draft});
const reviewed=structuredClone(vars),prepared=Object.freeze({...await journeyAsk(vars.targetVersion?'versionedDelta':'delta',vars)});
journeyStep('delta',{prepared});
const intent={route:terms.route,kind:terms.kinds[Number(build)],vars:reviewed,version:live.version,signer:owner,receipt:release?.receipt};
let statement;
const signatureBase64=await proposalReview().authorize(prepared,intent,proposalHead,()=>{ready();return {...intent,vars,signer:privateIdentity()}},(pae,verified)=>{statement=verified;return signPaeB64(pae)});
journeyStep('owner',{owner,current:privateIdentity()});
note('submit');
const {payloadType,payloadBase64}=prepared;
const reply=await journeyWrite('submit',{d:{payloadType,payloadBase64,signatureBase64,publicKeyRaw:signer}},(n,of)=>note('awaitSubmit',{n,of}));
await finishGraphHandoff(draft,statement,reply,owner,release);
note('submitted',{draft,reply});
pushNotification(terms.channel,journeyText(messages.submittedNotice,{draft}));
await loadPlatformData();
return reply;
}catch(err){
note('submitFailed',{error:err.message});
throw err;
}
}
export async function refreshScmDrafts(opts={}){
const note=journeyStatus(el('scm-drafts-status')),list=el('scm-drafts-list'),{terms,views,keep,messages}=signing;
if(!list)return [];
if(!journeyIs(signing.access,state)){
note('draftSignIn');
list.replaceChildren();
return [];
}
try{
const dk=await deriveDraftKey().catch(()=>null);
note('draftQuery');
const result=await journeyAsk('drafts',{dk},draftOptions(dk))||{},all=Array.isArray(result.drafts)?result.drafts:[];
const own=all.filter(d=>d?.targetLayer===terms.personal),drafts=all.filter(d=>d?.targetLayer!==terms.personal),personal=own.length;
const ownList=el('scm-personal-drafts-list'),status=el('scm-personal-status');
journeyStatus(el('scm-scope-personal-btn'))('personalButton',{personal});
if(ownList){
ownList.replaceChildren(...own.flatMap(draft=>journeyView(views.personalDraft,{draft})));
if(personal&&!opts?.preservePersonalStatus&&!keep.some(text=>status?.textContent.includes(text)))journeyStatus(status)('personalReady',{personal});
if(personal&&!drafts.length&&scmNamespaceScope===terms.system)setScmNamespaceScope(terms.personal);
}
note('draftList',{count:drafts.length,personal,result});
list.replaceChildren(...drafts.flatMap(draft=>{
const files=Array.isArray(draft.stagedDraftArtifacts)?draft.stagedDraftArtifacts:[];
return journeyView(views.draft,{draft,files:files.length,complete:files.every(x=>x.complete),build:Boolean(draft.bundleRebuild||files.length),listed:Array.isArray(draft.operations)});
}));
return drafts;
}catch(err){
note('draftsFailed',{error:err.message});
return [];
}
}
