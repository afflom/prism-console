// Isolate the projection step that follows package verification. These
// disposable inputs do not constitute a signed package or journey report.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {discoveryForHandoff,installationDiscovery} from '../verifier/installation-discovery.mjs';
import {publisherExpectations} from '../verifier/publisher-machine.mjs';
import {disposableIssuer} from './disposable-issuer.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex'),random=()=>randomBytes(32).toString('hex');
const [path='build/checkpoint-mcp.json',imageSha256='d31e8ed86d439b8e29e2ce4fe11b0f8207dc9f78332444bc9f915210af57e2ba']=process.argv.slice(2);
const bytes=readFileSync(path),bundle=JSON.parse(bytes);
assert.equal(sha(bytes),imageSha256);
const {model}=await disposableIssuer(),modelBytes=Buffer.from(JSON.stringify(model));
const oauthKeys={keys:[{...generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}),kid:'fixture',alg:'EdDSA',use:'sig'}]};
const receiptSha256=random();
const ledger={kind:'publisher-testnet',publisher:'uor://uor.foundation',installationSha256:receiptSha256,ledgerSha256:random()};
const receipt={ledger,origin:model.origin,imageSha256,receiptSha256,slotSha256:random(),
 requestSha256:random(),packageManifestSha256:random(),modelSha256:sha(modelBytes),oauthJwksSha256:sha(canonical(oauthKeys))};
const inputs={modelBytes,oauthKeys};
const load=(r=receipt,c=inputs)=>discoveryForHandoff(bytes,r,c);
const installed=load(),projection=installationDiscovery(installed);
assert.equal(installed.imageSha256,imageSha256);
assert.equal(installed.requestSha256,receipt.requestSha256);
assert.equal(installed.packageManifestSha256,receipt.packageManifestSha256);
assert.deepEqual(installed.ledger,ledger);
assert.deepEqual(projection.jwks,oauthKeys);
assert.equal(projection.servedMetadata[1].jwks_uri,model.origin+'/oauth/identity/jwks.json');
assert.equal(projection.issuerKeysSha256,sha(canonical({keys:model.openid.keys})));
assert.equal(installationDiscovery({...installed}),undefined);
const admission={engines:['native','portable'],contradictions:[],allPassed:true};
const expected=publisherExpectations(bundle,model.origin,installed.jwksSha256,admission,installed.issuerDiscoverySha256,installed);
assert.deepEqual(expected.servedMetadata,projection.servedMetadata);
const {oauthJwksSha256,...original}=receipt;
assert.equal(load(original,{modelBytes}),original);
let rejected=0;
function reject(r,c){
 assert.throws(()=>load(r,c),assert.AssertionError);
 rejected++;
}
reject(original,inputs);
reject(receipt,{modelBytes});
reject(receipt,{oauthKeys});
reject(receipt,{modelBytes,oauthKeys:{keys:model.openid.keys}});
reject(receipt,{modelBytes:Buffer.concat([modelBytes,Buffer.from(' ')]),oauthKeys});
for(const name of ['requestSha256','packageManifestSha256','slotSha256','modelSha256','oauthJwksSha256'])
 reject({...receipt,[name]:undefined});
for(const name of ['imageSha256','receiptSha256','oauthJwksSha256','modelSha256','issuerDiscoverySha256','jwksSha256'])
 reject({...receipt,[name]:random()});
reject({...receipt,origin:'https://other.test'});
assert.equal(sha(bytes),imageSha256);
console.log('Bound verified package inputs to the machine review and rejected',rejected,'changes');
