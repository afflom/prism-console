// One-time installation on the corrected peer compiler. All subsequent
// builds read the effect routes from the workspace in the installed image.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {modeledExecEffect} from './edge-effect-policy.mjs';

const routes=JSON.parse(readFileSync(new URL('../models/edge-effect-routes.json',import.meta.url)));
const lookup=`  const sources={directory:PRIVATE_DIRECTORY,policy:edgeEffectPolicy};
  let action;
  for(const route of edgeEffectPolicy.routes){
    if(!route.operations.includes(eff.op))continue;
    const [source,key]=route.operand,value=sources[source][key],input=eff[route.field];
    if(route.match==="path"){
      if(input!==value&&input!==value.slice(1))continue;
    }else if(route.match==="prefix"){
      if(input==null)continue;
      if(typeof input!=="string")return {ok:false};
      if(!input.startsWith(value))continue;
    }else throw Error("Unknown effect match");
    action=route.action;
    break;
  }
  if(action==="directory")return directoryEffect(kernelOrAssets);
  if(action!==undefined&&action!=="verifyGrant")throw Error("Unknown effect action");
`;

export function installEffectRoutes(source,lib,host){
 const key='compiler.edgeHost',plan=source.runtime.services[key];
 const fn=lib.kernel.functions.find(f=>f.service===key);
 const layout=()=>host.blake3Hex(Buffer.from(canonical(plan)));
 assert.deepEqual(fn.layouts,[layout()]);
 const guard=plan.output.checks.find(c=>c.error==='INVALID_RELEASE_SELECTION');
 const expected=guard.unless.$all.at(-1).$all.at(-1).$equal[1].$canonical;
 assert.equal(expected.delegatedPrefix,source.runtime.edgeEffectPolicy.delegatedPrefix);
 assert.ok(!Object.hasOwn(expected,'routes')&&!Object.hasOwn(source.runtime.edgeEffectPolicy,'routes'));
 expected.routes=structuredClone(routes);
 fn.layouts=[layout()];

 const old='    if (eff.path === PRIVATE_DIRECTORY.path || eff.path === PRIVATE_DIRECTORY.path.slice(1)) return directoryEffect(kernelOrAssets);\n';
 assert.equal(modeledExecEffect.split(old).length,3);
 // Both address forms prefer a bundled asset. Only CID reads may use a
 // chunk manifest. IPNS resolves its own CID on a miss.
 const ipns=modeledExecEffect.indexOf('  if (eff.op === "fetch_ipns") {');
 const fetch=modeledExecEffect.indexOf('  if (eff.op === "fetch") {',ipns);
 assert.ok(ipns>0&&fetch>ipns);
 const shared=modeledExecEffect.slice(0,ipns)+modeledExecEffect.slice(fetch);
 const dispatch=shared.replace(old,'')
   .replace('if (eff.op === "fetch_cid") {','if (eff.op === "fetch_cid" || eff.op === "fetch_ipns") {')
   .replace('const chunkSpec = kernelChunkManifest?', 'const chunkSpec = eff.op === "fetch_cid" && kernelChunkManifest?')
   .replace('if (!cidPath) return','if (eff.op === "fetch_ipns") cidPath = await resolveIpnsCid(eff.ipns);\n    else if (!cidPath) return')
   .replace('  const kernelAssets =',lookup+'  const kernelAssets =')
   .replace('ok && eff.text?.startsWith(edgeEffectPolicy.delegatedPrefix)','ok && action==="verifyGrant"')
   .replace(/^ +/gm,'');
 assert.ok(dispatch.includes('ok && action==="verifyGrant"'));
 const pieces=lib.drivers.edgeHost;
 assert.equal(pieces[3].split(modeledExecEffect).length,2);
 pieces[3]=pieces[3].replace(modeledExecEffect,()=>dispatch);
 // The original guard accepts only the parent policy. Install the new
 // guard before asking it to compile the routed policy.
 return ()=>{source.runtime.edgeEffectPolicy.routes=structuredClone(routes)};
}
