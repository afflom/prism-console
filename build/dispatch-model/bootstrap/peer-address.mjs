import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';

// Same bounded URI grammar in the worker and browser. No executable
// expression is constructed from the policy.
function peerAddress(uri,rule){
 if(typeof uri!=='string'||!uri.startsWith(rule.prefix))return false;
 const value=uri.slice(rule.prefix.length),end=value.indexOf('/');
 if(end<1||end>rule.maximum||!rule.initial.includes(value[0])||!rule.paths.includes(value.slice(end)))return false;
 const allowed=rule.initial+rule.extra;
 for(let i=1;i<end;i++)if(!allowed.includes(value[i]))return false;
 return true;
}
export function installPeerAddress(source,lib,host){
 const key='compiler.edgeHost',plan=source.runtime.services[key];
 const fn=lib.kernel.functions.find(f=>f.service===key);
 const layout=()=>host.blake3Hex(Buffer.from(canonical(plan)));
 assert.deepEqual(fn.layouts,[layout()]);
 const expected=plan.output.checks.find(c=>c.error==='INVALID_INTEROP_POLICY').unless.$all.at(-1).$equal[1].$canonical;
 assert.deepEqual(expected,{...source.runtime.interop,maxAgeSeconds:{$get:[{$input:'peer'},'maxAgeSeconds']}});
 function change(model){
   assert.equal(model.peerPattern,'^uor://[a-z0-9][a-z0-9.-]{0,127}/(?:prisms/)?user$');
   delete model.peerPattern;
   model.peerAddress={prefix:'uor://',initial:'abcdefghijklmnopqrstuvwxyz0123456789',extra:'.-',maximum:128,paths:['/user','/prisms/user']};
 }
 change(expected);
 fn.layouts=[layout()];
 const helper=peerAddress.toString().replaceAll(/\n */g,'');
 for(const [parts,policy,uri,anchor] of [
   [lib.drivers.edgeHost,'INTEROP','j','async function projectionRequest('],
   [lib.drivers.controller,'identityPolicy','r.peer','function identityReceipt(']
 ]){
   const before="typeof "+uri+"!=='string'||!new RegExp("+policy+".peerPattern).test("+uri+")";
   const i=parts.findIndex(x=>typeof x==='string'&&x.includes(before));
   assert.ok(i>=0);
   assert.equal(parts[i].split(anchor).length,2);
   parts[i]=parts[i].replace(before,'!peerAddress('+uri+','+policy+'.peerAddress)').replace(anchor,helper+anchor);
 }
 return ()=>change(source.runtime.interop);
}
