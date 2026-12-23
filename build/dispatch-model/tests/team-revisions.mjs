import assert from 'node:assert/strict';
import {generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {withWorkspaceSession} from '../verifier/workspace-evidence.mjs';
import {withDisposableWorkspace,sessionReview,resetReview} from './disposable-workspace.mjs';

// Exercise two enrolled members through the installed gateway. The SDK
// opens a fresh session for each operation. No publisher or network fetch.
const args=process.argv.slice(2);
const reset=args[0]==='--reader-reset';
assert.deepEqual(args,reset?['--reader-reset']:[]);
const expected=reset?resetReview:sessionReview;
process.env.PRISM_DISPOSABLE_IMAGE_SHA256??=expected;
assert.equal(process.env.PRISM_DISPOSABLE_IMAGE_SHA256,expected);
await withDisposableWorkspace(async room=>{
 const url=new URL('/mcp',room.model.origin);
 assert.equal(room.imageSha256,expected);
 assert.equal(url.href,'https://review.test/mcp');
 const call=async(input,init)=>{
  const request=new Request(input,init);
  assert.equal(request.url,url.href);
  const reply=await room.fetch(request);
  assert.equal(reply.headers.get('x-prism-ledger'),room.pins.ledgerSha256);
  return reply;
 };
 async function enroll(handle){
  const pair=generateKeyPairSync('ed25519'),key=pair.publicKey.export({format:'jwk'}).x;
  async function gql(query,variables){
   const r=await call(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
    jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}})});
   assert.equal(r.status,200);
   const json=await r.json();
   assert.ok(!json.result.isError,json.result.structuredContent?.code);
   return json.result.structuredContent.data;
  }
  const {prepareAccountEnrollmentStatement:p}=await gql('query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',{h:handle,pk:key});
  const d={payloadType:p.payloadType,payloadBase64:p.payloadBase64,publicKeyRaw:key,
    signatureBase64:sign(null,Buffer.from(p.paeBase64,'base64'),pair.privateKey).toString('base64')};
  const {registerUserAccount}=await gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d});
  assert.equal(registerUserAccount.enrolled,true);
  const draftKey=randomBytes(32).toString('base64url');
  return fn=>{
   const msg='uor1.'+Buffer.from(JSON.stringify({sub:'uor://'+handle,publicKeyRaw:key,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const token=msg+'.'+sign(null,Buffer.from(msg),pair.privateKey).toString('base64url');
   return withWorkspaceSession(url,token,draftKey,call,fn);
  };
 }
 const author=await enroll('review-author'),other=await enroll('review-peer');

 const expectedSource=JSON.parse(room.image).manifest.sourceBlake3;
 const edits=['app-compiler-transition-table','app-compiler-determinism'].flatMap(n=>JSON.parse(readFileSync('models/'+n+'.json')));
 const saved=await author(async draft=>{
  const planned=await draft({action:'preview_revision',edits,expectedSource});
  assert.deepEqual(planned.checkpoint.operations,edits);
  return draft({action:'save_revision',edits,expectedSource,expectedCheckpoint:planned.checkpointBlake3});
 });
 assert.ok(saved.checkpointBlake3);
 await room.restart();
 const reference=saved.reference;
 assert.ok(reference);
 const open=draft=>draft({action:'open_revision',expectedSource,reference});
 const reopened=await author(open);
 assert.equal(reopened.checkpointBlake3,saved.checkpointBlake3);
 assert.deepEqual(reopened.checkpoint.operations,edits);

 await assert.rejects(other(open),{name:'AssertionError',message:'REVISION_UNAVAILABLE'});
 await assert.rejects(other(draft=>draft({action:'build_revision',expectedSource,reference})),
   {name:'AssertionError',message:'REVISION_UNAVAILABLE'});
 const built=await author(draft=>draft({action:'build_revision',expectedSource,reference}));
 assert.equal(built.generated,true);
 assert.equal(built.releaseReady,false);
 assert.equal(built.checkpointBlake3,saved.checkpointBlake3);
 assert.match(built.bundleBlake3,/^blake3:[a-f0-9]{64}$/);
 console.log('Two enrolled members, private compiler checkpoint recovered after restart, foreign read and build refused, owner rebuilt',built.bundleBlake3);
});
