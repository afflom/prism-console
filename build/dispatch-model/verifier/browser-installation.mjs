import assert from 'node:assert/strict';
import {readFileSync,realpathSync} from 'node:fs';
import {isAbsolute,relative,resolve,sep} from 'node:path';

export function browserInstallation(bridge,verifier,folder,receipt,env){
 const fields=['PRISM_TESTNET_MODEL','PRISM_TESTNET_IMAGE','PRISM_MODEL_PIN','PRISM_IMAGE_PIN','PRISM_REQUEST_PIN'];
 if(!fields.some(k=>Object.hasOwn(env,k))){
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
 const installation=verifier.verifyModeledInstallation(bytes,independent(env.PRISM_TESTNET_MODEL),{
   modelSha256:env.PRISM_MODEL_PIN,imageSha256:env.PRISM_IMAGE_PIN,requestSha256:env.PRISM_REQUEST_PIN
 },receipt,env.PRISM_RECEIPT_PIN);
 assert.ok(installation.origin);
 return {bytes,installation};
}

export function checkedOrigin(origin){
 const site=new URL(origin);
 assert.ok(site.origin===origin&&site.protocol==='https:'&&site.hostname.replace(/\.$/,'')!=='prism.uor.foundation',
   'Expected a verified isolated HTTPS origin');
 return origin;
}
