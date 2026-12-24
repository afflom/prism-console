// Apply the same public protocol facts to both emitted readers. Whole
// request/response tests exercise each reader only on its own route.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {canonical} from '../verifier/canonical.mjs';

const file=process.argv[2]??'build/combined-paths.json';
const raw=readFileSync(file),doc=JSON.parse(raw);
const policy=JSON.parse(doc.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.interop;
const readers=['/manager-app.js','/artifacts/edge-translator-shim.js'].map((path,i)=>{
 const text=doc.assets[path].bodyText;
 const nodes=parse(text,{sourceType:'module',ecmaVersion:'latest'}).body.map(n=>n.declaration??n);
 const binding=i?'INTEROP':'identityPolicy',name=i?'exchangeFacts':'identityFacts';
 const held=nodes.flatMap(n=>n.declarations??[]).filter(d=>d.id.name===binding);
 assert.equal(held.length,1);
 assert.deepEqual(JSON.parse(text.slice(held[0].init.start,held[0].init.end)),policy);
 const helpers=i?['directoryValue']:['graphValue','handoffRule','sameRecord'];
 const code=[name,...helpers,'peerAddress','elsewhere','spelled'].map(id=>{
   const hits=nodes.filter(n=>n.id?.name===id);
   assert.equal(hits.length,1,id);
   return text.slice(hits[0].start,hits[0].end);
 }).join('\n');
 return new Function(binding,'canonJsonStr',code+'\nreturn {read:'+name+',peerAddress,elsewhere,spelled}')(policy,canonical);
});

const subject='uor://member',key='member-key',uri=subject+'/profile',peer='uor://other/prisms/user';
const fixtures={
 keys:{key,account:{publicKeyRaw:key},profile:{publicKeyRaw:key}},
 account:{keys:true,account:{subject},subject,accountActive:true},
 profile:{keys:true,profile:{subject,uri},subject,uri,profileActive:true},
 contract:{namespace:{uri:policy.namespace,inSpec:true},contract:{type:policy.contractType,uri:policy.local,
   identity:{contract:policy.local,projection:policy.namespace}},visible:true,digest:'model',kappa:'model'},
 sender:{who:{authenticated:true},subject},holder:{sender:true,local:true},
 request:{holder:true,account:true,profile:true},refused:{holder:true,known:false},
 call:{origin:'https://prism.uor.foundation',method:'POST',type:'application/json',search:false},
 body:{fields:1,nonce:true},peer:{address:true,elsewhere:true},anchors:{distinct:3,roles:3,keys:true},
 envelope:{receipt:{nonce:'q',principal:'k',verifiedAt:100},nonce:'q',hash:'k',now:100,challenge:true,revision:true,address:true,elsewhere:true,count:4},
 sealed:{fields:12,signature:true},
 statement:{type:policy.type,aud:policy.audience,ns:policy.namespace,uri:peer,expected:peer,step:2,index:2,q:'q',nonce:'q',
   c:'c',k:'k',v:'v',receipt:{challenge:'c',revision:'v'},hash:'k',status:'active',start:100,at:100,end:101,next:101,span:1},
 issued:{revision:true,opened:100,start:100},lasting:{next:101,end:101},
 unchanged:{subject,key,peer,before:{subject,key,peer},lasting:true,anchors:true}
};
assert.deepEqual(Object.keys(fixtures).sort(),Object.keys(policy.decisions).sort());
let clauses=0,checks=0;
function expect(group,facts,result){
 for(const {read} of readers)assert.equal(read(group,facts),result,group);
 checks++;
}
for(const [group,facts] of Object.entries(fixtures)){
 expect(group,facts,true);
 for(const rule of policy.decisions[group]){
   const [test,path,arg]=rule.split(' ');
   const altered=structuredClone(facts),keys=path.split('.'),last=keys.pop();
   const target=keys.reduce((x,k)=>x[k],altered);
   assert.ok(Object.hasOwn(target,last),path);
   const value=target[last];
   target[last]=null;
   expect(group,altered,false);
   if(test==='within'){
     const upper=arg.split('.').reduce((x,k)=>x[k],{...facts,policy});
     for(const wrong of [0,-1,0.5,'1',Number.MAX_SAFE_INTEGER+1,...arg===path?[]:[upper+1]]){
       target[last]=wrong;
       expect(group,altered,false);
     }
   }else{
     target[last]=test==='present'?'':typeof value==='boolean'?!value:typeof value==='number'?value+1:value+'!';
     expect(group,altered,false);
   }
   clauses++;
 }
}
expect('unlisted',{},false);
let addresses=0,revisions=0;
for(const host of ['member','0','abc-1.2','prism','1'.repeat(128),'2'.repeat(129),'','.bad','-bad','a b','Other','a@b']){
 for(const suffix of ['/user','/prisms/user','/users','/user?old','/user/']){
   const value='uor://'+host+suffix;
   const ok=/^[a-z0-9][a-z0-9.-]{0,127}$/.test(host)&&['/user','/prisms/user'].includes(suffix)&&host!=='prism';
   for(const r of readers)assert.equal(r.peerAddress(value,policy.peerAddress)&&r.elsewhere(value,policy),ok,value);
   addresses++;
 }
}
for(const value of ['a'.repeat(63),'a'.repeat(64),'a'.repeat(65),'0'.repeat(64),'F'.repeat(64),null,64]){
 for(const r of readers)assert.equal(r.spelled(value,policy.exchange.revision),typeof value==='string'&&/^[0-9a-f]{64}$/.test(value));
 revisions++;
}
console.log(createHash('sha256').update(raw).digest('hex'),{groups:Object.keys(fixtures).length,clauses,checks,addresses,revisions});
