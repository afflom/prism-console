// Verifies openReleasePublisher lifecycle transitions for the #38 evidence
// review signing action: archive -> evidence -> replacement -> release ->
// cancellation / rollback -> cutover, plus mutual exclusion, race refusal,
// forged-binding refusal, public-only plan.json, and anonymous 404s.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {signingBytes} from '../verifier/evidence-review.mjs';
import {evidenceSigningPlan,predicateType} from '../verifier/evidence-signing-plan.mjs';
import {reconstructParent151} from '../verifier/publisher-rehearsal.mjs';
import {bindEvidenceSigningPlan,bindSigningPlan,openReleasePublisher} from '../publisher/release-entry.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const origin='https://evidence-entry.test';
const publisher='uor://uor.foundation';
const reviewer='uor://maintainer-fixture';
const parentRevision='a'.repeat(64);
const reviewedBundleSha256='b'.repeat(64);
const finalBundleSha256='c'.repeat(64);
const reviewSubjectBlake3='blake3:'+'d'.repeat(64);
const expectedPlanKeys=[
  'finalBundleSha256','paeSha256','parentRevision','payloadType','predicateType',
  'publicKeyRaw','publisher','reviewSubjectBlake3','reviewedBundleSha256','reviewer',
  'statementBytes','statementSha256','type',
];

const archive=reconstructParent151();
const archiveSha256=sha(archive);
const archiveHtmlSha256=sha(Buffer.from(JSON.parse(archive).assets['/index.html'].bodyBase64,'base64'));
assert.equal(archiveHtmlSha256,'ef3aa2709036c839f5449850947352c3e2add86a85c6680d178ca6fb86d6a338');

const maintainerPair=generateKeyPairSync('ed25519');
const publicKeyRaw=maintainerPair.privateKey.export({format:'jwk'}).x;
const directory={
  type:'prism.publisher.directory.v1',
  publisher,
  issuedCertificates:[{
    certificate:{subject:reviewer,issuer:publisher,role:'maintainer',revoked:false,publicKey:{raw:publicKeyRaw}},
  }],
};
const makePlanBytes=(subjectBlake3=reviewSubjectBlake3)=>{
  const statement={
    _type:'https://in-toto.io/Statement/v1',
    predicateType,
    predicate:{publisher,parentRevision,reviewSubjectBlake3:subjectBlake3,scope:'attached-evidence',releaseBinding:{reviewer}},
    subject:[
      {name:'reviewed-bundle.json',digest:{sha256:reviewedBundleSha256}},
      {name:'final-bundle.json',digest:{sha256:finalBundleSha256}},
    ],
  };
  const statementBytes=Buffer.from(canonical(statement));
  const paeBytes=signingBytes(statementBytes);
  return {
    statementBytes,
    planBytes:Buffer.from(JSON.stringify(evidenceSigningPlan({
      statementBytes,paeBytes,directory,reviewer,publicKeyRaw,parentRevision,
    }))),
  };
};

const {statementBytes,planBytes:evPlan1}=makePlanBytes();
const {planBytes:evPlan2}=makePlanBytes('blake3:'+'e'.repeat(64));
const evAction=readFileSync(new URL('../publisher/evidence-signing-action.mjs',import.meta.url));
const relAction=readFileSync(new URL('../publisher/signing-action.mjs',import.meta.url));
const relPlan=Buffer.from(JSON.stringify({
  type:'prism.release-signing-plan.v1',parent:{version:'1.51.0'},version:'1.52.0',groups:[],
}));

const evRoot=bytes=>'/evidence-signing/'+sha(evAction)+'/'+sha(bytes)+'/';
const relRoot=bytes=>'/release-signing/'+sha(relAction)+'/'+sha(bytes)+'/';
const evRoot1=evRoot(evPlan1),evRoot2=evRoot(evPlan2),relRoot1=relRoot(relPlan);

// bindEvidenceSigningPlan negative controls + defensive copy check.
assert.throws(()=>bindEvidenceSigningPlan(evPlan1,'0'.repeat(64)),/digest/);
const badExtra=Buffer.from(JSON.stringify({...JSON.parse(evPlan1),statement:'private'}));
assert.throws(()=>bindEvidenceSigningPlan(badExtra,sha(badExtra)),/public commitment fields/);
const badPred=Buffer.from(JSON.stringify({...JSON.parse(evPlan1),predicateType:'https://uor.foundation/predicates/release-approval/v1'}));
assert.throws(()=>bindEvidenceSigningPlan(badPred,sha(badPred)),/type/);
const badType=Buffer.from(JSON.stringify({...JSON.parse(evPlan1),type:'prism.release-signing-plan.v1'}));
assert.throws(()=>bindEvidenceSigningPlan(badType,sha(badType)),/Unexpected evidence signing plan/);

const mutableCopy=Uint8Array.from(evPlan1);
const evPin1=sha(evPlan1);
const evidenceSigning1=bindEvidenceSigningPlan(mutableCopy.buffer,evPin1);
mutableCopy.fill(0);
const evidenceSigning2=bindEvidenceSigningPlan(evPlan2,sha(evPlan2));
const releaseSigning=bindSigningPlan(relPlan,sha(relPlan));

const basePolicy={directory,route:{mode:'archive',archiveSha256}};
const archiveSnap={policy:basePolicy,archive};
let state={...archiveSnap};
const open=()=>openReleasePublisher({origin,snapshot:()=>state});
const warm=open();
const get=(path,worker=warm)=>worker.fetch(new Request(origin+path));
const expectStatus=async(path,wanted,worker=warm)=>{
  const res=await get(path,worker);
  assert.equal(res.status,wanted,path);
  assert.equal(res.headers.get('cache-control'),'no-store',path);
  return res;
};

// 1) Plain archive: neither signing action is exposed.
for(const p of ['/','/index.html']){
  const res=await get(p);
  assert.equal(res.status,200);
  assert.equal(sha(Buffer.from(await res.arrayBuffer())),archiveHtmlSha256);
}
await expectStatus(evRoot1+'action.mjs',404);
await expectStatus(evRoot1+'plan.json',404);
await expectStatus(evRoot1+'statement.json',404);
await expectStatus(relRoot1+'action.mjs',404);
await expectStatus(relRoot1+'plan.json',404);

// 2) Evidence phase: ONLY evidence action on pinned archive, public commitments only.
state={...archiveSnap,evidenceSigning:evidenceSigning1};
assert.equal((await warm.fetch(new Request('https://other.test'+evRoot1+'plan.json'))).status,403);
for(const p of ['/','/index.html']){
  const res=await get(p);
  assert.equal(res.status,200);
  assert.equal(res.headers.get('x-prism-installation'),archiveSha256);
  const html=await res.text();
  assert.ok(html.includes(evRoot1+'action.mjs'));
  assert.ok(html.includes('integrity="sha256-'+createHash('sha256').update(evAction).digest('base64')+'"'));
  assert.ok(!html.includes('/release-signing/'));
}
const actionRes=await expectStatus(evRoot1+'action.mjs',200);
assert.ok(Buffer.from(await actionRes.arrayBuffer()).equals(evAction));
const planRes=await expectStatus(evRoot1+'plan.json',200);
const servedPlanText=await planRes.text();
assert.ok(Buffer.from(servedPlanText).equals(evPlan1),'Caller buffer mutation must not affect served plan.json');
assert.deepEqual(Object.keys(JSON.parse(servedPlanText)).sort(),expectedPlanKeys);
assert.ok(!servedPlanText.includes(statementBytes.toString('utf8')));
await expectStatus(evRoot1+'statement.json',404);
await expectStatus(evRoot1+'request.pae',404);
await expectStatus(relRoot1+'action.mjs',404);
await expectStatus(relRoot1+'plan.json',404);

// Forged, swapped, altered-archive, and mutually-non-exclusive snapshots fail closed (503).
state={...archiveSnap,evidenceSigning:{...evidenceSigning1}};
await expectStatus('/',503);
await expectStatus(evRoot1+'plan.json',503);
state={...archiveSnap,evidenceSigning:releaseSigning};
await expectStatus('/',503);
state={...archiveSnap,signing:evidenceSigning1};
await expectStatus('/',503);
state={...archiveSnap,evidenceSigning:evidenceSigning1,archive:Buffer.from('changed')};
await expectStatus('/',503);
await expectStatus(evRoot1+'plan.json',503);
state={...archiveSnap,evidenceSigning:evidenceSigning1,signing:releaseSigning};
await expectStatus('/',503);
await expectStatus(evRoot1+'plan.json',503);
await expectStatus(relRoot1+'plan.json',503);

// 3) In-flight cancellation and replacement races return 503.
for(const p of ['/',evRoot1+'action.mjs',evRoot1+'plan.json']){
  state={...archiveSnap,evidenceSigning:evidenceSigning1};
  const pending=get(p);
  state={...archiveSnap};
  assert.equal((await pending).status,503,'in-flight cancel '+p);
}
for(const p of ['/',evRoot1+'action.mjs',evRoot1+'plan.json']){
  state={...archiveSnap,evidenceSigning:evidenceSigning1};
  const pending=get(p);
  state={...archiveSnap,signing:releaseSigning};
  assert.equal((await pending).status,503,'in-flight replace '+p);
}

// 4) Evidence plan replacement invalidates old URLs.
state={...archiveSnap,evidenceSigning:evidenceSigning2};
await expectStatus(evRoot1+'action.mjs',404);
await expectStatus(evRoot1+'plan.json',404);
await expectStatus(evRoot2+'action.mjs',200);
await expectStatus(evRoot2+'plan.json',200);

// 5) Replace evidence action with release signing action: evidence retired on warm + cold.
state={...archiveSnap,signing:releaseSigning};
for(const worker of [warm,open()]){
  await expectStatus(evRoot1+'action.mjs',404,worker);
  await expectStatus(evRoot1+'plan.json',404,worker);
  await expectStatus(evRoot2+'action.mjs',404,worker);
  await expectStatus(evRoot2+'plan.json',404,worker);
  const res=await get('/',worker);
  assert.equal(res.status,200);
  const html=await res.text();
  assert.ok(html.includes(relRoot1+'action.mjs'));
  assert.ok(!html.includes('/evidence-signing/'));
  await expectStatus(relRoot1+'plan.json',200,worker);
}

// 6) Cancellation / rollback restores plain archive and retires both actions.
state={...archiveSnap};
for(const worker of [warm,open()]){
  const res=await get('/',worker);
  assert.equal(res.status,200);
  assert.equal(sha(Buffer.from(await res.arrayBuffer())),archiveHtmlSha256);
  await expectStatus(evRoot1+'plan.json',404,worker);
  await expectStatus(evRoot2+'plan.json',404,worker);
  await expectStatus(relRoot1+'plan.json',404,worker);
}

// 7) Cutover (reviewed route): even a stale evidenceSigning binding cannot serve files.
state={...archiveSnap,policy:{...basePolicy,route:{...basePolicy.route,mode:'reviewed'}},evidenceSigning:evidenceSigning1};
for(const worker of [warm,open()]){
  await expectStatus(evRoot1+'action.mjs',404,worker);
  await expectStatus(evRoot1+'plan.json',404,worker);
  await expectStatus('/',503,worker);
}

// Optional Chromium smoke check against openReleasePublisher directly.
let chromiumVersion=null;
if(process.env.CHROMIUM){
  const {chromium}=await import('playwright');
  state={...archiveSnap,evidenceSigning:evidenceSigning1};
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try{
    const ctx=await browser.newContext({serviceWorkers:'block'});
    chromiumVersion=browser.version();
    const page=await ctx.newPage();
    await page.route('**/*',async route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.origin!==origin)return route.abort();
      const res=await warm.fetch(new Request(u,{method:req.method(),headers:req.headers(),body:req.postDataBuffer()??undefined}));
      await route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),body:Buffer.from(await res.arrayBuffer())});
    });
    await page.goto(origin+'/#scm');
    await page.getByRole('status').filter({hasText:'No device key. Sign in on this page first'}).waitFor();
    const stStatus=await page.evaluate(async p=>(await fetch(p)).status,evRoot1+'statement.json');
    assert.equal(stStatus,404);
    state={...archiveSnap,signing:releaseSigning};
    const retiredStatus=await page.evaluate(async p=>(await fetch(p)).status,evRoot1+'plan.json');
    assert.equal(retiredStatus,404);
    await ctx.close();
  }finally{await browser.close()}
}

console.log(JSON.stringify({
  ok:true,
  chromium:chromiumVersion,
  transitions:['archive','evidence','mutual-exclusion-503','in-flight-503','evidence-replace','release','cancel','cutover-retired'],
}));
