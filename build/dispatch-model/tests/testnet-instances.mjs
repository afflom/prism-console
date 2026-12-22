import assert from 'node:assert/strict';
import Ajv from 'ajv';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {bootstrap,edits} from './testnet-instances-inputs.mjs';
import {parameters,operations} from './replay-inputs.mjs';
const raw=readFileSync('build/testnet-instances-seed.json'),doc=JSON.parse(raw);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const run=await boot(host,decoded.wasmBytes,decoded.assets);
const tool='prism_verify_testnet';
assert.equal(sha(raw),bootstrap);
const [edit]=edits;
const observe=async(call,params)=>{
 const r=await call(params,tool);assert.ok(!r.isError,r.structuredContent.code);return r.structuredContent;
};
const built=await run({action:'rebuild_workspace',context:{view:'bundle',expectedSource:doc.manifest.sourceBlake3,edits:[edit]}});
assert.ok(!built.isError,built.structuredContent.code);
const candidate=built.structuredContent,args=parameters(candidate);
const instance=candidate.bundleBlake3,selected={...args,instance};
const schema=JSON.parse(doc.assets['/mcp-manifest.json'].bodyText).tools.find(t=>t.name===tool).inputSchema;
const validate=new Ajv({strict:false}).compile(schema);
assert.ok(validate(selected));assert.ok(validate({revision:args.revision,instance}));
assert.ok(validate({...selected,operations:[]}));assert.ok(!validate({revision:args.revision}));
assert.ok(!validate({instance,operations}));assert.ok(!validate({...selected,unknown:true}));
const cases=[];
for(const [label,input] of [
 ['unmatched ID',{...selected,instance:'blake3:'+'0'.repeat(64)}],
 ['missing revision',{instance,operations}],['extra field',{...selected,active:true}],
 ['wrong checkpoint',{...selected,revision:{...args.revision,checkpointBlake3:'blake3:'+'f'.repeat(64)}}]
]){
 const denied=await run(input,tool);
 assert.ok(denied.isError,label);cases.push({label,code:denied.structuredContent.code});
}
const reference=await observe(run,{operations});
const report=await observe(run,selected);
assert.equal(report.graph.plantedDefectsCaught,report.graph.plantedDefectsTotal);
assert.equal(report.type,'prism.testnet.instance-observation.v1');
assert.equal(report.instance,instance);assert.equal(report.subject.kernelSha256,candidate.kernel.sha256);
assert.equal(report.standards.kernelSha256,candidate.kernel.sha256);
assert.equal(report.startup.nextState,edit.value);
const baseline=await run({action:'rebuild_workspace',context:{view:'run',prism:edit.prism,state:edit.from,event:edit.event}});
assert.equal(baseline.structuredContent.nextState,'Active');
assert.equal(report.inputSource,'publisher-workspace-snapshot');assert.equal(report.releaseReady,false);
const strict=await run(args,tool);
assert.ok(!strict.isError,strict.structuredContent.code);assert.ok(strict.structuredContent.replay.matched);
assert.equal(strict.structuredContent.releaseReady,false);
const restored=await observe(run,{operations});assert.deepEqual(restored,reference);
assert.equal(capturedPosts.length,0);
writeFileSync('build/testnet-instances-report.json',JSON.stringify({installation:sha(raw),kernel:doc.manifest.sha256,
 instance,selectedKernel:report.subject.kernelSha256,subject:report.subject,checks:report.graph.plantedDefectsCaught,
 selectedState:report.startup.nextState,installedState:baseline.structuredContent.nextState,inputSource:report.inputSource,
 strictReplayMatched:strict.structuredContent.replay.matched,refused:cases,restored:true,ledgerWrites:capturedPosts.length,releaseReady:false},null,2)+'\n');
