// Extend the existing directory policy without duplicating the complete
// record for every setting. Both writable properties still have closed sets.
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
const directory={$input:'directory'};
const get=(...path)=>({$get:[directory,...path]});
const oneOf=(expr,...options)=>({$any:options.map(value=>({$equal:[expr,value]}))});

export function installDirectoryPolicy(source,lib,host){
 const policy=source.runtime.directory;
 const service=source.runtime.services['compiler.edgeHost'];
 const fn=lib.kernel.functions.find(f=>f.service==='compiler.edgeHost');
 const layout=()=>host.blake3Hex(Buffer.from(canonical(service)));
 assert.deepEqual(fn.layouts,[layout()]);
 const rules=service.output.checks.find(c=>c.error==='INVALID_DIRECTORY_POLICY').unless.$all;
 assert.equal(rules[2].$any.length,4);
 assert.deepEqual(rules[2].$any[1].$equal[1].$canonical.$data,policy);
 policy.subjectPattern='^uor://[a-z0-9][a-z0-9.-]*(?:/agents/[a-z0-9_-]+)?$';
 policy.keyBytes=32;
 Object.assign(policy.grants,{anySubject:'*',streamPrefix:'/streams/',namespaceBoundary:'/',excludedSegment:'/agents/',
   identityUrl:'https://prism.uor.foundation/graphql',identityQuery:'{ whoAmI }'});
 const enabled=get('legacyClaimsEnabled'),wildcard=get('grants','wildcard');
 const expected={...policy,legacyClaimsEnabled:enabled,grants:{...policy.grants,wildcard}};
 rules[2]={$all:[oneOf(enabled,0,1),oneOf(wildcard,'stream','disabled'),
   {$equal:[{$canonical:directory},{$canonical:expected}]}]};
 fn.layouts=[layout()];
 const pieces=lib.drivers.edgeHost;
 const replace=(before,after)=>{
   assert.equal(pieces[1].split(before).length,2,before);
   pieces[1]=pieces[1].replace(before,()=>after);
 };
 replace(String.raw`!/^uor:\/\/[a-z0-9][a-z0-9.-]*(?:\/agents\/[a-z0-9_-]+)?$/.test(a.subject)`,
   '!new RegExp(c.subjectPattern).test(a.subject)');
 replace('projectionBytes(a.publicKey?.raw,32)','projectionBytes(a.publicKey?.raw,c.keyBytes)');
 replace("const a=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b64ToBytes(i.text.split('.')[1],true)));",
   "let a;try{a=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b64ToBytes(i.text.split('.')[1],true)))}catch{return false}");
 replace('if(a.typ!==b.type','if(a?.typ!==b.type');
 replace("if(a.sub==='*')","if(a.sub===b.anySubject)");
 replace("a.streamUri.startsWith(a.iss+'/')&&Array.isArray(a.resources)&&",
   "typeof a.iss==='string'&&new RegExp(PRIVATE_DIRECTORY.subjectPattern).test(a.iss)&&a.streamUri.startsWith(a.iss+b.streamPrefix)&&a.streamUri.length>a.iss.length+b.streamPrefix.length&&Array.isArray(a.resources)&&a.resources.length>0&&");
 replace("!f.includes('/agents/')","f.startsWith(a.iss+b.namespaceBoundary)&&!f.includes(b.excludedSegment)");
 replace("new URL('https://prism.uor.foundation/graphql');const k=new Request(g","new URL(b.identityUrl);const k=new Request(g");
 replace("JSON.stringify({query:'{ whoAmI }'})});const e=await runKernelRequest(j,h,k,g)","JSON.stringify({query:b.identityQuery})});const e=await runKernelRequest(j,h,k,g)");
}
