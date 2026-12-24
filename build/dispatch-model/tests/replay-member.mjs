// Disposable member, managed entirely inside the isolated installation.
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {captureJ30} from './j30-browser-capture.mjs';
import {profileReplay} from './profile-replay.mjs';
import {slotCustody} from './slot-custody.mjs';
import {slotAssistants} from './slot-assistants.mjs';
import {captureSubject,sha,writeReviewIndex} from '../verifier/browser-capture.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';

export async function reviewMember({bytes,installation,gateway,restart}){
 const dir=mkdtempSync(join(tmpdir(),'signed-member-'));
 try{
   const memberDir=mkdtempSync(join(dir,'profile-')),outDir=mkdtempSync(join(dir,'evidence-'));
   const base={origin:installation.origin,installation,bundleBytes:bytes,gateway};
   const result=await captureJ30({...base,memberProfile:memberDir,outDir,onBeforeReadback:restart});
   const index=readFileSync(join(outDir,'review.json')),files=new Map();
   const enrollment=reviewHostedBrowser({bytes,installation,indexBytes:index,reviewPin:result.reviewPin,load:hash=>{
     const data=readFileSync(join(outDir,hash+'.json'));
     files.set(hash,data);
     return data;
   }});
   assert.deepEqual(enrollment.observed,['J-30-guided-onboarding-account-creation']);
   console.log('Signed J-30 enrollment and duplicate refusal passed');
   const {engine,memberHandle}=result;
   const context={...base,memberDir,memberHandle,restart,files,engine};
   const profile=await profileReplay({...context,executablePath:process.env.CHROMIUM});
   assert.equal(profile.engine,engine);
   for(const [id,data] of profile.files)files.set(id,data);
   const rows=[...JSON.parse(index).rows,profile.row,...await slotCustody(context),...await slotAssistants(context)];
   function writeCanonical(item){
     const bytes=Buffer.from(canonical(item)),hash=sha(bytes);
     files.set(hash,bytes);
     return {hash,bytes};
   }
   const store={writeCanonical,writeNamed:(_,item)=>writeCanonical(item)};
   const {bytes:indexBytes,reviewPin}=writeReviewIndex({store,subject:captureSubject(installation),engine,rows});
   const options={bytes,installation,indexBytes,reviewPin,load:h=>files.get(h)};
   const report=reviewHostedBrowser(options);
   assert.deepEqual(report.observed.toSorted(),rows.map(r=>r.id).sort());
   assert.equal(report.observed.length,7);
   assert.equal(report.releaseReady,false);
   console.log('Signed enrollment, custody and isolation checks',report.observed.length);
   return {indexBytes,reviewPin,load:options.load};
 }finally{rmSync(dir,{recursive:true,force:true})}
}
