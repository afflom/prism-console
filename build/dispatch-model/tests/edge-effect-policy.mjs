import {exerciseExecEffect} from './effect-harness.mjs';
// Verify the declarative edgeEffectPolicy slice on both native and portable
// engines: exact parity, callback reduction (4 -> 1), full runtime execution
// of the emitted execEffect across all 10 ops, editable policy rebuilds, and
// 13 negative INVALID_EDGE_EFFECT_POLICY controls.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {parse} from 'acorn';
import {buildEdgeEffectPolicyBundle,defaultPolicy,installEdgeEffectPolicyRule} from '../bootstrap/edge-effect-policy.mjs';
import {edgeCallbackInventory} from '../verifier/edge-decisions.mjs';
import {edgeProtocol} from '../verifier/protocol.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';

const pack=x=>Buffer.from(JSON.stringify(x));
const sha=x=>createHash('sha256').update(x).digest('hex');
const edgePath='/artifacts/edge-translator-shim.js';
const libraryPath='/artifacts/prism-runtime-library.json';

function countExecEffectCallbacks(edgeSource){
 const tree=parse(edgeSource,{ecmaVersion:'latest',sourceType:'module'});
 const fn=tree.body.find(n=>n.type==='FunctionDeclaration'&&n.id?.name==='execEffect');
 assert.ok(fn,'Missing execEffect declaration');
 let count=0;
 const walk=node=>{
   if(!node||typeof node!=='object')return;
   if(node.type==='FunctionDeclaration'||node.type==='FunctionExpression'||node.type==='ArrowFunctionExpression')count++;
   for(const value of Object.values(node)){
     if(Array.isArray(value))for(const item of value)walk(item);
     else if(value&&typeof value==='object')walk(value);
   }
 };
 walk(fn);
 return count;
}

async function rebuildWithPolicy(baseBundle,policy,portable){
 const host=await loadHost(baseBundle.assets[edgePath].bodyText);
 const inputs=await host.decodeKernelBundle(baseBundle,null,baseBundle.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,libraryPath].map(p=>JSON.parse(baseBundle.assets[p].bodyText));
 source.runtime.edgeEffectPolicy=structuredClone(policy);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 inputs.assets.set(sourcePath,{body:pack(source)});
 const run=await boot(host,inputs.wasmBytes,inputs.assets,portable);
 return run({action:'rebuild_workspace',context:{view:'bundle'}});
}

const index=process.argv.indexOf('--journeys');
const installProfile=index<0?undefined:(await import(process.argv[index+1]+'/bootstrap/profile-visibility.mjs')).installVisibility;
if(index>=0)assert.equal(typeof installProfile,'function');
const seedBytes=readFileSync(installProfile?'build/stream-clock.json':'build/handoff-files-seed.json');
const seedBundle=JSON.parse(seedBytes);
// Verify composition constraints matching combined 378ec355 (8 bindings, 8 checks,
// and emission order: edgeEffectPolicy before releaseModel and edgeCalls).
if(!installProfile){
 const s=JSON.parse(seedBundle.assets[sourcePath].bodyText);
 const lib=JSON.parse(seedBundle.assets[libraryPath].bodyText);
 const host=await loadHost(seedBundle.assets[edgePath].bodyText);
 const rule=s.runtime.services['compiler.edgeHost'];
 const fn=lib.kernel.functions.find(f=>f.service==='compiler.edgeHost');
 while(rule.output.bindings.length<8)rule.output.bindings.push(['pad'+rule.output.bindings.length,{$data:null}]);
 while(rule.output.checks.length<8)rule.output.checks.push({unless:{$data:true},error:'INVALID_RELEASE_SELECTION'});
 const relModel={type:'prism.release.selection.v1',refreshSeconds:300};
 const callsModel={type:'prism.edge.calls.v1',exports:{claims:'identity_claims',session:'oauth_session',permits:'oauth_permits',finalize:'draft_entry'},streamKeepaliveMs:15000};
 s.runtime.releaseSelection=relModel;
 s.runtime.edgeCalls=callsModel;
 const tail=rule.output.value.at(-1).$join;
 tail.splice(-1,0,
   ';const releaseModel=',{$json:{$get:[{$input:'runtime'},'releaseSelection']}},
   ';const edgeCalls=',{$json:{$get:[{$input:'runtime'},'edgeCalls']}}
 );
 fn.layouts=[host.blake3Hex(Buffer.from(canonical(rule)))];
 installEdgeEffectPolicyRule(s,lib,host,defaultPolicy);
 assert.equal(rule.output.bindings.length,8,'Must not exceed 8 bindings on combined compiler.edgeHost');
 assert.equal(rule.output.checks.length,8,'Must not exceed 8 checks on combined compiler.edgeHost');
 const effIdx=tail.indexOf(';const edgeEffectPolicy=');
 const relIdx=tail.indexOf(';const releaseModel=');
 const callIdx=tail.indexOf(';const edgeCalls=');
 assert.ok(effIdx>0&&effIdx<relIdx&&relIdx<callIdx,'edgeEffectPolicy must precede releaseModel and edgeCalls');
 // Confirm releaseModel's tail slice check still matches verbatim.
 assert.deepEqual(tail.slice(-5),[
   ';const releaseModel=',{$json:{$get:[{$input:'runtime'},'releaseSelection']}},
   ';const edgeCalls=',{$json:{$get:[{$input:'runtime'},'edgeCalls']}},
   {$at:[{$input:'pieces'},3]}
 ]);
 assert.equal(rule.output.checks.at(-1).error,'INVALID_RELEASE_SELECTION');
 assert.ok(Array.isArray(rule.output.checks.at(-1).unless.$all),'Expected folded $all check on 8-check rule');
 // edgeProtocol ordering check on synthetic runtime (with edgeDisplay absent).
 const protoOut=edgeProtocol({
   workspaceProtocol:s.runtime.workspaceProtocol,
   edgeEffectPolicy:defaultPolicy
 });
 assert.ok(protoOut.includes(';const edgeEffectPolicy='));
 if(process.argv.includes('--compose-check')){
   console.log(JSON.stringify({composeCheck:'ok',bindings:rule.output.bindings.length,checks:rule.output.checks.length,effIdx,relIdx,callIdx}));
   process.exit(0);
 }
}

const seedCallbacksBefore=countExecEffectCallbacks(seedBundle.assets[edgePath].bodyText);
const seedInvBefore=edgeCallbackInventory(seedBundle).rows.find(r=>r.entry==='execEffect').library;
assert.equal(seedCallbacksBefore,4);
assert.equal(seedInvBefore,4);

const native=await buildEdgeEffectPolicyBundle(seedBytes,{installProfile,portable:false});
const portable=await buildEdgeEffectPolicyBundle(seedBytes,{installProfile,portable:true});
assert.equal(native.sha256,portable.sha256,'Native and portable child bundles differ');
assert.ok(native.bytes.equals(portable.bytes),'Native and portable child bytes differ');

if(installProfile){
 assert.notEqual(native.bundle.manifest.sha256,seedBundle.manifest.sha256);
 assert.equal(sha(Buffer.from(native.bundle.wasmBase64,'base64')),native.bundle.manifest.sha256);
 writeFileSync('build/clock-effects.json',native.bytes);
}
const afterCallbacks=countExecEffectCallbacks(native.bundle.assets[edgePath].bodyText);
const afterInv=edgeCallbackInventory(native.bundle).rows.find(r=>r.entry==='execEffect').library;
assert.equal(afterCallbacks,1,'Expected execEffect AST callback count to drop to 1');
assert.equal(afterInv,1,'Expected edgeCallbackInventory execEffect count to drop to 1');

const defaultExecution=await exerciseExecEffect(native.bundle.assets[edgePath].bodyText,defaultPolicy);

// Editable policy rebuilds must agree on both engines and change emitted behavior.
const editedPolicy=structuredClone(defaultPolicy);
editedPolicy.fetch.timeoutMs=25000;
editedPolicy.fetch.retryAttempts=3;
editedPolicy.cache.defaultTtlSec=7;
const editedNative=await rebuildWithPolicy(native.bundle,editedPolicy,false);
const editedPortable=await rebuildWithPolicy(native.bundle,editedPolicy,true);
assert.ok(!editedNative.isError,editedNative.structuredContent?.code);
assert.ok(!editedPortable.isError,editedPortable.structuredContent?.code);
const editedNativeBytes=pack(editedNative.structuredContent.bundle);
const editedPortableBytes=pack(editedPortable.structuredContent.bundle);
assert.ok(editedNativeBytes.equals(editedPortableBytes),'Edited native and portable bundles differ');
const editedExecution=await exerciseExecEffect(editedNative.structuredContent.bundle.assets[edgePath].bodyText,editedPolicy);

// Negative controls: the combined compiler shares the release error for both predicates.
const badPolicies={
 'http scheme':p=>{p.requiredScheme='http://';},
 'timeout below min':p=>{p.fetch.timeoutMs=999;},
 'timeout above max':p=>{p.fetch.timeoutMs=60001;},
 'timeout non-integer':p=>{p.fetch.timeoutMs=15000.5;},
 'retries zero':p=>{p.fetch.retryAttempts=0;},
 'retries above max':p=>{p.fetch.retryAttempts=4;},
 'cache ttl zero':p=>{p.cache.defaultTtlSec=0;},
 'cache ttl above max':p=>{p.cache.defaultTtlSec=3601;},
 'missing allowed op':p=>{p.allowedOps.pop();},
 'unknown allowed op':p=>{p.allowedOps.push('eval');},
 'fallback status altered':p=>{p.fallbackStatus=200;},
 'timeout status altered':p=>{p.timeoutStatus=200;},
 'delegated prefix altered':p=>{p.delegatedPrefix='bad.';},
 'unexpected top-level key':p=>{p.extra=true;}
};
const portableNegatives=!process.argv.includes('--native-negatives');
const refused=[];
for(const [name,mutate] of Object.entries(badPolicies)){
 const candidate=structuredClone(defaultPolicy);
 mutate(candidate);
 for(const enginePortable of (portableNegatives?[false,true]:[false])){
   const res=await rebuildWithPolicy(native.bundle,candidate,enginePortable);
   assert.equal(res.isError,true,'Expected refusal for '+name+' ('+(enginePortable?'portable':'native')+')');
   assert.equal(res.structuredContent?.code,installProfile?'INVALID_RELEASE_SELECTION':'INVALID_EDGE_EFFECT_POLICY','Unexpected error code for '+name);
 }
 refused.push(name);
}

const report={
 type:'prism.edge-effect-policy.review.v1',
 scope:installProfile?'Editable stream clock with profile visibility and inline effect policy on a disposable image':'Standalone slice on handoff-files-seed.json; no host-site classifications or pins changed',
 seedBundleSha256:sha(seedBytes),
 childBundleSha256:native.sha256,
 childBundleBytes:native.bytes.length,
 childKernelSha256:native.kernelSha256,
 sizeDeltaBytes:native.bytes.length-seedBytes.length,
 enginesAgree:true,
 execEffectCallbacks:{
   before:seedCallbacksBefore,
   after:afterCallbacks,
   delta:afterCallbacks-seedCallbacksBefore,
   inventoryBefore:seedInvBefore,
   inventoryAfter:afterInv
 },
 defaultExecution,
 editedPolicy:{
   childBundleSha256:sha(editedNativeBytes),
   childBundleBytes:editedNativeBytes.length,
   enginesAgree:true,
   timeoutMs:editedPolicy.fetch.timeoutMs,
   retryAttempts:editedPolicy.fetch.retryAttempts,
   defaultTtlSec:editedPolicy.cache.defaultTtlSec,
   execution:editedExecution
 },
 refusals:refused,
 refusedCount:refused.length
};

const outIdx=process.argv.indexOf('--out');
if(outIdx>=0&&process.argv[outIdx+1]){
 writeFileSync(process.argv[outIdx+1],JSON.stringify(report,null,2)+'\n');
}
console.log(JSON.stringify(report,null,2));
