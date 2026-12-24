import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';

export function installIssuerRequests(source,lib,host){
 const requests=JSON.parse(readFileSync(new URL('../models/issuer-requests.json',import.meta.url)));
 const service=source.runtime.services['compiler.edgeHost'];
 const fn=lib.kernel.functions.find(f=>f.service==='compiler.edgeHost');
 const layout=()=>host.blake3Hex(Buffer.from(canonical(service)));
 assert.deepEqual(fn.layouts,[layout()]);
 const checks=service.output.checks.find(c=>c.error==='INVALID_ISSUER_POLICY').unless.$all;
 assert.deepEqual(checks[0],{$equal:[{$length:{$keys:{$input:'issuer'}}},6]});
 assert.ok(!source.runtime.issuer.requests);
 checks[0].$equal[1]++;
 // Keep discovery last so origin rebinding still targets discovery alone.
 checks.splice(-1,0,{$equal:[{$canonical:{$get:[{$input:'issuer'},'requests']}},{$canonical:{$data:requests}}]});
 fn.layouts=[layout()];
 const parts=lib.drivers.edgeHost;
 const i=parts.findIndex(p=>typeof p==='string'&&p.includes('function issuerForm('));
 const targets={
   authorize:'issuerForm(f.searchParams,',exchange:'issuerForm(new URLSearchParams(i),',
   reserved:'',prompts:'p.prompt&&!',maxField:'e.length>',maxNonce:'p.nonce?.length>',
   maxAuthorization:'h.length>',maxBody:'i.length>'
 };
 assert.deepEqual(Object.keys(targets).sort(),Object.keys(requests).sort());
 for(const [key,prefix] of Object.entries(targets)){
   const before=prefix+JSON.stringify(requests[key]).replaceAll('"',"'");
   assert.equal(parts[i].split(before).length,2,key);
   parts[i]=parts[i].replace(before,prefix+'ISSUER.requests.'+key);
 }
 return ()=>{source.runtime.issuer.requests=requests};
}
