// Bind a workspace result to the same owner, ledger head, compiler and
// independently reconstructed distribution that the reviewer selected.
import assert from 'node:assert/strict';
export function selectedRevision(registry,name,head,running){
 assert.equal(registry.type,'prism.testnet.registry.v1');
 assert.ok(typeof registry.owner==='string'&&registry.owner.startsWith('uor://'));
 const rows=registry.instances.filter(row=>row.name===name);
 assert.equal(rows.length,1,'The named Testnet must exist exactly once');
 const [row]=rows;
 assert.equal(row.state,running,'The selected Testnet is not running');
 assert.equal(row.head,head,'The named Testnet has changed since selection');
 assert.match(row.selected.instance,/^blake3:[0-9a-f]{64}$/);
 return {owner:registry.owner,reference:row.selected.reference,instance:row.selected.instance};
}
export function checkTestnetBuild(built,expected,raw){
 const {name,owner,head,reference,instance,compiler,resultSource}=expected;
 assert.deepEqual([built.type,built.name,built.owner,built.head,built.reference,built.releaseReady],
   ['prism.testnet.workspace-build.v1',name,owner,head,reference,false]);
 assert.deepEqual([built.compiler.bundleBlake3,built.compiler.kernelSha256,built.compiler.sourceBlake3],
   [instance,compiler.kernelSha256,compiler.sourceBlake3]);
 const result=built.successor;
 assert.deepEqual([result.generated,result.releaseReady,result.baseSource,result.sourceBlake3],
   [true,false,compiler.sourceBlake3,resultSource]);
 const bytes=Buffer.from(JSON.stringify(result.bundle));
 assert.ok(bytes.equals(raw),'Selected Testnet produced different release bytes');
}
