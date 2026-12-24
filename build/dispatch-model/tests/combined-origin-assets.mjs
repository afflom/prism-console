// Independent packaging check. The parent Wasm and pinned SQLite adapter are
// inputs, so this cannot stand in for the independent compiler or authorize
// a private successor. Never import the manager or execute the installed Wasm.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {projectCombinedKernel} from '../verifier/combined-origin-kernel.mjs';
import {combinedOriginModels} from '../verifier/combined-origin-models.mjs';
import {originSource,readOriginModel} from '../verifier/modeled-origin.mjs';
import {reviewAdapters,reviewBridgeAdapters} from '../verifier/adapters.mjs';
import {verifyOriginDistribution} from '../verifier/form-release.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const asset=(b,n)=>JSON.parse(b.assets['/artifacts/prism-'+n+'.json'].bodyText);
const shared=process.argv.includes('--shared-browser');
const issuer=process.argv.includes('--issuer-transport');
assert.ok(!(shared&&issuer));
const seed=readFileSync(shared?'build/shared-browser.json':issuer?'build/issuer-transport.json':'build/combined-live.json');
const installed=readFileSync(shared?'build/publisher-shared-browser-bound.json':issuer?'build/publisher-issuer-transport-bound.json':'build/publisher-combined-bound.json');
const modelBytes=readFileSync('tests/replay-bound-origin.json');
const pin='4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90';
const changes=['modeled-replay','separate-issuer'];
const model=readOriginModel(modelBytes,pin,changes);
const subject=shared?{
 bundle:'b2414887ea4a2577dd863eb065844b8b6afe5712bb3cfa847da7731fc9a0ebc6',
 kernel:'1ef6c15af64e5a86a74bc95e4dfcb9fd03995c0bb5ceac708cefc0974ae58be8'
}:issuer?{
 bundle:'d5e40d055a6745ce37864b92fa5153b54459ef51deb4f9492848ce4cac774fde',
 kernel:'e3cd597559ef0e2f8b2c1e73f192c30022eb59907916103d3006e80cd9aaac8d'
}:{
 bundle:'ed96eadf29fda6776b4f3e8120fc7b262c7b009cfc6a0bafc7c37d240b9a34f3',
 kernel:'e03df1cd090665e83e3328061269805655d17bb92b8a23417c8d0265aa94ceda'
};
const driver=asset(JSON.parse(installed),'runtime-library').drivers.edgeHost[3];
const parent=JSON.parse(seed),before=asset(parent,'workspace-source');
const target=originSource(before,{model,changes});
const wasm=projectCombinedKernel(parent,before,target,model);
assert.throws(()=>projectCombinedKernel(parent,before,target,{...model,origin:'https://other.test'}),assert.AssertionError);
const altered=structuredClone(target);
altered.runtime.issuer.discovery.jwks_uri='https://other.test/keys';
assert.throws(()=>projectCombinedKernel(parent,before,altered,model),/Unexpected origin kernel/);
function packageImage(input,adapter,core){
 assert.equal(sha(core),subject.kernel,'Wrong installed kernel');
 return combinedOriginModels(input,adapter,model,changes,[]).pack(core);
}
const expected=packageImage(seed,driver,wasm);
const bytes=Buffer.from(JSON.stringify(expected));
assert.equal(sha(bytes),subject.bundle);
assert.ok(bytes.equals(installed),'Installed image differs from independently packaged bytes');
assert.equal(Object.keys(expected.assets).length,42);
assert.equal(reviewBridgeAdapters(expected,model).bundleSha256,subject.bundle);
assert.throws(()=>reviewAdapters(expected),/Unreviewed identity policy/);
assert.throws(()=>reviewBridgeAdapters(expected,{...model,peerAudience:'https://other.test'}),assert.AssertionError);
assert.throws(()=>packageImage(Buffer.concat([seed,Buffer.from(' ')]),driver,wasm),/Wrong source/);
assert.throws(()=>packageImage(seed,driver+' ',wasm),/Wrong ledger adapter/);
assert.throws(()=>packageImage(seed,driver,wasm.subarray(1)),/Wrong installed kernel/);
// The ordinary origin path must reject the SQLite adapter. It requires
// the separate installation check even when the parent assembles.
assert.throws(()=>verifyOriginDistribution(seed,modelBytes,pin,[],subject,changes),issuer||shared?/Independent distribution differs/:/The origin image has no reviewed base/);
console.log('Projected kernel and 42 assets. Seven substitutions refused.',issuer||shared?'The parent assembles independently.':'Independent parent assembly still required.');
