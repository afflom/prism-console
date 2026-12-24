import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const raw=readFileSync('build/peer-address.json');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(raw),'760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65');
const image=JSON.parse(raw),{assets}=image;
const policy=JSON.parse(assets[sourcePath].bodyText).runtime.interop;
const rule=policy.peerAddress;
const expected=uri=>typeof uri==='string'&&/^uor:\/\/[a-z0-9][a-z0-9.-]{0,127}\/(?:prisms\/)?user$/.test(uri);
const cases=[null,undefined,0,{},[],false,'','uor://','uor://a','uor:///user','https://a/user'];
for(const suffix of ['/user','/prisms/user','/user/','/prism/user','/user?x','/user#x']){
 for(const host of ['0','a','z-','x.x','a'.repeat(128),'a'.repeat(129),'.','-','a b','ü','a\n','a:b','user@a']){
   cases.push('uor://'+host+suffix);
 }
}
for(let i=0;i<128;i++){
 const ch=String.fromCharCode(i);
 cases.push('uor://'+ch+'a/user','uor://a'+ch+'/prisms/user');
}
assert.equal(runtimeReview(image).bundleSha256,sha(raw));
for(const path of ['/manager-app.js','/artifacts/edge-translator-shim.js']){
 const text=assets[path].bodyText;
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const nodes=tree.body.filter(n=>n.id?.name==='peerAddress');
 assert.equal(nodes.length,1);
 const fn=text.slice(nodes[0].start,nodes[0].end);
 assert.equal(sha(fn),'a006107ac4aa64a3c07f43e05a7edd4565cd89e458c3cab258fba1c9347de5fb');
 const check=Function('return ('+fn+')')();
 for(const uri of cases)assert.equal(check(uri,rule),expected(uri),JSON.stringify(uri));
 console.log(path,cases.length,'address checks');
}
