// Install read-only recovery of individually pinned handoff parts.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/records-child.json');
assert.equal(sha(raw),'7db7692b9acdd14fdf912c598bc8ec9fdb2ae268eb878cdc63e35a43157efa94');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rules=source.runtime.services,links=lib.kernel.functions,pin=x=>host.blake3Hex(Buffer.from(canonical(x)));
const slots=[602,629,762,773];
for(const n of slots)assert.equal(links[n].layouts[0],pin(rules[links[n].service]));
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input}),type=$type=>({$type}),len=$length=>({$length});
const get=op('$get'),eq=op('$equal'),all=op('$all'),when=op('$branch'),bind=op('$let');
const keys=$keys=>({$keys}),ge=op('$atLeast'),no=$not=>({$not});
const ui='/artifacts/console-ui-model.json';
function change(model,test,convert){
 let n=0;
 function walk(x){
  if(!x||typeof x!=='object')return x;
  if(test(x)){n++;return convert(x)}
  for(const k of Object.keys(x))x[k]=walk(x[k]);
  return x;
 }
 walk(model);assert.equal(n,1);
}
// No upload effect exists for this operation. Both the planner and the
// independent permission gate bind a single read to the caller's pin.
const tool='prism_workspace_draft',action='resume_artifact';
const req=get(i('request'),'arguments'),mode=all(eq(get(i('request'),'name'),tool),eq(get(req,'action'),action));
const arg=k=>get(i('args'),k),phase=get(i('frame'),'state','phase');
const fields=['draftId','path','chunkIndex','recordUuid'];
const lookup={action:'get_artifact',...Object.fromEntries(fields.map(k=>[k,arg(k)]))};
const isText=v=>all(eq(type(v),'text'),ge(len(v),1));
const valid=all(
 all(eq(len(keys(i('args'))),9),eq(arg('visibility'),'private'),{$prefix:[arg('draftId'),'release-']},eq(len(arg('draftId')),72)),
 all(...['path','contentType','recordUuid','contentBase64'].map(k=>isText(arg(k)))),
 all(ge(52000,len(arg('contentBase64'))),eq(type(arg('chunkIndex')),'integer'),ge(arg('chunkIndex'),0),
   eq(type(arg('chunkCount')),'integer'),{$greater:[arg('chunkCount'),arg('chunkIndex')]}));
const next=when(eq(phase,'start'),{invoke:{name:tool,arguments:lookup},state:{phase:'recovering'}},
 when(eq(phase,'recovering'),{result:get(i('frame'),'reply')},{error:'UNKNOWN_REVISION_STATE'}));
rules['agent.workspace'].output.$first.unshift({$when:[mode,bind(['args',req],when(valid,next,{error:'INVALID_RECOVERY_REQUEST'}))]});
const mayRead=all(all({$prefix:[arg('draftId'),'release-']},eq(len(arg('draftId')),72),isText(arg('path'))),all(eq(arg('visibility'),'private'),eq(len(keys(i('args'))),9),eq(type(arg('chunkIndex')),'integer'),ge(arg('chunkIndex'),0)),all(eq(get(i('frame'),'step'),0),eq(get(i('frame'),'writes'),0),eq(phase,'start')),
 all(eq(get(i('tool'),'name'),tool),eq(len(keys(i('input'))),5),eq(get(i('input'),'action'),'get_artifact')),
 all(...fields.map(k=>eq(get(i('input'),k),arg(k)))),
 eq(get(i('plan'),'state','phase'),'recovering'),eq(len(keys(get(i('plan'),'state'))),1),
 {$project:['syntax.revisionUuid',arg('recordUuid')]},{$project:['syntax.revisionUuid',{$slice:[arg('draftId'),8,72]}]});

rules['agent.permit'].output.$let.at(-1).$first.splice(1,0,{$when:[mode,when(mayRead,{channel:'open'},{error:'WORKSPACE_CALL_DENIED'})]});
// Exclude recovery from the older revision writer's permit.
const revision=rules['agent.permit'].output.$let.at(-1).$first[3].$when;
assert.equal(revision[1].$project[0],'agent.revisionAccess');
revision[0].$all.push(no(eq(arg('action'),action)));
// Derive the evidence from the envelope and authenticated account.
change(rules['response.open'],x=>x.found===true&&!!x.contentBase64,x=>({...x,
 sealed:all(eq(get(i('first'),'sealed'),true),eq(get(i('first'),'owner'),{$context:'edge.lookupUri'})),
 durable:get(i('first'),'durable'),visibility:get(i('first'),'visibility')}));
// One shared receipt contract. Only the two adapters consume it.
const moduleRule=rules['compiler.driverModule'].output.$let;
const criteria=[
 ...Object.entries({found:true,sealed:true,durable:true,visibility:'private'}).map(([field,value])=>({field,value})),
 ...['draftId','path','contentType','chunkIndex','chunkCount','contentBase64'].map(field=>({field,record:1,key:field})),
 {field:'rekorUuid',record:1,key:'recordUuid'}
];
const program={name:'recoveredPrivatePart',arity:2,rows:[{operation:'receipt',value:criteria}],output:0,effect:false};
moduleRule[6][1].$reduce.from=when({$any:['browserBindings','issuerBindings'].map(k=>eq(i('section'),k))},
 {$append:[i('catalog'),{$data:program}]},i('catalog'));
const draft=source.models['/mcp-manifest.json'].tools.find(x=>x.name===tool);
draft.description+=' To recover a confirmed private part, resend its exact upload arguments with action resume_artifact and recordUuid. The read fails closed without writing. Compare the returned digest and byte count to the reviewed chunk.';
const schema=draft.inputSchema;
schema.properties.action.enum.push(action);
schema.allOf.push({if:{properties:{action:{const:action}},required:['action']},then:{
 required:[...fields,'visibility','contentType','chunkCount','contentBase64'],maxProperties:9,properties:{
 visibility:{const:'private'},draftId:{pattern:'^release-[0-9a-f]{64}$'},recordUuid:{pattern:'^[0-9a-f]{64,128}$'},
 chunkIndex:{type:'integer',minimum:0},chunkCount:{type:'integer',minimum:1},contentBase64:{minLength:1,maxLength:52000}}}});
const model=source.models[ui];
const flow=model.interactionFlows.workspace.steps[0];
assert.equal(flow.service,'workspace.edit');
flow.args.push({field:'workspace-recovery',fallback:''});
model.elementBindings['workspace-recovery']={...model.elementBindings['workspace-operations'],opm:'ResumeUpload->PrivateReceipt'};
change(model.document,x=>x.children?.some?.(c=>c?.attributes?.id==='workspace-handoff'),x=>{
 const control='workspace-recovery';
 x.children.splice(-1,0,{element:'label',attributes:{},children:['Upload receipts (optional)',{
   element:'input',attributes:{id:control,type:'text',autocomplete:'off',placeholder:'Keep this reference if interrupted',maxlength:'40000'},control,void:true}]});
 return x;
});
function replace(list,n,from,to){
 assert.equal(list[n].split(from).length,2,from);
 list[n]=list[n].replace(from,()=>to);
}
const ctl=(a,b)=>replace(lib.drivers.controller,4,a,b);
const edge=(a,b)=>replace(lib.drivers.edgeHost,3,a,b);
const line='reply=payload.result?.structuredContent;';
edge(line,line+"\n    if(channel==='open'&&fields.action==='resume_artifact'&&(payload.result?.isError||!recoveredPrivatePart(reply,fields)))return fail('PRIVATE_RECOVERY_MISMATCH');");
ctl('field,summary,operationsText,nextState){','field,summary,operationsText,nextState,recoveryText){');
ctl('const request=canonJsonStr({expectedSource,checkpointBlake3,summary,operations});',`const recovery=recoveryText.trim();
const request=canonJsonStr({expectedSource,checkpointBlake3,summary,operations,recovery});`);
ctl('checkPrivatePlan(p,plan,summary,operations);','checkPrivatePlan(p,plan,summary,operations);\nconst pins=resumePins(recovery,plan);');
ctl('const display={summary,operations,edits:', 'const display={summary,operations,recoverParts:pins.length,edits:');
ctl('const result=await saveHandoff(p,plan,summary,operations,status);',`const result=await saveHandoff(p,structuredClone(plan),summary,operations,status,recovery);
el('workspace-recovery').value='';`);
ctl('async function saveHandoff(preview,plan,summary,operations,status){',`function resumePins(text,plan){
if(!text)return [];
const[id,...pins]=text.split('@');
requireMatch(id===plan.finish.arguments.draftId&&pins.length>0&&pins.length<=plan.uploads.length&&new Set(pins).size===pins.length&&
pins.every((pin,n)=>/^[a-f0-9]{64,128}$/.test(pin)||pin==='?'&&n===pins.length-1),'Upload receipts do not match this draft.');
return pins;
}
async function saveHandoff(preview,plan,summary,operations,status,recovery=''){
const pins=resumePins(recovery,plan),journal=el('workspace-recovery');`);
const text=lib.drivers.controller[4],start=text.indexOf('const a=call.arguments,r=await draftRequest(call);');
assert.ok(start>0);
ctl(text.slice(start,text.indexOf('part.recordUuid=r.rekorUuid;',start)),`const a=call.arguments,part=files.get(a.path).chunks[a.chunkIndex];
let r,pin=pins[index];
if(pin){
if(pin==='?'){
const found=await draftRequest({name:call.name,arguments:{action:'get_artifact',draftId:a.draftId,path:a.path,chunkIndex:a.chunkIndex}});
pin=found.rekorUuid;
requireMatch(/^[a-f0-9]{64,128}$/.test(pin),'Waiting for the last private receipt.');
}
const args={...a,action:'resume_artifact',recordUuid:pin};
r=await draftRequest({name:call.name,arguments:args});
requireMatch(recoveredPrivatePart(r,args),'Private recovery mismatch.');
}else{
pins[index]='?';
journal.value=[header.draftId,...pins].join('@');
r=await draftRequest(call);
requireMatch(committedPrivatePart(r,a),'Private upload was not confirmed.');
}
requireMatch(!part.recordUuid&&confirmedBytes(r,part)&&/^[a-f0-9]{64,128}$/.test(r.rekorUuid),'Private part receipt mismatch.');
pins[index]=r.rekorUuid;
journal.value=[header.draftId,...pins].join('@');
`);
for(const n of slots){
 const fn=links[n];fn.layouts=[pin(rules[fn.service])];console.log(n,fn.service,fn.layouts[0]);
}
if(process.argv.includes('--compile')){
 await (await import('../tests/decision-compile.mjs')).compile(parent,source,lib.kernel,slots);
 process.exit(process.exitCode??0);
}
source.library='blake3:'+host.blake3Hex(pack(lib));
const inputs=new Map([[sourcePath,{body:pack(source)}],[library,{body:pack(lib)}]]);
if(process.argv.includes('--check-inputs')){
 const saved=JSON.parse(readFileSync('build/recovery-seed.json'));
 for(const [path,{body}] of inputs)assert.equal(sha(saved.assets[path].bodyText),sha(body));
 console.log('Matched installed source and runtime library');
 process.exit(0);
}
async function build(doc,assets=inputs){
 const run=await boot(host,Buffer.from(doc.wasmBase64,'base64'),assets);
 const response=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 if(response.isError)throw Error(JSON.stringify(response.structuredContent).slice(0,310));
 const {bundle,releaseReady}=response.structuredContent;
 assert.equal(releaseReady,false);
 assert.equal(sha(bundle.assets[sourcePath].bodyText),sha(assets.get(sourcePath).body));
 assert.equal(sha(bundle.assets[library].bodyText),sha(assets.get(library).body));
 console.log('Generated',sha(pack(bundle)),bundle.manifest.sha256,pack(bundle).length);
 return bundle;
}
const first=await build(parent);
globalThis.gc?.();
const seed=await build(first);
assert.equal(first.manifest.sha256,seed.manifest.sha256);
assert.ok(seed.assets['/manager-app.js'].bodyText.includes('function recoveredPrivatePart('));
assert.ok(pack(seed).length<8388608);
writeFileSync('build/recovery-seed.json',pack(seed));
