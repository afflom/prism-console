// Check both operator edits independently of the agent. The compiler still
// supplies the Wasm for this packaging test. This produces no release verdict.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import records from '../models/compiler-release-lineage.json' with {type:'json'};
import {boot,loadHost} from './runtime.mjs';
import {replaceWidth,checkpointWidth} from './chunk-policy-authoring.mjs';
import {combinedDrafts} from '../verifier/combined-drafts.mjs';
import {combinedOriginModels} from '../verifier/combined-origin-models.mjs';
import {readOriginModel} from '../verifier/modeled-origin.mjs';
import {reviewBridgeAdapters} from '../verifier/adapters.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const asset=(b,n)=>JSON.parse(b.assets['/artifacts/prism-'+n+'.json'].bodyText);
const raw=readFileSync('build/publisher-issuer-transport-bound.json');
assert.equal(sha(raw),'d5e40d055a6745ce37864b92fa5153b54459ef51deb4f9492848ce4cac774fde');
const seed=JSON.parse(raw),source=asset(seed,'workspace-source'),library=asset(seed,'runtime-library');
const parent=readFileSync('build/issuer-transport.json');
const changes=['modeled-replay','separate-issuer'];
const model=readOriginModel(readFileSync('tests/replay-bound-origin.json'),
 '4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90',changes);
const first=[records[0],replaceWidth(source.runtime.services['compiler.chunks'])];
const second=[records[1],checkpointWidth(first)];
const replay=ops=>combinedDrafts(source,library,ops);
const [record,policy]=first,[dependent,narrow]=second;
for(const invalid of [
 [record],second,[...first,dependent],[...first,...first],
 [{...record,value:{...record.value,columns:['kernelSha256']}},policy],
 [record,{...policy,service:'compiler.edgeHost'}],
 [...first,dependent,{...narrow,value:32767}],
 [...first,dependent,{...narrow,path:[...narrow.path.slice(0,-1),'/index.html']}]
])assert.throws(()=>replay(invalid),assert.AssertionError);
const expected=['0aab6c70c13bd4883a07ba0777d3b84022bb50b5a5ba372477212f989d062f7c',
 'e2e594fb723790ed0d6bcaea5b911f4af01d52bad86952b78910ec9f0d6bd830'];
for(const portable of [false,true]){
 let base=seed;
 const operations=[];
 for(const edits of [first,second]){
   operations.push(...edits);
   const {pack,added,recordBindings}=combinedOriginModels(parent,library.drivers.edgeHost[3],model,changes,operations);
   if(added.length===2)assert.equal(recordBindings[0].dependencyLayout,recordBindings[1].previousLayout);
   const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
   const decoded=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
   const call=await boot(host,decoded.wasmBytes,decoded.assets,portable);
   const r=await call({action:'rebuild_workspace',context:{view:'bundle',expectedSource:base.manifest.sourceBlake3,edits}});
   assert.ok(!r.isError,r.structuredContent?.code);
   const {bundle,checkpoint,releaseReady}=r.structuredContent;
   assert.equal(releaseReady,false);
   assert.deepEqual(checkpoint.operations,edits);
   const bytes=JSON.stringify(bundle);
   assert.equal(sha(bytes),expected[added.length-1]);
   const projected=pack(Buffer.from(bundle.wasmBase64,'base64'));
   assert.equal(reviewBridgeAdapters(projected,model).bundleSha256,expected[added.length-1]);
   assert.equal(Object.keys(projected.assets).length,42);
   assert.ok(JSON.stringify(projected)===bytes,'Operator checkpoint differs from cumulative replay');
   console.log(portable?'portable':'native',added.at(-1),sha(bytes),bundle.manifest.sha256);
   base=bundle;
 }
}
