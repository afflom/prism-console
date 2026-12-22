import assert from 'node:assert/strict';
import {selectedRevision,checkTestnetBuild} from '../verifier/testnet-review.mjs';
import {reviewWorkspaceRevision} from '../verifier/workspace-revision.mjs';
const unexpected=()=>assert.fail('Unexpected workspace request');
await assert.rejects(reviewWorkspaceRevision(unexpected,unexpected,'a'.repeat(64),'mutable'),/immutable/);
const name='alpha',head='1'.repeat(64),owner='uor://owner',reference='edit-'+head+'@'+head;
const instance='blake3:'+'a'.repeat(64),compiler={kernelSha256:'b'.repeat(64),sourceBlake3:'blake3:'+'c'.repeat(64)};
const row={name,head,state:'Running',selected:{instance,reference}};
const registry={type:'prism.testnet.registry.v1',owner,instances:[row]};
assert.deepEqual(selectedRevision(registry,name,head,'Running'),{owner,reference,instance});
for(const rows of [[],[row,row],[{...row,state:'Stopped'}],[{...row,head:'2'.repeat(64)}]]){
 assert.throws(()=>selectedRevision({...registry,instances:rows},name,head,'Running'));
}
const resultSource='blake3:'+'e'.repeat(64),expected={name,head,owner,reference,instance,compiler,resultSource};
const bundle={manifest:{version:'test'},assets:{},wasmBase64:'test'},raw=Buffer.from(JSON.stringify(bundle));
const reply={type:'prism.testnet.workspace-build.v1',name,head,owner,reference,releaseReady:false,
 compiler:{...compiler,bundleBlake3:instance},successor:{baseSource:compiler.sourceBlake3,sourceBlake3:resultSource,generated:true,releaseReady:false,bundle}};
checkTestnetBuild(reply,expected,raw);
for(const change of [{name:'beta'},{head:'stale'},{owner:'uor://different'},{reference:'different'},{releaseReady:true},
 {compiler:{...reply.compiler,bundleBlake3:'other'}},{compiler:{...reply.compiler,kernelSha256:'other'}},
 {successor:{...reply.successor,baseSource:'other'}},{successor:{...reply.successor,bundle:{...bundle,wasmBase64:'other'}}}]){
 assert.throws(()=>checkTestnetBuild({...reply,...change},expected,raw));
}
