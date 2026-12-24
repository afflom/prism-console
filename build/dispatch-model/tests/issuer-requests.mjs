import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {verifyAuthorityHosts} from '../verifier/authority-hosts.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const edge='/artifacts/edge-translator-shim.js';
const profile=process.argv[2]==='--issuer-profile';
assert.equal(process.argv.length,profile?3:2);
const raw=readFileSync(profile?'build/issuer-profile.json':'build/issuer-requests.json'),image=JSON.parse(raw);
assert.equal(sha(raw),profile?'ac6c127ea4507c9ebe36d180b63dba1d30d341dd33698fcf3c9fa35050c06224':'493f4ccdb15df8adb865e6ff8ceef0baf6f517ef04a2ab473e2efef14062453e');
const source=JSON.parse(image.assets[sourcePath].bodyText),text=image.assets[edge].bodyText;
const rules=source.runtime.issuer.requests;
assert.deepEqual(rules,JSON.parse(readFileSync('models/issuer-requests.json')));
assert.equal(runtimeReview(image).bundleSha256,sha(raw));
const ast=t=>parse(t,{sourceType:'module',ecmaVersion:'latest'});
const load=t=>loadHost(t+'\nexport {issuerForm,issuerClient};');
const host=await load(text);
const prior=JSON.parse(readFileSync('build/transaction-editor.json'));
const old=await load(prior.assets[edge].bodyText);
for(const name of ['authorize','exchange']){
 const fields=rules[name];
 for(const key of [...fields,'extra','__proto__','constructor']){
   const allowed=fields.includes(key);
   for(const value of ['','v','x'.repeat(2048),'x'.repeat(2049)]){
     const entries=[[key,value]];
     const result=host.issuerForm(entries,fields);
     assert.deepEqual(result,old.issuerForm(entries,fields));
     assert.equal(!!result,allowed&&value.length>0&&value.length<=2048);
     assert.equal(host.issuerForm([...entries,...entries],fields),undefined);
   }
 }
}
const client={client_id:'known',algorithm:'RS256',redirect_uri:'https://example.org/callback'};
assert.deepEqual(host.issuerClient([client],'known'),client);
assert.equal(host.issuerClient([client,client],'known'),undefined);
for(const key of rules.reserved){
 const row={...client,redirect_uri:client.redirect_uri+'?'+key+'=bad'};
 assert.equal(host.issuerClient([row],'known'),undefined);
}
for(const key of Object.keys(rules)){
 const wrong=text.replace('ISSUER.requests.'+key,'ISSUER.requests.other');
 assert.notEqual(wrong,text);
 assert.throws(()=>verifyAuthorityHosts(image,ast(wrong),wrong),/Changed authority host/);
}
if(profile){
 const uses=['b.nonce.length<=ISSUER.requests.maxNonce',...['response_types','grant_types','response_modes','code_challenge_methods','scopes'].map(k=>'ISSUER.discovery.'+k+'_supported[0]')];
 let altered=0;
 for(const use of uses){
   assert.ok(text.includes(use));
   for(let i=text.indexOf(use);i>=0;i=text.indexOf(use,i+use.length)){
     const wrong=text.slice(0,i)+use.replace('ISSUER','OTHER')+text.slice(i+use.length);
     assert.throws(()=>verifyAuthorityHosts(image,ast(wrong),wrong),/Changed authority host/);
     altered++;
   }
 }
 assert.equal(altered,8);
}
const check=s=>verifyAuthorityHosts({...image,assets:{...image.assets,[sourcePath]:{bodyText:JSON.stringify(s)}}},ast(text),text);
const noGuard=structuredClone(source);
noGuard.runtime.services['compiler.edgeHost'].output.checks.find(c=>c.error==='INVALID_ISSUER_POLICY').unless.$all.splice(-2,1);
assert.throws(()=>check(noGuard),/Changed issuer compiler guard/);
const mutations=[p=>p.exchange.push('client_secret'),p=>p.reserved.pop(),p=>p.maxField++];
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
let digest;
for(const portable of [false,true]){
 for(const mutate of mutations){
   const altered=structuredClone(source);
   mutate(altered.runtime.issuer.requests);
   assert.throws(()=>check(altered),/Unreviewed issuer requests/);
   const body=Buffer.from(JSON.stringify(altered));
   const send=await boot(host,wasmBytes,new Map(assets).set(sourcePath,{body}),portable);
   const r=await send({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(r.structuredContent.code,'INVALID_ISSUER_POLICY');
 }
 const edits=[{op:'setIssuerRequestLifetime',value:120},{op:'setIssuerCodeLifetime',value:30},{op:'setIssuerSessionLifetime',value:180}];
 const send=await boot(host,wasmBytes,assets,portable);
 const {isError,structuredContent:r}=await send({action:'rebuild_workspace',context:{view:'bundle',edits,expectedSource:image.manifest.sourceBlake3}});
 assert.ok(!isError,r.code);
 assert.deepEqual(r.checkpoint.operations,edits);
 const updated=JSON.parse(r.bundle.assets[sourcePath].bodyText).runtime.issuer;
 assert.deepEqual(updated,{...source.runtime.issuer,requestSeconds:120,codeSeconds:30,sessionSeconds:180});
 const child=r.bundle.assets[edge].bodyText;
 verifyAuthorityHosts(r.bundle,ast(child),child);
 digest??=sha(JSON.stringify(r.bundle));
 assert.equal(sha(JSON.stringify(r.bundle)),digest);
 console.log(portable?'portable':'native',mutations.length,'issuer refusals, three lifetimes changed',digest);
}
