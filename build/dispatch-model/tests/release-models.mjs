const integrated=process.argv.includes('--runtime-integration');
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,generateKeyPairSync,sign,verify} from 'node:crypto';
import {boot,fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {mcpReleaseReview} from '../src/mcp-release-review.mjs';
import {reviewCandidate} from '../verifier/release-statements.mjs';

const raw=readFileSync(integrated?'build/runtime-integration.json':'build/release-models.json');
const bundle=JSON.parse(raw),kernel=bundle.manifest.sha256;
const pin=createHash('sha256').update(raw).digest('hex');
assert.equal(pin,integrated?'5d28454653f4c8d950093bcdeac62025e92fd8a9070776baa4c0440309dcef4b':'7ee0c5f83d1227d02ef16d80761ad5c17b2d946f4461f86e785b36c14d72d23c');
const prepareReview=mcpReleaseReview(raw,pin);
assert.throws(()=>mcpReleaseReview(raw,'0'.repeat(64)),/Unrecognized/);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,kernel,0,new Set(),'fixture');
const graph=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
const actor='uor://afflom',pair=generateKeyPairSync('ed25519'),publicKeyRaw=pair.publicKey.export({format:'jwk'}).x;
const claim='uor1.'+Buffer.from(JSON.stringify({sub:actor,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const authorization='Bearer '+claim+'.'+sign(null,Buffer.from(claim),pair.privateKey).toString('base64url');
const directory=fixtureDirectory({subject:actor,role:'maintainer',publicKey:{raw:publicKeyRaw}});
const op={op:'upsert_concern',prism:'otel',payload:{id:'proposal-review',summary:'Review the generated release statement',pattern:'pat.independent-verifier-evidence-closure'}};
const ok=r=>{assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,300));return r.structuredContent};
for(const portable of [false,true]){
 const call=await boot(host,decoded.wasmBytes,decoded.assets,portable,directory);
 const executeGraphql=async(query,variables={})=>ok(await call({query,variables},'execute_graphql','tools/call',{authorization}));
 const {workspace}=(await executeGraphql('{workspace{revision version}}')).data;
 const telemetry=ok(await call({operations:[op]},'prism_verify_testnet'));
 const contract=graph.graph.authoring.verification;
 const signal=structuredClone(contract.signal);
 for(const field of contract.telemetry)signal.payload[field]=telemetry[field];
 const vars={expectedRevision:workspace.revision,summary:'Review α and β',operations:[op,signal]};
 const query='query($expectedRevision:String!,$summary:String,$operations:JSON!){prepareGraphDeltaStatement(expectedRevision:$expectedRevision,summary:$summary,operations:$operations)}';
 const prepared=(await executeGraphql(query,vars)).data.prepareGraphDeltaStatement;
 const intent={kind:'graph',vars,version:workspace.version,signer:publicKeyRaw};
 let signs=0;
 const open=(current,reply=prepared,head=executeGraphql)=>prepareReview({
   prepared:reply,readIntent:()=>current,executeGraphql:head,
   sign:(pae,key)=>{
     assert.equal(key,publicKeyRaw);
     signs++;
     return sign(null,Buffer.from(pae,'base64'),pair.privateKey);
   }
 });
 const review=await open(intent);
 const doc=JSON.parse(Buffer.from(prepared.payloadBase64,'base64'));
 assert.deepEqual(review.comparison,doc.predicate);
 reviewCandidate(doc,graph.graph.handoff.target,vars.expectedRevision,vars.operations,vars.summary,'1.53.0');
 const sig=await review.sign();
 assert.ok(verify(null,Buffer.from(prepared.paeBase64,'base64'),pair.publicKey,sig));
 await assert.rejects(review.sign(),/consumed/);
 for(const mutate of [v=>v.vars.summary+='edited',v=>v.vars.operations[0].payload.summary+='edited',
   v=>v.vars.expectedRevision='0'.repeat(64),v=>v.vars.targetVersion='2.0.0',
   v=>v.vars.stagedArtifacts=[{kind:'kernel-head'}],v=>v.signer='other',v=>v.kind='kernel']){
   const draft=structuredClone(intent),handle=await open(draft);
   mutate(draft);
   await assert.rejects(handle.sign(),/changed/);
 }
 for(const field of ['version','revision']){
   const handle=await open(intent,prepared,async()=>({data:{workspace:{...workspace,[field]:'other'}}}));
   await assert.rejects(handle.sign(),/Stale/);
 }
 for(const mutate of [p=>p.statement.subject.reverse(),p=>p.statement.predicate.summary+='x',
   p=>p.statement.subject[0].digest.sha256='0'.repeat(64),p=>p.payloadBase64+='x',
   p=>p.paeBase64+='x',p=>p.targetVersion='9.1.0',p=>p.candidateRevision='0'.repeat(64)]){
   const reply=structuredClone(prepared);
   mutate(reply);
   await assert.rejects(open(intent,reply),/changed/);
 }
 await assert.rejects(open({...intent,kind:'kernel',vars:{...vars,targetVersion:'1.53.0'}}),/artifacts/);
 await assert.rejects(open({...intent,vars:{...vars,targetVersion:'1.53.0'}}),/intent/);
 const altered=structuredClone(intent);
 altered.vars.operations[0].payload.id='different';
 await assert.rejects(open(altered),/Testnet/);
 assert.equal(signs,1);
 assert.equal(capturedPosts.length,0);
 console.log(portable?'portable':'native',pin,review.comparison.candidateRevision,'one signature, no ledger writes');
}
