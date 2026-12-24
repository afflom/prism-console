// Offline compiler exercise. No release, approval, staging or active deployment.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {canonical} from '../../verifier/canonical.mjs';
import {boot,loadHost,sourcePath} from '../../tests/runtime.mjs';
import {assembleAccountRestore} from './account-restore.mjs';
import {assembleConsent} from './device-consent.mjs';
const base='1.52.0',target='1.52.1';
const appPath='/manager-app.js',shimPath='/artifacts/edge-translator-shim.js';
const recordingPath='/media/layers.mp3';
const libraryPath='/artifacts/prism-runtime-library.json';
const sha=data=>createHash('sha256').update(data).digest('hex');
const pack=x=>Buffer.from(JSON.stringify(x));
const inputs=process.argv[2];
assert.ok(inputs,'Supply the directory of the two verified public compiler inputs');
function read(path,pin){
 const bytes=readFileSync(path);
 assert.equal(sha(bytes),pin);
 return bytes;
}
const shim=read(new URL('../cloudflare/worker/shim52.mjs',import.meta.url),'0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
const host=await loadHost(shim.toString()+'\nexport {uorcEdgeDecode};');
const digest=bytes=>'blake3:'+host.blake3Hex(bytes);
const decode=b=>host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
async function published(){
 const log=read(new URL('../cloudflare/verification/public-log.json',import.meta.url),'a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
 const raw=s=>Buffer.from(s,'base64');
 const rows=Object.values(JSON.parse(log)).map(r=>JSON.parse(raw(r.attestation.data)));
 const heads=rows.filter(r=>r.predicateType==='https://uor.foundation/predicates/edge-kernel-head/v1'&&r.predicate.version===base);
 assert.equal(heads.length,1);
 const parts=new Map(rows.map(r=>[r.subject[0].digest.sha256,r.predicate]));
 const head=heads[0].predicate;
 const data=Buffer.concat(head.kernelChunks.map(({tagSha256})=>
   Buffer.from(host.uorcEdgeDecode(new Uint8Array(raw(parts.get(tagSha256).uorcChunkBase64))))));
 assert.equal(sha(data),'2adca4cbfa4468b086fe68eadcfe973a20bca516c514687dc14959e7f9390200');
 assert.equal(digest(data),head.kernelBundleBlake3);
 const {wasmBytes,chunkManifest}=await decode(JSON.parse(data));
 assert.equal(sha(wasmBytes),'41858132d91fba971259b9de6452f3e2d67fdb9bf00f49e5ee57919f78144730');
 const asset=(path,pin)=>{
   const body=read(join(inputs,path.slice('/artifacts/'.length)),pin);
   assert.equal(digest(body),chunkManifest.get(path).blake3,path);
   const decoded=JSON.parse(body);
   assert.ok(pack(decoded).equals(body),path);
   return decoded;
 };
 const source=asset(sourcePath,'4eb42a756973ae33d9066f95c96fbb4e713203b65350e0669746f03ff1d462ad');
 const library=asset(libraryPath,'993191681ec3e02e63713ebef0d8eb033e28d084800d826d2dd2ee5568709695');
 assert.equal(source.library,digest(pack(library)));
 assert.equal(digest(shim),chunkManifest.get(shimPath).blake3);
 const recording=Buffer.from(JSON.parse(readFileSync(new URL('../../build/bundle.json',import.meta.url))).assets[recordingPath].bodyBase64,'base64');
 assert.equal(recording.length,98064);
 assert.equal(digest(recording),'blake3:3c36ae72f6d16b06757fe7676d203bca59e17ed8cbf78fd68a21b5f729afd8ad');
 assert.equal(digest(recording),chunkManifest.get(recordingPath).blake3);
 return {source,library,wasmBytes,chunkManifest,recording};
}
async function generate({source,library,wasmBytes,recording},onReceipt){
 const assets=new Map([[sourcePath,{body:pack(source)}],[libraryPath,{body:pack(library)}]]);
 assets.set(recordingPath,{contentType:'audio/mpeg',body:recording});
 const call=await boot(host,wasmBytes,assets);
 const {structuredContent:r,isError}=await call({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!isError&&r?.bundle,'Workspace build failed: '+r?.code);
 assert.equal(r.releaseReady,false);
 assert.equal(r.parentRevision,source.parentRevision);
 assert.equal(r.bundleBlake3,digest(pack(r.bundle)));
 const kernel=Buffer.from(r.bundle.wasmBase64,'base64');
 assert.ok(WebAssembly.validate(kernel));
 console.log(source.version,pack(r.bundle).length,r.bundleBlake3,Object.keys(r.bundle.assets).length);
 if(onReceipt){
   const {bundle,...receipt}=r;
   onReceipt(pack(receipt));
 }
 return r.bundle;
}
const measured=await published();
const original=await generate(measured);
assert.equal(sha(Buffer.from(original.wasmBase64,'base64')),sha(measured.wasmBytes));
assert.deepEqual(Object.keys(original.assets).sort(),[...measured.chunkManifest.keys()].sort());
for(const [path,asset] of Object.entries(original.assets)){
 const raw=Buffer.from(asset.bodyText??asset.bodyBase64,asset.bodyText===undefined?'base64':'utf8');
 const expected=measured.chunkManifest.get(path)?.blake3;
 if(['/artifacts/standards-conformance-witness.json','/artifacts/capability-conformance-transcript.json'].includes(path)){
   assert.deepEqual(JSON.parse(raw),{type:'uor.verification-pending.v1',allPassed:false,
     kernelSha256:sha(measured.wasmBytes),reason:'Independent candidate verification required'});
   assert.equal(digest(raw),'blake3:7896bdb65d1bba8e4367dd4323db01e03757040e4716da9082c3384d91744c16');
   console.log('Signed release evidence excluded from compiler output:',path,expected);
 }else assert.equal(digest(raw),expected,path);
}
const {accountInputs}=await import('./account-inputs.mjs');
const changes=accountInputs(measured.source,measured.library);
const {source,library}=changes;
const parent=JSON.parse(original.assets['/mcp-snapshot.json'].bodyText).workspace;
assert.equal(parent.version,base);
assert.equal(parent.revision,'daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f');
assert.equal(parent.channel,'stable');
assert.equal(parent.revision,source.parentRevision);
const checkpoint=source.graph.authoring.releasePolicy.decision.checkpoint;
assert.deepEqual(checkpoint,{version:'1.51.0',revision:parent.revision,target:base});
checkpoint.version=base;
checkpoint.target=target;
const releasePolicy=source.graph.authoring.releasePolicy;
const pin=host.blake3Hex(Buffer.from(canonical(releasePolicy)));
assert.equal(pin,'a7b721a1479bcb1a72735ff0528ee5dfd3e814629a5132e030d871a9c363dd46');
const guard=source.runtime.services['compiler.controller'].output.checks.find(g=>g.error==='BAD_CONTROLLER_PROJECTION');
const rule=guard.unless.$all[4].$equal;
assert.equal(rule[1],'1a3409844cd1b802b4e0b4881c2a217cfc6e84f14a6f07e1d5c0f26b4cdc7544');
assert.equal(rule[1],host.blake3Hex(Buffer.from(canonical(measured.source.graph.authoring.releasePolicy))));
rule[1]=pin;
source.version=target;
function bump(model){
 if(!model||typeof model!=='object')return;
 for(const [field,value] of Object.entries(model)){
   if(value===base&&['version','specVersion','admissionSpecVersion','controlPlaneSpecVersion'].includes(field))
     model[field]=target;
   else if(value==='Admission spec: 1.52.0 · PWA v0.1.0')model[field]=value.replace(base,target);
   else bump(value);
 }
}
bump(source.models);
bump(source.runtime.services['standards.report']);
bump(source.runtime.services['protocol.replay']);
library.drivers.controller[2]=library.drivers.controller[2].replace(' / v1.52.0 */',' / v1.52.1 */');
// As in bootstrap/profile-privacy, change only the precisely identified
// candidate layout pins. Both the signed original and candidate must match.
for(const [name,next] of Object.entries({
 'compiler.controller':'083b7b830025321b35632683cc671a1ffcc1c796e16e80de53d9423fd9b9e841',
 'compiler.driverModule':'b929b98d3353a894115da4689138105991b1b7f647f66fbc64eb7f9bd9a3468f',
 'standards.report':'43f95943c2f8e3b8107234624152edc737902cd48acb71ec9d9ee4592548ff87',
 'protocol.replay':'83d3e1cc57b7ce8f9d47538377f2122bd03815e0aec0a3a6941424e90fb6c480'
})){
 const layout=root=>host.blake3Hex(Buffer.from(canonical(root.runtime.services[name])));
 const slot=library.kernel.functions.find(fn=>fn.service===name);
 assert.deepEqual(slot.layouts,[layout(measured.source)],name);
 assert.equal(layout(source),next,name);
 slot.layouts=[next];
}
source.library=digest(pack(library));
assert.equal(sha(pack(source)),'601bf180734f1782635050ba0dedeaf07da0d7fff1276c07ebea88ba3b1af45b');
assert.equal(sha(pack(library)),'a2801850257bb9e51d9111ca1edd3ddc8d5df3e5e915e7ce061d738afc71cfb2');
const services=root=>root.runtime.services;
assert.deepEqual(Object.keys(services(source)),Object.keys(services(measured.source)));
assert.deepEqual(Object.keys(services(source)).filter(name=>
 !pack(services(source)[name]).equals(pack(services(measured.source)[name]))).sort(),
 ['compiler.controller','compiler.driverModule','protocol.replay','standards.report']);
globalThis.gc?.();
// Following bootstrap/media-labels.mjs, first build a compiler for the exact
// changed projections while the original controller checks original inputs.
async function buildCompiler(){
 const intermediate=structuredClone({source:measured.source,library:measured.library});
 for(const name of ['compiler.controller','compiler.driverModule']){
   intermediate.source.runtime.services[name]=source.runtime.services[name];
   const slot=l=>l.kernel.functions.find(fn=>fn.service===name);
   slot(intermediate.library).layouts=slot(library).layouts;
 }
 intermediate.source.library=digest(pack(intermediate.library));
 const prepared=await generate({...intermediate,wasmBytes:measured.wasmBytes,recording:measured.recording});
 return Buffer.from(prepared.wasmBase64,'base64');
}
const compiler=await buildCompiler();
globalThis.gc?.();
let receipt;
const child=await generate({...changes,wasmBytes:compiler,recording:measured.recording},r=>{receipt=r});
assert.equal(sha(pack(child)),'129a57fc65aedf5d3a1180cc8ce11d34a6267feaa4cc1ffeb85b8e65bbe6cc35');
assert.equal(child.assets[shimPath].bodyText,assembleConsent(original.assets[shimPath].bodyText));
// The reference patch operates on emitted text. Compare every output byte
// accounting for release metadata and the templates' different lock hooks.
function expectedApp(){
 const field=(bundle,name,key)=>JSON.parse(bundle.assets['/artifacts/'+name+'.json'].bodyText)[key];
 const ui=b=>field(b,'console-ui-model','modelKappa'),rules=b=>field(b,'uorc-rule-table-v1','kappa');
 return assembleAccountRestore(original.assets[appPath].bodyText)
   .replaceAll(base,target).replaceAll('1.51.0',base)
   .replaceAll(ui(original),ui(child)).replaceAll(rules(original),rules(child))
   .replace('async function loadExistingCustody(){',
     'async function loadExistingCustody(unlock=false){if(unlock){localStorage.removeItem(accountLock);state.sessionLocked=false;}')
   .replace('session(locked){if(locked)','session(locked){accountLockChanged(locked);if(locked)')
   .replace('accountLockChanged(p0);(drawerRequest)','(drawerRequest)')
   .replace('localStorage.removeItem(accountLock);(state)["sessionLocked"]=false;(state)["_whoRefreshed"]=null;return loadExistingCustody();',
     'return loadExistingCustody(true);');
}
assert.ok(child.assets[appPath].bodyText===expectedApp(),'Generated Account patch differs from reviewed changes');
assert.equal(JSON.parse(child.assets['/mcp-snapshot.json'].bodyText).workspace.version,target);
globalThis.gc?.();
const fresh=await decode(child);
const reopened=path=>JSON.parse(Buffer.from(fresh.assets.get(path).body));
const rebuilt=await generate({source:reopened(sourcePath),library:reopened(libraryPath),
 wasmBytes:fresh.wasmBytes,recording:fresh.assets.get(recordingPath).body});
assert.ok(pack(child).equals(pack(rebuilt)),'Candidate self-rebuild drifted');
console.log('Self-rebuild byte-identical');
if(process.argv[3])writeFileSync(process.argv[3],pack(child),{flag:'wx',mode:0o600});
if(process.argv[4])writeFileSync(process.argv[4],receipt,{flag:'wx',mode:0o600});
console.log('Unsigned candidate',sha(pack(child)),'Independent verification pending');
