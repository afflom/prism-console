import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {identityPart,verifyIdentityBrowser} from '../verifier/identity-browser.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const raw=readFileSync('build/identity-observations.json');
const pin='99642ea559f4c67878e933c57453c80f0af94618533f884b0b6d368f5f24c354';
assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
const image=JSON.parse(raw),source=JSON.parse(image.assets[sourcePath].bodyText);
const {drivers}=JSON.parse(image.assets['/artifacts/prism-runtime-library.json'].bodyText);
const policy=source.runtime.interop;
assert.deepEqual(policy.decisions,JSON.parse(readFileSync('models/identity-observations.json')));
assert.equal(runtimeReview(image).bundleSha256,pin);
const browser=image.assets['/manager-app.js'].bodyText;
const ast=s=>parse(s,{ecmaVersion:'latest',sourceType:'module'});
const tree=ast(browser);
verifyIdentityBrowser(tree,browser,policy);
for(const part of ["identityFacts('holder'","identityFacts('request'","identityFacts('statement'",'rules.length>0','start<=t']){
 const changed=browser.replace(part,part.startsWith('identityFacts')?"identityFacts('unknown'":'true');
 assert.throws(()=>verifyIdentityBrowser(ast(changed),changed,policy),/Changed identity consumer/);
}
const helpers=['identityFacts','handoffRule','graphValue','sameRecord','canonJsonStr'];
const js=tree.body.filter(n=>helpers.includes(n.id?.name)).map(n=>browser.slice(n.start,n.end));
assert.equal(js.length,helpers.length);
const decide=new Function('identityPolicy',js.join('\n')+'\nreturn identityFacts')(policy);
const key='device',subject='uor://test',uri=subject+'/'+policy.profileView;
const account={subject,publicKeyRaw:key},profile={...account,uri};
const cases={
 keys:{key,account,profile},
 account:{keys:true,account,subject,accountActive:true},
 profile:{keys:true,profile,subject,uri,profileActive:true},
 holder:{who:{authenticated:true},subject,local:true},
 request:{holder:true,account:true,profile:true},
 contract:{namespace:{uri:policy.namespace,inSpec:true},contract:{type:policy.contractType,uri:policy.local,
   identity:{contract:policy.local,projection:policy.namespace}},visible:true,digest:'abc',kappa:'abc'},
 envelope:{receipt:{nonce:'challenge',principal:'holder'},nonce:'challenge',hash:'holder',challenge:true,
   fresh:true,revision:true,remote:true,count:policy.observations.length},
 statement:{type:policy.type,aud:policy.audience,ns:policy.namespace,uri,expected:uri,step:0,index:0,q:'a',nonce:'a',
   c:'b',receipt:{challenge:'b',revision:'c'},k:key,hash:key,v:'c',status:policy.activeState,valid:true}
};
let refused=0;
for(const [name,rules] of Object.entries(policy.decisions)){
 const input=cases[name];
 assert.equal(decide(name,input),true,name);
 for(const rule of rules){
   const [,path]=rule.split(' '),changed=structuredClone(input),keys=path.split('.');
   const property=keys.pop(),target=keys.reduce((v,k)=>v[k],changed);
   target[property]=typeof target[property]==='boolean'?false:null;
   assert.equal(decide(name,changed),false,rule);
   refused++;
 }
 const altered=structuredClone(source);
 altered.runtime.interop.decisions[name].pop();
 assert.throws(()=>identityPart(altered,drivers),/Unreviewed identity policy/);
}
console.log(refused,'false or absent facts refused, eight rule removals and five consumer substitutions refused');
const edge=image.assets['/artifacts/edge-translator-shim.js'].bodyText;
const host=await loadHost(edge);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
for(const portable of [false,true]){
 for(const key of ['request','contract','statement']){
   const altered=structuredClone(source);
   altered.runtime.interop.decisions[key].pop();
   const modified=new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(altered))});
   const send=await boot(host,wasmBytes,modified,portable);
   const reply=await send({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(reply.structuredContent.code,'INVALID_INTEROP_POLICY',key);
   console.log(portable?'portable':'native','refused',key);
 }
}
