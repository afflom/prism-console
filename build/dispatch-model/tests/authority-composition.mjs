// Each authority operation starts from the same release-trust image.
// Compare the entire projection, including unchanged settings, on both engines.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost,sourcePath,fixtureDirectory} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const eligible=process.argv.includes('--account-eligibility');
const imageName=eligible?'authority-eligible':'authority-trust';
const raw=readFileSync('build/'+imageName+'.json');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(raw),eligible?'732f305fd5b7afc76e43d848e09e530650d028a107abb90e23b8ec08aa75d802':'a73709835045b131faa1153fe7d20b42389c3fd53f17d9ad537c9ebb9599dbf1');
const edge='/artifacts/edge-translator-shim.js';
const bundle=JSON.parse(raw),host=await loadHost(bundle.assets[edge].bodyText);
const {wasmBytes,assets}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const edits=[
 {op:'setStreamWildcard',value:0},
 {op:'setLegacyClaims',value:0},
 {op:'setIssuerCodeLifetime',value:40},
 {op:'setPeerFreshness',value:15}
];
const source=image=>JSON.parse(image.assets[sourcePath].bodyText);
const original=source(bundle).runtime;
const rawKey=Buffer.alloc(32,1).toString('base64url');
const attestedClaims=[{issuer:'https://accounts.google.com',subject:'isolated'}];
const cert={subject:'uor://isolated',role:'maintainer',attestedClaims,publicKey:{raw:rawKey}};
async function check(image,operations){
 const changed=name=>operations.some(e=>e.op===name);
 const expected=structuredClone(original);
 if(changed('setStreamWildcard'))expected.directory.grants.wildcard='disabled';
 if(changed('setLegacyClaims'))expected.directory.legacyClaimsEnabled=0;
 if(changed('setIssuerCodeLifetime'))expected.issuer.codeSeconds=40;
 if(changed('setPeerFreshness'))expected.interop.maxAgeSeconds=15;
 assert.deepEqual(source(image).runtime,expected);
 let projected=bundle.assets[edge].bodyText;
 for(const key of ['directory','issuer','interop']){
   const old=JSON.stringify(original[key]);
   assert.equal(projected.split(old).length,2);
   projected=projected.replace(old,()=>JSON.stringify(expected[key]));
 }
 assert.ok(projected===image.assets[edge].bodyText);
 const {readDirectory,acceptsGrantee}=await loadHost(projected+'\nexport {readDirectory,acceptsGrantee};');
 const read=c=>readDirectory(fixtureDirectory(c)).issuedCertificates;
 assert.deepEqual(read(cert)[0].certificate.attestedClaims,changed('setLegacyClaims')?undefined:attestedClaims);
 assert.deepEqual(read({...cert,revoked:true}),[]);
 const contributor=read({...cert,role:'contributor'})[0].certificate;
 assert.equal(contributor.role,'contributor');
 assert.equal(contributor.attestedClaims,undefined);
 const probe=async(resource,streamUri='uor://owner/streams/a')=>{
   const claims={typ:original.directory.grants.type,sub:'*',iss:'uor://owner',streamUri,resources:[resource]};
   return acceptsGrantee({text:'uor_cap1.'+Buffer.from(JSON.stringify(claims)).toString('base64url')});
 };
 assert.equal(await probe('uor://owner/prisms/a'),!changed('setStreamWildcard'));
 assert.equal(await probe('uor://owner/agents/a/inbox'),false);
 assert.equal(await probe('uor://owner/prisms/a','uor://other/streams/a'),false);
}
await check(bundle,[]);
const native=[];
for(const portable of [false,true]){
 const send=await boot(host,wasmBytes,assets,portable);
 for(const [i,operations] of [...edits.map(e=>[e]),edits].entries()){
   const {isError,structuredContent:result}=await send({action:'rebuild_workspace',context:{view:'bundle',edits:operations,expectedSource:bundle.manifest.sourceBlake3}});
   assert.ok(!isError,result.code);
   assert.deepEqual(result.checkpoint.operations,operations);
   const bytes=Buffer.from(JSON.stringify(result.bundle));
   assert.ok(bytes.length<8388608);
   if(!portable)native.push(bytes);
   else assert.ok(native[i].equals(bytes),'Engine disagreement');
   await check(result.bundle,operations);
   console.log(portable?'portable':'native',operations.map(e=>e.op).join(','),sha(bytes),bytes.length);
 }
}
assert.equal(sha(native.at(-1)),eligible?'c7d8b1d60ec43ceccce76812c1bbb52bb3ceb2309683868d58be880381cae162':'42b75873b792c08750132b6bf424d5aa6d3808e81e62055de86d236d61a5ed41');
for(const bytes of [raw,native.at(-1)])assert.equal(runtimeReview(JSON.parse(bytes)).bundleSha256,sha(bytes));
writeFileSync('build/'+imageName+'-edited.json',native.at(-1),{flag:'wx'});
