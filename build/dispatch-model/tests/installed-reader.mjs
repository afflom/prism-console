// The independent reader for a run that another driver performs, such as the
// two-generation run in #36. Create it and call check() before anything is
// written: missing or mismatched inputs fail there. After the run, pass driver()
// and the new references to the driver's review step. It opens a fresh reviewer
// process and connection for each generation and only reads.
// Importing this file leaves the global fetch alone. The fixtures do not.
import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {reviewerCertificate} from '../verifier/publisher-review.mjs';
import {publisherLedger} from '../verifier/publisher-ledger.mjs';
import {withPrivateAssembler} from '../verifier/wat.mjs';
import {account,only,originFiles,reference} from './independent-review-operator.mjs';
import {bearer,readerPackage,remote,reviewWith,sha} from './reader-session.mjs';

const hex=/^[0-9a-f]{64}$/;
// Repeat a chain on both engines in separate processes that have no network.
// `files` holds the parent, first and second distributions and the two edit sets.
export async function engineRuns(files){
 const run=engine=>new Promise((done,fail)=>{
   const child=fork(fileURLToPath(new URL('./reader-engines.mjs',import.meta.url)),[engine],{execArgv:['--max-old-space-size=2400'],serialization:'advanced',env:{PATH:process.env.PATH}});
   let result;child.once('message',value=>{result=value});child.once('error',fail);
   child.once('close',code=>code===0&&result?done(result):fail(Error('The '+engine+' engine did not finish')));
   child.send(files,error=>error&&fail(error));
 });
 const engines=await Promise.all(['native','portable'].map(run)),[a,b]=engines.map(({engine,...rest})=>rest);
 assert.deepEqual(a,b,'The engines disagree');
 return engines;
}
export function installedReader(value,send=globalThis.fetch){
 only(value,['type','origin','identity','root','directory','subject','reviewer','assembler'],['image','lineage','installation']);
 assert.equal(value.type,'prism.installed-reader.v1');
 const {origin,identity,root,directory,subject,assembler,lineage,installation}=value,image=value.image??root;
 publisherLedger(identity);
 for(const digest of [root,image])assert.match(String(digest),hex,'Provide the trusted root and the installed image');
 const certificate=reviewerCertificate(directory,subject),who=account(value.reviewer);
 // The record names the certified reviewer as the one who rebuilt the releases.
 assert.equal(sha(who.key.x),certificate.keySha256,'The reader must sign in with the certified reviewer key');
 reference(assembler,'assembler');
 if(lineage!==undefined)reference(lineage,'lineage');
 // An older root is reached through a lineage. A modeled image has none: the
 // operator's files rebuild it from its reviewed base instead.
 assert.equal(image!==root,lineage!==undefined,'Name a lineage only when the installed image descends from another root');
 const originArgs=installation?originFiles(installation,{origin,identity,root}):[];
 // Fail now, not after the driver has written, when the address is not usable.
 remote({origin,identity},send);
 const reader=readerPackage(),reviewerKey='sha256:'+certificate.keySha256,captured=[];
 const openActive=async()=>remote({origin,identity},send);
 return {reviewerKey,
  async check(){
   const active=await openActive(),response=await active.transport(active.url,{method:'POST',
     headers:{'content-type':'application/json',accept:'application/json, text/event-stream',authorization:'Bearer '+bearer(who),'x-uor-draft-key':who.draftKey},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'who_am_i',arguments:{}}})});
   assert.equal(response.status,200,'The installation refused the reviewer');
   const me=(await response.json()).result?.structuredContent;
   assert.equal(me?.authenticated,true,'The installation did not sign the reviewer in');
   // A token names no key by itself. The installation reports the one it verified.
   assert.equal('sha256:'+sha(String(me.publicKeyRaw)),reviewerKey,'The installation signed in another key');
   // Opening the assembler also proves the private draft key.
   await active.session(who,draft=>withPrivateAssembler(draft,assembler,()=>{}));
   return {reviewerKey,certificateSha256:certificate.certificateSha256,account:me.uri,role:me.role,delegated:me.isDelegatedAgent===true,ledgerSha256:identity.ledgerSha256,modeledOrigin:!!installation};
  },
  // The exact fields that #36's runIndependentReviews takes from the reader.
  driver:()=>({reader,openActive,reviewer:who,reviewerKey,trustedRoot:root,assemblerReference:assembler,...lineage?{lineageReference:lineage}:{},
   async reviewWith(pkg,active,by,[named,revision,...rest],{observe,writes=[],...options}={}){
    assert.equal(named,root,'The driver named another trusted root');assert.deepEqual(writes,[],'The reader does not write');
    const seen={};
    const result=await reviewWith(pkg,active,by,[root,revision,...originArgs,...rest],{...options,observe(request,body){
      observe?.(request,body);
      const context=request?.params?.arguments?.context;
      if(request?.params?.name!=='prism_compile'||context?.view!=='bundle')return;
      const bundle=JSON.parse(body).result?.structuredContent?.bundle;
      // The first two rebuilds return the installation and the revision.
      if(bundle&&context.checkpoint&&!seen.revision){seen.revision=Buffer.from(JSON.stringify(bundle));seen.edits=context.checkpoint.operations;}
      else if(bundle&&!context.checkpoint&&!seen.parent)seen.parent=Buffer.from(JSON.stringify(bundle));
    }});
    assert.equal(result.review.installation,image,'The installation runs another image');assert.equal(result.ledgerWrites,0);
    assert.deepEqual([sha(seen.parent),sha(seen.revision)],[image,result.review.bundleSha256],'The reviewed bytes were not returned');
    captured.push(seen);return result;
   }}),
  // Both engines, on the bytes that the reader rebuilt in the two reviews.
  async engines(){
   assert.equal(captured.length,2,'Review both generations first');
   const [first,second]=captured,count=first.edits.length;
   assert.deepEqual(second.edits.slice(0,count),first.edits,'The second generation does not extend the first');
   return engineRuns({parent:first.parent,first:first.revision,second:second.revision,edits:[first.edits,second.edits.slice(count)]});
  },
  close:()=>reader.close()};
}
