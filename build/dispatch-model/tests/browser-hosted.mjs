// Private offline replay. Never load verification code from the evidence directory.
import assert from 'node:assert/strict';
import {readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {join,relative,resolve,sep,isAbsolute} from 'node:path';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
const [bridge,stable,folder,successorArg]=process.argv.slice(2);
const read=file=>readFileSync(join(folder,file));
try{
 const {verifyInstallation}=await import(resolve(bridge,'verifier/publisher-installation.mjs'));
 const {inventory}=await import(resolve(stable,'verifier/stable-release.mjs'));
 const bytes=readFileSync(resolve(bridge,'build/publisher-testnet.json'));
 const successorPath=successorArg??process.env.PRISM_SUCCESSOR_BUNDLE??null;
 let successorBytes=null;
 if(successorPath){
   const folderReal=realpathSync(resolve(folder));
   const succReal=realpathSync(resolve(successorPath));
   const rel=relative(folderReal,succReal);
   assert.ok((rel==='..'||rel.startsWith('..'+sep))&&!isAbsolute(rel),
     'Independently replayed successor must reside outside the evidence directory');
   successorBytes=readFileSync(succReal);
 }
 const stageTarget=successorBytes??bytes;
 const installation=verifyInstallation(bytes,read('installation.json'),process.env.PRISM_RECEIPT_PIN);
 const report=reviewHostedBrowser({bytes,successorBytes,installation,indexBytes:read('review.json'),
   reviewPin:process.env.PRISM_BROWSER_REVIEW_PIN,load:hash=>read(hash+'.json'),
   reviewStage:receipts=>inventory(stageTarget,receipts,JSON.parse(readFileSync(process.env.PRISM_TRUSTED_DIRECTORY)))});
 const output=JSON.stringify(report,null,2)+'\n';
 writeFileSync('build/browser-hosted-'+report.reviewSha256+'.json',output,{flag:'wx',mode:0o600});
 console.log(report.observed.length,'observed. Incomplete',report.incomplete);
 if(!report.releaseReady)process.exitCode=1;
}catch{
 console.error('Hosted review refused. Check independent pins, inputs and output collision.');
 process.exitCode=1;
}
