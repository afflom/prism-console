// Rebuild the deployment folder using public 1.52.0 artifacts only.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('.',import.meta.url)));
const sha=b=>createHash('sha256').update(b).digest('hex');
const download=(url,...args)=>execFileSync('curl',['--max-time','40','--retry','1','--compressed','-fsS',url,...args],{maxBuffer:6*1024*1024});
const file='worker/shim52.mjs';
const source=existsSync(file)?readFileSync(file):download('https://prism.uor.foundation/artifacts/edge-translator-shim.js');
assert.equal(sha(source),'0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
if(!existsSync(file))writeFileSync(file,source,{flag:'wx'});
console.log('Verified published Prism 1.52 host');
if(process.argv.includes('--fixtures')){
 const ids=JSON.parse(readFileSync('verification/records.json'));
 const records={};
 for(let i=0;i<ids.length;i+=10){
   const entryUUIDs=ids.slice(i,i+10);
   const rows=JSON.parse(download('https://rekor.sigstore.dev/api/v1/log/entries/retrieve','-H','content-type: application/json','--data-binary',JSON.stringify({entryUUIDs})));
   const batch=Object.assign({},...rows);
   for(const id of entryUUIDs){
     const {body,attestation,logIndex}=batch[id];
     records[id]={body,attestation:{data:attestation.data},logIndex};
   }
 }
 const encoded=JSON.stringify(records);
 assert.equal(sha(encoded),'a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
 writeFileSync('verification/public-log.json',encoded);
 console.log('Verified',ids.length,'signed public replay records');
}
