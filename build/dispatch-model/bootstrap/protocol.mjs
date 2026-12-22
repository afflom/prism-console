// Compile the Testnet contract from the model that also generates the kernel.
// The compiled expectations constrain observations. They cannot issue evidence.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
const {source,controller,edge,rules,change,finish}=await installation('sealed','protocol',
 '38afb2237c9180d388d22642cb6a154b19bcfe4a672283ead087cf60d205cec5',[572,589,590,798,799]);
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input});
const get=op('$get'),item=op('$item'),eq=op('$equal'),join=op('$join'),withFields=op('$with');
const digest=value=>join('blake3:',{$blake3:{$canonical:value}});
const rule=name=>get(i('root'),'runtime','services',name,'output');
const guard=rules['compiler.editOne'].output.$branch[2].$let[0][1].$branch[2].$branch[0].$all[1].$any;
for(const name of ['testnet.inventory','testnet.report','testnet.operationDigest','compiler.testnetPolicy',
 'compiler.edgeHost','compiler.manifestDocuments','agent.testRevision','agent.testPermit','agent.revisionAccess'])
 guard.push(eq(get(i('edit'),'service'),name));
source.graph.authoring.verification={
 signal:{op:'record_otel_signal',prism:'otel',payload:{prism:'testnet',severity:'INFO'}},
 telemetry:['specVersion','admissionKernelVersion','allPassed','userAdmissible','userContradictions','orphans',
   'plantedDefectsCaught','plantedDefectsTotal','batteryRevision','ruleTableKappa','ruleTableRankCount','closureGates','operationsKappa'],
 revision:{bundleBlake3:'bundleBlake3',sourceBlake3:'sourceBlake3',kernelSha256:'kernel.sha256',
  reviewSubjectBlake3:'reviewSubjectBlake3',expectedSource:'baseSource',checkpointBlake3:'checkpointBlake3'},
 identity:['bundleBlake3','sourceBlake3','kernelSha256','reviewSubjectBlake3'],
 replay:{evaluators:['installed','candidate'],matched:true},
 links:{checkpointBlake3:'receipt.checkpointBlake3',parentRevision:'receipt.parentRevision',modelKappa:'receipt.app.modelKappa',
   ruleTableKappa:'plan.binding.ruleTableKappa',specVersion:'plan.binding.targetVersion'},
 catalog:'/artifacts/standards-catalog.json',
 standards:{allPassed:true,failedChecks:0,independent:true,contradictions:[]},
 verification:{allPassed:true,failedChecks:0},
 verified:{standardsVerified:'allPassed',standardsVerifiedCount:'verifiedCount',standardsFailed:'failedChecks'},
 release:{kernelSha256:'kernel.sha256',kernelBundleBlake3:'bundleBlake3'}
};
const trials=get(rule('testnet.inventory'),'$cases');
const reportRows=get(item(get(rule('testnet.report'),'$let'),1),'$let');
const policy=i('testPolicy'),report=i('reportShape'),event=get(report,'cloudEvent');
const specVersion=get(i('root'),'version'),cases=get(policy,'cases'),batteryRevision=i('batteryHash');
const eventData={specVersion,allPassed:true,plantedDefectsCaught:cases,plantedDefectsTotal:cases,
 ruleTableRankCount:get(policy,'ranks'),closureGates:get(policy,'closureGates'),batteryRevision};
const checks={$let:[
 ['testPolicy',i('policy')],
 ['reportShape',item(reportRows,8)],
 ['inventoryRows',{$map:{from:trials,as:'probe',where:true,select:{id:get(i('probe'),'id'),caseKappa:digest(i('probe')),caught:true}}}],
 ['batteryHash',digest({$append:[i('inventoryRows'),{
   id:get(item(get(item(item(reportRows,3),1),'$append'),1),'id'),tested:0,caught:0}]})],
 {contract:get(i('graph'),'authoring','verification'),policy,
  graphFields:{$keys:report},
  expected:{type:get(report,'type'),admissionKernelVersion:get(policy,'kernelVersion'),
    ...eventData,ruleTableKappa:get(policy,'ruleTableKappa'),journeyExecution:get(report,'journeyExecution'),
    userOperationsEvaluated:true,userAdmissible:true,userContradictions:[],orphans:0,
    cloudEvent:{specversion:get(event,'specversion'),id:join(item(get(event,'id','$join'),0),specVersion,'-',{$slice:[batteryRevision,7,23]}),
      source:get(event,'source'),type:get(event,'type'),datacontenttype:get(event,'datacontenttype'),data:eventData}}}
]};
let found=0,defined=0;
function attach(x){
 if(!x||typeof x!=='object')return;
 if(x.testnet&&x.readerLimits&&x.runtime){
  x.verification=checks;defined++;return
 }
 if(x.partitionPlan&&x.replayChecks){x.verification=get(i('fields'),'verification');found++;return}
 for(const child of Object.values(x))attach(child);
}
attach(rules['compiler.manifestDocuments']);attach(rules['compiler.assetDocuments']);assert.deepEqual([defined,found],[1,1]);
const render=rules['compiler.controller'].output.value.$map.select.$branch[1].$join;
render.push('const testnetReview=',{$json:get(i('ui'),'verification')},';\n');
const start=controller[4].indexOf('async function checkedGraphOperations(');
const stop=controller[4].indexOf('function preparedStatement(',start);
assert.ok(start>0&&stop>start);
change(controller[4].slice(start,stop),`async function checkedGraphOperations(operations,release){
const {contract:c,policy,expected,graphFields}=testnetReview;
const read=(o,path)=>path.split('.').reduce((v,k)=>v!=null&&Object.hasOwn(v,k)?v[k]:undefined,o);
const project=(o,fields)=>Object.fromEntries(Object.entries(fields).map(([name,path])=>[name,read(o,path)]));
const pick=(o,names)=>Object.fromEntries(names.map(k=>[k,o?.[k]]));
const matches=(o,values)=>Object.entries(values).every(([k,v])=>v!==undefined&&o!=null&&Object.hasOwn(o,k)&&sameRecord(o[k],v));
const digest=v=>releaseDigest(UOR_TE.encode(canonJsonStr(v)));
const signal=c.signal;
requireMatch(Array.isArray(operations)&&operations.length>0&&!operations.some(o=>o?.op===signal.op&&
(o.prism===signal.payload.prism||o.payload?.prism===signal.payload.prism)),'Remove supplied Testnet telemetry.');
const batch=structuredClone(operations),parameters={operations:structuredClone(batch)};
const revision=release?structuredClone({...project(release.receipt,c.revision),checkpoint:release.checkpoint}):null;
const links=release?structuredClone(project(release,c.links)):null;
if(release)parameters.revision=structuredClone(revision);
const reply=await mcpCall('tools/call',{name:'prism_verify_testnet',arguments:parameters},{requireAuth:true});
const t=reply?.structuredContent,inventory=t?.plantedDefectInventory;
requireMatch(!reply?.isError&&sameRecord(batch,operations)&&sameRecord(policy,config.testnet)&&
expected.specVersion===config.releaseMeta.specVersion&&Number.isSafeInteger(policy.cases)&&policy.cases>0&&
matches(t,expected)&&t.operationsKappa===digest(batch)&&Array.isArray(inventory)&&inventory.length===policy.cases+1&&
digest(inventory)===expected.batteryRevision&&policy.definitions===digest(inventory.slice(0,-1).map(row=>row.caseKappa)),
'Testnet rejected the graph or returned incomplete evidence.');
const payload={...signal.payload,...pick(t,c.telemetry)};
if(release){
const {receipt:r,bundle}=release,subject=pick(revision,c.identity);
requireMatch(sameRecord(revision,{...project(r,c.revision),checkpoint:release.checkpoint})&&
sameRecord(links,project(release,c.links))&&matches(t,subject)&&matches(t,links)&&matches(t.replay,c.replay)&&
t.replay.graphBlake3===digest(pick(t,graphFields))&&t.standards&&t.replay.standardsBlake3===digest(t.standards),
'Testnet did not verify this exact bundle.');
requireMatch(r.releaseReady===true&&t.releaseReady===true,'Independent verification pending. No assets were staged.');
const s=t.standards;
const ids=JSON.parse(bundle.assets[c.catalog].bodyText).standards.map(row=>row.id);
requireMatch(matches(s,c.standards)&&matches(s,subject)&&ids.length>0&&ids.length===new Set(ids).size&&
s.verifiedCount===ids.length&&Array.isArray(s.verifications)&&s.verifications.length===ids.length&&
ids.every(id=>typeof id==='string'&&id.length&&s.verifications.some(row=>row?.id===id&&matches(row,c.verification)&&
Number.isSafeInteger(row.passedChecks)&&row.passedChecks>0)),'Independent standards evidence is missing or incomplete.');
Object.assign(payload,project(s,c.verified),project(r,c.release));
}
return[...batch,{...signal,payload}];
}
`);
// The dispatcher and independent Wasm permit still choose and authorize each
// call. The model selects only from the fixed effects of this transport.
const channels={
 replay:{effect:'compare'},machine:{effect:'execute',flow:false},flow:{effect:'execute',flow:true},
 save:{effect:'draft',write:true},open:{effect:'draft',write:false,recover:'resume_artifact'},
 patch:{effect:'sameTool',auth:false},inbox:{effect:'sameTool',auth:true},public:{effect:'public'}
};
const flow=source.runtime.workspaceProtocol={endpoint:'/mcp',method:'POST',version:'2.0',call:'tools/call',
 draft:'prism_workspace_draft',defaults:['prism_reconcile_patch'],steps:6,channels};
const host=rules['compiler.edgeHost'].output;
const protocol=get(i('runtime'),'workspaceProtocol');
host.checks.push({unless:eq({$canonical:protocol},{$canonical:{$data:structuredClone(flow)}}),error:'INVALID_WORKSPACE_PROTOCOL'});
host.value[6]=join(';\nconst workspaceProtocol=',{$json:protocol},host.value[6]);
const pos=edge[3].indexOf('async function runWorkspaceFlow('),end=edge[3].indexOf('async function runKernelRequest',pos);
assert.ok(pos>0&&end>pos);
let body=edge[3].slice(pos,end);
function update(a,b){assert.equal(body.split(a).length,2,a);body=body.replace(a,()=>b)}
update("  if(request.method!=='POST'||request.pathname!=='/mcp'", "  const policy=workspaceProtocol;\n  if(request.method!==policy.method||request.pathname!==policy.endpoint");
update("rpc?.jsonrpc!=='2.0'||rpc.method!=='tools/call'","rpc?.jsonrpc!==policy.version||rpc.method!==policy.call");
update("rpc.params.name!=='prism_reconcile_patch'","!policy.defaults.includes(rpc.params.name)");
update("const draft='prism_workspace_draft';","const draft=policy.draft;");
update("step<6","step<policy.steps");
update("const channel=permission?.channel;",`const nameOfChannel=permission?.channel;
    if(typeof nameOfChannel!=='string'||!Object.hasOwn(policy.channels,nameOfChannel))return fail('WORKSPACE_CALL_DENIED');
    const route=policy.channels[nameOfChannel];`);
update("channel==='replay'","route.effect==='compare'");
update("channel==='machine'||channel==='flow'","route.effect==='execute'");
update("channel==='flow'","route.flow");
update("channel==='save'||channel==='open'","route.effect==='draft'");
update("channel==='save'&&writes++","route.write&&writes++");
update("channel==='patch'||channel==='inbox'){","route.effect==='sameTool'){");
update("!auth&&channel==='inbox'","!auth&&route.auth");
update("channel!=='public'","route.effect!=='public'");
update("jsonrpc:'2.0',method:'tools/call'","jsonrpc:policy.version,method:policy.call");
update("new Request(url,{method:'POST'","new Request(url,{method:policy.method");
update("(channel==='patch'||channel==='inbox')","route.effect==='sameTool'");
update("channel==='open'&&fields.action==='resume_artifact'","route.recover&&fields.action===route.recover");
update("channel==='save'&&!payload.result","route.write&&!payload.result");
update("channel!=='open'","!route.recover");
assert.ok(!/\bchannel[!=]/.test(body));
edge[3]=edge[3].slice(0,pos)+body+edge[3].slice(end);
await finish('const testnetReview={');
