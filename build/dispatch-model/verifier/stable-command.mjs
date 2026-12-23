// Prepare an unsigned operation, or verify an independently read queue.
// There are no sender, signer, approval or deployment callbacks.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {blake3} from '@noble/hashes/blake3';
import {canonical} from './canonical.mjs';
import {compareStable,prepareStable,reviewQueue,parentStatements} from './stable-release.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const release=root=>import(pathToFileURL(resolve(root,'verifier/release-evidence-handoff.mjs')));
export function concernFor(raw,review){
 const {assets,manifest}=JSON.parse(raw);
 const source=JSON.parse(assets['/artifacts/prism-workspace-source.json'].bodyText);
 assert.equal(source.version,'1.52.0');
 assert.equal(review.finalBundleSha256,sha(raw));
 return {op:'upsert_concern',payload:{id:'minor-v1520-contributor-runtime',
   pattern:'pat.pure-kappa-in-prism-synthesis',
   description:'Review the independently rebuilt Prism contributor runtime and attached conformance evidence.',
   parentRevision:source.parentRevision,targetVersion:source.version,
   kernelVersion:manifest.admissionKernelVersion,kernelSha256:manifest.sha256,
   bundleSha256:sha(raw),bundleBytes:raw.length,bundleBlake3:'blake3:'+Buffer.from(blake3(raw)).toString('hex'),
   reviewSubjectBlake3:review.reviewSubjectBlake3}};
}
async function prepareWithContext(config,pin){
 const {verifiedRelease}=await release(config.releaseRoot);
 const {raw,review,directory}=await verifiedRelease(config.reviewInputs,pin,config.sealed,config.envelope);
 const digest=sha(raw);
 // The archived receiver replay runs in a separate process with an
 // ephemeral directory and fixture ledger. Its signatures never enter
 // the real inventory. The child checks the exact sealed digest again.
 execFileSync(process.execPath,[resolve(import.meta.dirname,'../tests/parent-readback.mjs'),
   resolve(config.bridge),'--selected',resolve(config.sealed,'final.json'),digest,'--require-complete'],
   {cwd:resolve(import.meta.dirname,'..'),env:{},stdio:['ignore','ignore','pipe']});
 const rehearsal=await config.readRehearsal(digest);
 const receipts=await config.readReceipts(digest);
 const operations=[concernFor(raw,review)];
 const {live,rollback}=await config.readParent();
 assert.deepEqual(live.directory,directory,'Publisher directory changed');
 const request=prepareStable({receiver:'1.51.0',raw,receipts,directory,review,rehearsal,live,rollback,operations,
   summary:'Review Prism 1.52.0 contributor runtime '+digest});
 return {request,raw,directory,receipts};
}
export async function prepare(config,pin){
 return (await prepareWithContext(config,pin)).request;
}
export async function verifyActivated(config,pin,requestBytes){
 const {request,raw,directory,receipts}=await prepareWithContext(config,pin);
 assert.equal(request.receiver,'1.51.0');
 assert.ok(Buffer.from(canonical(request)).equals(requestBytes),'Unsigned request changed');
 const queue=await config.readQueue();
 const release=reviewQueue(request,directory,queue,config.requiredApprovals);
 assert.equal(release.receiver,'1.51.0');
 const {browser,mcp}=await config.readActivated();
 const assets=compareStable(raw,release,browser,mcp,{receipts,directory,receiver:request.receiver});
 return {...release,assets};
}
export async function inspect(root,raw,pin,report){
 const {inspectGeneration}=await release(root);
 const status=await inspectGeneration(raw,pin,report);
 let records=0,head;
 for(const row of parentStatements(raw)){
   records++;
   if(row.path==='kernel-head.json')head=row.statement.predicate;
 }
 assert.equal(head.version,'1.52.0');
 return {...status,expectedParentRecords:records,mcpHead:head.version,receiver:'1.51.0',
   missing:[...status.missing,'sealed-byte rehearsal and recovery history','signed parent inventory','fresh publisher parent and rollback']};
}
if(process.argv[1]===import.meta.filename){
 const [mode,pin,input,path,extra,...rest]=process.argv.slice(2);
 assert.ok(input&&path&&!rest.length&&/^[a-f0-9]{64}$/.test(pin));
 if(mode==='inspect'){
   const report=extra?JSON.parse(readFileSync(extra)).report:undefined;
   console.log(JSON.stringify(await inspect(input,readFileSync(path),pin,report),null,2));
 }else{
   assert.ok(!extra&&['prepare','queue','compare'].includes(mode));
   const {default:config}=await import(pathToFileURL(resolve(input)));
   if(mode==='compare'){
     console.log(JSON.stringify(await verifyActivated(config,pin,readFileSync(path))));
   }else{
     const request=await prepare(config,pin);
     const bytes=Buffer.from(canonical(request));
     if(mode==='prepare'){
       writeFileSync(path,bytes,{mode:0o600,flag:'wx',flush:true});
       console.log(JSON.stringify({unsignedSha256:sha(bytes),stagedArtifacts:request.stagedArtifacts.length,receiver:request.receiver}));
     }else{
       assert.ok(bytes.equals(readFileSync(path)),'Unsigned request changed');
       const queue=await config.readQueue();
       console.log(JSON.stringify(reviewQueue(request,config.reviewInputs.directory,queue,config.requiredApprovals)));
     }
   }
 }
}
