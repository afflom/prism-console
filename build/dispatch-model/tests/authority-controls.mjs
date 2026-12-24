// Rebuild the four edits in a measured image and verify the full projection.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath,fixtureDirectory} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/authority-scoped.json');
assert.equal(sha(raw),'a12a422aaf219fe8e9033e98049c45484a012707a96f4d8c3f459bd427936c96');
const edge='/artifacts/edge-translator-shim.js';
const bundle=JSON.parse(raw),host=await loadHost(bundle.assets[edge].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const operations=[
 ['setStreamWildcard',0,1,0],
 ['setLegacyClaims',0,1,0],
 ['setIssuerCodeLifetime',10,90,40],
 ['setPeerFreshness',1,30,15]
];
const edits=operations.map(([op,,,value])=>({op,value}));
let native;
for(const portable of [false,true]){
 const send=await boot(host,wasmBytes,assets,portable);
 const edit=(edits,view='edit')=>send({action:'rebuild_workspace',context:{view,edits,expectedSource:bundle.manifest.sourceBlake3}});
 if(process.argv.includes('--bounds'))for(const [op,min,max] of operations){
   for(const value of [min,max,min-1,max+1,min+.5,String(min),true,null,{},[]]){
     const result=await edit([{op,value}]);
     assert.equal(result.isError===true,value!==min&&value!==max,op+' '+JSON.stringify(value));
   }
 }
 const result=await edit(edits,'bundle');
 assert.ok(!result.isError,result.structuredContent.code);
 assert.deepEqual(result.structuredContent.checkpoint.operations,edits);
 const child=result.structuredContent.bundle;
 const model=b=>JSON.parse(b.assets[sourcePath].bodyText).runtime;
 const current=model(bundle),expected=structuredClone(current);
 expected.directory.grants.wildcard='disabled';
 expected.directory.legacyClaimsEnabled=0;
 expected.issuer.codeSeconds=40;
 expected.interop.maxAgeSeconds=15;
 assert.deepEqual(model(child),expected);
 let projected=bundle.assets[edge].bodyText;
 for(const key of ['directory','issuer','interop']){
   const old=JSON.stringify(current[key]);
   assert.equal(projected.split(old).length,2);
   projected=projected.replace(old,()=>JSON.stringify(expected[key]));
 }
 assert.ok(child.assets[edge].bodyText===projected);
 const kernel=Buffer.from(child.wasmBase64,'base64');
 assert.ok(WebAssembly.validate(kernel));
 assert.equal(sha(kernel),child.manifest.sha256);
 console.log('kernel',sha(kernel));
 const bytes=Buffer.from(JSON.stringify(child));
 if(portable)assert.ok(native.equals(bytes));else native=bytes;
 console.log(portable?'portable':'native',sha(raw),sha(bytes),bytes.length);
}
const rawKey=Buffer.alloc(32,1).toString('base64url');
const claims=[{issuer:'https://accounts.google.com',subject:'isolated'},{issuer:'https://other.invalid',subject:'unknown'}];
const cert={subject:'uor://isolated',role:'maintainer',attestedClaims:claims,publicKey:{raw:rawKey}};
for(const [image,enabled] of [[bundle,true],[JSON.parse(native),false]]){
 const reviewed=runtimeReview(image);
 assert.equal(reviewed.bundleSha256,sha(JSON.stringify(image)));
 const {readDirectory}=await loadHost(image.assets[edge].bodyText+'\nexport {readDirectory};');
 const read=c=>readDirectory(fixtureDirectory(c)).issuedCertificates;
 assert.deepEqual(read(cert)[0].certificate.attestedClaims,enabled?[claims[0]]:undefined);
 assert.equal(read({...cert,role:'contributor'})[0].certificate.attestedClaims,undefined);
 assert.equal(read({...cert,revoked:true}).length,0);
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
 const alias=rawKey.slice(0,-1)+alphabet[alphabet.indexOf(rawKey.at(-1))+1];
 assert.ok(Buffer.from(alias,'base64url').equals(Buffer.from(rawKey,'base64url')));
 assert.throws(()=>read({...cert,publicKey:{raw:alias}}));
}
if(!process.argv.includes('--bounds'))writeFileSync('build/scoped-edited.json',native,{flag:'wx'});
