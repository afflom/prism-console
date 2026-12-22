// Bind a recorded publication asset to the immutable distribution that is rebuilding.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {lifecycleInstallation} from '../verifier/testnet-lifecycle.mjs';
import {blake3} from '@noble/hashes/blake3';
const {source,rules,finish}=await installation('testnet-lifecycle','recording-input',lifecycleInstallation,[542,545,799]);
const input=$input=>({$input}),get=(...$get)=>({$get}),eq=(...$equal)=>({$equal}),branch=(...$branch)=>({$branch});
const feed=source.models['/catalog/uor-foundation.json'];
const recordings=feed.items.flatMap(item=>(item.embeds??[]).flatMap(embed=>embed.recording?[embed.recording]:[]));
assert.equal(recordings.length,1);
const [{path}]=recordings;
function once(service,predicate){
 const matches=[];
 function visit(node){
  if(node&&typeof node==='object'){
   if(predicate(node))matches.push(node);
   Object.values(node).forEach(visit);
  }
 }
 visit(rules['compiler.'+service].output);
 assert.equal(matches.length,1,service);
 return matches[0];
}
const {effect}=once('workspaceCall',node=>node.kind==='compile');
assert.equal(effect.ops.length,2);
effect.ops.push({op:'fetch_cid',path});
const generate=once('continue',node=>node.$project?.[0]==='compiler.generate').$project;
const leaf={$item:[get(input('reply'),'results'),2]};
generate[1]={$with:[generate[1],{recordings:{[path]:branch(eq(get(leaf,'status'),200),get(leaf,'bodyBase64'),'')}}]};
const observer=once('assetDocuments',node=>node.$observe?.[0]==='media').$observe;
// Hydrate the parsed publication model after capturing the unmodified workspace
// source. The catalog publisher still consumes its original inline-media ABI.
const recording=get(input('embed'),'recording');
const has=value=>({$present:value});
const embeds={$flatMap:{from:get(input('models'),'/catalog/uor-foundation.json','items'),as:'item',where:true,
 select:branch(has(get(input('item'),'embeds')),get(input('item'),'embeds'),[])}};
const hydrate={$reduce:{from:embeds,as:'embed',initial:true,
 where:{$any:[has(get(recording,'contentDigest')),has(get(recording,'bytes'))]},
 select:{$let:[
  ['encoded',get(input('frame'),'args','recordings',get(recording,'path'))],
  ['bytes',{$base64Bytes:input('encoded')}],
  ['matches',{$all:[{$not:has(get(recording,'bodyBase64'))},
   eq(get(recording,'contentDigest'),{$join:['blake3:',{$blake3:input('bytes')}]}),
   eq(get(recording,'bytes'),{$length:input('bytes')})]}],
  {$update:['put',recording,'bodyBase64',branch(input('matches'),input('encoded'),'')]}
 ]}}};
observer[1]={$let:[['hydrated',hydrate],observer[1]]};
function reference(){
 const [recording]=recordings,bytes=Buffer.from(recording.bodyBase64,'base64');
 assert.equal(bytes.toString('base64'),recording.bodyBase64);
 delete recording.bodyBase64;
 recording.contentDigest='blake3:'+Buffer.from(blake3(bytes)).toString('hex');
 recording.bytes=bytes.length;
 return [];
}
await finish('Named Testnet build differs from the reviewed selection.',reference,[path]);
