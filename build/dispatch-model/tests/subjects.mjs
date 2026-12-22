// Exercise the actual model edit port. Observe effect descriptions only.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {verificationBatch} from '../verifier/subjects.mjs';
const raw=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(raw);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const base=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const source=JSON.parse(bundle.assets[sourcePath].bodyText);
const library=b=>JSON.parse(b.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const call=await boot(host,base.wasmBytes,base.assets);
const graph=await call({action:'rebuild_workspace',context:{view:'graph'}});
const change=(service,value,view='edit')=>call({action:'rebuild_workspace',context:{view,expectedSource:graph.structuredContent.sourceBlake3,edits:[{op:'setProjection',service,value}]}});
const standards='standards.inputs',protocol='protocol.replayInputs',sections='account.visibleSections';
const invalid='INVALID_VERIFICATION_SUBJECT',length='INVALID_VERIFICATION_PLAN',client='INVALID_REPLAY_CLIENT';
const rejections=[];
for(const [service,expected,edit] of [
 [standards,length,a=>a.pop()],[protocol,length,a=>a.splice(1,1)],
 [standards,invalid,a=>a.reverse()],[protocol,invalid,a=>a[1]=a[0]],
 [standards,invalid,a=>a[5].output='/proposals.json'],
 [standards,invalid,a=>a[5].producer='manifests'],
 [standards,invalid,a=>a[13].evidence='capabilities'],
 [standards,invalid,a=>a[0].model='uor.unknown.v1'],
 [standards,invalid,a=>a[0].url='https://example.invalid'],
 [protocol,client,a=>a.at(-1).client='unknown'],
 [protocol,client,a=>a.at(-1).url='https://example.invalid'],
 [protocol,client,a=>a.at(-1).method='POST']
]){
 const value=structuredClone(source.runtime.services[service].output);edit(value);
 const port=library(bundle).functions.find(x=>x.service===service);
 assert.throws(()=>verificationBatch(port,value,source),{code:'ERR_ASSERTION'});
 const result=await change(service,value);
 assert.equal(result.isError,true,expected);
 assert.equal(result.structuredContent.code,expected);
 rejections.push(expected);
}
for(const arg of ['literal',{$input:'variables'},{$input:'field',extra:true}]){
 const service='graphql.inputValue',value=structuredClone(source.runtime.services[service].output);
 value.$first[0].$observe[2]=arg;
 const result=await change(service,value);
 assert.equal(result.structuredContent.code,'INVALID_TEXT_PORT');
 rejections.push(result.structuredContent.code);
}
const edited=structuredClone(source.runtime.services[sections].output);
edited.$filter.from.push('teams');
const reply=await change(sections,edited,'bundle');
assert.ok(!reply.isError,reply.structuredContent.code);
const child=reply.structuredContent.bundle;
assert.notEqual(child.manifest.sha256,bundle.manifest.sha256);
const convert=(command,input)=>execFileSync('wasm-tools',[command,'-'],{input,maxBuffer:12<<20});
const runs=[];
for(const b of [bundle,child]){
 const k=library(b);
 const exports=[standards,protocol,sections,'oidc.keySet','capability.allowsUri','console.selectPrism','graphql.inputText','graphql.inputValue','rpc.privacyDenied','workspace.proposalLedger','workspace.ledgerDigest'];
 const wat=convert('print',Buffer.from(b.wasmBase64,'base64')).toString();
 const probes=exports.map(name=>{
   const pos=k.functions.findIndex(f=>f.service===name);
   assert.ok(pos>=0);
   return '(export "'+name+'" (func '+(pos+k.imports.length)+'))';
 });
 const instrument=convert('parse',wat.slice(0,wat.lastIndexOf(')'))+probes.join('\n')+')');
 for(const engine of ['native','portable']){
   const h=host.createHostEnv(),module=engine==='portable'?{parsed:host.parseWasmPortable(instrument)}:await host.compileKernel(instrument);
   const instance=await host.instantiateKernel(module,h.imports);h.attach(instance);
   const invoke=(name,...args)=>h.get(instance.exports[name](...args));
   const memory=new Uint8Array(instance.exports.memory.buffer),words=new DataView(memory.buffer);
   const set=(off,v)=>words.setInt32(off,h.alloc(v),true);
   const allowed=instance.exports['capability.allowsUri'];
   set(1462496,{resources:['uor://test/']});
   const target=h.alloc('uor://test/item'),before=allowed(target);
   memory[1462288]=1;
   const unscoped=allowed(target);
   set(1462496,{resources:['uor://test/'],scopes:['write']});
   const writeOnly=allowed(target);
   set(1462496,{resources:['uor://test/'],scopes:['read']});
   const access=[before,unscoped,writeOnly,allowed(target),allowed(h.alloc('uor://test2/item'))];
   set(691340,{proposalIpns:'test-ledger',workspace:{uri:'uor://test'}});
   const ledger=invoke('workspace.proposalLedger'),digest=invoke('workspace.ledgerDigest');
   const surface=source.models['/artifacts/console-ui-model.json'];
   const selected=invoke('console.selectPrism',h.alloc(surface),h.alloc('prism-shell')).prism;
   memory.set(Buffer.from('id'),800000);
   const variables=h.alloc({input:{id:'nested'}}),args=[h.alloc(''),800000,2,variables];
   const fields=['graphql.inputText','graphql.inputValue'].map(name=>invoke(name,...args));
   const denial=invoke('rpc.privacyDenied',800000,2);
   const visible=invoke(sections,h.alloc(['teams','assistants','profile','unused','profile']));
   const trace={engine,access,ledger,digest,selected,fields,denial,visible,
     jwks:invoke('oidc.keySet'),standards:invoke(standards),replay:invoke(protocol)};
   assert.deepEqual(access,[0,0,0,1,0]);
   assert.deepEqual(visible,b===bundle?['profile','assistants']:['profile','assistants','teams']);
   assert.equal(trace.standards.ops.length,17);assert.equal(trace.replay.ops.length,7);
   runs.push(trace);
 }
}
assert.deepEqual(runs[1],{...runs[0],engine:'portable'});
assert.deepEqual(runs[3],{...runs[2],engine:'portable'});
const report={bundleSha256:createHash('sha256').update(raw).digest('hex'),childSource:child.manifest.sourceBlake3,childKernel:child.manifest.sha256,runs,rejections};
fs.writeFileSync('build/subjects-report.json',JSON.stringify(report,null,2)+'\n');
console.log('Eleven projections on both engines and an edited fork. Rejected',rejections.length,'invalid plans and text ports.');
