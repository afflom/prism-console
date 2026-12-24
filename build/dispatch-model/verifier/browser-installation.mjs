import assert from 'node:assert/strict';
import {readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,relative,resolve,sep} from 'node:path';

export function browserInstallation(bridge,verifier,folder,receipt,env){
 const fields=['PRISM_TESTNET_MODEL','PRISM_TESTNET_IMAGE','PRISM_MODEL_PIN','PRISM_IMAGE_PIN','PRISM_REQUEST_PIN'];
 const packaging=['PRISM_PACKAGE_DIR','PRISM_PACKAGE_PIN','PRISM_SLOT_PIN'];
 const packaged=packaging.some(k=>Object.hasOwn(env,k));
 const shared=Object.hasOwn(env,'PRISM_OAUTH_JWKS');
 if(!packaged&&!shared&&!fields.some(k=>Object.hasOwn(env,k))){
   const bytes=readFileSync(resolve(bridge,'build/publisher-testnet.json'));
   return {bytes,installation:verifier.verifyInstallation(bytes,receipt,env.PRISM_RECEIPT_PIN)};
 }
 assert.ok(fields.every(k=>env[k]),'Incomplete modeled installation inputs');
 function independent(path){
   const actual=realpathSync(path),rel=relative(realpathSync(folder),actual);
   assert.ok(!isAbsolute(rel)&&(rel==='..'||rel.startsWith('..'+sep)),'Installation input inside evidence directory');
   return readFileSync(actual);
 }
 const bytes=independent(env.PRISM_TESTNET_IMAGE);
 const modelBytes=independent(env.PRISM_TESTNET_MODEL);
 const pins={modelSha256:env.PRISM_MODEL_PIN,imageSha256:env.PRISM_IMAGE_PIN,requestSha256:env.PRISM_REQUEST_PIN};
 let installation;
 if(shared){
   assert.ok(env.PRISM_OAUTH_JWKS,'Missing PRISM_OAUTH_JWKS path');
   const oauthKeys=JSON.parse(independent(env.PRISM_OAUTH_JWKS));
   installation=verifier.verifyCommonInstallation(bytes,modelBytes,oauthKeys,pins,receipt,env.PRISM_RECEIPT_PIN);
 }else{
   if(packaged&&env.PRISM_PACKAGE_DIR){
     const request=JSON.parse(independent(resolve(env.PRISM_PACKAGE_DIR,'publisher-installation-request.json')));
     assert.ok(!Object.hasOwn(request,'oauthJwksSha256'),'Missing PRISM_OAUTH_JWKS for common-slot package');
   }
   installation=verifier.verifyModeledInstallation(bytes,modelBytes,pins,receipt,env.PRISM_RECEIPT_PIN);
 }
 if(packaged){
   assert.ok(packaging.every(k=>env[k]),'Incomplete slot package inputs');
   independent(resolve(env.PRISM_PACKAGE_DIR,'SHA256SUMS'));
   installation=verifier.bindSlotPackage(installation,env.PRISM_REQUEST_PIN,env);
 }
 assert.ok(installation.origin);
 return {bytes,installation};
}

export function checkedOrigin(origin){
 const site=new URL(origin);
 assert.ok(site.origin===origin&&site.protocol==='https:'&&site.hostname.replace(/\.$/,'')!=='prism.uor.foundation',
   'Expected a verified isolated HTTPS origin');
 return origin;
}

export function packageEvidence(installation){
 const fields=['requestSha256','packageManifestSha256'];
 if(!fields.some(k=>Object.hasOwn(installation,k)))return {};
 assert.ok(installation.origin);
 for(const key of fields){
   assert.match(installation[key],/^[a-f0-9]{64}$/);
   assert.notEqual(installation[key],'0'.repeat(64));
 }
 return Object.fromEntries(fields.map(k=>[k,installation[k]]));
}
