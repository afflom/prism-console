// Check an installation at another origin as one unit: the reviewed base and
// origin model, the installed bytes, the request for them and the receipt.
// The operator supplies all four digests over a channel that is independent of
// the installation. Nothing in a file here establishes its own authority.
// node --max-old-space-size=2600 verifier/origin-installation.mjs IMAGE BASE MODEL REQUEST RECEIPT PINS [--edits FILE]... [--candidate FILE]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
import {partitionLengths} from './browser-release.mjs';
import {verifyInstalledOrigin} from './form-release.mjs';
import {readOriginModel,replayOrigin,stable} from './modeled-origin.mjs';
import {publisherLedger} from './publisher-ledger.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex'),pin=/^(?!0{64})[0-9a-f]{64}$/;
const publisher='uor://uor.foundation',scope='isolated-testnet',entryPoint='/artifacts/edge-translator-shim.js';
const ledgerName='bafzaajaiaejcbnyodf77are2iqifhux6o3ocpxp4zhf6ncqtascxrx3hg2wpk4pa';
// The stable 1.51.0 release that an operator returns to. Every request names it.
const recoveryPin='431e48d212ef6d4328436d685c218d2fc8c956a5b43532729a3e7def0add4fdc';
export const pinNames=['modelSha256','imageSha256','requestSha256','receiptSha256'];
// The ordered parts that a release stages for these bytes.
export function orderedReferences(bytes){
 let at=0;
 return partitionLengths('/kernel/uor-kernel-bundle.json',bytes).map(length=>{
   const part='blake3:'+Buffer.from(blake3(bytes.subarray(at,at+=length))).toString('hex');
   return {tagSha256:sha(ledgerName+'#uorc-chunk-v1:'+part),blake3:part};
 });
}
export function originRequest(bytes,model,modelSha256,recovery){
 assert.equal(sha(canonical(recovery)),recoveryPin,'Unknown recovery release');
 const image=JSON.parse(bytes),{interop}=JSON.parse(image.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
 const inventory=Object.entries(image.assets).map(([path,{contentType,bodyText,bodyBase64}])=>{
   assert.ok(contentType&&(bodyText||bodyBase64),'Empty asset '+path);
   return [path,sha(bodyText===undefined?Buffer.from(bodyBase64,'base64'):bodyText)];
 }).sort(([a],[b])=>a.localeCompare(b));
 const parts=orderedReferences(bytes),{origin,client,openid}=model;
 return {type:'prism.testnet.installation-request.v1',unsigned:true,publisher,scope,changeStable:false,
   imageSha256:sha(bytes),imageBytes:bytes.length,kernelSha256:sha(Buffer.from(image.wasmBase64,'base64')),sourceBlake3:image.manifest.sourceBlake3,
   inventoryDigest:sha(JSON.stringify(inventory)),partCount:parts.length,orderedReferencesSha256:sha(canonical(parts)),
   entryPoint,entryPointSha256:sha(image.assets[entryPoint].bodyText),
   bindings:{PRISM_DIRECTORY:'isolated directory',PRISM_OPENID:'durable isolated grant store',PRISM_WORKSPACE_LEDGER:'private service binding',
     PRISM_LEDGER_ID:'pinned ledger SHA-256',PRISM_IDENTITY_PEER:'publisher-anchored identity authorities'},
   recovery,...openid?{openid}:{},modelSha256,interop,
   authorization:{origin,clientId:client.client_id,redirectUri:client.redirect_uris[0],resource:origin+'/mcp'}};
}
export function checkOriginReceipt(request,requestSha256,receiptBytes,receiptSha256){
 assert.equal(sha(receiptBytes),receiptSha256,'The receipt is not the one that the operator trusts');
 const {ledgerSha256,slotSha256,recoveryReportSha256}=JSON.parse(receiptBytes);
 const expected={type:'prism.publisher.installation.v1',publisher,requestSha256,scope,status:'installed',
   bundleSha256:request.imageSha256,entryPointSha256:request.entryPointSha256,ledgerSha256,slotSha256,recoveryReportSha256};
 assert.ok(Buffer.from(canonical(expected)).equals(receiptBytes),'The receipt is for another installation');
 const ids=[ledgerSha256,slotSha256,recoveryReportSha256];
 for(const id of ids)assert.match(String(id),pin,'The receipt has an empty digest');
 assert.equal(new Set([...ids,receiptSha256,requestSha256,request.imageSha256,request.entryPointSha256]).size,7,'The receipt repeats a digest');
 return publisherLedger({kind:'publisher-testnet',publisher,installationSha256:receiptSha256,ledgerSha256});
}
// The files that identify one installation. This is quick and builds nothing.
export function checkOriginFiles({image,model,request,receipt},pins){
 // The operator also names the changes that the build includes, if any.
 const {changes,...digests}=pins;
 assert.deepEqual(Object.keys(digests).sort(),[...pinNames].sort(),'Provide exactly the four trusted digests');
 for(const name of pinNames)assert.match(String(pins[name]),pin,'Provide a trusted '+name);
 assert.equal(new Set(Object.values(digests)).size,pinNames.length,'The trusted digests must differ');
 for(const [name,bytes] of Object.entries({model,image,request}))assert.equal(sha(bytes),pins[name+'Sha256'],'Unreviewed '+name);
 const expected=originRequest(image,readOriginModel(model,pins.modelSha256,changes),pins.modelSha256,JSON.parse(request).recovery);
 assert.ok(Buffer.from(canonical(expected)).equals(request),'The request is for another installation');
 return {request:expected,ledger:checkOriginReceipt(expected,pins.requestSha256,receipt,pins.receiptSha256)};
}
// A caller that states no changes, such as #30, gets one of the two complete
// layouts that #35 builds. The pinned image only selects it. No rule or script is
// read from the image, and the result must still equal its bytes.
export function servedLayout(image,model){
 const source=JSON.parse(JSON.parse(image).assets['/artifacts/prism-workspace-source.json'].bodyText);
 if(replayOrigin(source)===stable)return [];
 return ['kept-audience','modeled-replay',...JSON.parse(model).openid?.jwksPath?['separate-issuer']:[]];
}
export function verifyOriginInstallation(files,pins,operations=[],candidate=files.image){
 const {request,ledger}=checkOriginFiles(files,pins),{changes=servedLayout(files.image,files.model)}=pins;
 // The installed image is rebuilt first, then the release on top of it.
 const rebuilt=(edits,bytes)=>verifyInstalledOrigin(files.image,files.base,files.model,pins.modelSha256,edits,{bundle:sha(bytes),kernel:JSON.parse(bytes).manifest.sha256},changes);
 let assembly=rebuilt([],files.image);
 assert.equal(assembly.bundle,request.imageSha256);
 if(operations.length||candidate!==files.image)assembly=rebuilt(operations,candidate);
 return {...assembly,installation:pins.imageSha256,requestSha256:pins.requestSha256,ledger};
}
// A reviewer names the installation once. Its image then stands for the
// reviewed base and model in every later comparison of this process. The changes
// that the operator did not state are not expected.
const installations=new Map();
const stated=({changes=[],...pins})=>({...pins,changes});
export function trustOriginInstallation(files,pins){
 assert.ok(!installations.has(pins.imageSha256),'This installation is already named');
 installations.set(pins.imageSha256,{files,pins:stated(pins),proved:false});
}
// Only expose a model after this process has verified its installation.
export function reviewedObserverOrigin(image){
 const entry=installations.get(sha(image));
 if(!entry)return;
 assert.ok(entry.proved,'Verify the installation before observing it');
 const {files:{model},pins}=entry;
 const reviewed=readOriginModel(model,pins.modelSha256,pins.changes);
 return {origin:reviewed.origin,jwksPath:reviewed.openid?.jwksPath};
}
export function originAssembly(image,operations,subject){
 const entry=installations.get(sha(image));
 if(!entry)return;
 const {files:{base,model},pins}=entry;
 if(!entry.proved){verifyOriginInstallation({...entry.files,image},pins);entry.proved=true;}
 return verifyInstalledOrigin(image,base,model,pins.modelSha256,operations,subject,pins.changes);
}
const usage='BASE MODEL REQUEST RECEIPT PINS';
export function readOriginArguments(paths){
 assert.ok(paths.length===5&&paths.every(path=>typeof path==='string'&&path&&!path.startsWith('--')),'Provide the origin files '+usage);
 const [base,model,request,receipt,pins]=paths.map(path=>readFileSync(path));
 return [{base,model,request,receipt},stated(JSON.parse(pins))];
}
// workspace-observation.mjs also imports this file, so do not wait for it above.
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))import('./workspace-observation.mjs').then(({readReviewedEdits})=>{
 const [image,base,model,request,receipt,pinFile,...rest]=process.argv.slice(2),operations=readReviewedEdits(rest);
 const [flag,candidate,...more]=rest;
 assert.ok(pinFile&&!more.length&&(flag===undefined||flag==='--candidate'&&candidate),'Usage: origin-installation.mjs IMAGE '+usage+' [--edits FILE]... [--candidate FILE]');
 const [files,pins]=readOriginArguments([base,model,request,receipt,pinFile]);
 const {ledger,...review}=verifyOriginInstallation({...files,image:readFileSync(image)},pins,operations,candidate&&readFileSync(candidate));
 console.log(JSON.stringify({...review,operations:operations.length,receiptSha256:ledger.installationSha256},null,1));
});
