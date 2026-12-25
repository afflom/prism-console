// Unit and negative-control test for the #38 browser evidence-review signing action.
// Uses disposable Ed25519 keys and an in-memory whoAmI responder only.
// Optional: --release-evidence <prism-34-dispatch-model> cross-verifies the
// produced envelope with #34's verifier/evidence-review.mjs authenticateReview.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,webcrypto} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {canonical} from '../verifier/canonical.mjs';
import {authenticateReview,signingBytes} from '../verifier/evidence-review.mjs';
import {evidenceSigningPlan,payloadType,predicateType,verifyEvidenceEnvelope} from '../verifier/evidence-signing-plan.mjs';
import {Stop,connect,openEvidenceSigner} from '../publisher/evidence-signing-action.mjs';
import {withEvidenceSigning} from '../publisher/evidence-signing-route.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const args=process.argv.slice(2);
const reIdx=args.indexOf('--release-evidence');
const releaseEvidenceRoot=reIdx>=0?resolve(args[reIdx+1]):null;

const publisher='uor://uor.foundation';
const reviewer='uor://maintainer-fixture';
const origin='https://evidence-signing.test';
const parentRevision='a'.repeat(64);
const reviewedBundleSha256='b'.repeat(64);
const finalBundleSha256='c'.repeat(64);
const reviewSubjectBlake3='blake3:'+'d'.repeat(64);
const expectedPlanKeys=[
  'finalBundleSha256','paeSha256','parentRevision','payloadType','predicateType',
  'publicKeyRaw','publisher','reviewSubjectBlake3','reviewedBundleSha256','reviewer',
  'statementBytes','statementSha256','type',
];

const maintainerPair=generateKeyPairSync('ed25519');
const maintainerJwk=maintainerPair.privateKey.export({format:'jwk'});
const maintainerPublicKeyRaw=maintainerJwk.x;
const otherPair=generateKeyPairSync('ed25519');
const otherJwk=otherPair.privateKey.export({format:'jwk'});

const makeDirectory=(certs=[])=>({
  type:'prism.publisher.directory.v1',
  publisher,
  issuedCertificates:certs.map(certificate=>({certificate})),
});
const baseCert=(overrides={})=>({
  subject:reviewer,
  issuer:publisher,
  role:'maintainer',
  revoked:false,
  publicKey:{raw:maintainerPublicKeyRaw},
  ...overrides,
});
const directory=makeDirectory([
  baseCert(),
  baseCert({subject:'uor://contributor-fixture',role:'contributor',publicKey:{raw:otherJwk.x}}),
]);

const makeStatement=(overrides={})=>({
  _type:'https://in-toto.io/Statement/v1',
  predicateType,
  predicate:{
    publisher,
    parentRevision,
    reviewSubjectBlake3,
    scope:'attached-evidence',
    releaseBinding:{reviewer},
    ...overrides.predicate,
  },
  subject:[
    {name:'reviewed-bundle.json',digest:{sha256:reviewedBundleSha256}},
    {name:'final-bundle.json',digest:{sha256:finalBundleSha256}},
  ],
  ...Object.fromEntries(Object.entries(overrides).filter(([k])=>k!=='predicate')),
});

const statement=makeStatement();
const statementBytes=Buffer.from(canonical(statement));
const paeBytes=signingBytes(statementBytes);
const plan=evidenceSigningPlan({
  statementBytes,paeBytes,directory,reviewer,
  publicKeyRaw:maintainerPublicKeyRaw,parentRevision,
});
assert.deepEqual(Object.keys(plan).sort(),expectedPlanKeys,'Plan must contain only public commitment keys');

// Negative controls on evidenceSigningPlan (directory & statement validation).
const refused=[];
const mustThrow=async(name,fn,pattern)=>{
  await assert.rejects(async()=>fn(),pattern,name);
  refused.push(name);
};

await mustThrow('plan-revoked-cert',()=>evidenceSigningPlan({
  statementBytes,paeBytes,directory:makeDirectory([baseCert({revoked:true})]),
  reviewer,publicKeyRaw:maintainerPublicKeyRaw,parentRevision,
}),/revoked/);
await mustThrow('plan-contributor-cert',()=>evidenceSigningPlan({
  statementBytes,paeBytes,directory:makeDirectory([baseCert({role:'contributor'})]),
  reviewer,publicKeyRaw:maintainerPublicKeyRaw,parentRevision,
}),/maintainer/);
await mustThrow('plan-wrong-reviewer',()=>evidenceSigningPlan({
  statementBytes,paeBytes,directory,reviewer:'uor://other',
  publicKeyRaw:maintainerPublicKeyRaw,parentRevision,
}),/reviewer mismatch/);
await mustThrow('plan-non-canonical-statement',()=>evidenceSigningPlan({
  statementBytes:Buffer.from(JSON.stringify(statement,null,2)),paeBytes:signingBytes(Buffer.from(JSON.stringify(statement,null,2))),
  directory,reviewer,publicKeyRaw:maintainerPublicKeyRaw,parentRevision,
}),/canonical/);
await mustThrow('plan-wrong-predicateType',()=>{
  const bad=Buffer.from(canonical(makeStatement({predicateType:'https://uor.foundation/predicates/release-approval/v1'})));
  return evidenceSigningPlan({statementBytes:bad,paeBytes:signingBytes(bad),directory,reviewer,publicKeyRaw:maintainerPublicKeyRaw,parentRevision});
},/predicateType/);
await mustThrow('plan-detached-scope',()=>{
  const bad=Buffer.from(canonical(makeStatement({predicate:{scope:'detached-observations'}})));
  return evidenceSigningPlan({statementBytes:bad,paeBytes:signingBytes(bad),directory,reviewer,publicKeyRaw:maintainerPublicKeyRaw,parentRevision});
},/attached-evidence/);
await mustThrow('plan-mismatched-pae',()=>evidenceSigningPlan({
  statementBytes,paeBytes:Buffer.concat([paeBytes,Buffer.from(' ')]),
  directory,reviewer,publicKeyRaw:maintainerPublicKeyRaw,parentRevision,
}),/PAE/);
await mustThrow('plan-parent-mismatch',()=>evidenceSigningPlan({
  statementBytes,paeBytes,directory,reviewer,
  publicKeyRaw:maintainerPublicKeyRaw,parentRevision:'f'.repeat(64),
}),/Parent revision/);

// Build non-extractable WebCrypto custody key via Node webcrypto.
const nonExtractableKey=await webcrypto.subtle.importKey('jwk',maintainerJwk,'Ed25519',false,['sign']);
const extractableKey=await webcrypto.subtle.importKey('jwk',maintainerJwk,'Ed25519',true,['sign']);
const otherNonExtractableKey=await webcrypto.subtle.importKey('jwk',otherJwk,'Ed25519',false,['sign']);

await mustThrow('connect-extractable-key',()=>connect({
  origin,custody:{publicKeyRaw:maintainerPublicKeyRaw,privateKey:extractableKey},fetch:async()=>{throw Error('unused')},
}),/non-extractable/);

const calls=[];
const mockFetch=(whoAmI={authenticated:true,uri:reviewer,role:'maintainer'})=>async(url,init)=>{
  assert.equal(url,origin+'/mcp','Action may only call /mcp');
  const rpc=JSON.parse(init.body);
  assert.equal(rpc.params?.name,'execute_graphql','Action may only invoke execute_graphql');
  assert.equal(rpc.params?.arguments?.query,'{ whoAmI }','Action may only execute read-only { whoAmI }');
  calls.push({url,query:rpc.params.arguments.query});
  return new Response(JSON.stringify({result:{structuredContent:{data:{whoAmI}}}}),{status:200,headers:{'content-type':'application/json'}});
};

const link=connect({
  origin,
  custody:{publicKeyRaw:maintainerPublicKeyRaw,privateKey:nonExtractableKey},
  fetch:mockFetch(),
});
assert.deepEqual(Object.keys(link).sort(),['publicKeyRaw','sign','whoAmI'],'connect must not expose generic gql or ledger');

const signer=openEvidenceSigner(plan,link);
const reviewed=await signer.review();
assert.equal(reviewed.stage,'ready');
assert.equal(reviewed.reviewer,reviewer);

const code=plan.statementSha256.slice(0,12);
await mustThrow('sign-unconfirmed',()=>signer.signEvidence({statementBytes,paeBytes,code,confirmed:false}),Stop);
await mustThrow('sign-wrong-code',()=>signer.signEvidence({statementBytes,paeBytes,code:'000000000000',confirmed:true}),Stop);
await mustThrow('sign-missing-statement',()=>signer.signEvidence({code,confirmed:true}),/statement\.json/);

const badPae=Buffer.from(paeBytes);
badPae[badPae.length-1]^=0x01;
await mustThrow('sign-mismatched-pae',()=>signer.signEvidence({statementBytes,paeBytes:badPae,code,confirmed:true}),/request\.pae/);

const otherLink=connect({
  origin,
  custody:{publicKeyRaw:otherJwk.x,privateKey:otherNonExtractableKey},
  fetch:mockFetch(),
});
await mustThrow('sign-wrong-custody-key',()=>openEvidenceSigner(plan,otherLink).signEvidence({statementBytes,paeBytes,code,confirmed:true}),/pinned reviewer/);

for(const [label,who] of [
  ['sign-unauthenticated',{authenticated:false,uri:reviewer,role:'maintainer'}],
  ['sign-non-maintainer',{authenticated:true,uri:reviewer,role:'contributor'}],
  ['sign-wrong-uri',{authenticated:true,uri:'uor://other-maintainer',role:'maintainer'}],
]){
  const badLink=connect({origin,custody:{publicKeyRaw:maintainerPublicKeyRaw,privateKey:nonExtractableKey},fetch:mockFetch(who)});
  await mustThrow(label,()=>openEvidenceSigner(plan,badLink).signEvidence({statementBytes,paeBytes,code,confirmed:true}),/pinned active maintainer/);
}

const tampered=Buffer.from(canonical(makeStatement({predicate:{reviewSubjectBlake3:'blake3:'+'e'.repeat(64)}})));
await mustThrow('sign-tampered-statement',()=>openEvidenceSigner(plan,link).signEvidence({statementBytes:tampered,code,confirmed:true}),/size changed|digest changed/);
await mustThrow('sign-tampered-pae-plan',()=>openEvidenceSigner({...plan,paeSha256:'1'.repeat(64)},link).signEvidence({statementBytes,code,confirmed:true}),/PAE digest changed/);

// Positive signing & verification (both with and without optional paeBytes).
const envelope=await signer.signEvidence({statementBytes,paeBytes,code,confirmed:true});
const envelopeNoPae=await signer.signEvidence({statementBytes,code,confirmed:true});
assert.deepEqual(envelope,envelopeNoPae);
assert.deepEqual(Object.keys(envelope).sort(),['payloadBase64','payloadType','publicKeyRaw','signatureBase64']);
assert.equal(envelope.payloadType,payloadType);
assert.equal(envelope.publicKeyRaw,maintainerPublicKeyRaw);
assert.equal(envelope.payloadBase64,statementBytes.toString('base64'));
assert.equal(Buffer.from(envelope.signatureBase64,'base64').length,64);
assert.ok(calls.length>=3,'Expected read-only whoAmI calls');
assert.ok(calls.every(c=>c.query==='{ whoAmI }'),'Zero mutations allowed');

const verified=verifyEvidenceEnvelope(envelope,{statementBytes,paeBytes,plan});
assert.equal(verified.statementSha256,plan.statementSha256);
assert.equal(verified.paeSha256,plan.paeSha256);
assert.equal(authenticateReview(envelope,statement,maintainerPair.publicKey).length,64);

if(releaseEvidenceRoot){
  const mod34=await import(pathToFileURL(resolve(releaseEvidenceRoot,'verifier/evidence-review.mjs')));
  assert.equal(mod34.authenticateReview(envelope,statement,maintainerPair.publicKey).length,64);
}

// Negative controls on envelope verification.
await mustThrow('env-extra-field',()=>verifyEvidenceEnvelope({...envelope,extra:true},{statementBytes,paeBytes,plan}),/exact DSSE fields/);
await mustThrow('env-bad-signature',()=>{
  const sig=Buffer.from(envelope.signatureBase64,'base64');
  sig[0]^=0xff;
  return verifyEvidenceEnvelope({...envelope,signatureBase64:sig.toString('base64')},{statementBytes,paeBytes,plan});
},/Invalid Ed25519/);

// Route wrapper verification: NEVER serves statement.json or request.pae anonymously.
const action=readFileSync(new URL('../publisher/evidence-signing-action.mjs',import.meta.url));
const planBytes=Buffer.from(JSON.stringify(plan));
const pinned151='ef3aa2709036c839f5449850947352c3e2add86a85c6680d178ca6fb86d6a338';
const sample151=Buffer.from('<html><body>1.51.0</body></html>');
const baseFetch=async req=>{
  const p=new URL(req.url).pathname;
  if(p==='/newer')return new Response('<html><body>1.52.0</body></html>',{status:200});
  return new Response(sample151,{status:200,headers:{'content-type':'text/html'}});
};
await mustThrow('route-forbid-statement',()=>withEvidenceSigning({origin,fetch:baseFetch,plan:planBytes,action,statement:statementBytes}),/never be mounted/);
await mustThrow('route-forbid-pae',()=>withEvidenceSigning({origin,fetch:baseFetch,plan:planBytes,action,pae:paeBytes}),/never be mounted/);
await mustThrow('route-forbid-extra-plan-field',()=>withEvidenceSigning({origin,fetch:baseFetch,plan:Buffer.from(JSON.stringify({...plan,privateStatement:true})),action}),/public commitment fields/);
await mustThrow('route-http-origin',()=>withEvidenceSigning({origin:'http://evidence-signing.test',fetch:baseFetch,plan:planBytes,action}),/HTTPS origin/);

const wrapped=await withEvidenceSigning({origin,fetch:baseFetch,plan:planBytes,action});
const root='/evidence-signing/'+sha(action)+'/'+sha(planBytes)+'/';
assert.equal((await wrapped(new Request('https://other.test'+root+'plan.json'))).status,403);
assert.equal((await wrapped(new Request(origin+'/evidence-signing/bad/plan.json'))).status,404);
assert.equal((await wrapped(new Request(origin+root+'plan.json',{method:'POST'}))).status,404);
assert.equal((await wrapped(new Request(origin+root+'plan.json?x=1'))).status,404);

// Explicit anonymous GET checks: statement.json and request.pae MUST 404 (no-store).
for(const privateFile of ['statement.json','request.pae','evidence-review-envelope.json']){
  const res=await wrapped(new Request(origin+root+privateFile));
  assert.equal(res.status,404,'Anonymous GET must 404 for '+privateFile);
  assert.equal(res.headers.get('cache-control'),'no-store');
}
assert.ok(Buffer.from(await (await wrapped(new Request(origin+root+'action.mjs'))).arrayBuffer()).equals(action));
const servedPlanRes=await wrapped(new Request(origin+root+'plan.json'));
assert.equal(servedPlanRes.status,200);
assert.equal(servedPlanRes.headers.get('cache-control'),'no-store');
const servedPlanText=await servedPlanRes.text();
assert.deepEqual(Object.keys(JSON.parse(servedPlanText)).sort(),expectedPlanKeys);
assert.ok(!servedPlanText.includes(statementBytes.toString('utf8')));
assert.ok(!servedPlanText.includes(envelope.payloadBase64));
assert.ok(!servedPlanText.includes(envelope.signatureBase64));
assert.equal(await (await wrapped(new Request(origin+'/newer'))).text(),'<html><body>1.52.0</body></html>');
const unpinnedHome=await (await wrapped(new Request(origin+'/'))).text();
assert.notEqual(sha(sample151),pinned151);
assert.equal(unpinnedHome,sample151.toString('utf8'),'Non-pinned HTML must pass through unchanged');

console.log(JSON.stringify({
  ok:true,
  refused:refused.length,
  whoAmICalls:calls.length,
  crossVerified34:Boolean(releaseEvidenceRoot),
  anonymousStatementStatus:404,
  anonymousPaeStatus:404,
  statementSha256:plan.statementSha256,
  paeSha256:plan.paeSha256,
}));
