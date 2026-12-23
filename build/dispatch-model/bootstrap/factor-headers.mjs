import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';

export function factorHeaders(source,lib,host){
 const headers={'content-type':'application/json','access-control-allow-origin':'*',
   'access-control-expose-headers':'Mcp-Session-Id, MCP-Protocol-Version, WWW-Authenticate, X-UOR-Admission-Kernel',
   'cache-control':'no-store',pragma:'no-cache','x-uor-admission-kernel':{$model:'kernelVersion'}};
 const group={'ingress.authorize':8,'ingress.exchange':4,'ingress.request':2,
   'response.snapshot':2,'response.media':3,'response.token':3};
 for(const [key,count] of Object.entries(group)){
   const plan=source.runtime.services[key];
   const fn=lib.kernel.functions.find(f=>f.service===key);
   const layout=()=>host.blake3Hex(Buffer.from(canonical(plan)));
   assert.deepEqual(fn.layouts,[layout()]);
   assert.ok(!JSON.stringify(plan).includes('"jsonHeaders"'));
   let seen=0;
   function replace(node){
     if(!node||typeof node!=='object')return;
     if(node.op==='respond'&&JSON.stringify(node.headers)===JSON.stringify(headers)){
       node.headers={$input:'jsonHeaders'};
       seen++;
     }
     for(const child of Object.values(node))replace(child);
   }
   replace(plan.output);
   assert.equal(seen,count,key);
   plan.output={$let:[['jsonHeaders',headers],plan.output]};
   fn.layouts=[layout()];
 }
}
