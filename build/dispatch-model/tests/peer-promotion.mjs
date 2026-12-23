// Two ephemeral maintainers on the local worker only. The enrolled user's
// private draft remains untouched while this independent change advances SCM.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
const makeSigner=(subject,role)=>{
  const pair=crypto.generateKeyPairSync('ed25519');
  const pub=pair.publicKey.export({format:'jwk'}).x;
  const claim=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:pub,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const message='uor1.'+claim;
  return {
    subject,role,pair,pub,
    bearer:'Bearer '+message+'.'+crypto.sign(null,Buffer.from(message),pair.privateKey).toString('base64url'),
    cert:{subject,publicKey:{raw:pub},role},
  };
};
export function peerPromotion(){
 const author=makeSigner('uor://graph-author','maintainer');
 const reviewer=makeSigner('uor://graph-reviewer','maintainer');
 async function promote(request,workspace){
   const initial=await workspace();
   assert.equal(initial.version,'1.52.0');
   async function tool(actor,name,args){
     const response=await request('native','/mcp',{method:'POST',headers:{authorization:actor.bearer,'content-type':'application/json'},
       body:JSON.stringify({jsonrpc:'2.0',id:61,method:'tools/call',params:{name,arguments:args}})});
     const json=await response.json();
     const result=json.result?.structuredContent;
     assert.ok(result&&!json.result.isError,result?.code??name);
     return result;
   }
   async function gql(actor,query,variables,field){
     const out=await tool(actor,'execute_graphql',{query,variables});
     assert.ok(out.data?.[field],out.errors?.[0]?.extensions?.code??field);
     return out.data[field];
   }
   function sign(actor,statement){
     assert.ok(statement.paeBase64);
     const {payloadType,payloadBase64}=statement;
     return {payloadType,payloadBase64,publicKeyRaw:actor.pub,
       signatureBase64:crypto.sign(null,Buffer.from(statement.paeBase64,'base64'),actor.pair.privateKey).toString('base64')};
   }
   const operations=[{op:'upsert_concern',prism:'otel',payload:{id:'separate-change',summary:'Independent review',pattern:'pat.independent-verifier-evidence-closure'}}];
   const testnet=await tool(author,'prism_verify_testnet',{operations});
   assert.ok(testnet.allPassed&&testnet.userAdmissible);
  const payload={prism:'testnet',severity:'INFO'};
  for(const key of ['specVersion','admissionKernelVersion','allPassed','userAdmissible','userContradictions','orphans',
    'plantedDefectsCaught','plantedDefectsTotal','batteryRevision','ruleTableKappa','ruleTableRankCount','closureGates','operationsKappa'])
    payload[key]=testnet[key];
  const ops=[...operations,{op:'record_otel_signal',prism:'otel',payload}];
   const prepared=await gql(author,'query($r:String,$s:String,$o:JSON!){prepareGraphDeltaStatement(expectedRevision:$r,summary:$s,operations:$o)}',
     {r:initial.revision,s:'Independent change',o:ops},'prepareGraphDeltaStatement');
   assert.equal(prepared.admissible,true,prepared.code);
   assert.deepEqual(JSON.parse(Buffer.from(prepared.payloadBase64,'base64')).predicate.operations,ops);
   await unchanged();
   const receipt=await gql(author,'mutation($d:JSON!){submitGraphDelta(dsseEnvelope:$d)}',{d:sign(author,prepared)},'submitGraphDelta');
   assert.equal(receipt.status,'ready_to_sign',receipt.code);
   const p=receipt.candidateUuid;
   const approve=await gql(reviewer,'query($p:String!){prepareReleaseApprovalStatement(proposal:$p)}',{p},'prepareReleaseApprovalStatement');
   await unchanged();
   const approved=await gql(reviewer,'mutation($p:String!,$d:JSON!){submitReleaseSignature(proposal:$p,dsseEnvelope:$d)}',
     {p,d:sign(reviewer,approve)},'submitReleaseSignature');
   assert.ok(approved.approved&&approved.readyToPromote,approved.code);
   const promote=await gql(reviewer,'mutation($p:String!){preparePromotionStatement(proposal:$p)}',{p},'preparePromotionStatement');
   await unchanged();
   const deployed=await gql(reviewer,'mutation($p:String!,$d:JSON!){deployApprovedRelease(proposal:$p,dsseEnvelope:$d)}',
     {p,d:sign(reviewer,promote)},'deployApprovedRelease');
   assert.equal(deployed.promoted,true,deployed.code);
   const head=await workspace();
   assert.equal(head.version,'1.53.0');
   assert.notEqual(head.revision,initial.revision);
   console.log('Independent graph promotion checked',initial.version,head.version);
   return head;
   async function unchanged(){assert.deepEqual(await workspace(),initial)}
 }
 return {certs:[author.cert,reviewer.cert],promote};
}
