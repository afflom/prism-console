// Private offline replay. Never load verification code from the evidence directory.
import assert from 'node:assert/strict';
import {readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {join,relative,resolve,sep,isAbsolute} from 'node:path';
import {browserInstallation} from '../verifier/browser-installation.mjs';
import {composeBrowserReviews,reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
const [bridge,stable,folder,successorArg]=process.argv.slice(2);
const read=file=>readFileSync(join(folder,file));
try{
 const verifier=await import(resolve(bridge,'verifier/publisher-installation.mjs'));
 const {inventory}=await import(resolve(stable,'verifier/stable-release.mjs'));
 const receipt=read('installation.json');
 const {bytes,installation}=browserInstallation(bridge,verifier,folder,receipt,process.env);
 const successorPath=successorArg??process.env.PRISM_SUCCESSOR_BUNDLE??null;
 function independentSuccessor(folderReal){
   const succReal=realpathSync(resolve(successorPath));
   const rel=relative(folderReal,succReal);
   assert.ok((rel==='..'||rel.startsWith('..'+sep))&&!isAbsolute(rel),
     'Independently replayed successor must reside outside the evidence directory');
   return succReal;
 }
 const successorBytes=successorPath?readFileSync(independentSuccessor(realpathSync(folder))):null;
 const stageTarget=successorBytes??bytes;
 const context={bytes,successorBytes,installation,
   reviewStage:receipts=>inventory(stageTarget,receipts,JSON.parse(readFileSync(process.env.PRISM_TRUSTED_DIRECTORY)))};
 let inputs;
 if(process.env.PRISM_BROWSER_REVIEW_PARTS!==undefined){
   const parts=JSON.parse(process.env.PRISM_BROWSER_REVIEW_PARTS);
   assert.ok(Array.isArray(parts)&&parts.length>=2&&parts.length<=37);
   const sources=parts.map(({folder:dir,reviewPin})=>{
     assert.ok(isAbsolute(dir));
     // Apply the same independence checks to every evidence directory.
     const root=realpathSync(dir);
     if(successorPath)independentSuccessor(root);
     const checked=browserInstallation(bridge,verifier,root,receipt,process.env);
     assert.ok(checked.bytes.equals(bytes));
     return {indexBytes:readFileSync(join(root,'review.json')),reviewPin,
       load:hash=>readFileSync(join(root,hash+'.json'))};
   });
   inputs=composeBrowserReviews(context,sources);
 }else inputs={indexBytes:read('review.json'),load:hash=>read(hash+'.json')};
 if(inputs.reviewPin&&!process.env.PRISM_BROWSER_REVIEW_PIN){
   console.log('Combined review digest for independent comparison',inputs.reviewPin);
   console.log('No report written. Supply the independently verified combined pin to replay.');
   process.exitCode=1;
 }else{
   const report=reviewHostedBrowser({...context,...inputs,reviewPin:process.env.PRISM_BROWSER_REVIEW_PIN});
   const output=JSON.stringify(report,null,2)+'\n';
   writeFileSync('build/browser-hosted-'+report.reviewSha256+'.json',output,{flag:'wx',mode:0o600});
   console.log(report.observed.length,'observed. Incomplete',report.incomplete);
   if(!report.releaseReady)process.exitCode=1;
 }
}catch{
 console.error('Hosted review refused. Check independent pins, inputs and output collision.');
 process.exitCode=1;
}
