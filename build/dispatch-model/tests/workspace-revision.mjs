// The author has the development fixtures. The reader receives only the
// reviewer pins and immutable Prism references in an empty working directory.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {reviewSession} from './review-session.mjs';
import {capturedPosts} from './fixtures.mjs';
import {reviewWorkspaceRevision,revisionEvidence} from '../verifier/workspace-revision.mjs';
import {inputRequirementPin} from '../verifier/input-requirements.mjs';

const read=id=>readFileSync('build/'+id+'.json');
const installation=JSON.parse(read('input-requirements-seed'));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const target='89459a6621907a690d5197988678adc17ae89d7df56b13ec9fe092a6347082b6',directory='build/workspace-probes/'+target;
const reviewer=generateKeyPairSync('ed25519'),pem=reviewer.publicKey.export({type:'spki',format:'pem'});
const edits=['app-compiler-transition-table','app-compiler-determinism'].flatMap(n=>JSON.parse(readFileSync('models/'+n+'.json')));
const {session}=reviewSession(installation);
const refs=await session(async(draft,compile)=>{
 const expectedSource=installation.manifest.sourceBlake3;
 const planned=await compile({action:'rebuild_workspace',context:{view:'edit',edits,expectedSource}});
 const saved=await draft({action:'save_revision',edits,expectedSource,expectedCheckpoint:planned.checkpointBlake3});
 const revision=await reviewWorkspaceRevision(draft,compile,inputRequirementPin,saved.reference);
 const {signingRequest}=await revisionEvidence(draft,revision,['--prepare',directory]);
 const envelope={payloadType:signingRequest.payloadType,payloadBase64:signingRequest.payloadBase64,
  publicKeyRaw:reviewer.publicKey.export({format:'jwk'}).x,
  signatureBase64:sign(null,Buffer.from(signingRequest.dssePaeBase64,'base64'),reviewer.privateKey).toString('base64')};
 const temp=mkdtempSync(join(tmpdir(),'prism-signed-review-'));
 try{
   const signature=join(temp,'envelope.json'),trust=join(temp,'reviewer.pem');
   writeFileSync(signature,JSON.stringify(envelope));writeFileSync(trust,pem);
   const stored=await revisionEvidence(draft,revision,['--save',directory,signature,trust]);
   assert.equal(stored.verified.signatureVerified,true);
   return {revision:saved.reference,evidence:stored.reference};
 }finally{rmSync(temp,{recursive:true,force:true})}
});
console.log('Saved revision and signed observations through MCP');
globalThis.gc?.();
// Check receipt boundaries without another full compilation. Supply a recorded
// installation and a differently addressed checkpoint to the read-only client.
const unexpected=()=>assert.fail('Unexpected workspace call');
await assert.rejects(()=>reviewWorkspaceRevision(unexpected,unexpected,inputRequirementPin,'mutable-name'),/immutable/);
const installReply=async()=>({generated:true,bundle:installation,parentRevision:installation.manifest.parentRevision});
await assert.rejects(()=>reviewWorkspaceRevision(unexpected,installReply,'0'.repeat(64),refs.revision),/reviewer pin/);
const redirected=async()=>({reference:refs.revision+'1'});
await assert.rejects(()=>reviewWorkspaceRevision(redirected,installReply,inputRequirementPin,refs.revision),/Expected values/);
const misbound=async()=>({reference:refs.revision,checkpointBlake3:'blake3:'+refs.revision.slice(5,69),checkpoint:{operations:[]}});
await assert.rejects(()=>reviewWorkspaceRevision(misbound,installReply,inputRequirementPin,refs.revision),/Checkpoint bytes differ/);
const writes=capturedPosts.length,priorCwd=process.cwd(),temp=mkdtempSync(join(tmpdir(),'prism-revision-'));
const empty=join(temp,'reader'),trust=join(temp,'reviewer.pem');
let report;
try{
 mkdirSync(empty);writeFileSync(trust,pem);process.chdir(empty);
 report=await session(async(draft,compile)=>{
   const calls=[];
   const describe=(name,call)=>async args=>{calls.push(args.action==='rebuild_workspace'?args.context.view:name+'/'+args.action);return call(args);};
   const result=await reviewWorkspaceRevision(describe('draft',draft),describe('compile',compile),inputRequirementPin,refs.revision);
   assert.equal(hash(result.raw),target);
   assert.equal(result.report.operations,2);assert.equal(result.report.assets,42);assert.equal(result.report.functions,826);
   const evidence=await revisionEvidence(draft,result,[refs.evidence,trust]);
   assert.equal(evidence.signatureVerified,true);assert.equal(evidence.bundleSha256,target);
   assert.deepEqual(evidence.capabilities.failed,['runtime.accepted']);assert.equal(evidence.releaseReady,false);
   assert.deepEqual(calls,['bundle','draft/open_revision','bundle']);
   return {...result.report,verifiedEvidence:{scope:evidence.scope,signatureVerified:true,standards:evidence.standards,
     capabilities:evidence.capabilities},revisionReadCalls:calls,workingDirectoryInputs:readdirSync('.').length,
     scope:'Authenticated isolated MCP service and disposable independent reviewer'};
 });
 assert.deepEqual(readdirSync('.'),[]);
}finally{process.chdir(priorCwd);rmSync(temp,{recursive:true,force:true})}
assert.equal(capturedPosts.length,writes);
writeFileSync('build/workspace-revision-review.json',JSON.stringify({...report,recoveryWrites:0,receiptRefusals:['mutable name','different installation','different receipt','different checkpoint bytes']},null,2)+'\n');
