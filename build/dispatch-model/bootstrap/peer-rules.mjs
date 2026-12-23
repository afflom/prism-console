import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';

// Install the compiler check first. The previous compiler must still see
// its reviewed policy while it builds the next compiler.
export function installPeerRules(source,lib,host){
 const rules={
   holderQuery:'{ whoAmI }',accountQuery:'{ userAccount }',
   resourceQuery:'query($u:String!){resolveResource(uri:$u)}',
   profileView:'profile',contractType:'prism.contract.v1',
   peerPattern:'^uor://[a-z0-9][a-z0-9.-]{0,127}/(?:prisms/)?user$',
   activeState:'active'
 };
 const key='compiler.edgeHost',plan=source.runtime.services[key];
 const fn=lib.kernel.functions.find(f=>f.service===key);
 const layout=()=>host.blake3Hex(Buffer.from(canonical(plan)));
 assert.deepEqual(fn.layouts,[layout()]);
 const guard=plan.output.checks.find(c=>c.error==='INVALID_INTEROP_POLICY');
 const expected=guard.unless.$all.at(-1).$equal[1].$canonical;
 assert.deepEqual(expected,{...source.runtime.interop,maxAgeSeconds:{$get:[{$input:'peer'},'maxAgeSeconds']}});
 Object.assign(expected,rules);
 fn.layouts=[layout()];
 for(const [parts,start,end,policy] of [
   [lib.drivers.edgeHost,'async function projectionActor','function execEffect','INTEROP'],
   [lib.drivers.controller,'async function runCrossOsUserInteropCheck','end-start<=p.maxAgeSeconds','identityPolicy']
 ]){
   const i=parts.findIndex(x=>typeof x==='string'&&x.includes(start));
   assert.ok(i>=0);
   const text=parts[i],a=text.indexOf(start),b=text.indexOf(end,a);
   assert.ok(b>a,end);
   let body=text.slice(a,b);
   function change(before,after,count=1){
     assert.equal(body.split(before).length,count+1,before);
     body=body.replaceAll(before,()=>after);
   }
   const browser=policy==='identityPolicy';
   for(const name of ['holderQuery','accountQuery','resourceQuery','activeState']){
     change("'"+rules[name]+"'",policy+'.'+name,browser&&name==='resourceQuery'?3:1);
   }
   change(new RegExp(rules.peerPattern).toString()+'.test','new RegExp('+policy+'.peerPattern).test');
   change("'/profile'","'/' +"+policy+'.profileView',browser?2:1);
   if(browser){
     change("'profile'",policy+'.profileView');
     change("'prism.contract.v1'",policy+'.contractType');
   }
   parts[i]=text.slice(0,a)+body+text.slice(b);
 }
 return ()=>Object.assign(source.runtime.interop,rules);
}
