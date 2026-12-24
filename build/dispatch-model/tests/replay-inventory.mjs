// Collect all directory-dependent observations before staging signs its digest.
import assert from 'node:assert/strict';
import {composeBrowserReviews,reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
import {reviewNavigation} from './replay-navigation.mjs';
import {reviewAccounts} from './replay-accounts.mjs';
import {reviewMember} from './replay-member.mjs';
import {reviewActors} from './replay-actors.mjs';

export async function reviewInventory({bytes,signed,directory}){
 let worker=await signed.mount();
 try{
   const restart=async()=>{await worker.close();worker=await signed.mount()};
   const context={bytes,installation:signed.installed,gateway:req=>worker.fetch(req),restart};
   const navigation=await reviewNavigation(context);
   const accounts=await reviewAccounts(context);
   const member=await reviewMember(context);
   const offset=directory.issuedCertificates.length;
   const actors=await reviewActors({...context,reopen:async fixture=>{
     assert.equal(fixture.publisher,directory.publisher);
     directory.issuedCertificates.splice(offset,Infinity,...fixture.issuedCertificates);
     await restart();
   }});
   const part=composeBrowserReviews(context,[navigation,accounts,member,actors]);
   const report=reviewHostedBrowser({...context,...part});
   assert.equal(report.observed.length,29);
   assert.equal(report.releaseReady,false);
   console.log('Before staging',report.observed.length,'observations verified');
   return {part,previous:actors.proposals};
 }finally{await worker.close()}
}
