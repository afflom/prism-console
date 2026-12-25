// Can the 1.51.0 page itself sign the companion file parts? This runs the
// page's own signAndPromoteProposal, unedited, for a disposable maintainer on
// the archived receiver. Nothing here contacts or signs for a live service.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {blake3} from '@noble/hashes/blake3';
import {fixtureMutations} from './parent-cutover.mjs';

export async function pageButton(order,{setup,propose}){
 const page=readFileSync('work/live_manager-app.js');
 const {chunkManifest}=JSON.parse(readFileSync('work/bundle_v151.json'));
 assert.equal('blake3:'+Buffer.from(blake3(page)).toString('hex'),chunkManifest['/manager-app.js'].blake3,'Not the archived page');
 const text=page.toString(),from=text.indexOf('async function signAndPromoteProposal');
 assert.equal(text.split('mutation($p:String!,$u:String!,$d:JSON!){countersignReleaseArtifact').length,2,'Another countersign path');
 const source=text.slice(from,text.indexOf('function proposalLogIndex',from));

 const s=await setup(),{h}=s,names=new Map(),steps=[];
 const head=s.release.stagedArtifacts[0].artifactUuid;
 const state={custody:{keyPair:{privateKey:true},publicKeyRaw:h.servingKey},lastProposals:[]};
 let calls={},message='',watch=async()=>{};
 const refresh=async()=>{
   const {data}=await h.reviewGql('{ workspace { uri version revision } releaseProposals signingDecisionContext }');
   state.lastProposals=data.releaseProposals;
   return data;
 };
 async function gql(query,variables){
   const field=/\{(\w+)\(/.exec(query)[1],reply=await h.reviewGql(query,variables);
   if(!reply.data?.[field])throw Error(reply.rpcError?.message??reply.errors?.[0]?.message);
   calls[field]=(calls[field]??0)+1;
   await watch(field,variables);
   return reply.data;
 }
 function signPae(pae){
   const [,length]=/^DSSEv1 28 application\/vnd\.in-toto\+json (\d+) /.exec(Buffer.from(pae,'base64').toString('latin1'));
   return h.signed(Buffer.from(pae,'base64').subarray(-Number(length)).toString('base64'),true).signatureBase64;
 }
 // Only the page's surroundings are supplied. Waits are shortened.
 const press=new Function('state','el','gql','loadExistingCustody','signPaeB64','pushNotification','loadPlatformData','setTimeout',
   source+'\nreturn signAndPromoteProposal')(state,()=>({set textContent(x){message=x}}),gql,async()=>state.custody,
   async pae=>signPae(pae),()=>{},refresh,f=>setTimeout(f,1));
 async function look(stage){
   const {workspace,releaseProposals}=await refresh();
   // The page draws its button for these two states only.
   const buttons=releaseProposals.filter(p=>['ready_to_sign','approved_ready_to_promote'].includes(p.status)).map(p=>names.get(p.candidateUuid)).sort();
   const browser=await h.serving(stage).then(x=>x.source+' '+Object.keys(x.assets).length,e=>'missing '+e.message);
   steps.push({stage,version:workspace.version,
     status:Object.fromEntries(releaseProposals.map(p=>[names.get(p.candidateUuid),p.status]).sort()),buttons,browser});
   console.log(JSON.stringify(steps.at(-1)));
   return steps.at(-1);
 }
 async function submit(name,rows){
   const {p}=await propose(s,name,rows);
   names.set(p,name);
   return p;
 }
 const direct=fixtureMutations({gql:h.reviewGql});
 async function signOne(p,{artifactUuid:u}){
   const {payloadBase64}=await direct('prepareArtifactCountersignStatement',',artifactUuid:$u',{p,u});
   await direct('countersignReleaseArtifact',',artifactUuid:$u,dsseEnvelope:$d',{p,u,d:h.signed(payloadBase64,true)});
 }
 const parts=s.companions.map(c=>c.stagedArtifacts),release=s.release.stagedArtifacts,once={
   prepareReleaseApprovalStatement:1,submitReleaseSignature:1,preparePromotionStatement:1,deployApprovedRelease:1};
 const full=n=>({releaseSigningPayloads:1,prepareArtifactCountersignStatement:n,countersignReleaseArtifact:n,...once});
 try{
   await look('start');
   if(order==='companion'){
     const p=await submit('parts 1',parts[0]);
     await look('parts 1 submitted');
     assert.equal((await press(p)).promoted,true);
     assert.deepEqual(calls,full(60));
     const after=await look('button on parts 1');
     assert.deepEqual([after.version,after.status,after.browser],['1.52.0',{'parts 1':'promoted'},'archive 40']);
   }else{
     const individually=order==='release-last',companions=[];
     for(const [i,rows] of parts.entries()){
       companions.push(await submit('parts '+(i+1),rows));
       if(individually)for(const row of rows)await signOne(companions[i],row);
     }
     const p=await submit('release',release);
     const queued=await look('release submitted');
     assert.deepEqual(queued.buttons,['release']);
     watch=async(field,v)=>{
       if(field==='countersignReleaseArtifact'&&v.u===head)await look('head signed');
       if(field==='submitReleaseSignature')await look('release approved');
     };
     assert.equal((await press(p)).promoted,true);
     assert.deepEqual(calls,full(67));
     watch=async()=>{};
     const serves=individually?'resolved 42':'missing /artifacts/prism-workspace-source.json';
     const signed=steps.find(x=>x.stage==='head signed'),approved=steps.find(x=>x.stage==='release approved');
     // The head takes effect before the approval exists.
     assert.deepEqual([signed.version,signed.status.release,signed.browser],['1.51.0','ready_to_sign',serves]);
     // Approving the release offers the last companion for deployment again.
     assert.deepEqual(approved.buttons,['parts 3','release']);
     const after=await look('button on release');
     assert.deepEqual([after.version,after.buttons,after.browser],['1.52.0',[],serves]);
     for(const c of companions){
       calls={};
       await assert.rejects(press(c),/Inadmissible/);
       assert.deepEqual(calls,{});
       assert.equal(message,'Signing failed: Inadmissible');
     }
     assert.equal((await look('button on every companion')).browser,serves);
   }
 }finally{h.close()}
 const report={scope:'Archived 1.51.0 page function and receiver, exact 497f1c97 parts, disposable identities and in-memory ledger. No browser and no live submission.',
   order,steps};
 writeFileSync('build/page-button-'+order+'.json',JSON.stringify(report,null,2)+'\n');
}
