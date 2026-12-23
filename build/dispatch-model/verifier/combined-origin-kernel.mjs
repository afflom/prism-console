import assert from 'node:assert/strict';
import {printWat,parseWat} from './wat.mjs';
import {createHash} from 'node:crypto';
import {stable,oauthPath} from './modeled-origin.mjs';
import {canonical} from './canonical.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
// Reproduce the HTTPS origin change from a fixed, independently supplied
// parent kernel. No installed bytes are used. This verifies the origin
// transformation only. It is not a source-level assembly of the parent.
export function projectCombinedKernel(base,prior,next,model){
 const expected=new Map([
   ['6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be','e03df1cd090665e83e3328061269805655d17bb92b8a23417c8d0265aa94ceda'],
   ['51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb','1ef6c15af64e5a86a74bc95e4dfcb9fd03995c0bb5ceac708cefc0974ae58be8'],
 ['e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536','e3cd597559ef0e2f8b2c1e73f192c30022eb59907916103d3006e80cd9aaac8d']
 ]).get(sha(JSON.stringify(base)));
 assert.ok(expected,'Unknown combined parent');
 assert.equal(model.origin,'https://bridge.test');
 const wasm=Buffer.from(base.wasmBase64,'base64'),wat=printWat(wasm,12<<20);
 assert.ok(parseWat(wat,12<<20).equals(wasm));
 const kernel=JSON.parse(base.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
 const pool=kernel.pages*65536,limit=pool+655360;
 const quoted=value=>Array.from(Buffer.from(value),b=>
   b<32||b>126||b===34||b===92?'\\'+b.toString(16).padStart(2,'0'):String.fromCharCode(b)).join('');
 const origin=model.origin,swap=new Map();
 const fixed=[stable,stable+'/oauth/client-metadata.json',stable+'/mcp/',
  'RFC 8707 resource must be '+stable+'/mcp','Bearer resource_metadata="'+stable+'/.well-known/oauth-protected-resource/mcp"',
  'Bearer error="invalid_token", resource_metadata="'+stable+'/.well-known/oauth-protected-resource/mcp"'];
 for(const text of fixed)swap.set(quoted(text),quoted(text.replace(stable,origin)));
 for(const field of ['selfClientMetadata','authorizationServerMetadata','openidConfiguration','protectedResourceMetadata'])
   swap.set(quoted(JSON.stringify(prior.models[oauthPath][field])),quoted(JSON.stringify(next.models[oauthPath][field])));
 swap.set(quoted(canonical(prior.runtime.issuer.discovery)),quoted(canonical(next.runtime.issuer.discovery)));
 swap.set(quoted(JSON.stringify(prior.runtime.issuer)),quoted(JSON.stringify(next.runtime.issuer)));
 const nextAddress=new Map(),lengths=new Map();
 let delta=0,endpoint,original;
 const size=value=>Buffer.byteLength(value.replace(/\\(?:[0-9a-f]{2}|.)/g,'x'));
 const data=(addr,value)=>'  (data (i32.const '+addr+') "'+value+'")';
 // The pool is ordered by first use. The resource indicator now needs
 // its own endpoint, and the original audience remains in the transcript.
 const changed=wat.replace(/^  \(data \(;\d+;\) \(i32\.const (\d+)\) "(.*)"\)$/gm,(row,where,text)=>{
   const at=Number(where);
   if(at<pool||at>=limit)return row;
   let prefix='';
   if(text==='scope'||text==='INVALID_MEDIA_ENCODING'){
     const value=text==='scope'?origin+'/mcp':stable;
     if(text==='scope'){
       assert.equal(endpoint,undefined);
       endpoint=at+delta;
     }else{
       assert.equal(original,undefined);
       original=at+delta;
     }
     prefix=data(at+delta,value)+'\n';
     delta+=size(value);
   }
   const replacement=swap.get(text)??text;
   if(swap.delete(text))lengths.set(at,[size(text),size(replacement)]);
   nextAddress.set(at,at+delta);
   delta+=size(replacement)-size(text);
   nextAddress.set(at+size(text),at+size(text)+delta);
   return prefix+data(nextAddress.get(at),replacement);
 });
 assert.equal(swap.size,0,'Incomplete origin change');
 assert.ok(endpoint&&original);
 const addresses=[...nextAddress.keys()].sort((a,b)=>a-b);
 // Preserve stable references unrelated to issuer or resource policy.
 // The same original string may be referenced by several services.
 const points=new Map();
 for(const [,n,v] of wat.matchAll(/^  \(data \(;\d+;\) \(i32\.const (\d+)\) "(.*)"\)$/gm))if(v===stable||v===stable+'/mcp')points.set(v,+n);
 assert.equal(points.size,2);
 let i=0;
 const assembled=changed.split(/^  (?=\()/m).map(block=>{
   if(!block.startsWith('(func (;'))return block;
   const {service}=kernel.functions[i++];
   return block.replace(/i32\.const (\d+)(?:\n( +)i32\.const (\d+)\n\2call 15\b)?/g,(all,n,indent,length)=>{
     const at=+n;
     if(at===points.get(stable+'/mcp')&&['oauth.resourceIndicator','oauth.authorize','oauth.exchange'].includes(service)){
       assert.equal(+length,size(stable+'/mcp'));
       return all.replace(n,endpoint).replace('const '+length,'const '+size(origin+'/mcp'));
     }
     if(at===points.get(stable)&&!['oauth.resourceIndicator','compiler.edgeHost','protocol.replay'].includes(service))return all.replace(n,original);
     if(!nextAddress.has(at)){
       // Syntax tables also reserve zero-initialized space between data
       // segments. Preserve their relative positions within the gap.
       if(at<pool||at>=addresses.at(-1))return all;
       assert.ok(service.startsWith('syntax.'),'Unknown pool reference');
       const priorAddress=addresses.findLast(x=>x<at);
       assert.ok(priorAddress);
       return all.replace(n,nextAddress.get(priorAddress)+at-priorAddress);
     }
     let result=all.replace(n,nextAddress.get(at));
     if(lengths.has(at)){
       const [before,after]=lengths.get(at);
       assert.equal(Number(length),before,service);
       result=result.replace('const '+length,'const '+after);
     }
     return result;
   });
 }).join('  ');
 assert.equal(i,kernel.functions.length);
 const bytes=parseWat(assembled,12<<20);
 assert.equal(sha(bytes),expected,'Unexpected origin kernel');
 return bytes;
}
