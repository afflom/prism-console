// Exercise the page's identity and predicate together, with no production key.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {sourcePath} from './runtime.mjs';
import {readbackContextImage,readbackContext} from '../verifier/journey-readback.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const bytes=readFileSync('build/readback-context.json');
assert.equal(sha(bytes),readbackContextImage);
const image=JSON.parse(bytes),text=image.assets['/manager-app.js'].bodyText;
const model=JSON.parse(image.assets[sourcePath].bodyText).runtime.journeyReadback;
const nodes=parse(text,{ecmaVersion:'latest',sourceType:'module'}).body;
const code=['readbackIs','readbackRule','graphValue','privateIdentity','accountMarker'].map(name=>{
 const hits=nodes.filter(n=>n.id?.name===name);
 assert.equal(hits.length,1,name);
 const fn=text.slice(hits[0].start,hits[0].end);
 if(name==='readbackIs')assert.equal(sha(fn),readbackContext.consumer);
 return fn;
}).join('\n');
const state={issuance:{certificate:{subject:'uor://one'}},custody:{publicKeyRaw:'first'},sessionLocked:false};
const env={state,config:{},readback:model,releaseDigest:sha,canonJsonStr:JSON.stringify,UOR_TE:new TextEncoder()};
const {readbackIs,privateIdentity}=Function(...Object.keys(env),code+'\nreturn {readbackIs,privateIdentity}')(...Object.values(env));
const first=privateIdentity(),facts=Object.freeze({active:first,me:first});
assert.ok(first);
assert.equal(readbackIs('signed',facts),true);
for(const [object,key,value] of [
 [state,'sessionLocked',true],
 [state.issuance.certificate,'subject','uor://two'],
 [state.custody,'publicKeyRaw','second'],
 [state.custody,'publicKeyRaw',null],
 [state.issuance.certificate,'subject',null]
]){
 const before=object[key];
 object[key]=value;
 assert.equal(readbackIs('signed',facts),false);
 if(privateIdentity())assert.equal(readbackIs('signed',{...facts,me:privateIdentity()}),true);
 object[key]=before;
 assert.equal(readbackIs('signed',facts),true);
}
for(const [key,port] of [['active','constructor'],['active','toString'],['__proto__','privateIdentity']]){
 const context=model.context;
 model.context={...context,[key]:port};
 assert.throws(()=>readbackIs('signed',facts),/Unknown readback binding/);
 model.context=context;
}
assert.equal(privateIdentity(),first);
console.log('Signed predicate refused five stale states and three invalid bindings');
