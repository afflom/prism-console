// Exercise the emitted worker's cold path and the response function that
// now owns invalidation. No resolver or external transport is available.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {combinedBrowser} from '../verifier/combined-origin.mjs';
import {loadHost} from './runtime.mjs';
const raw=readFileSync(combinedBrowser.projectionPath);
assert.equal(createHash('sha256').update(raw).digest('hex'),combinedBrowser.projected);
const text=JSON.parse(raw).assets['/artifacts/edge-translator-shim.js'].bodyText;
const {serveEntry,kernelAnswer,workspaceCache}=await loadHost(text+`
resolveDnsAuthority=async()=>({ipns:'fixture'});
resolveEdgeKernel=async()=>null;
export {serveEntry,kernelAnswer,workspaceCache};
`);
for(const [path,method] of [['/','GET'],['/mcp','POST']]){
 const response=await serveEntry(new Request('https://bridge.test'+path,{method}),{});
 assert.equal(response.status,503);
 assert.deepEqual(await response.json(),{error:'TESTNET_NOT_INSTALLED'});
}
const [one,two]=['a','b'].map(c=>({ledgerId:c.repeat(64)}));
const keys=['first','second','third'];
const request=new Request('https://bridge.test/mcp');
for(const [changes,left] of [
 [{invalidateCacheKey:'first'},['second','third']],
 [{invalidateCacheKeys:['first','third']},['second']],
 [{invalidateAllCache:true},[]]
]){
 for(const key of keys)for(const kernel of [one,two])workspaceCache(kernel).set(key,key);
 const reply={...changes,status:200,body:'fixture'};
 assert.throws(()=>kernelAnswer(reply,request),/Ledger unavailable/);
 kernelAnswer(reply,request,one);
 assert.deepEqual([...workspaceCache(one).keys()],left);
 assert.deepEqual([...workspaceCache(two).keys()],keys);
}
console.log('Two cold requests refused. All three cache invalidations stayed on their own ledger.');
