// Independent packaging check. The parent Wasm and pinned SQLite adapter are
// inputs, so this cannot stand in for the independent compiler or authorize
// a private successor. Never import the manager or execute the installed Wasm.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {projectCombinedKernel} from '../verifier/combined-origin-kernel.mjs';
import {transportFromModels} from '../verifier/authoring.mjs';
import {originSource,originAssets,readOriginModel} from '../verifier/modeled-origin.mjs';
import {projectController} from '../verifier/adapters.mjs';
import {sections,edgePieces} from '../verifier/driver-ports.mjs';
import {verifyOriginDistribution} from '../verifier/form-release.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const asset=(b,n)=>JSON.parse(b.assets['/artifacts/prism-'+n+'.json'].bodyText);
const seed=readFileSync('build/combined-live.json');
const installed=readFileSync('build/publisher-combined-bound.json');
const modelBytes=readFileSync('tests/replay-bound-origin.json');
const pin='4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90';
const changes=['modeled-replay','separate-issuer'];
const model=readOriginModel(modelBytes,pin,changes);
const subject={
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
 assert.equal(sha(input),'6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be','Wrong source');
 assert.equal(sha(adapter),'39ff6887a11010c52b81e96b96180c98519d8df154bf4fa8270334ea86da298c','Wrong ledger adapter');
 assert.equal(sha(core),subject.kernel,'Wrong installed kernel');
 const base=JSON.parse(input),old=asset(base,'workspace-source'),lib=asset(base,'runtime-library');
 const next=originSource(old,{model,changes},lib.kernel.functions);
 originAssets(base.assets,old,next);
 const ui='/artifacts/console-ui-model.json';
 const journeys=next.models[ui].userJourneys.filter(r=>r.id.startsWith('J-23-'));
 assert.equal(journeys.length,1);
 const checks=journeys[0].probe.checks;
 assert.equal(checks[0][2],'https://prism.uor.foundation/oauth/client-metadata.json');
 checks[0][2]=model.client.client_id;
 const controller=projectController(old,lib.drivers,JSON.parse(base.assets[ui].bodyText)).map(r=>r[1]).join('');
 const identity=JSON.stringify(old.runtime.interop);
 assert.equal(controller.split(identity).length,2,'Missing or duplicated identity policy');
 base.assets['/manager-app.js'].bodyText=controller.replace(identity,()=>JSON.stringify(next.runtime.interop));
 lib.drivers.edgeHost[3]=adapter;
 const blocks=sections(next,lib.drivers);
 base.assets['/artifacts/edge-translator-shim.js'].bodyText=edgePieces(lib.drivers,next.runtime,blocks).map(r=>r[1]).join('');
 const last=Object.keys(old.runtime.services).at(-1);
 return transportFromModels(base,next,lib,last,[],core,true);
}
const expected=packageImage(seed,driver,wasm);
const bytes=Buffer.from(JSON.stringify(expected));
assert.equal(sha(bytes),subject.bundle);
assert.ok(bytes.equals(installed),'Installed image differs from independently packaged bytes');
assert.equal(Object.keys(expected.assets).length,42);
assert.throws(()=>packageImage(Buffer.concat([seed,Buffer.from(' ')]),driver,wasm),/Wrong source/);
assert.throws(()=>packageImage(seed,driver+' ',wasm),/Wrong ledger adapter/);
assert.throws(()=>packageImage(seed,driver,wasm.subarray(1)),/Wrong installed kernel/);
// No relaxation of the independent origin gate. Replace this negative
// expectation with positive assembly once the new base has been reviewed.
assert.throws(()=>verifyOriginDistribution(seed,modelBytes,pin,[],subject,changes),/The origin image has no reviewed base/);
console.log('Projected kernel and 42 assets. Five substitutions refused. Independent parent assembly still required.');
