// Private operator inputs. Both code roots must be trusted checkouts.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,isAbsolute} from 'node:path';
import {pathToFileURL} from 'node:url';
import {canonical} from './canonical.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const pack=x=>Buffer.from(canonical(x));
const dependency=(root,file)=>import(pathToFileURL(join(root,file)));

export async function modeledRelease(config,edits){
 const {bridge,reviewRoot,model,base,packageDirectory,authorizationKey,installation,identities,candidate,candidateSha256,pins,changes}=config;
 const requiredKeys=['bridge','reviewRoot','model','base','packageDirectory','authorizationKey','installation','identities','candidate','candidateSha256','pins'];
 for(const key of Object.keys(config))assert.ok(requiredKeys.includes(key)||key==='changes','Unexpected config key: '+key);
 for(const key of requiredKeys)assert.ok(Object.hasOwn(config,key),'Missing config key: '+key);
 if(changes!==undefined){
   assert.ok(Array.isArray(changes)&&changes.every(c=>typeof c==='string'&&c.length>0),'Invalid changes list');
 }
 assert.ok(isAbsolute(bridge)&&isAbsolute(reviewRoot));
 const {origin,imageSha256,requestSha256,packageManifestSha256,slotSha256,ledgerSha256}=pins;
 assert.deepEqual(pins,{origin,imageSha256,requestSha256,packageManifestSha256,slotSha256,ledgerSha256});
 const url=new URL(origin);
 assert.equal(url.origin,origin);
 assert.ok(url.protocol==='https:'&&!/^(?:prism\.uor\.foundation$|uor\.foundation$|localhost$|127\.|\[)|\.localhost$/.test(url.hostname.replace(/\.+$/,'')));
 const {verifyHandoff}=await dependency(bridge,'publisher/installation.mjs');
 const data=JSON.parse(readFileSync(installation)),modelBytes=readFileSync(model);
 const receipt=pack(data.receipt),recovery=pack(data.recovery);
 const verified=verifyHandoff({packageDirectory,modelBytes,authorizationKey},pins,{receipt,recovery,signature:data.signature});
 assert.deepEqual(verified,data.installed);
 const {receiptSha256,recoveryReportSha256}=verified;
 const image=readFileSync(join(packageDirectory,'publisher-testnet.json'));
 const request=readFileSync(join(packageDirectory,'publisher-installation-request.json'));
 const raw=readFileSync(candidate);
 assert.equal(sha(raw),candidateSha256,'Wrong candidate');
 const {verifyOriginInstallation}=await dependency(reviewRoot,'verifier/origin-installation.mjs');
 const review=verifyOriginInstallation({image,request,model:modelBytes,receipt,base:readFileSync(base)},
   {modelSha256:sha(modelBytes),imageSha256,requestSha256,receiptSha256,...(changes!==undefined?{changes}:{})},edits,raw);
 assert.equal(review.bundle,candidateSha256);
 assert.deepEqual(review.ledger,verified.ledger);
 return {image,raw,installation:{...pins,receiptSha256,recoveryReportSha256}};
}
