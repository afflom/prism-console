import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {verificationBatch} from './subjects.mjs';
import {rebuild} from './kernel.mjs';
const built=new Set();
export function reviewSubjects(report,bundle,inspection,policy){
 const read=path=>JSON.parse(bundle.assets[path].bodyText);
 const model=read('/artifacts/prism-workspace-source.json');
 const kernel=read('/artifacts/prism-runtime-library.json').kernel;
 const effect=name=>verificationBatch(kernel.functions.find(f=>f.service===name),model.runtime.services[name].output,model);
 const trace=visible=>['native','portable'].map(engine=>({
   engine,access:[0,0,0,1,0],ledger:{op:'fetch_ipns',ipns:'test-ledger',path:'/proposals.json'},
   digest:{op:'sha256',text:'uor://test#pure-kappa-ledger-v1'},selected:'prism-shell',fields:['nested','nested'],
   denial:{op:'respond',status:403,headers:{'content-type':'application/json','access-control-allow-origin':'*',
     'access-control-expose-headers':'Mcp-Session-Id, MCP-Protocol-Version, WWW-Authenticate, X-UOR-Admission-Kernel',
     'cache-control':'no-store',pragma:'no-cache','x-uor-admission-kernel':policy.kernel},
     body:JSON.stringify({jsonrpc:'2.0',id:1,error:{code:-32003,message:'id'}})},
   visible,jwks:read('/.well-known/jwks.json'),standards:effect('standards.inputs'),replay:effect('protocol.replayInputs')
 }));
 assert.equal(report.bundleSha256,inspection.bundleSha256);
 assert.deepEqual(report.runs,[...trace(['profile','assistants']),...trace(['profile','assistants','teams'])]);
 assert.deepEqual(report.rejections,[...Array(2).fill('INVALID_VERIFICATION_PLAN'),...Array(7).fill('INVALID_VERIFICATION_SUBJECT'),
   ...Array(3).fill('INVALID_REPLAY_CLIENT'),...Array(3).fill('INVALID_TEXT_PORT')]);
 const sections=model.runtime.services['account.visibleSections'];
 sections.output.$filter.from.push('teams');
 sections.output=JSON.parse(JSON.stringify(sections.output,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)
    ?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v));
 const source='blake3:'+Buffer.from(blake3(Buffer.from(JSON.stringify(model)))).toString('hex');
 assert.equal(report.childSource,source);
 assert.notEqual(report.childKernel,inspection.kernelSha256);
 assert.match(report.childKernel,/^[a-f0-9]{64}$/);
 const key=[inspection.bundleSha256,source,report.childKernel].join('/');
 if(!built.has(key)){
   model.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(model.runtime.services);
   rebuild(kernel,model.models['/artifacts/console-ui-model.json'].builtInPrisms,model.graph.transport.partBytes,report.childKernel,
     read('/artifacts/runtime-capabilities.json'),read('/simd-lowering-manifest.json'),model.graph.identityKeys,policy.kernel,model);
   built.add(key);
 }
 return {standards:report.runs[0].standards.ops.length,replay:report.runs[0].replay.ops.length,
   refusals:report.rejections.length,childKernel:report.childKernel};
}
