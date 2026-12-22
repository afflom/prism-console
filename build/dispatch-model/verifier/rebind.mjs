// Reviewed layouts for the offline dependency-editing profile.
import assert from 'node:assert/strict';
import {digest} from './lowering.mjs';
export const rebindPins={
 installProjection:'d2e2c95fd4b7f8041429872c73e3808888d910de0559981e2d09646bfb536c2c',
 describeControl:'8a751d19661f29b7fbb76d630dba308fc8eece01ec7fc981cfc8581938eed5b7',
 formEdit:'3af5e356060df6a39a2eaa3582ed30554dd972b47b0e03a9377db7d4f7956ca7',
 composeReceipt:'5bc25d4e0a37d5b4309690dd6647901c4816e94e1ccf68ef4d1185e9a71f8edb'
};
const input=$input=>({$input}),get=(...$get)=>({$get}),field=k=>get(input('calculation'),k);
const assetBranches=get(get(get(input('root'),'runtime','services'),'compiler.assetBody'),'output','$branch');
export function inheritedRules(rules){
 const install=structuredClone(rules['compiler.installProjection']);
 assert.equal(digest(install),rebindPins.installProjection);
 const branches=install.output.$branch;
 const writes=branches[1].$let.at(-1).$branch[2].$branch[2].$let;
 for(const k of ['registerMeasure','exposeMeasure','requireMeasure']){
   const row=writes.find(([name])=>name===k);
   row[1]=row[1].$branch[2];
 }
 assert.equal(writes.splice(4,1)[0][0],'revisionMenu');
 const reads=branches[2].$branch[2].$branch[1].$branch[1].$let;
 assert.deepEqual(reads.splice(-2,1)[0],['assetBranches',assetBranches]);
 reads[reads.length-1]=expandAssetLookup(reads.at(-1));
 const describe=structuredClone(rules['compiler.describeControl']);
 assert.equal(digest(describe),rebindPins.describeControl);
 describe.output=describe.output.$branch[2];
 const choice=describe.output.$branch[1].$branch;
 choice[1]=choice[1].$let[0][1];
 return {...rules,'compiler.describeControl':describe,'compiler.installProjection':install};
}
export function expandAssetLookup(value){
 return JSON.parse(JSON.stringify(value).replaceAll(JSON.stringify(input('assetBranches')),JSON.stringify(assetBranches)));
}
export function revisionMutation(x){
 return [
 ['replaceIndex',field('rows'),field('oldIndex'),field('port')],
 ['put',field('catalog'),'output',field('replacement')],
 ['append',field('menu'),field('option')]
 ].some(expected=>JSON.stringify(x)===JSON.stringify(expected));
}
