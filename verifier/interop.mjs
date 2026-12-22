// Verify the test receipts with Node's verifier independently of the worker.
import {createPublicKey,verify} from 'node:crypto';
import assert from 'node:assert/strict';
const fixed=(v,n)=>{
 assert.equal(typeof v,'string');
 const bytes=Buffer.from(v,'base64url');
 assert.equal(bytes.length,n);assert.equal(bytes.toString('base64url'),v);
 return bytes;
};
export function reviewInterop(report,inspection){
 const {scope,bundleSha256,anchors,readers,receipt,repeated,failures,anonymous,subjectInjection,unconfigured}=report;
 assert.equal(scope,'Isolated enrolled key, simulated ledger and three test authorities');
 assert.equal(bundleSha256,inspection.bundleSha256);
 assert.deepEqual(readers,['namespace','local','peer','namespace']);
 assert.deepEqual(Object.keys(anchors).sort(),['local','namespace','peer']);
 assert.equal(new Set(Object.values(anchors)).size,3);
 const publicKeys={};
 for(const [role,x] of Object.entries(anchors)){
   fixed(x,32);
   publicKeys[role]=createPublicKey({key:{kty:'OKP',crv:'Ed25519',x},format:'jwk'});
 }
 const namespace='uor://uor/prisms/namespace-identity',local='uor://prism/prisms/user',remote='uor://test-peer/prisms/user';
 for(const item of [receipt,repeated]){
   const {nonce,challenge,peer,principal,revision,statements,verifiedAt}=item;
   fixed(nonce,32);fixed(challenge,32);assert.notEqual(challenge,nonce);
   assert.equal(peer,remote);assert.match(principal,/^[a-f0-9]{64}$/);assert.match(revision,/^[a-f0-9]{64}$/);
   assert.ok(Number.isSafeInteger(verifiedAt)&&verifiedAt>0);
   assert.equal(statements.length,4);
   for(const [step,role] of readers.entries()){
     const {payload,signature}=statements[step],issued=payload[10],expires=payload[11];
     assert.deepEqual(payload,['prism.identity.projection.v1','https://prism.uor.foundation',namespace,
       {namespace,local,peer}[role],step,nonce,challenge,principal,revision,'active',issued,expires]);
     assert.ok(Number.isSafeInteger(issued)&&Number.isSafeInteger(expires)&&issued<=verifiedAt&&verifiedAt<expires&&expires-issued<=30);
     assert.ok(verify(null,Buffer.from(JSON.stringify(payload)),publicKeys[role],fixed(signature,64)));
     assert.deepEqual(statements[step],{payload,signature});
   }
   assert.deepEqual(item,{nonce,challenge,peer,principal,revision,statements,verifiedAt});
 }
 assert.equal(repeated.nonce,receipt.nonce);assert.equal(repeated.revision,receipt.revision);
 assert.notEqual(repeated.challenge,receipt.challenge);assert.notEqual(repeated.principal,receipt.principal);
 assert.ok(repeated.verifiedAt>=receipt.verifiedAt);
 const denied=['changed','expired','future','ttl','stale','wrong-namespace','reflection','wrong-origin','moved','wrong-step','unavailable',
  ...['revoked','different','absent','bad-signature'].flatMap(kind=>[0,1,2,3].map(i=>kind+'-'+i))];
 assert.deepEqual(failures.slice().sort(),[...denied.map(name=>[name,403]),['duplicate',503],['missing',503]].sort());
 assert.equal(anonymous,401);assert.equal(subjectInjection,400);assert.equal(unconfigured,false);
 assert.deepEqual(report,{scope,bundleSha256,anchors,readers,receipt,repeated,failures,anonymous,subjectInjection,unconfigured});
 return {signatures:8,authorities:3,refusals:failures.length+2,externalPeerVerified:false};
}
