// Run in an isolated worker so the resolver fixture cannot replace fetch.
import {parentPort,workerData} from 'node:worker_threads';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {captureJ30} from './j30-browser-capture.mjs';
import {profileReplay} from './profile-replay.mjs';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
import {sha} from '../verifier/browser-capture.mjs';
const {origin,installation,bytes}=workerData;
assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(installation.receiptSha256,sha('disconnected peer fixture'));
const bundleBytes=Buffer.from(bytes);
assert.equal(sha(bundleBytes),installation.imageSha256);
const restart=async()=>{
 parentPort.postMessage('restart');
 assert.deepEqual(await once(parentPort,'message'),['opened']);
};
const memberDir=mkdtempSync(join(tmpdir(),'peer-member-')),outDir=mkdtempSync(join(tmpdir(),'peer-enrollment-'));
try{
 const result=await captureJ30({bundleBytes,origin,installation,allowHttp:true,memberProfile:memberDir,outDir,onBeforeReadback:restart});
 const indexBytes=readFileSync(join(outDir,'review.json'));
 const files=new Map();
 const report=reviewHostedBrowser({bytes:bundleBytes,installation,indexBytes,reviewPin:result.reviewPin,
   load:hash=>{
     const data=readFileSync(join(outDir,hash+'.json'));
     files.set(hash,data);
     return data;
   }});
 assert.deepEqual(report.observed,['J-30-guided-onboarding-account-creation']);
 assert.equal(report.releaseReady,false);
 const profile=await profileReplay({bundleBytes,origin,installation,memberDir,memberHandle:result.memberHandle,restart,
   executablePath:process.env.CHROMIUM});
 assert.equal(profile.engine,result.engine);
 for(const [id,data] of profile.files)files.set(id,data);
 const {slotCustody}=await import("./slot-custody.mjs");
 const custody=await slotCustody({bundleBytes,installation,origin,memberDir,memberHandle:result.memberHandle,restart,files,engine:result.engine});
 const {slotAssistants}=await import('./slot-assistants.mjs');
 const assistants=await slotAssistants({bundleBytes,installation,origin,memberDir,memberHandle:result.memberHandle,restart,files,engine:result.engine});
 const {slotFlow}=await import("./slot-flow.mjs");
 const flow=await slotFlow({bundleBytes,origin,installation,restart,files});
 assert.equal(flow.engine,result.engine);
 const {slotNavigation}=await import("./slot-navigation.mjs");
 const navigation=await slotNavigation({bundleBytes,origin,installation,files,engine:result.engine});
 parentPort.postMessage({rows:[...assistants,...custody,...navigation,flow.row,...JSON.parse(indexBytes).rows,profile.row],engine:result.engine,files});
 console.log('J-30 enrollment and J-31 private profile on the peer slot passed');
}finally{
 rmSync(memberDir,{recursive:true,force:true});
 rmSync(outDir,{recursive:true,force:true});
}
