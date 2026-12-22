import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,fixtureDirectory,loadHost} from './runtime.mjs';
const bundle=JSON.parse(fs.readFileSync('build/bundle.json','utf8'));
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {runKernelRequest}=host;
const bootKernel=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'test');
bootKernel.publisherDirectory=fixtureDirectory();
bootKernel.compiled=await host.compileKernel(bootKernel.wasmBytes);
const sha256Hex=buf=>crypto.createHash('sha256').update(buf).digest('hex');
const bobPubRaw=crypto.generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}).x;
// Exercise the GraphQL adapter with omitted and supplied profile fields.
// Verify the statement bytes presented for signing as well as the summary.
const prepare='query($h:String!,$p:String!,$d:String,$b:String,$l:String,$v:String){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$p,displayName:$d,bio:$b,link:$l,visibility:$v)}';
for(const portable of [false,true]){
 const invoke=await boot(host,bootKernel.wasmBytes,bootKernel.assets,portable);
 const info=await invoke({action:'rebuild_workspace',context:{view:'graph'}});
 assert.ok(!info.isError);
 const escalation=await invoke({action:'rebuild_workspace',context:{view:'edit',expectedSource:info.structuredContent.sourceBlake3,
   edits:[{op:'setProjection',service:'account.enrollment',value:{role:'maintainer'}}]}});
 assert.equal(escalation.isError,true);
 assert.equal(escalation.structuredContent.code,'UNREVIEWED_COMPILER_LAYOUT');
 const attempt=async fields=>{
   const variables={h:'nova-user',p:bobPubRaw,d:'',b:'',l:'',v:'',...fields};
   return (await invoke({query:prepare,variables},'execute_graphql')).structuredContent;
 };
 for(const [fields,steps] of [[{},1],[{d:'Nova',v:'contacts'},2],[{d:'Explorer Δ',v:'private',b:'Bio',l:'https://example.org'},2]]){
   const response=await attempt(fields);
   const result=response.data.prepareAccountEnrollmentStatement;
   const account=result.account;
   assert.deepEqual(account.profile,{displayName:fields.d||'',bio:fields.b||'',link:fields.l||'',visibility:fields.v||'everyone',avatarDataUrl:'',orgs:[],contacts:[]});
   assert.equal(account.createdAt,account.updatedAt);
   assert.equal(account.handle,'nova-user');
   assert.equal(account.publicKeyRaw,bobPubRaw);
   assert.equal(account.role,'member');
   assert.equal(result.onboardingProgress.completedSteps,steps);
   assert.equal(result.onboardingProgress.profileConfigured,steps===2);
   assert.deepEqual(JSON.parse(Buffer.from(result.payloadBase64,'base64')).predicate,account);
 }
 for(const [input,code] of [[{p:'bad'},'INVALID_ED25519_PUBLIC_KEY'],[{v:'hidden'},'INVALID_VISIBILITY'],[{v:'hidden',p:'bad'},'INVALID_ED25519_PUBLIC_KEY']]){
   const failure=await attempt(input);
   assert.equal(failure.code,code);
   assert.equal(failure.errors[0].extensions.code,code);
   assert.equal(failure.data,undefined);
 }
}
console.log('Both engines checked the enrollment payload, onboarding progress and error precedence in six cases each. Both refused a role-changing edit.');
const makeBearerFor = (sub, pub, priv, extra = {}) => {
  const cl = Buffer.from(JSON.stringify({ sub, publicKeyRaw: pub, iat: Math.floor(Date.now() / 1000), ...extra })).toString("base64url");
  const msg = "uor1." + cl;
  return "Bearer " + msg + "." + crypto.sign(null, Buffer.from(msg), priv).toString("base64url");
};

const callKernel = async (path, method, headers = {}, body = null) => {
  const req = new Request(`https://prism.uor.foundation${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    ...(body != null ? { body: typeof body === "string" ? body : JSON.stringify(body) } : {}),
  });
  const resp = await runKernelRequest(bootKernel, null, req, new URL(req.url));
  const txt = await resp.text();
  let j = null;
  try { j = JSON.parse(txt); } catch {}
  return { status: resp.status, text: txt, json: j, result: j?.result, sc: j?.result?.structuredContent ?? j };
};

const mcpCall = (name, argumentsObj, headers = {}) =>
  callKernel("/mcp", "POST", headers, { jsonrpc: "2.0", id: Date.now(), method: "tools/call", params: { name, arguments: argumentsObj } });

const gqlCall = (query, variables = {}, headers = {}) =>
  mcpCall("execute_graphql", { query, variables }, headers);

import {mockTokeninfo} from './fixtures.mjs';
  const { publicKey: novaPub, privateKey: novaPriv } = crypto.generateKeyPairSync("ed25519");
  const novaPubSpki = novaPub.export({ format: "der", type: "spki" });
  const novaPubRaw = novaPubSpki.subarray(novaPubSpki.length - 32).toString("base64url");
  const novaBearer = makeBearerFor("uor://nova-user", novaPubRaw, novaPriv);

  const prepEnr = await gqlCall("query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}", { h: "nova-user", pk: novaPubRaw });
  const pe = prepEnr.sc.data.prepareAccountEnrollmentStatement;
  const regOk = await gqlCall("mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}", { d: { payloadType: pe.payloadType, payloadBase64: pe.payloadBase64, signatureBase64: crypto.sign(null, Buffer.from(pe.paeBase64, "base64"), novaPriv).toString("base64"), publicKeyRaw: novaPubRaw } });
  assert.strictEqual(regOk.sc.data.registerUserAccount.enrolled, true);
  assert.strictEqual(regOk.sc.data.registerUserAccount.onboardingProgress.completedSteps, 1);
  console.log("PASS 14: Sovereign account uor://nova-user enrolled cleanly");
  // === PASS 21 & 22 (OIDC Contact vs Verified id_token Proof, Unlink Revocation, Onboarding Skips) ===
  // 21.1 Assistant alone does NOT make WorkspaceReady!
  const prepAgOnly = await gqlCall("query($a:JSON){prepareAccountUpdateStatement(agents:$a)}", { a: [{ agentAlias: "nova-bot", agentPublicKeyRaw: bobPubRaw, role: "contributor", revoked: false }] }, { authorization: novaBearer });
  const pAg = prepAgOnly.sc.data.prepareAccountUpdateStatement;
  const uAgOnly = await gqlCall("mutation($d:JSON!){updateUserAccount(dsseEnvelope:$d)}", { d: { payloadType: pAg.payloadType, payloadBase64: pAg.payloadBase64, signatureBase64: crypto.sign(null, Buffer.from(pAg.paeBase64, "base64"), novaPriv).toString("base64"), publicKeyRaw: novaPubRaw } }, { authorization: novaBearer });
  assert.strictEqual(uAgOnly.sc.data.updateUserAccount.onboardingProgress.profileConfigured, false);
  assert.strictEqual(uAgOnly.sc.data.updateUserAccount.onboardingProgress.identitiesLinked, false);
  assert.notStrictEqual(uAgOnly.sc.data.updateUserAccount.onboardingProgress.state, "WorkspaceReady", "Assistant alone must NOT mark WorkspaceReady!");

  // 21.2 Claiming verified:true without proof fails; saving unproved contact does NOT mark identitiesLinked:true
  const badVerifiedClaim = await gqlCall("query($l:JSON){prepareAccountUpdateStatement(linkedIdentities:$l)}", { l: [{ issuer: "https://accounts.google.com", subject: "sub-123", email: "nova@gmail.com", verified: true }] }, { authorization: novaBearer });
  assert.ok(JSON.stringify(badVerifiedClaim.sc).includes("IDENTITY_PROOF_REQUIRED"));

  const contactOnlyPrep = await gqlCall("query($l:JSON){prepareAccountUpdateStatement(linkedIdentities:$l)}", { l: [{ issuer: "https://accounts.google.com", providerName: "Google", email: "nova+contact@gmail.com", verified: false }] }, { authorization: novaBearer });
  const pCo = contactOnlyPrep.sc.data.prepareAccountUpdateStatement;
  const uCo = await gqlCall("mutation($d:JSON!){updateUserAccount(dsseEnvelope:$d)}", { d: { payloadType: pCo.payloadType, payloadBase64: pCo.payloadBase64, signatureBase64: crypto.sign(null, Buffer.from(pCo.paeBase64, "base64"), novaPriv).toString("base64"), publicKeyRaw: novaPubRaw } }, { authorization: novaBearer });
  assert.strictEqual(uCo.sc.data.updateUserAccount.onboardingProgress.identitiesLinked, false, "Unproved contact must NOT set identitiesLinked=true");
  assert.strictEqual(uCo.sc.data.updateUserAccount.onboardingProgress.contactIdentitiesCount, 1);

  // 21.3 Provider-verified Google id_token linking -> tokeninfo check -> OIDC Bearer login -> Unlink revokes immediately!
  const expectedNonce = sha256Hex(Buffer.from(`uor.oidc-link.v1:uor://nova-user:${novaPubRaw}`));
  const gPayload = { iss: "https://accounts.google.com", aud: "prism-console-web.apps.googleusercontent.com", sub: "google-sub-nova-777", email: "nova.verified@gmail.com", email_verified: true, nonce: expectedNonce, exp: Math.floor(Date.now() / 1000) + 3600 };
  const fakeJwt = `${Buffer.from('{"alg":"RS256","typ":"JWT"}').toString("base64url")}.${Buffer.from(JSON.stringify(gPayload)).toString("base64url")}.sig`;
  mockTokeninfo.set(fakeJwt, { ...gPayload, exp: String(gPayload.exp) });

  // Wrong nonce rejected before Rekor write
  const wrongJwt = `${Buffer.from('{"alg":"RS256"}').toString("base64url")}.${Buffer.from(JSON.stringify({ ...gPayload, nonce: "wrong" })).toString("base64url")}.sig`;
  mockTokeninfo.set(wrongJwt, { ...gPayload, nonce: "wrong", exp: String(gPayload.exp) });
  const prepWrong = await gqlCall("query($l:JSON,$lp:JSON){prepareAccountUpdateStatement(linkedIdentities:$l,linkProofs:$lp)}", { l: [{ issuer: "https://accounts.google.com", subject: "google-sub-nova-777", email: "nova.verified@gmail.com", verified: true }], lp: [{ idToken: wrongJwt }] }, { authorization: novaBearer });
  const pw = prepWrong.sc.data.prepareAccountUpdateStatement;
  const updWrong = await gqlCall("mutation($d:JSON!,$lp:JSON){updateUserAccount(dsseEnvelope:$d,linkProofs:$lp)}", { d: { payloadType: pw.payloadType, payloadBase64: pw.payloadBase64, signatureBase64: crypto.sign(null, Buffer.from(pw.paeBase64, "base64"), novaPriv).toString("base64"), publicKeyRaw: novaPubRaw }, lp: [{ idToken: wrongJwt }] }, { authorization: novaBearer });
  assert.ok(JSON.stringify(updWrong.sc).includes("IDENTITY_PROOF_REQUIRED"), "Expected tokeninfo nonce mismatch rejection");

  // Valid Google id_token proof succeeds!
  const prepGoodLink = await gqlCall("query($p:JSON,$l:JSON,$lp:JSON){prepareAccountUpdateStatement(profile:$p,linkedIdentities:$l,linkProofs:$lp)}", {
    p: { displayName: "Nova Explorer", bio: "Verified OIDC user", visibility: "everyone" },
    l: [{ issuer: "https://accounts.google.com", providerName: "Google", subject: "google-sub-nova-777", email: "nova.verified@gmail.com", verified: true }],
    lp: [{ idToken: fakeJwt }],
  }, { authorization: novaBearer });
  const pgl = prepGoodLink.sc.data.prepareAccountUpdateStatement;
  const updGoodLink = await gqlCall("mutation($d:JSON!,$lp:JSON){updateUserAccount(dsseEnvelope:$d,linkProofs:$lp)}", {
    d: { payloadType: pgl.payloadType, payloadBase64: pgl.payloadBase64, signatureBase64: crypto.sign(null, Buffer.from(pgl.paeBase64, "base64"), novaPriv).toString("base64"), publicKeyRaw: novaPubRaw },
    lp: [{ idToken: fakeJwt }],
  }, { authorization: novaBearer });
  assert.strictEqual(updGoodLink.sc.data.updateUserAccount.updated, true, JSON.stringify(updGoodLink.sc));
  assert.strictEqual(updGoodLink.sc.data.updateUserAccount.onboardingProgress.identitiesLinked, true);
  assert.strictEqual(updGoodLink.sc.data.updateUserAccount.onboardingProgress.state, "WorkspaceReady");

  // Login via Google OIDC Bearer resolves uor://nova-user!
  const oidcWho = await mcpCall("who_am_i", {}, { authorization: "Bearer " + fakeJwt });
  assert.strictEqual(oidcWho.sc.authenticated, true, JSON.stringify(oidcWho.sc));
  assert.strictEqual(oidcWho.sc.uri, "uor://nova-user");

  // Unlink Google identity -> fresh login via same Google JWT returns 401!
  const prepUnlink = await gqlCall("query($l:JSON){prepareAccountUpdateStatement(linkedIdentities:$l)}", { l: [] }, { authorization: novaBearer });
  const pul = prepUnlink.sc.data.prepareAccountUpdateStatement;
  const updUnlink = await gqlCall("mutation($d:JSON!){updateUserAccount(dsseEnvelope:$d)}", { d: { payloadType: pul.payloadType, payloadBase64: pul.payloadBase64, signatureBase64: crypto.sign(null, Buffer.from(pul.paeBase64, "base64"), novaPriv).toString("base64"), publicKeyRaw: novaPubRaw } }, { authorization: novaBearer });
  assert.strictEqual(updUnlink.sc.data.updateUserAccount.onboardingProgress.identitiesLinked, false);
  const oidcAfterUnlink = await mcpCall("who_am_i", {}, { authorization: "Bearer " + fakeJwt });
  assert.strictEqual(oidcAfterUnlink.status, 401, "Expected 401 after unlinking Google identity!");

  // Explicit onboardingSkips moves to WorkspaceReady without marking skipped step verified
  const prepSkip = await gqlCall("query($s:JSON){prepareAccountUpdateStatement(onboardingSkips:$s)}", { s: ["identities"] }, { authorization: novaBearer });
  const psk = prepSkip.sc.data.prepareAccountUpdateStatement;
  const updSkip = await gqlCall("mutation($d:JSON!){updateUserAccount(dsseEnvelope:$d)}", { d: { payloadType: psk.payloadType, payloadBase64: psk.payloadBase64, signatureBase64: crypto.sign(null, Buffer.from(psk.paeBase64, "base64"), novaPriv).toString("base64"), publicKeyRaw: novaPubRaw } }, { authorization: novaBearer });
  assert.strictEqual(updSkip.sc.data.updateUserAccount.onboardingProgress.identitiesLinked, false);
  assert.strictEqual(updSkip.sc.data.updateUserAccount.onboardingProgress.state, "WorkspaceReady");
  assert.deepStrictEqual(updSkip.sc.data.updateUserAccount.onboardingProgress.skippedSteps, ["identities"]);
  console.log("PASS 21 & 22: Provider OIDC proof linking, unlink 401 revocation, and honest onboardingSkips semantics PASSED");
