// Before executing any worker bytes, compare the requested installation
// against the separately reviewed distribution and public origin model.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {originAssets,originSource,readOriginModel,stable} from './modeled-origin.mjs';
import {canonical} from './canonical.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const pack=x=>Buffer.from(JSON.stringify(x));
const read=(image,path)=>JSON.parse(image.assets[path].bodyText);
const edge='/artifacts/edge-translator-shim.js',source='/artifacts/prism-workspace-source.json';
const library='/artifacts/prism-runtime-library.json';
const changes=['modeled-replay','separate-issuer'];

export function reviewTeamOrigin(seed,seedSha256,modelBytes,modelSha256,slot,spec,requestBytes){
 assert.equal(sha(seed),seedSha256,'Different development distribution');
 assert.ok(requestBytes.equals(Buffer.from(canonical(spec))),'Different unsigned request');
 assert.equal(spec.unsigned,true);
 assert.equal(spec.changeStable,false);
 assert.equal(spec.publisher,'uor://uor.foundation');
 const model=readOriginModel(modelBytes,modelSha256,changes);
 const base=JSON.parse(seed),before=read(base,source),lib=read(base,library);
 const next=originSource(before,{model,changes},lib.kernel.functions);
 const checks=next.models['/artifacts/console-ui-model.json'].userJourneys
   .find(j=>j.id==='J-23-mcp-oauth-cimd-compliance').probe.checks;
 assert.deepEqual(checks[0],['clientId','equals',stable+'/oauth/client-metadata.json']);
 checks[0][2]=model.client.client_id;

 // The request worker has a separate adapter pin. Only the
 // surrounding interop and issuer policies may change with the address.
 const adapter=read(slot,library).drivers.edgeHost[3];
 const original=lib.drivers.edgeHost[3];
 // An updated declaration can change the seed digest without changing
 // the request worker. Require the exact reviewed pair of worker bodies.
 const adapterPin=new Map([
   ['a8d2fd2517b1382bfb10d2ede6ec37e6b83d6853f4df0e160d44b8cc85eecd55','963238ae1fcff4c793d1288653eece4171ca86441dc6b299026996ed33fe9035'],
   ['c7d85a6a3e593dafaa6eff67575824f9ed542019ee41a75216800a2047e77ee9','125ad1ef386e8149146398dce07d33ff52a0319d9b53df4a1a04404d036d94da'],
   ['c12c6b4a7b5d0cc22152230a3f483d2a0888c51069db94e15a903b745bde1bda','4fc921c1348834a1281bddf9abbbc8472ccb557828a5193a9902787933840300']
 ]).get(sha(original));
 assert.ok(adapterPin,'Unreviewed source adapter');
 assert.equal(sha(adapter),adapterPin,'Different isolated adapter');
 lib.drivers.edgeHost[3]=adapter;
 const expected=pack(lib);
 assert.ok(expected.equals(Buffer.from(slot.assets[library].bodyText)),'Different runtime library');
 next.library='blake3:'+Buffer.from(blake3(expected)).toString('hex');
 assert.ok(pack(next).equals(Buffer.from(slot.assets[source].bodyText)),'Different workspace source');
 originAssets(base.assets,before,next);
 const text=base.assets[edge].bodyText;
 assert.equal(text.split(original).length,2);
 base.assets[edge].bodyText=text.replace(original,()=>adapter);
 for(const path of [edge,'/oauth-authorization-server.json','/oauth-protected-resource.json',
   '/oauth/client-metadata.json','/.well-known/jwks.json','/artifacts/oauth-protocol-model.json']){
   assert.ok(base.assets[path].bodyText===slot.assets[path].bodyText,'Different projection at '+path);
 }
}
