// Reconstruct solely from the preceding installation and approved zero ranges.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {contractProfile} from '../verifier/check.mjs';
import {rebuild} from '../verifier/kernel.mjs';
import {transportFromModels} from '../verifier/authoring.mjs';
import {installation} from './receipts-inputs.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=name=>readFileSync('build/'+name+'-seed.json','utf8');
const prior=read('receipts');
assert.equal(sha(prior),installation);
const doc=JSON.parse(prior),asset=n=>JSON.parse(doc.assets['/artifacts/'+n+'.json'].bodyText);
const source=asset('prism-workspace-source'),lib=asset('prism-runtime-library');
const [base,region]=lib.kernel.data[1];
const gaps=[[1049457,127],[1064332,43],[1081586,6386],[1125649,127],[1134347,66]];
let cursor=base;
const data=[];
for(const [address,length] of gaps){
 assert.ok(cursor<address);
 assert.equal(region.slice(address-base,address-base+length),'\0'.repeat(length));
 data.push([cursor,region.slice(cursor-base,address-base)]);
 cursor=address+length;
}
data.push([cursor,region.slice(cursor-base)]);
lib.kernel.data.splice(1,1,...data);
const kernel='f7eb5d1eee7921b893fd5e478ead93dca6101b0551f2c7f92e1a4447327fa8f1';
const profile=contractProfile(read('factor'),true);
profile.factor.receipts=true;
let built;
function assemble(k,s){
 const resolved=structuredClone(s);
 resolved.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(s.runtime.services);
 let bytes;
 built=rebuild(k,asset('console-ui-model').builtInPrisms,s.graph.transport.partBytes,kernel,
   asset('runtime-capabilities'),JSON.parse(doc.assets['/simd-lowering-manifest.json'].bodyText),
   s.graph.identityKeys,doc.manifest.admissionKernelVersion,resolved,x=>bytes=x,profile);
 assert.ok(bytes);
 return bytes;
}
const reconstructed=transportFromModels(doc,source,lib,Object.keys(source.runtime.services).at(-1),[],assemble);
const raw=JSON.stringify(reconstructed);
assert.ok(raw===read('sparse'),'Independent assembly differs from the installed bundle');
const review={parent:installation,gaps,kernel,bundle:sha(raw),bytes:Buffer.byteLength(raw),assets:Object.keys(reconstructed.assets).length,
 functions:built.functions,transitions:built.transitionCases,byteIdentical:built.byteIdentical,releaseReady:false};
writeFileSync('build/sparse-review.json',JSON.stringify(review,null,2)+'\n');
console.log(JSON.stringify(review));
