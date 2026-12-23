// Compare the model-driven release handoff review with the reviewed code it
// replaces. Both published consoles get the same valid records and the same
// altered ones, and must accept, refuse and send exactly the same things.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const portable=process.argv.includes('--portable'),engine=portable?'portable':'native';
// The review code is the same JavaScript on both engines. The portable run
// checks the policy edit, the valid journeys and the limits again.
const full=!portable;
const sha=x=>createHash('sha256').update(x).digest('hex'),clone=structuredClone;
const read=name=>JSON.parse(fs.readFileSync('build/'+name+'.json'));
const name=process.argv.includes('--studio')?'lexical':'handoff-review';
const priorRaw=fs.readFileSync('build/draft-signing.json'),image=read(name);
assert.equal(sha(priorRaw),'663412174e1e19c1db38825b7628ac9345ee9972c15fc28dc45998503ea5db73');
if(name==='lexical')assert.equal(sha(JSON.stringify(image)),'4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc');
const prior=JSON.parse(priorRaw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
const start=async bundle=>{
 const d=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 return boot(host,d.wasmBytes,d.assets,portable);
};
const run=await start(image),expectedSource=image.manifest.sourceBlake3;
const compile=async context=>{const r=await run({action:'rebuild_workspace',context});if(r.isError)throw Error(r.structuredContent.code);return r.structuredContent};
const digest=bytes=>'blake3:'+host.blake3Hex(bytes),b64=bytes=>Buffer.from(bytes).toString('base64');

// The installed compiler reproduces its own image.
const same=(await compile({expectedSource,view:'bundle'})).bundle;
assert.equal(sha(JSON.stringify(same)),sha(fs.readFileSync('build/'+name+'.json')));

// 1. The policy is edited through Prism, within its bounds only.
const edit={op:'setReviewPartLimit',value:30000};
const {bundle:child,releaseReady,checkpoint}=await compile({expectedSource,view:'bundle',edits:[edit]});
assert.equal(releaseReady,false);assert.deepEqual(checkpoint.operations,[edit]);
const childRaw=JSON.stringify(child);
fs.writeFileSync('build/'+name+'-'+engine+'.json',childRaw);
const childSource=JSON.parse(child.assets[sourcePath].bodyText);
assert.equal(childSource.runtime.handoffReview.limits.partBytes,30000);
const refusedEdits=[];
for(const change of [1023,38501,0,-1,1.5,'30000',null,true,{},[]].map(value=>({...edit,value})).concat([{...edit,path:'/x'},{...edit,control:'plan'}])){
 const r=await run({action:'rebuild_workspace',context:{expectedSource,view:'edit',edits:[change]}});
 assert.ok(r.isError,JSON.stringify(change));refusedEdits.push(r.structuredContent.code);
}
for(const value of [1024,38499])await compile({expectedSource,view:'edit',edits:[{...edit,value}]});

// 2. Take the review code out of each published console, with everything it
// calls. Only the network, the screen and the account key are replaced.
const roots=['checkPrivatePlan','resumePins','saveHandoff','loadHandoffFile','reviewHandoff','displayHandoff','checkedGraphOperations','preparedStatement','checkedReviewStatement'];
const stubs=['el','gql','mcpCall','deriveDraftKey','rebuildWorkspace','config'];
function consoleOf(bundle){
 const script=bundle.assets['/manager-app.js'].bodyText,declared=new Map(),used=new Set();
 for(const node of parse(script,{ecmaVersion:'latest',sourceType:'module'}).body){
  const item=node.type==='ExportNamedDeclaration'?node.declaration:node;
  if(item?.type==='FunctionDeclaration')declared.set(item.id.name,item);
  else if(item?.type==='VariableDeclaration')for(const d of item.declarations)if(d.id.type==='Identifier')declared.set(d.id.name,item);
 }
 const visit=node=>{
  if(Array.isArray(node))return node.forEach(visit);
  if(!node||typeof node.type!=='string')return;
  if(node.type==='Identifier'){const item=declared.get(node.name);if(item&&!stubs.includes(node.name)&&!used.has(item)){used.add(item);visit(item)}return}
  for(const [key,value] of Object.entries(node)){
   if((node.type==='MemberExpression'&&key==='property'||node.type==='Property'&&key==='key')&&!node.computed)continue;
   if(value&&typeof value==='object')visit(value);
  }
 };
 visit(roots.map(name=>({type:'Identifier',name})));
 return [...used].sort((a,b)=>a.start-b.start).map(n=>script.slice(n.start,n.end)).join('\n');
}
const build=source=>{
 const make=new Function(...stubs,source+'\nreturn {'+roots.join(',')+'};');
 return world=>make(...stubs.map(name=>world[name]));
};
const constant=(text,name)=>{const n=parse(text,{ecmaVersion:'latest',sourceType:'module'}).body.find(n=>n.type==='VariableDeclaration'&&n.declarations[0].id.name===name);return [n,n&&text.slice(n.declarations[0].init.start,n.declarations[0].init.end)]};
const app=image.assets['/manager-app.js'].bodyText;
const testnet=JSON.parse(constant(app,'testnetReview')[1]),protocol=JSON.parse(constant(app,'reviewProtocol')[1]);
assert.equal(constant(prior.assets['/manager-app.js'].bodyText,'testnetReview')[1],constant(app,'testnetReview')[1]);
// A small inventory stands in for the 53 real cases. #30 uses the real reply.
const kappa=v=>digest(Buffer.from(canonical(v))),inventory=['a','b','c'].map(id=>({id,caseKappa:kappa(id)}));
const small={...testnet,policy:{...testnet.policy,cases:2,definitions:kappa(inventory.slice(0,-1).map(r=>r.caseKappa))},expected:{...testnet.expected,batteryRevision:kappa(inventory)}};
const shrink=text=>{const [,value]=constant(text,'testnetReview');assert.equal(text.split(value).length,2);return text.replace(value,()=>JSON.stringify(small))};
const before=build(shrink(consoleOf(prior))),text=shrink(consoleOf(image)),after=build(text);
const model=JSON.parse(image.assets[sourcePath].bodyText).runtime.handoffReview;
const steps=Object.fromEntries(Object.entries(model.steps).map(([name,text])=>[name,text.split('|')]));

// 3. Build one valid record set. The plan is real; every generated file is cut
// to a few small parts so that thousands of altered records can be checked.
const operations=[{op:'record_otel_signal',prism:'otel',payload:{prism:'console-ui',severity:'INFO',summary:'Handoff comparison'}}],summary='Compare the handoff review';
const context={expectedSource,edits:[edit]},{bundle,...receipt}=await compile({...context,view:'bundle'});
const plan=await compile({...context,view:'handoff',operations,summary,includeUploads:true});
const parsedSource=JSON.parse(bundle.assets[sourcePath].bodyText),handoff=parsedSource.graph.handoff,contracts=parsedSource.graph.authoring.contracts;
const header=plan.finish.arguments,uploads=[],uploadRecords=[],revision=handoff.files.find(f=>f.role==='revision').path,assets={};
for(const file of header.artifactManifest){
 const size=file.path===revision?file.rawBytes:1000,own=plan.uploads.filter(u=>u.arguments.path===file.path);
 const bytes=file.path===revision?Buffer.concat(own.map(u=>Buffer.from(u.arguments.contentBase64,'base64'))):Buffer.alloc(size,file.path);
 const step=Math.ceil(bytes.length/3),parts=[0,1,2].map(i=>bytes.subarray(i*step,(i+1)*step));
 Object.assign(file,{rawBytes:bytes.length,blake3:digest(bytes),chunkCount:3,chunks:parts.map((p,chunkIndex)=>({chunkIndex,rawBytes:p.length,blake3:digest(p)}))});
 if(file.path!==revision){receipt.outputs[file.path]=file.blake3;assets[file.path]={...bundle.assets[file.path],bodyText:undefined,bodyBase64:b64(bytes)}}
 for(const [i,p] of parts.entries()){
  uploads.push({...own[0],arguments:{...own[0].arguments,chunkIndex:i,chunkCount:3,contentBase64:b64(p)}});
  const inputs={header,file,chunk:file.chunks[i]};
  uploadRecords.push(Object.fromEntries(Object.entries(contracts).filter(([,s])=>s.type==='record').map(([name,s])=>[name,Object.fromEntries(s.columns.map(({record,field})=>[field,inputs[record][field]]))])));
 }
}
assets[testnet.contract.catalog]={bodyText:JSON.stringify({standards:[1,2].map(i=>({id:'s'+i,validatorIntegrity:'sha256-'+i,authority:'uor://authority/'+i}))})};
Object.assign(plan,{uploads,uploadRecords,uploadCount:uploads.length});
const preview={result:{checkpoint:receipt.checkpoint,checkpointBlake3:receipt.checkpointBlake3},receipt,handoff,contracts};
assert.equal(header.artifactManifest.find(f=>f.path===revision).blake3,receipt.checkpointBlake3);
const receiptId=n=>String(n).padStart(80,'0');
const stored=uploads.map(({arguments:{action,contentBase64,...a}},n)=>{const part=header.artifactManifest.find(f=>f.path===a.path).chunks[a.chunkIndex];
 return {...a,...part,sealed:true,durable:true,contentBase64,rekorUuid:receiptId(n+1)}});
const saved={stored:true,sealed:true,durable:true,draftId:header.draftId,targetLayer:'system',visibility:'private',rekorUuid:receiptId(900)};
const draft={...clone(header),targetLayer:'system',durable:true,sealed:true,stagedDraftArtifacts:header.artifactManifest.slice(0,2).map(f=>({path:f.path}))};
let pinIndex=0;for(const f of draft.artifactManifest)for(const c of f.chunks)c.recordUuid=receiptId(++pinIndex);
const {uploads:_u,uploadRecords:_r,...reviewedPlan}=plan;
const graph={sourceBlake3:expectedSource,parentRevision:header.expectedRevision,graph:{handoff}};
const workspace={workspace:{version:header.targetVersion,revision:header.expectedRevision}};
const release={receipt:{...receipt,releaseReady:true},bundle:{assets},plan:reviewedPlan,checkpoint:receipt.checkpoint};
const pathOf=(o,p)=>p.split('.').reduce((v,k)=>v?.[k],o),project=(o,m)=>Object.fromEntries(Object.entries(m).map(([k,p])=>[k,pathOf(o,p)]));
const c=testnet.contract,links=project(release,c.links),subject=Object.fromEntries(c.identity.map(k=>[k,project(release.receipt,c.revision)[k]]));
const verified=batch=>{
 const reply={...small.expected,...links,...subject,releaseReady:true,operationsKappa:kappa(batch),plantedDefectInventory:inventory};
 const standards={...c.standards,...subject,verifiedCount:2,verifications:JSON.parse(assets[c.catalog].bodyText).standards.map(({id,...s})=>({standardId:id,...s,...c.verification.fields,passedChecks:3,negativeChecks:2}))};
 reply.standards=standards;
 reply.replay={...c.replay,standardsBlake3:kappa(standards),graphBlake3:kappa(Object.fromEntries(small.graphFields.map(k=>[k,reply[k]])))};
 return reply;
};
const candidate={candidateUuid:receiptId(7),releaseKappa:receipt.bundleBlake3,candidateRevision:header.candidateRevision,targetVersion:header.targetVersion,expectedRevision:header.expectedRevision};
const statement=(kind,value)=>{
 const rule=protocol.actions[kind],predicate=Object.fromEntries(Object.entries(rule.fields).map(([k,s])=>[k,typeof s==='string'?s:value[s.from]])),{namespace}=protocol;
 return {_type:protocol.envelope,subject:[{name:namespace,digest:{sha256:sha(namespace+protocol.suffix)}},{name:namespace+rule.path+value.candidateUuid,digest:{sha256:sha(canonical(predicate))}}],predicateType:rule.predicateType,predicate};
};
const type='application/vnd.in-toto+json';
const prepared=s=>{const p=Buffer.from(JSON.stringify(s));return {payloadType:type,payloadBase64:b64(p),paeBase64:b64(Buffer.concat([Buffer.from('DSSEv1 '+type.length+' '+type+' '+p.length+' '),p]))}};

// Everything a run reads. An altered record changes one value in it.
const facts={preview,plan,summary,operations,recovery:'',key:'k',stored,saved,draft,file:draft.artifactManifest[0],graph,workspace,reviewedPlan,receipt,assets,release,reply:verified(operations),
 config:{testnet:small.policy,releaseMeta:{specVersion:small.expected.specVersion}},candidate,approval:prepared(statement('approval',candidate)),promotion:prepared(statement('promotion',candidate)),kind:'approval'};
async function observe(build,facts,journey){
 const f=clone(facts),sent=[],screen={'workspace-recovery':{value:''}},status={textContent:''},shown=[];
 const ok=structuredContent=>({structuredContent});
 const world={el:id=>screen[id],config:f.config,deriveDraftKey:async()=>f.key,gql:async()=>f.workspace,
  rebuildWorkspace:async()=>({bundle:{assets:f.assets},receipt:f.receipt}),
  mcpCall:async(method,{name,arguments:a},options)=>{
   sent.push(sha(JSON.stringify([method,name,a,options,screen['workspace-recovery'].value])));
   if(name==='prism_verify_testnet'){const {isError=false,...reply}=f.reply??{};return {isError,...f.reply===null||f.reply===undefined?{}:ok(reply)}}
   if(name==='prism_compile')return ok(a.context.view==='graph'?f.graph:f.reviewedPlan);
   if(a.action==='put')return ok(f.saved);
   const row=f.stored.find(r=>r?.path===a.path&&r.chunkIndex===a.chunkIndex)??f.stored[plan.uploads.findIndex(u=>u.arguments.path===a.path&&u.arguments.chunkIndex===a.chunkIndex)];
   return ok(row&&{...row,...(a.action==='put_artifact'?{stored:row.stored??true}:{found:row.found??true})});
  }};
 let out;
 try{
  const api=build(world);
  const value=await {
   load:()=>api.loadHandoffFile(f.draft,f.file),
   save:()=>api.saveHandoff(f.preview,f.plan,f.summary,f.operations,status,f.recovery),
   review:()=>api.reviewHandoff(f.draft,m=>shown.push(m)),
   display:async()=>{const button={disabled:false};await api.displayHandoff(f.draft,button,status);assert.equal(button.disabled,false);return status.textContent},
   graph:()=>api.checkedGraphOperations(f.operations),
   release:()=>api.checkedGraphOperations(f.operations,f.release),
   sign:()=>api.checkedReviewStatement(f[f.kind],f.candidate,f.kind)
  }[journey]();
  out={value:sha(JSON.stringify(value??null))};
 }catch(error){out={error:error.message}}
 return {...out,sent,journal:screen['workspace-recovery'].value,shown:shown.length?sha(shown.join('\n')):null};
}
// Each path once per array shape: the first and the last entry.
function* places(value,path=[]){
 if(path.length)yield path;
 if(!value||typeof value!=='object')return;
 const keys=Array.isArray(value)?[...new Set([0,value.length-1])].filter(i=>i>=0&&i<value.length):Object.keys(value);
 for(const key of keys)yield* places(value[key],[...path,key]);
}
const variants=v=>[undefined,null,typeof v==='string'?(v.length>8?v.slice(0,-1)+(v.endsWith('A')?'B':'A'):v+'x'):typeof v==='number'?v+1:typeof v==='boolean'?!v:Array.isArray(v)?[...v,...v.slice(0,1)]:{},
 ...(typeof v==='number'?[String(v),0,-1,v-1]:[]),...(typeof v==='string'?['',7]:[]),...(Array.isArray(v)?[v.slice(0,-1),[...v].reverse()]:[]),...(typeof v==='boolean'?[1,'true']:[])];
const altered=(facts,path,value)=>{
 const next={...facts};let at=next;
 for(const [i,key] of path.entries()){
  if(i===path.length-1){if(value===undefined&&!Array.isArray(at))delete at[key];else at[key]=value;break}
  at[key]=Array.isArray(at[key])?[...at[key]]:{...at[key]};at=at[key];
 }
 return next;
};
const totals={same:0,accepted:0,refused:0,otherWords:[]},samples=Object.fromEntries(Object.keys(steps).map(s=>[s,[]]));
async function compare(facts,journey,name){
 const [a,b]=[await observe(before,facts,journey),await observe(after,facts,journey)];
 const label=journey+' · '+name;
 assert.deepEqual([b.value,b.sent,b.journal,b.shown,b.error!==undefined],[a.value,a.sent,a.journal,a.shown,a.error!==undefined],label+' · '+a.error+' · '+b.error);
 // A record that the old code could not even read may stop it with an engine
 // message. Both still refuse; the list below names every such case.
 if(a.error!==b.error)totals.otherWords.push([label,a.error,b.error]);
 if(b.error!==undefined)for(const [step,[error]] of Object.entries(steps))
  if((b.error===error||error.endsWith(' ')&&b.error.startsWith(error))&&samples[step].length<600)samples[step].push({facts,journey});

 totals.same++;totals[a.error===undefined?'accepted':'refused']++;
 return b;
}
const journeys={load:['file','stored'],save:['preview','plan','summary','operations','stored','saved','key'],review:['draft','graph','workspace','reviewedPlan','receipt','stored','key'],
 graph:['operations','reply','config'],release:['release','reply','config'],sign:['candidate','approval']};
const skip=new Set(['reviewedPlan.finish.arguments.artifactManifest']);
for(const [journey,roots_] of Object.entries(journeys)){
 const base=await compare(facts,journey,'valid');
 assert.equal(base.error,undefined,journey+' '+base.error);
 if(full)for(const root of roots_)for(const path of places(facts[root],[root])){
  const v=path.reduce((o,k)=>o[k],facts);
  if(typeof v==='object'&&v&&path.length>9)continue;
  for(const value of variants(v))await compare(altered(facts,path,value),journey,path.join('.')+' = '+JSON.stringify(value)?.slice(0,40));
 }
 console.log(engine,journey,totals.same,'compared');
}
for(const kind of ['promotion','constructor','rejection','',null])await compare({...facts,kind,constructor:facts.approval,rejection:facts.approval},'sign','kind '+kind);
await compare({...facts,approval:facts.promotion},'sign','another action');
const pins=stored.map(r=>r.rekorUuid),id=header.draftId;
for(const recovery of [[id,pins[0]],[id,...pins],[id,pins[0],'?'],[id,'?'],[id,'?',pins[1]],[id],[id,pins[0],pins[0]],[id,...pins,receiptId(99)],[id,pins[0].slice(0,63)],[id,'z'.repeat(80)],[id,pins[1]],['other',pins[0]],[id,pins[0].toUpperCase()+'A'],[id,'a'.repeat(129)],[id,'']])
 await compare({...facts,recovery:recovery.join('@')},'save','recovery '+recovery.length);
for(const change of [f=>f,f=>({...f,receipt:{...f.receipt,releaseReady:true}}),f=>({...f,key:''}),f=>({...f,draft:{...f.draft,sealed:false}})])await compare(change(facts),'display','screen');
// Records that agree with each other and are still wrong.
const other=digest(Buffer.from('another file')),[first]=header.artifactManifest,generated=header.artifactManifest.find(f=>f.path!==revision);
const at=(o,...steps)=>steps.reduce((f,[path,value])=>altered(f,path.split('/'),value),o),slot=header.artifactManifest.indexOf(generated);
await compare({...at(facts,['plan/finish/arguments/artifactManifest/'+slot+'/blake3',other]),preview:{...preview,receipt:{...receipt,outputs:{...receipt.outputs,[generated.path]:other}}}},'save','whole file digest');
for(const [key,value] of [['bodyBase64',b64(Buffer.alloc(1000,'other'))],['bodyBase64',b64(Buffer.alloc(999,generated.path))],['contentType','text/plain']])
 await compare(altered(facts,['assets',generated.path,key],value),'review','rebuilt file '+key);
await compare(at(facts,['plan/uploads',[...uploads,uploads[0]]],['plan/uploadRecords',[...uploadRecords,uploadRecords[0]]],['plan/uploadCount',uploads.length+1]),'save','one more upload');
await compare({...at(facts,['stored/0/rekorUuid','pending']),recovery:id+'@?'},'save','receipt not indexed yet');
for(const size of [8388608,8388609])await compare(at(facts,['file/rawBytes',size]),'load','file size '+size);
for(const parts of [8192,8193])await compare(at(facts,['file/chunkCount',parts],['file/chunks',Array.from({length:parts},(_,chunkIndex)=>({...first.chunks[0],chunkIndex}))]),'load','parts '+parts);
// The Testnet reply with its own digests recomputed after each change.
const seal=change=>{const reply=clone(facts.reply);change(reply);reply.replay.standardsBlake3=kappa(reply.standards??null);
 reply.replay.graphBlake3=kappa(Object.fromEntries(small.graphFields.map(k=>[k,reply[k]])));return {...facts,reply}};
for(const path of places(facts.reply.standards))for(const value of variants(path.reduce((o,k)=>o[k],facts.reply.standards)))
 await compare(seal(reply=>{reply.standards=altered(reply.standards,path,value)}),'release','sealed standards '+path.join('.'));
await compare(seal(reply=>{delete reply.standards}),'release','sealed reply without standards');
await compare({...facts,reply:{...facts.reply,isError:true}},'graph','reply marked failed');
await compare({...facts,operations:[...operations,{op:'record_otel_signal',prism:'testnet',payload:{}}]},'graph','supplied telemetry');
await compare({...facts,reply:{isError:true}},'graph','failed verification');
console.log(engine,JSON.stringify({compared:totals.same,accepted:totals.accepted,refused:totals.refused,otherWords:totals.otherWords.length}));
for(const row of totals.otherWords.slice(0,40))console.log('  ',...row);
const repeated=[];let decided=0;
if(full){
const missed=Object.keys(samples).filter(step=>!samples[step].length);
// The loop above it gives every part a receipt or stops, so this last check
// can never fail. The code that it replaces had the same one.
assert.deepEqual(missed,['complete'],'Rules that no altered record reached');

// 4. The model decides. Take one rule out and a record that it refused gets
// further than before. A rule with no such record repeats another check.
const inline=JSON.stringify(model);assert.equal(text.split(inline).length,2);
const policy=change=>{const next=clone(model);change(next);return build(text.replace(inline,()=>JSON.stringify(next)))};
for(const [step,[,...rules]] of Object.entries(steps))for(const [i,rule] of rules.entries()){
 const without=policy(m=>{m.steps[step]=steps[step].toSpliced(i+1,1).join('|')});
 let moved=false;
 for(const {facts,journey} of rules.length>1?samples[step]:[]){
  const [a,b]=[await observe(after,facts,journey),await observe(without,facts,journey)];
  if(a.error!==b.error){moved=true;break}
 }
 if(rules.length===1||moved)decided++;else repeated.push(step+': '+rule);
}
// An unknown test, an unknown model and an empty step all refuse.
for(const change of [m=>{m.steps.files='x'},m=>{m.steps.files='x|nearly paths expected'},m=>{m.steps.files='x|model toString paths'},m=>{m.steps.files='x|same paths expected extra'}])
 assert.notEqual((await observe(policy(change),facts,'save')).error,undefined);

}

// 5. The edited limit reaches the published reader.
const limited=build(shrink(consoleOf(child)));
const sized=async(api,size)=>{
 const bytes=Buffer.alloc(size,1),blake3=digest(bytes),chunk={chunkIndex:0,rawBytes:size,blake3},file={path:'/x',contentType:'text/plain',rawBytes:size,chunkCount:1,blake3,chunks:[chunk]};
 const row={found:true,sealed:true,durable:true,visibility:'private',draftId:'d',path:'/x',contentType:'text/plain',chunkCount:1,...chunk,contentBase64:b64(bytes),rekorUuid:receiptId(1)};
 try{return (await api({deriveDraftKey:async()=>'k',mcpCall:async()=>({structuredContent:row})}).loadHandoffFile({draftId:'d'},file)).length}catch(error){return error.message}
};
const limits={installed:[38500,38501],edited:[30000,30001]};
for(const api of [before,after])assert.deepEqual([await sized(api,38500),await sized(api,38501)],[38500,'Invalid part inventory.']);
assert.deepEqual([await sized(limited,30000),await sized(limited,30001)],[30000,'Invalid part inventory.']);
const report={type:'prism.handoff-review.comparison.v1',engine,prior:sha(priorRaw),image:sha(fs.readFileSync('build/'+name+'.json')),edited:sha(childRaw),
 refusedEdits,comparison:full?'every record':'valid records and stated cases',compared:totals.same,accepted:totals.accepted,refused:totals.refused,refusedInOtherWords:totals.otherWords.length,
 rules:full?{deciding:decided,repeatedElsewhere:repeated}:undefined,limits};
if(process.argv.includes('--update'))fs.writeFileSync('../../docs/evidence/'+name+'-'+engine+'.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,1));
