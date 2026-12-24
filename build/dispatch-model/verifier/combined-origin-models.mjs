import {declaredParent,selfTestParent,sharedEnrollmentParent,combinedEnrollmentParent,enrollmentParent,signingParent} from './combined-image.mjs';
// Inputs to the independent assembler and packager. This step neither
// consumes the installed kernel nor establishes approval of any kernel.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {originSource,originAssets,checkOriginEdits} from './modeled-origin.mjs';
import {combinedDrafts} from './combined-drafts.mjs';
import {projectController} from './adapters.mjs';
import {sections,edgePieces} from './driver-ports.mjs';
import {transportFromModels} from './authoring.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const asset=(b,n)=>JSON.parse(b.assets['/artifacts/prism-'+n+'.json'].bodyText);
const adapters=new Map([
 [declaredParent,'4fc921c1348834a1281bddf9abbbc8472ccb557828a5193a9902787933840300'],
 [selfTestParent,'4fc921c1348834a1281bddf9abbbc8472ccb557828a5193a9902787933840300'],
 [sharedEnrollmentParent,'125ad1ef386e8149146398dce07d33ff52a0319d9b53df4a1a04404d036d94da'],
 [combinedEnrollmentParent,'4b8e74df1ce1aee348636bca444dced68088742ebec6e7b817da1ea6c0633fe3'],
 [enrollmentParent,'963238ae1fcff4c793d1288653eece4171ca86441dc6b299026996ed33fe9035'],
 [signingParent,'963238ae1fcff4c793d1288653eece4171ca86441dc6b299026996ed33fe9035'],
 ['72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800','963238ae1fcff4c793d1288653eece4171ca86441dc6b299026996ed33fe9035'],
 ['6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be','39ff6887a11010c52b81e96b96180c98519d8df154bf4fa8270334ea86da298c'],
 ['51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb','bb06e7e6f496f64bf8a099c46ee35569a46fc46c51d3bb9ed63e572e6d5b1378'],
 ['e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536','0b87e4728550aa60bb62032e6ba6a7c27d022e80fb0c443a2145541ce09ab608']
]);
export function combinedOriginModels(input,adapter,model,changes,operations){
 const expected=adapters.get(sha(input));
 assert.ok(expected,'Wrong source');
 assert.equal(sha(adapter),expected,'Wrong ledger adapter');
 assert.equal(model.origin,[signingParent,enrollmentParent,combinedEnrollmentParent,sharedEnrollmentParent,selfTestParent,declaredParent].includes(sha(input))?'https://review.test':'https://bridge.test');
 assert.equal(model.peerAudience,model.origin);
 assert.deepEqual(changes,['modeled-replay','separate-issuer']);
 const base=JSON.parse(input),old=asset(base,'workspace-source');
 const replay=combinedDrafts(old,asset(base,'runtime-library'),operations);
 const {src,lib,last,added}=replay;
 checkOriginEdits(old,src,operations,model);
 const next=originSource(src,{model,changes},lib.kernel.functions);
 originAssets(base.assets,old,next);
 const ui='/artifacts/console-ui-model.json';
 const journeys=next.models[ui].userJourneys.filter(r=>r.id.startsWith('J-23-'));
 assert.equal(journeys.length,1);
 const checks=journeys[0].probe.checks;
 assert.equal(checks[0][2],'https://prism.uor.foundation/oauth/client-metadata.json');
 checks[0][2]=model.client.client_id;
 base.assets['/manager-app.js'].bodyText=projectController(next,lib.drivers,
   JSON.parse(base.assets[ui].bodyText),undefined,model.peerAudience,input).map(r=>r[1]).join('');
 lib.drivers.edgeHost[3]=adapter;
 const blocks=sections(next,lib.drivers);
 base.assets['/artifacts/edge-translator-shim.js'].bodyText=edgePieces(lib.drivers,next.runtime,blocks).map(r=>r[1]).join('');
 return {...replay,next,pack:core=>transportFromModels(structuredClone(base),next,lib,last,added,core,true)};
}
