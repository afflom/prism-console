// Exercise the same offline checks used when reopening a detached review.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifyObservedCredentials} from '../verifier/evidence-review.mjs';
import {partitionLengths} from '../verifier/browser-release.mjs';
const [image,reports,origin]=process.argv.slice(2);
const bytes=readFileSync(image),inspected={bundleSha256:createHash('sha256').update(bytes).digest('hex')};
const path='/artifacts/prism-workspace-source.json';
const policy=JSON.parse(JSON.parse(bytes).assets[path].bodyText).runtime.issuer;
const load=name=>JSON.parse(readFileSync(reports+'/'+name+'-report.json'));
const check=(issuer,proof)=>verifyObservedCredentials(issuer,proof,inspected,policy,origin?{origin}:undefined);
check(load('issuer'),load('passkey'));
for(const alter of [
 i=>i.receipts[0].id_token+='x',
 i=>i.receipts[1].id_token+='x',
 i=>i.refused.pop(),
 (_,p)=>p.events[1].signature='AA',
 (_,p)=>p.events[2]=p.events[1]
]){
 const issuer=load('issuer'),proof=load('passkey');
 alter(issuer,proof);
 assert.throws(()=>check(issuer,proof));
}
const split=Buffer.from('a'.repeat(37999)+'€');
assert.deepEqual(partitionLengths(path,split,38000,false),[37999,3]);
console.log('Verified credentials, five refusals and the source UTF-8 boundary');
const {registerAttestations}=await import('../verifier/attestations.mjs');
const candidate=JSON.parse(bytes);
const stage=JSON.parse(readFileSync(reports+'/stage-envelope.json'));
const pins=JSON.parse(readFileSync('verifier/policy.json'));
let checked=false;
registerAttestations({observed:{},inspection:inspected,version:pins.version,kernelVersion:pins.kernel,
 source:name=>candidate.assets[name].bodyText,
 test(id,artifact,scope,input,verify,mutations){
   if(id!=='in-toto.v1')return;
   assert.equal(verify(input),true);
   for(const mutate of Object.values(mutations)){
     const copy=structuredClone(input);
     mutate(copy);
     assert.equal(verify(copy),false);
   }
   checked=true;
 }},candidate,stage);
assert.ok(checked);
console.log('Verified the signed source part and refused changes to the signer and signature');
