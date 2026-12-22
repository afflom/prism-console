import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import Ajv from 'ajv';
import {loadHost,boot} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {bootstrap,operations,edits} from './replay-inputs.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const read=n=>readFileSync('build/replay-'+n,'utf8');
const field=(name,key)=>JSON.parse(read(name+'.log').split('\n').find(x=>x.startsWith(key+' ')).slice(key.length+1));
const seed=JSON.parse(read('seed.json')),child=JSON.parse(read('child.json')),report=JSON.parse(read('inspection.json'));
assert.equal(hash(read('seed.json')),bootstrap);
assert.equal(hash(read('child.json')),report.bundleSha256);
const args=field('loop','Request'),observed=field('loop','Observed'),revision=args.revision;
assert.deepEqual(args.operations,operations);
assert.deepEqual(revision.checkpoint.operations,edits);
assert.deepEqual(observed,field('portable','Observed'));
const name='prism_verify_testnet',request={name,arguments:args};
const validate=new Ajv({strict:false}).compile(JSON.parse(seed.assets['/mcp-manifest.json'].bodyText).tools.find(t=>t.name===name).inputSchema);
assert.ok(validate(args));assert.ok(validate({}));assert.ok(validate({operations}));
for(const bad of [{revision},{...args,operations:[]},{...args,releaseReady:true},
 {...args,revision:{...revision,approved:true}},{...args,revision:{...revision,kernelSha256:'wrong'}}])assert.equal(validate(bad),false);
const host=await loadHost(seed.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel,compareIsolated};');
const assets=await host.decodeKernelBundle(seed,null,seed.manifest.sha256,0,new Set(),'test');
const childAssets=await host.decodeKernelBundle(child,null,child.manifest.sha256,0,new Set(),'test');
const {standards,replay,releaseReady,...graph}=observed;
const fields=['sourceBlake3','bundleBlake3','reviewSubjectBlake3','parentRevision','checkpointBlake3','kernelSha256','modelKappa','ruleTableKappa'];
for(const k of fields)if(k!=='ruleTableKappa')delete graph[k];
assert.equal(releaseReady,false);
assert.equal(digest(canonical(graph)),replay.graphBlake3);
assert.equal(digest(canonical(standards)),replay.standardsBlake3);
assert.equal(graph.operationsKappa,digest(canonical(operations)));
assert.equal(observed.reviewSubjectBlake3,report.reviewSubjectBlake3);
assert.equal(standards.kernelSha256,report.kernelSha256);
assert.equal(standards.consoleUiModelKappa,report.ui);
assert.equal(observed.modelKappa,report.ui);
assert.equal(standards.allPassed,false);
assert.deepEqual(standards.contradictions.map(c=>c.code),['UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN','UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN',
 'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN']);
const outputs=Object.fromEntries(Object.entries(child.assets).map(([k,a])=>[k,digest(a.bodyText??Buffer.from(a.bodyBase64,'base64'))]));
const reply={...revision,generated:true,releaseReady:false,baseSource:seed.manifest.sourceBlake3,parentRevision:report.parent,
 kernel:{bytes:child.manifest.bytes,blake3:child.manifest.blake3,sha256:report.kernelSha256,ruleTableKappa:report.ruleTable},
 app:{modelKappa:report.ui},outputs,reviewSubject:report.reviewSubject,bundle:child};
const results=[];
for(const portable of [false,true]){
 const env=host.createHostEnv(),compiled=portable?{parsed:host.parseWasmPortable(assets.wasmBytes)}:await host.compileKernel(assets.wasmBytes);
 const inst=await host.instantiateKernel(compiled,env.imports);env.attach(inst);
 const evalFlow=(r,f)=>env.get(inst.exports.workspace_dispatch(env.alloc(r),env.alloc(f)));
 const allow=(r,f)=>env.get(inst.exports.workspace_permit(env.alloc(r),env.alloc(f)));
 const start={state:{phase:'start'}},plan=evalFlow(request,start);
 const init={...start,plan,step:0,writes:0};
 assert.equal(allow(request,init).channel,'public');
 const next={state:plan.state,reply},second=evalFlow(request,next);
 assert.deepEqual(allow(request,{...next,plan:second,step:1,writes:0}),{channel:'replay'});
 const answers={graph:{reference:graph,candidate:graph},standards:{reference:standards,candidate:standards}};
 assert.deepEqual(evalFlow(request,{state:second.state,reply:answers}).result,observed);
 let rejected=0;
 const deny=(frame)=>{
   assert.deepEqual(allow(request,frame),{error:'WORKSPACE_CALL_DENIED'});rejected++;
 };
 for(const frame of [init,{...next,step:1,writes:0,plan:second}]){
   for(const change of [{writes:1},{step:2},{plan:{...frame.plan,state:{phase:'stored'}}},
     {plan:{...frame.plan,invoke:{name:'prism_workspace_draft',arguments:{action:'put'}}}},
     {plan:{...frame.plan,invoke:{...frame.plan.invoke,arguments:{...frame.plan.invoke.arguments,authorization:'forbidden'}}}}])
      deny({...frame,...change});
 }
 const change={...second.invoke.arguments,graph:{name:'prism_verify_testnet',arguments:{operations:[]}}};
 deny({...next,step:1,writes:0,plan:{...second,invoke:{...second.invoke,arguments:change}}});
 for(const k of ['kernelSha256','bundleBlake3','reviewSubjectBlake3','sourceBlake3','expectedSource','checkpointBlake3']){
   const v=revision[k],other={name,arguments:{...args,revision:{...revision,[k]:v.slice(0,-1)+(v.endsWith('0')?'1':'0')}}};
   assert.ok(evalFlow(other,start).error||evalFlow(other,next).error,k);
   assert.ok(allow(other,{...next,step:1,writes:0,plan:second}).error);rejected++;
 }
 for(const fields of [{...args,verdict:true},{...args,revision:{...revision,approval:true}},{...args,operations:[]},
   {...args,operations:[{op:'record_otel_signal',payload:{prism:'testnet'}}]},
   {...args,operations:[{op:'record_otel_signal',prism:'testnet'}]},
   {...args,revision:{...revision,checkpoint:{...revision.checkpoint,operations:[]}}}]){
   assert.equal(evalFlow({name,arguments:fields},start).error,'INVALID_TESTNET_REVISION');rejected++;
 }
 for(const key of ['graph','standards'])for(const side of ['candidate','reference']){
   const altered=JSON.parse(JSON.stringify(answers));altered[key][side].allPassed=!altered[key][side].allPassed;
   assert.equal(evalFlow(request,{state:second.state,reply:altered}).error,'TESTNET_REPLAY_MISMATCH');
   rejected++;
 }
 for(const [key,field] of [['graph','operationsKappa'],['graph','ruleTableKappa'],['standards','kernelSha256'],['standards','consoleUiModelKappa']]){
   const altered=JSON.parse(JSON.stringify(answers));
   for(const side of ['candidate','reference'])altered[key][side][field]='wrong';
   assert.equal(evalFlow(request,{state:second.state,reply:altered}).error,'TESTNET_REPLAY_MISMATCH');rejected++;
 }
 const direct=await boot(host,childAssets.wasmBytes,childAssets.assets,portable);
 for(const [tool,input,expected] of [[name,{operations},graph],['prism_verify_standards',{},standards]]){
   const r=await direct(input,tool);assert.deepEqual(r.structuredContent,expected);
 }
 const negative={operations:[{op:'upsert_concern',prism:'console-ui'}]};
 const failed=await host.compareIsolated({compiled},reply,{graph:{name,arguments:negative}});
 assert.deepEqual(failed.graph.candidate,failed.graph.reference);
 assert.equal(failed.graph.reference.userAdmissible,false);
 assert.equal(failed.graph.reference.allPassed,false);
 const stopped=evalFlow({name,arguments:{revision,...negative}},{state:second.state,reply:{...answers,...failed}});
 assert.equal(stopped.result.userAdmissible,false);assert.equal(stopped.result.releaseReady,false);
 for(const delta of [{generated:false},{releaseReady:true},{bundle:seed},{outputs:{}},{kernel:{...reply.kernel,sha256:'0'.repeat(64)}}]){
   await assert.rejects(host.compareIsolated({compiled},{...reply,...delta},second.invoke.arguments),/Changed revision/);rejected++;
 }
 results.push({engine:portable?'portable':'native',rejected,emptyOperation:stopped.result.userContradictions.map(x=>x.code)});
 console.log(results.at(-1));
 globalThis.gc?.();
}
assert.equal(capturedPosts.length,0);
writeFileSync('build/replay-integrity.json',JSON.stringify({bundle:report.bundleSha256,subject:report.reviewSubjectBlake3,replay,results,
  standards:standards.contradictions.map(x=>x.code),releaseReady:false},null,2)+'\n');
