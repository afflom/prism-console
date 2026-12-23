// Independent review of two compiler generations and one signed observation set.
// Run setup, then lineage and evidence together, then successor and reopen.
// The ledger, account and keys are disposable. No publisher is contacted.
// With --operator FILE, the reviewer stages use the operator's installation,
// accounts and references instead. The author stages stay on the fixture.
import {network} from './network.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFile} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {storeWorkspaceAssembler} from '../verifier/install-assembler.mjs';
import {bearer,directoryFor,fixtureRun,installation,json,load,manager,name,newKey,readerPackage,reviewWith,root,sha,short,signWith,store,trustedReviewer,url,worker} from './independent-review-session.mjs';
import {operatorRun} from './independent-review-operator.mjs';
import {capturedPosts} from './fixtures.mjs';

const started=performance.now(),note=text=>console.log(Math.round((performance.now()-started)/1000)+'s',text);
const model=file=>json('models/'+file+'.json');
const ancestors=['witness-catalog-authority','handoff-release-files'].flatMap(model),records=model('compiler-release-lineage');
async function save(draft,compile,expectedSource,edits){
 const {checkpointBlake3,bundleBlake3}=await compile({action:'rebuild_workspace',context:{view:'bundle',expectedSource,edits}});
 const saved=await draft({action:'save_revision',expectedSource,edits,expectedCheckpoint:checkpointBlake3});
 assert.equal(saved.sealed,true);return {reference:saved.reference,bundleBlake3};
}
async function enroll(active,{account,key},agents){
 const ask=async(query,variables,token)=>{
   const response=await active.transport(url,{method:'POST',headers:{'content-type':'application/json',...token?{authorization:'Bearer '+token}:{}},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}})});
   const {result,error}=await response.json();
   assert.ok(!error&&!result.isError&&!result.structuredContent.errors,JSON.stringify(error??result.structuredContent));
   return result.structuredContent.data;
 };
 const approve=p=>({payloadType:p.payloadType,payloadBase64:p.payloadBase64,publicKeyRaw:key.x,
   signatureBase64:signWith(key,Buffer.from(p.paeBase64,'base64')).toString('base64')});
 const token=()=>bearer({key,account});
 const first=await ask('query($h:String!,$k:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$k)}',{h:account.slice(6),k:key.x});
 const {registerUserAccount}=await ask('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:approve(first.prepareAccountEnrollmentStatement)});
 assert.equal(registerUserAccount.enrolled,true);
 if(!agents)return;
 const next=await ask('query($a:JSON){prepareAccountUpdateStatement(agents:$a)}',{a:agents},token());
 const {updateUserAccount}=await ask('mutation($d:JSON!){updateUserAccount(dsseEnvelope:$d)}',{d:approve(next.prepareAccountUpdateStatement)},token());
 assert.equal(updateUserAccount.updated,true);
}

const stages={
 // The author's side: two accounts, then the private revisions and assembler.
 // The three author stages share only the enrolled accounts, so they run together.
 async setup(){
   const draftKey=()=>Buffer.from(sha(newKey().d),'hex').toString('base64url');
   const owner={account:'uor://review-owner',key:newKey(),draftKey:draftKey()},other={account:'uor://other-owner',key:newKey(),draftKey:draftKey()};
   const reviewer={key:newKey(),draftKey:owner.draftKey},signer=newKey(),directory=directoryFor(signer.x);
   const active=await worker(installation(root),directory);
   await enroll(active,owner,[{agentAlias:'reviewer',agentPublicKeyRaw:reviewer.key.x,role:'contributor',revoked:false}]);
   await enroll(active,other);
   const session={owner,other,reviewer,signer,directory,posts:[...capturedPosts]};
   store('session',session);note('Enrolled both accounts and the reviewer');
   const parts=['author-root','author-other','author-manager'];
   await Promise.all(parts.map(part=>promisify(execFile)(process.execPath,['--expose-gc','--max-old-space-size=2400','tests/independent-review.mjs',part])));
   for(const part of parts){const {posts,...rest}=load(part);Object.assign(session,rest);session.posts.push(...posts)}
   store('session',session);
 },
 async 'author-root'(session){
   const seed=installation(root),active=await worker(seed,session.directory);
   const saved=await active.session(session.owner,async(draft,compile)=>({assembler:(await storeWorkspaceAssembler(draft)).reference,
     first:(await save(draft,compile,seed.manifest.sourceBlake3,ancestors)).reference}));
   store('author-root',{...saved,posts:capturedPosts.slice(session.posts.length)});
 },
 // The other account keeps its own copy, so its references are well formed.
 async 'author-other'(session){
   const seed=installation(root),active=await worker(seed,session.directory);
   const {reference}=await active.session(session.other,(draft,compile)=>save(draft,compile,seed.manifest.sourceBlake3,ancestors));
   store('author-other',{foreign:reference,posts:capturedPosts.slice(session.posts.length)});
 },
 async 'author-manager'(session){
   const parent=installation(manager),active=await worker(parent,session.directory);
   const saved=await active.session(session.owner,async(draft,compile)=>{
     const expectedSource=parent.manifest.sourceBlake3,running=await save(draft,compile,expectedSource,records.slice(0,1));
     const event=async(expectedRevision,event,fields={})=>(await draft({action:'put',visibility:'private',kind:'testnet-instance-event.v1',
       draftId:name,expectedRevision,operations:[{event,...fields}]})).rekorUuid;
     const provisioned=await event('new','provision',{reference:running.reference,instance:running.bundleBlake3});
     const head=await event(provisioned,'start');
     return {running,head,second:(await save(draft,compile,expectedSource,records)).reference};
   });
   store('author-manager',{...saved,posts:capturedPosts.slice(session.posts.length)});
 },
 // First generation. The root is installed, and the reviewer archives descent.
 async lineage(session,reader){
   const {root,release,store}=session,active=await session.open(root);
   const result=await generation(session,reader,active,'lineage',[root,session.first,...session.originArgs??[],'--assembler',session.assembler,'--component','--save-lineage'],['origin-','lineage-']);
   assert.deepEqual([result.record.installation,result.record.bundleSha256],[root,release]);
   store('lineage-session',{lineage:result.review.savedLineage.reference,sessions:[result.observed],posts:capturedPosts.slice(session.posts.length)});
   store('lineage',{...result.record,reference:short(session.first),savedLineage:{...result.review.savedLineage,
     reference:short(result.review.savedLineage.reference),rootReference:short(result.review.savedLineage.rootReference)}});
 },
 // Second generation. The manager is installed and descends from the same root.
 async successor(session,reader){
   const {root,release,store,testnet:selected}=session,{lineage,posts}=session.load('lineage-session');await session.replay(posts);
   const active=await session.open(release);
   const {record,observed,review:{testnet}}=await generation(session,reader,active,'successor',[root,session.second,...session.originArgs??[],'--lineage',lineage,'--testnet',selected.name,selected.head,'--assembler',session.assembler,'--component']);
   assert.equal(record.installation,release);assert.equal(testnet.instance,selected.instance);
   // Read the registry once more after the reviewer has exited.
   const again=await active.session(session.reviewer,draft=>draft({action:'list',kind:'testnet-instances'}));
   const row=again.instances.find(item=>item.name===selected.name);
   store('successor-session',{sessions:[observed]});
   store('successor',{...record,reference:short(session.second),lineageReference:short(lineage),
     testnet:{name:selected.name,head:sha(testnet.head).slice(0,16),reference:short(testnet.reference),instance:testnet.instance,compiler:testnet.compiler,successorEdits:testnet.successorEdits,
       reconfirmed:{head:sha(row.head).slice(0,16),state:row.state,instance:row.selected.instance}}});
 },
 // Deposit, prepare and save in three processes. Only the first has files.
 async evidence(session,reader){
   const active=await session.open(session.root),{run,...observed}=evidenceSteps(session,reader,active);
   const deposit=await run('deposit',session.owner,['--store-observations',resolve(session.observations)],{writes:['observations-']});
   const prepared=await run('prepare',session.reviewer,['--prepare','--from',deposit.reference]);
   assert.deepEqual(prepared,deposit.prepared);
   const request={observations:deposit.reference,signingRequest:prepared.signingRequest,...observed};
   // A certified reviewer signs elsewhere. Only the fixture holds a signing key.
   if(!session.signer){session.store('signing-request',request);note('Sign the request, then run save with the envelope');return}
   const {payloadType,payloadBase64,dssePaeBase64}=request.signingRequest;
   await saveReview(session,reader,active,request,{payloadType,payloadBase64,publicKeyRaw:session.signer.x,signatureBase64:signWith(session.signer,Buffer.from(dssePaeBase64,'base64')).toString('base64')});
 },
 // Continue with the envelope that the certified reviewer returned.
 async save(session,reader,file){
   assert.ok(!session.signer&&file,'Provide the operator file and the signed envelope');
   await saveReview(session,reader,await session.open(session.root),session.load('signing-request'),json(file));
 },
 // A fourth process knows only references and the reviewer's public key.
 async reopen(session,reader){
   const {root,release,store,subject}=session,{observations:deposited,review:reference,verified,steps,posts}=session.load('evidence-session');await session.replay(posts);
   const active=await session.open(root),raw=trustedReviewer(session.directory,subject);
   const {review,trace,ledgerWrites,session:observed}=await reviewWith(reader,active,session.reviewer,[root,session.first,...session.originArgs??[],'--assembler',session.assembler,reference,'ed25519:'+raw],{step:'reopen'});
   store('reopen-session',{sessions:[observed]});
   assert.equal(review.bundleSha256,release);assert.deepEqual(review.evidence,verified);steps.push({step:'reopen',trace,ledgerWrites});
   const {scope,bundleSha256,reviewSubjectBlake3,standards,capabilities,signatureVerified,reviewerSpkiSha256,releaseReady,reviewedAdmission}=review.evidence;
   store('evidence',{origin:reportOrigin(session.observations),observations:short(deposited),review:short(reference),steps,
     signer:{subject,key:'sha256:'+sha(raw),accessKey:'sha256:'+sha(session.reviewer.key.x),ownerKey:'sha256:'+sha(session.owner.key.x)},
     reopened:{scope,bundleSha256,reviewSubjectBlake3,standards,capabilities,signatureVerified,reviewerSpkiSha256,admissionPassed:reviewedAdmission.allPassed,releaseReady}});
 }
};
// Run the reviewer once per step and keep what each run did.
function evidenceSteps(session,reader,active,{steps=[],sessions=[]}={}){
 return {steps,sessions,async run(step,who,args,options){
   const {review,trace,ledgerWrites,session:observed}=await reviewWith(reader,active,who,[session.root,session.first,...session.originArgs??[],'--assembler',session.assembler,...args],{...options,step});
   assert.equal(review.bundleSha256,session.release);steps.push({step,trace,ledgerWrites});sessions.push(observed);note(step);return review.evidence;
 }};
}
async function saveReview(session,reader,active,{observations,...before},envelope){
 const {run,steps,sessions}=evidenceSteps(session,reader,active,before),trusted='ed25519:'+trustedReviewer(session.directory,session.subject);
 const saved=await run('save',session.reviewer,['--save','--from',observations,'-',trusted],{writes:['review-'],input:JSON.stringify(envelope)});
 session.store('evidence-session',{observations,review:saved.reference,envelope,verified:saved.verified,steps,sessions,posts:capturedPosts.slice(session.posts.length)});
}
// State where the reports came from. Only a run of the pinned observer leaves
// its archive of inputs. Prepared reports carry a note that names their digests.
function reportOrigin(observations){
 const file=observations+'/origin.json';
 if(!fs.existsSync(file)){
   assert.ok(fs.existsSync(observations+'/verification-inputs.tar.gz'),'The origin of the reports is unknown');
   return {standards:'observed',freshStandardsObservation:true};
 }
 const origin=json(file);
 for(const [report,digest] of Object.entries(origin.files))assert.equal(sha(fs.readFileSync(observations+'/'+report+'.json')),digest,'The origin note describes another '+report);
 return origin;
}
// Rebuild one generation, then serve its bytes and read every asset back.
async function generation(session,reader,active,step,args,writes=[]){
 let returned;
 const {review,trace,ledgerWrites,session:observed}=await reviewWith(reader,active,session.reviewer,args,{step,writes,observe:(request,body)=>{
   // The first rebuild from a checkpoint returns the revision under review.
   if(!returned&&request?.params?.arguments?.context?.checkpoint)returned=JSON.parse(body).result.structuredContent.bundle;
 }});
 note('Reviewer rebuilt '+review.bundleSha256);
 const text=JSON.stringify(returned),served=await worker(returned,session.directory),assets=[];
 assert.equal(sha(text),review.bundleSha256,'Prism returned other bytes');
 for(const [path,item] of Object.entries(returned.assets)){
   const expected=Buffer.from(item.bodyText??item.bodyBase64,item.bodyText===undefined?'base64':'utf8'),body=served.assets.get(path)?.body;
   assert.ok(body&&expected.equals(Buffer.from(body)),'Served asset differs '+path);
   assets.push([path,sha(expected)]);
 }
 const kernel=Buffer.from(returned.wasmBase64,'base64');assert.equal(sha(kernel),review.kernelSha256);
 const {trustedRoot=session.root,installation,baseSource,sourceBlake3,parentRevision,bundleBlake3,bundleBytes,functions,operations,ancestorOperations=0,component,independentAssembler}=review;
 return {review,observed,record:{trustedRoot,installation,baseSource,sourceBlake3,parentRevision,bundleSha256:review.bundleSha256,returnedSha256:sha(text),bundleBlake3,bundleBytes,
   kernelSha256:review.kernelSha256,kernelBytes:kernel.length,component,functions,operations,ancestorOperations,assets,
   assembler:{sha256:independentAssembler.sha256,reference:short(independentAssembler.reference),packagedCopy:fs.existsSync(resolve(reader.pkg,'verifier/toolchain/wasm-tools.wasm.gz'))},
   workingDirectoryFiles:fs.readdirSync(reader.cwd).length,trace,ledgerWrites,admissionPassed:review.admission.allPassed,releaseReady:review.releaseReady}};
}
export const reviewerStages=['lineage','evidence','save','reopen','successor'];
export async function runStage(stage,session,...args){
 const reader=readerPackage();
 try{await session.replay(session.posts);await stages[stage](session,reader,...args)}finally{reader.close()}
 note('Finished '+stage);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [stage,...args]=process.argv.slice(2),operator=args[0]==='--operator'&&args.splice(0,2)[1];
 assert.ok(Object.hasOwn(stages,stage),'Choose '+Object.keys(stages).join(', '));
 assert.ok(args.length===(stage==='save'?1:0),'Usage: independent-review.mjs STAGE [--operator FILE] [ENVELOPE for save]');
 if(operator!==false)assert.ok(operator&&reviewerStages.includes(stage),'The operator file serves '+reviewerStages.join(', '));
 if(stage==='setup'){await stages.setup();note('Finished setup')}
 else await runStage(stage,operator?operatorRun(operator,network):fixtureRun(load('session')),...args);
}
