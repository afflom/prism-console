// Compare all worker declarations, including the dispatcher's dependencies.
// Each image also runs effect-dispatch-review.mjs independently.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {sourcePath} from './runtime.mjs';

function read(stem,pin){
 const raw=readFileSync('build/'+stem+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
 const {assets}=JSON.parse(raw);
 const worker=assets['/artifacts/edge-translator-shim.js'].bodyText;
 const {edgeEffectPolicy,directory}=JSON.parse(assets[sourcePath].bodyText).runtime;
 const statements=parse(worker,{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>{
   const name=n.id?.name??n.declarations?.[0]?.id?.name??n.declaration?.id?.name;
   return {name,body:worker.slice(n.start,n.end)};
 });
 return {worker,statements,edgeEffectPolicy,directory};
}
const prior=read('transaction-editor','263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e');
const registration=read('issuer-registration','d119b88375a4621b1b078d1a2154fb44acb9e9c80c495f823471eed1d3c90f56');
const probes=read('issuer-browser-checks','5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757');
assert.ok(probes.worker===registration.worker);
function compare(candidate){
 assert.deepEqual(candidate.edgeEffectPolicy,prior.edgeEffectPolicy);
 assert.deepEqual(candidate.directory,prior.directory);
 const names=x=>x.statements.map(s=>s.name);
 assert.deepEqual(names(candidate),names(prior));
 const changes=candidate.statements.filter((s,i)=>s.body!==prior.statements[i].body);
 assert.deepEqual(changes.map(s=>s.name),['ISSUER','issuerClient','issuerForm','issuerUserInfo','exchangeIdentityCode','consentDocument']);
}
for(const candidate of [registration,probes]){
 compare(candidate);
 for(const name of ['execEffect','directoryEffect','acceptsGrantee','edgeEffectPolicy','PRIVATE_DIRECTORY']){
   const changed=candidate.statements.map(s=>s.name===name?{...s,body:s.body+' '}:s);
   assert.throws(()=>compare({...candidate,statements:changed}),assert.AssertionError,name);
 }
 for(const k of ['edgeEffectPolicy','directory'])assert.throws(()=>compare({...candidate,[k]:{}}),assert.AssertionError);
}
console.log(prior.statements.length,'worker statements compared, six issuer changes, fourteen altered inputs refused');
