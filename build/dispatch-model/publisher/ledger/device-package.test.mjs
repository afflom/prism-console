import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {membershipHost} from '../../tests/membership-image.mjs';
import {stagedBytes} from '../../verifier/uorc.mjs';
import {devicePackage} from './device-package.mjs';

test('Prism binds device policy and private participant implementation to the ordered UORC frames',async()=>{
 const files=devicePackage(process.env.PRISM_DEVICE_OUTPUT);
 const model=JSON.parse(files.get('participant.json'));
 assert.equal(model.publisher,'uor://uor.foundation');
 assert.equal(model.visibility,'private');
 assert.deepEqual(model.files.map(f=>f.path),Array.from(files.keys()).filter(k=>k!=='participant.json').sort());
 for(const {path,sha256} of model.files){
   const data=files.get(path);
   assert.equal(createHash('sha256').update(data).digest('hex'),sha256);
   assert.doesNotMatch(data.toString(),/node:sqlite|node:fs|activateGenesis|fixture-reviewer|github\.com\/afflom|^-----BEGIN [^\r\n]*KEY-----/m);
 }
 const artifacts=['participant.json','ledger-placement.json','ledger-transition.json'].map(name=>({
   path:'/artifacts/ledger-device/'+name,mediaType:'application/json',contentType:'application/json',
   contentText:files.get(name).toString()
 }));
 const call=await membershipHost();
 const {structuredContent:bundle}=await call({artifacts},'prism_assemble_bundle');
 assert.equal(bundle.assembled,true);
 assert.equal(bundle.admissionPassed,true);
 assert.deepEqual(bundle.contradictions,[]);
 const expected=artifacts.flatMap(a=>stagedBytes(a.path,a.contentType,Buffer.from(a.contentText),46000).chunks);
 assert.deepEqual(bundle.chunks,expected);
 assert.deepEqual(bundle.requiredChunkTags,expected.map(c=>c.tagSha256));
 const receipt=JSON.parse(readFileSync(new URL('../../models/ledger-device-receipt.json',import.meta.url)));
 assert.deepEqual(bundle.emissionReceipt,receipt);
 const {structuredContent:v}=await call({receipt,contentText:JSON.stringify(bundle.requiredChunkTags)},'prism_verify_emission');
 assert.equal(v.verified,true);
 assert.equal(v.computedContentBlake3,receipt.outputBlake3);
 assert.equal(v.computedSeal,receipt.emissionTagSha256);
 if(process.env.PRISM_DEVICE_SEAL_OUTPUT)
   writeFileSync(process.env.PRISM_DEVICE_SEAL_OUTPUT,JSON.stringify(bundle)+'\n',{flag:'wx'});
});
