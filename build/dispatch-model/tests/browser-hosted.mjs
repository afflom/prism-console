// Private offline replay. Never load verification code from the evidence directory.
import {readFileSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
const [bridge,stable,folder]=process.argv.slice(2);
const read=file=>readFileSync(join(folder,file));
try{
 const {verifyInstallation}=await import(resolve(bridge,'verifier/publisher-installation.mjs'));
 const {inventory}=await import(resolve(stable,'verifier/stable-release.mjs'));
 const bytes=readFileSync(resolve(bridge,'build/publisher-testnet.json'));
 const installation=verifyInstallation(bytes,read('installation.json'),process.env.PRISM_RECEIPT_PIN);
 const report=reviewHostedBrowser({bytes,installation,indexBytes:read('review.json'),
   reviewPin:process.env.PRISM_BROWSER_REVIEW_PIN,load:hash=>read(hash+'.json'),
   reviewStage:receipts=>inventory(bytes,receipts,JSON.parse(readFileSync(process.env.PRISM_TRUSTED_DIRECTORY)))});
 const output=JSON.stringify(report,null,2)+'\n';
 writeFileSync('build/browser-hosted-'+report.reviewSha256+'.json',output,{flag:'wx',mode:0o600});
 console.log(report.observed.length,'observed. Incomplete',report.incomplete);
 if(!report.releaseReady)process.exitCode=1;
}catch{
 console.error('Hosted review refused. Check independent pins, inputs and output collision.');
 process.exitCode=1;
}
