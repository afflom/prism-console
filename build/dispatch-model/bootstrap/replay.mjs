// Install an MCP workflow once, preserving the previous typed authoring paths.
// Only a sealed checkpoint and a complete expected subject may invoke replay.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {compareIsolated} from './replay-driver.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/decisions-seed.json');
assert.equal(sha(raw),'9b3cdd70d759a54309e1bc211f95b428d22ec65d962b9a9eaae8069cbf8f555d');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rules=source.runtime.services,links=lib.kernel.functions;
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input});
const get=op('$get'),eq=op('$equal'),all=op('$all'),any=op('$any'),when=op('$branch'),bind=op('$let'),call=op('$project');
const len=$length=>({$length}),keys=$keys=>({$keys}),no=$not=>({$not}),ge=op('$atLeast');
const canon=$canonical=>({$canonical}),same=(a,b)=>eq(canon(a),canon(b)),kind=($type,t)=>eq({$type},t);
const digest=x=>({$join:['blake3:',{$blake3:canon(x)}]}),pin=x=>host.blake3Hex(Buffer.from(canonical(x)));
const args=i('args'),frame=i('frame'),request=i('request'),reply=get(frame,'reply'),state=get(frame,'state'),phase=get(state,'phase');
const name='prism_verify_testnet',compile='prism_compile',standards='prism_verify_standards';
const test='agent.testRevision',permit='agent.testPermit';
const rev=get(args,'revision'),ops=get(args,'operations'),checkpoint=get(rev,'checkpoint'),expected=get(rev,'expectedSource');
const inputKeys=['expectedSource','checkpointBlake3','bundleBlake3','sourceBlake3','kernelSha256','reviewSubjectBlake3'];
const claims=['bundleBlake3','sourceBlake3','kernelSha256','reviewSubjectBlake3'];
const project=(from,fields)=>Object.fromEntries(fields.map(k=>[k,get(from,k)]));
const build={name:compile,arguments:{action:'rebuild_workspace',context:{view:'bundle',expectedSource:expected,
 checkpoint,checkpointBlake3:get(rev,'checkpointBlake3')}}};
const tests={graph:{name,arguments:{operations:ops}},standards:{name:standards,arguments:{}}};
const observe={name,arguments:tests};
const valid=all(kind(args,'object'),eq(len(keys(args)),2),kind(rev,'object'),eq(len(keys(rev)),inputKeys.length+1),
 kind(checkpoint,'object'),eq(get(checkpoint,'type'),'prism.workspace.edit.v1'),eq(get(checkpoint,'baseSource'),expected),
 eq(get(checkpoint,'resultSource'),get(rev,'sourceBlake3')),eq(get(checkpoint,'parentRevision'),{$model:'parentRevision'}),
 eq(digest(checkpoint),get(rev,'checkpointBlake3')),
 ...inputKeys.map(k=>all(kind(get(rev,k),'text'),{$validDigest:[k==='kernelSha256'?'hex64':'blake3',get(rev,k)]})),
 kind(ops,'array'),ge(len(ops),1),ge(128,len(ops)),{$every:{from:ops,as:'operation',where:all(kind(i('operation'),'object'),
 no(all(eq(get(i('operation'),'op'),'record_otel_signal'),any(eq(get(i('operation'),'prism'),'testnet'),
 eq(get(i('operation'),'payload','prism'),'testnet')))))}});
const match=all(eq(get(reply,'generated'),true),eq(get(reply,'releaseReady'),false),kind(get(reply,'bundle'),'object'),
 eq(get(reply,'baseSource'),expected),eq(get(reply,'parentRevision'),{$model:'parentRevision'}),
 eq(get(reply,'checkpointBlake3'),get(rev,'checkpointBlake3')),same(get(reply,'checkpoint'),checkpoint),
 eq(get(reply,'kernel','sha256'),get(rev,'kernelSha256')),
 ...claims.filter(k=>k!=='kernelSha256').map(k=>eq(get(reply,k),get(rev,k))),
 eq(digest(get(reply,'reviewSubject')),get(rev,'reviewSubjectBlake3')));
const receipt={...project(reply,['sourceBlake3','bundleBlake3','reviewSubjectBlake3','parentRevision','checkpointBlake3']),
 kernelSha256:get(reply,'kernel','sha256'),modelKappa:get(reply,'app','modelKappa'),ruleTableKappa:get(reply,'kernel','ruleTableKappa')};
const graph=get(reply,'graph','reference'),audit=get(reply,'standards','reference'),record=get(state,'receipt');
const agree=all(kind(graph,'object'),kind(audit,'object'),same(graph,get(reply,'graph','candidate')),same(audit,get(reply,'standards','candidate')),
 eq(get(graph,'userOperationsEvaluated'),true),eq(get(graph,'operationsKappa'),digest(ops)),
 eq(get(graph,'ruleTableKappa'),get(record,'ruleTableKappa')),eq(get(audit,'kernelSha256'),get(record,'kernelSha256')),
 eq(get(audit,'consoleUiModelKappa'),get(record,'modelKappa')));
const decision=when(eq(phase,'start'),when(valid,{invoke:build,state:{phase:'candidate'}},{error:'INVALID_TESTNET_REVISION'}),
 when(eq(phase,'candidate'),when(match,{invoke:observe,state:{phase:'observed',receipt}},{error:'TESTNET_REVISION_MISMATCH'}),
 when(eq(phase,'observed'),when(agree,{result:{$with:[graph,{...project(record,Object.keys(receipt)),releaseReady:false,standards:audit,
  replay:{evaluators:['installed','candidate'],matched:true,graphBlake3:digest(graph),standardsBlake3:digest(audit)}}]}},
 {error:'TESTNET_REPLAY_MISMATCH'}),{error:'UNKNOWN_REVISION_STATE'})));
const plan=get(frame,'plan'),tool=get(plan,'invoke');
const access=when(all(eq(get(frame,'writes'),0),valid),
 when(all(eq(get(frame,'step'),0),eq(phase,'start'),same(tool,build),same(get(plan,'state'),{phase:'candidate'})),{channel:'public'},
 when(all(eq(get(frame,'step'),1),eq(phase,'candidate'),same(tool,observe),match,
  same(get(plan,'state'),{phase:'observed',receipt})),{channel:'replay'},{error:'WORKSPACE_CALL_DENIED'})),
 {error:'WORKSPACE_CALL_DENIED'});
function extend(service,output){
 const definition=rules[service]={action:'return',inputs:['args','frame'],output};
 links.push({type:2,derive:'projection',service,kinds:'vv',action:'return',context:[],dependencies:[],layouts:[pin(definition)]});
}
extend(test,decision);extend(permit,access);
const triggered=all(eq(get(request,'name'),name),{$some:{from:keys(get(request,'arguments')),as:'key',where:no(eq(i('key'),'operations'))}});
const dispatch=rules['agent.workspace'].output.$first;
dispatch.unshift({$when:[triggered,call(test,get(request,'arguments'),frame)]});
rules['agent.permit'].output.$let.at(-1).$first.splice(1,0,{$when:[triggered,call(permit,args,frame)]});
for(const [n,link] of [[602,test],[629,permit]]){
 links[n].dependencies.push(link);
 links[n].layouts=[pin(rules[links[n].service])];
}
const slots=[602,629,816,817];
for(const slot of slots)console.log(slot,links[slot].layouts[0]);
if(process.argv.includes('--compile')){
 await (await import('../tests/decision-compile.mjs')).compile(parent,source,lib.kernel,slots);
 process.exit(process.exitCode??0);
}
const {controller,edgeHost}=lib.drivers;
function replace(list,n,match,text){
 assert.equal(list[n].split(match).length,2,match);
 list[n]=list[n].replace(match,()=>text);
}
const marker='async function runWorkspaceFlow(';
replace(edgeHost,3,marker,compareIsolated.toString()+'\n\n'+marker);
const channel='const channel=permission?.channel;';
replace(edgeHost,3,channel,channel+`
    if(channel==='replay'){
      try{reply=await compareIsolated(kernel,reply,input)}
      catch{return fail('REVISION_REPLAY_FAILED')}
      state=structuredClone(plan.state);
      continue;
    }`);
replace(controller,4,"const reply=await mcpCall('tools/call',{name:'prism_verify_testnet',arguments:{operations,...subject}},{requireAuth:true});",
 `const parameters=release?{operations,revision:{...subject,expectedSource:release.receipt.baseSource,
    checkpoint:release.checkpoint,checkpointBlake3:release.receipt.checkpointBlake3}}:{operations};
  const reply=await mcpCall('tools/call',{name:'prism_verify_testnet',arguments:parameters},{requireAuth:true});`);
const pending="    requireMatch(r.releaseReady===true,'Independent verification pending. No assets were staged.');";
const end="    const ids=JSON.parse(bundle.assets['/artifacts/standards-catalog.json'].bodyText).standards.map(row=>row.id);";
const browser=controller[4],start=browser.indexOf(pending),until=browser.indexOf(end,start);
assert.ok(start>0&&until>start);
replace(controller,4,browser.slice(start,until),`    requireMatch(t.replay?.matched===true&&t.checkpointBlake3===r.checkpointBlake3&&t.parentRevision===r.parentRevision&&
      Object.keys(subject).every(k=>t[k]===subject[k])&&t.ruleTableKappa===plan.binding.ruleTableKappa&&
      t.specVersion===plan.binding.targetVersion,'Testnet did not verify this exact bundle.');
    requireMatch(r.releaseReady===true&&t.releaseReady===true,'Independent verification pending. No assets were staged.');
    const s=t.standards;
`);
replace(controller,4,'requireMatch(!standards?.isError&&s?.allPassed===true','requireMatch(s?.allPassed===true');
const manifest=source.models['/mcp-manifest.json'],testTool=manifest.tools.find(t=>t.name===name);
testTool.description='Run the planted defect battery and check graph operations. Supply revision from a private compiler checkpoint to rebuild and compare Testnet and standards on the installed and candidate kernels. A graph pass does not authorize a release.';
const fields=Object.fromEntries(inputKeys.map(k=>[k,{type:'string',pattern:k==='kernelSha256'?'^[a-f0-9]{64}$':'^blake3:[a-f0-9]{64}$'}]));
testTool.inputSchema.properties.revision={type:'object',additionalProperties:false,required:[...inputKeys,'checkpoint'],
 properties:{...fields,checkpoint:source.graph.contextSchema.properties.checkpoint}};
testTool.inputSchema.additionalProperties=false;
testTool.inputSchema.if={required:['revision']};
testTool.inputSchema.then={required:['operations'],properties:{operations:{type:'array',minItems:1,maxItems:128,items:testTool.inputSchema.properties.operations.items}}};
source.library='blake3:'+host.blake3Hex(pack(lib));
console.log('Model pins',sha(pack(source)),sha(pack(lib)));
const inputs=new Map([[sourcePath,{body:pack(source)}],[library,{body:pack(lib)}]]);
const run=await boot(host,Buffer.from(parent.wasmBase64,'base64'),inputs);
const response=await run({action:'rebuild_workspace',context:{view:'bundle'}});
if(response.isError)throw Error(JSON.stringify(response.structuredContent).slice(0,340));
const {bundle,releaseReady}=response.structuredContent;
assert.equal(releaseReady,false);
assert.equal(sha(bundle.assets[sourcePath].bodyText),sha(pack(source)));
assert.equal(sha(bundle.assets[library].bodyText),sha(pack(lib)));
assert.ok(JSON.parse(bundle.assets['/mcp-manifest.json'].bodyText).tools.find(t=>t.name===name).inputSchema.properties.revision);
console.log('Installed',sha(pack(bundle)),bundle.manifest.sha256,pack(bundle).length);
writeFileSync('build/replay-seed.json',pack(bundle));
