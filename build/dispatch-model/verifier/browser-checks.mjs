// Verify the model actually served to Testnet and its five consumers.
// Reproduce the historical reader for comparison, but never let it read
// the corrected model or receive any new review classifications here.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
const sha=text=>createHash('sha256').update(text).digest('hex');
const projections=new Map([
 ['29d88ec3c871107d4a82c16f3b723d77877ca290ea843e2e14ba66d63db86414','5c7d435b91e01cf5f1f6a4df72d58e866942f49f1fb7fd4078fa34f7de95bffc'],
 ['f1f90412272390347027032572496a2672e4bdabbf0d36ee8e79a737a6796466','0e5acabd8472a39d244c3bbad8230af5bb1e38e1eff680744ae2a7e542eeee9b']
]);
export function verifyBrowserChecks(bundle,source,tree,text){
 if(!source.runtime.workspaceEditor)return;
 const path='/artifacts/console-ui-model.json';
 const model=source.models[path].browserMeasurements;
 assert.ok(model,'Missing browser measurements');
 const reader=projections.get(sha(canonical(model)));
 assert.ok(reader,'Unreviewed browser measurements');
 assert.deepEqual(JSON.parse(bundle.assets[path].bodyText).browserMeasurements,model,'Browser measurement projection changed');
 // The functions of bootstrap/browser-probes.mjs have their own list.
 if(source.runtime.browserProbes)return;
 const owners=[
   ['browserSamples',reader],
   ['evaluateBrowserProbe','176a23b9078b8aee7820d0a7b83566d8b8493f64aaf93f5cda606bfa3bad758f'],
   ['intentFaults','ce485b1260f45495f238c800db7d14a3d317c3999a4ef5a82b99085856a9e0b0'],
   ['applyIntentFaults','0a0287921716aa6baa7987955a2d1cf2a68eec5fe98cbcadba0d360ab0cae94f'],
   ['runInPrismTestnet','bc2e21e7c8552aa0436bda39c7f0b51885120baf2d832035c67710a6618c64a9']
 ];
 const start=tree.body.findIndex(n=>n.id?.name==='browserSamples');
 assert.ok(start>=0);
 for(const [i,[name,digest]] of owners.entries()){
   const node=tree.body[start+i];
   assert.equal(node?.id?.name,name,'Unexpected Testnet declaration');
   assert.equal(sha(text.slice(node.start,node.end)),digest,'Changed Testnet helper '+name);
 }
}
