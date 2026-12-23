// Use the two #8 operator edits and the #31 source assembler. Do not
// obtain expected bytes, edit order or checksums from the SDK.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {issuerTransport} from '../verifier/combined-origin.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

export async function operatorDraft(root,slot){
 const {image,modelPath}=slot;
 assert.equal(sha(image),issuerTransport.projected);
 const base=readFileSync(resolve(root,issuerTransport.seedPath));
 assert.equal(sha(base),issuerTransport.candidate);
 const load=name=>import(resolve(root,name+'.mjs'));
 const {replaceWidth,checkpointWidth}=await load('tests/chunk-policy-authoring');
 const {assembleOriginKernel}=await load('verifier/form-release');
 const {combinedOriginModels}=await load('verifier/combined-origin-models');
 const {readOriginModel}=await load('verifier/modeled-origin');
 const records=JSON.parse(readFileSync(resolve(root,'models/compiler-release-lineage.json')));
 const asset=(raw,name)=>JSON.parse(JSON.parse(raw).assets['/artifacts/prism-'+name+'.json'].bodyText);
 const rule=asset(base,'workspace-source').runtime.services['compiler.chunks'];
 const first=[records[0],replaceWidth(rule)];
 const edits=[...first,records[1],checkpointWidth(first)];
 const changes=['modeled-replay','separate-issuer'],raw=readFileSync(modelPath),pin=sha(raw);
 const model=readOriginModel(raw,pin,changes);
 const adapter=asset(image,'runtime-library').drivers.edgeHost[3];
 const kernel='2cd71fc2bdd476e618cc42748c92b33c3f20bb4c1a01d1206c9fc3f79fd39539';
 const core=assembleOriginKernel(base,raw,pin,edits,kernel,changes);
 assert.equal(sha(core),kernel);
 const {pack,recordBindings}=combinedOriginModels(base,adapter,model,changes,edits);
 assert.equal(recordBindings.length,2);
 assert.equal(recordBindings[0].dependencyLayout,recordBindings[1].previousLayout);
 const bytes=Buffer.from(JSON.stringify(pack(core)));
 assert.equal(sha(bytes),'e2e594fb723790ed0d6bcaea5b911f4af01d52bad86952b78910ec9f0d6bd830');
 return {bytes,edits};
}
