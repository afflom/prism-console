// Disposable member only. The fixture directory simulates the result of
// steward review. This test cannot approve access or issue a receipt.
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {resolve} from 'node:path';
import {fixtureDirectory} from './runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {mountTestnet} from '../publisher/gateway.mjs';

export async function checkMemberRestart(options,founding){
 const {observeMemberSession,createDirectoryApprovalReceipt,verifyDirectoryApprovalReceipt,addMaintainerCertificate}=await import(resolve(founding,'verifier/founding-access.mjs'));
 const {keyFingerprint,FOUNDING_HUMAN_STEWARD,subjectDigest,sha256Hex}=await import(resolve(founding,'verifier/foundation-membership.mjs'));
 const {origin,ledgerSha256}=options.pins;
 const pair=generateKeyPairSync('ed25519'),key=pair.publicKey.export({format:'jwk'}).x;
 const handle='gateway-member',subject='uor://'+handle;
 const member={subject,publicKey:{raw:key},role:'maintainer'};
 const directory=fixtureDirectory();
 const signBytes=b=>sign(null,b,pair.privateKey);
 const enrollment={handle,keyFingerprint:keyFingerprint(key)};
 const endpoint=origin+'/mcp';
 let gateway=await mountTestnet({...options,bindings:{...options.bindings,directory}});
 async function call(name,args={},authorization){
   const res=await gateway.fetch(new Request(endpoint,{method:'POST',headers:{'content-type':'application/json',
     ...(authorization?{authorization}:{})},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}));
   assert.equal(res.status,200);
   assert.equal(res.headers.get('x-prism-ledger'),ledgerSha256);
   const {result}=await res.json();
   assert.ok(result&&!result.isError,name);
   return result.structuredContent;
 }
 const gql=async(query,variables={},auth)=>(await call('execute_graphql',{query,variables},auth)).data;
 async function session(role){
   const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:key,iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const auth='Bearer '+msg+'.'+signBytes(Buffer.from(msg)).toString('base64url');
   const who=await call('who_am_i',{},auth);
   const {userAccount}=await gql('{ userAccount }',{},auth);
   const observed=observeMemberSession(userAccount,who,enrollment);
   assert.equal(observed.effectiveRoleRead.role,role);
   assert.equal(observed.effectiveRoleRead.isMaintainer,role==='maintainer');
   return observed.accountRead;
 }
 try{
   const {prepareAccountEnrollmentStatement:p}=await gql(
     'query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',{h:handle,pk:key});
   const d={payloadType:p.payloadType,payloadBase64:p.payloadBase64,publicKeyRaw:key,
     signatureBase64:signBytes(Buffer.from(p.paeBase64,'base64')).toString('base64')};
   const {registerUserAccount}=await gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d});
   assert.equal(registerUserAccount.enrolled,true);
   const initial=await session('member');
   const steward=generateKeyPairSync('ed25519'),approverPublicKeyRaw=steward.publicKey.export({format:'jwk'}).x;
   const bundleSha256=options.pins.imageSha256;
   const approval=createDirectoryApprovalReceipt({bundleSha256,subject,publicKeyRaw:key,
     approverSubject:FOUNDING_HUMAN_STEWARD,approverKeyFingerprint:keyFingerprint(approverPublicKeyRaw),
     approverPrivateKey:steward.privateKey});
   const check=input=>verifyDirectoryApprovalReceipt({...input,approverPublicKeyRaw,bundleSha256});
   assert.throws(()=>check({...approval,signature:signBytes(Buffer.from(approval.payload)).toString('base64url')}));
   assert.equal(check(approval).signatureVerified,true);
   assert.equal(approval.receipt.subjectDigest,subjectDigest(subject));
   assert.equal(approval.receipt.publicKeyFingerprint,enrollment.keyFingerprint);
   const approved=addMaintainerCertificate(directory,member);
   assert.equal(sha256Hex(canonical(approved.issuedCertificates[0].certificate)),approval.receipt.certificateFingerprint);
   for(const role of ['maintainer','member']){
     gateway.assertCurrent(options.pins,directory);
     for(const field of Object.keys(options.pins)){
       assert.throws(()=>gateway.assertCurrent({...options.pins,[field]:null},directory),/Different active/);
     }
     directory.issuedCertificates=role==='maintainer'?approved.issuedCertificates:[];
     assert.deepEqual(await session(role==='maintainer'?'member':'maintainer'),initial);
     assert.throws(()=>gateway.assertCurrent(options.pins,directory),/directory changed/);
     const old=gateway;
     const pending=old.fetch(new Request(endpoint));
     const next=old.reopen(directory);
     assert.equal((await pending).status,503);
     await assert.rejects(old.reopen(directory),/retired/);
     gateway=await next;
     assert.throws(()=>old.assertCurrent(options.pins,directory),/retired/);
     gateway.assertCurrent(options.pins,directory);
     assert.equal((await old.fetch(new Request(endpoint))).status,503);
     assert.deepEqual(await session(role),initial);
   }
   console.log('Member retained through directory replacement and removal of maintainer access');
 }finally{await gateway.close()}
}
