// J-32 ownership regression: a second account must not link a provider subject
// that another account's latest record still links. Runs on both engines with
// isolated fixture accounts and mock tokeninfo; this is not hosted evidence.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import crypto from 'node:crypto';
import fs from 'node:fs';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {capturedPosts,mockTokeninfo} from './fixtures.mjs';
import {buildProviderOwnership} from '../bootstrap/provider-ownership.mjs';
import {googleIssuer,sha256Hex,subjectDigest,emailDigest} from '../verifier/provider-link.mjs';

// Optional #35 checkout supplies both the Studio image and private storage.
const review=process.argv.includes('--studio-review');
const index=process.argv.indexOf(review?'--studio-review':'--studio-private');
const bridge=index>0?resolve(process.argv[index+1]):null;
const baseRaw=fs.readFileSync(bridge?resolve(bridge,'build/publisher-studio.json'):new URL('../build/handoff-files-child.json',import.meta.url));
if(bridge)assert.equal(sha256Hex(baseRaw),'433e8309da1c320265002606b6fb496717f14c7e93772fe8032abb9d8a9e4706');
const store=bridge?(await import(pathToFileURL(resolve(bridge,'tests/inventory-storage.mjs')))).privateInventory():null;
const posts=store?.writes??(()=>capturedPosts.length);
const mockFetch=globalThis.fetch;
if(store)globalThis.fetch=(url,init)=>{
  const {origin}=new URL(url);
  if(!['https://oauth2.googleapis.com','https://openidconnect.googleapis.com'].includes(origin))return store.deny();
  return mockFetch(url,init);
};
try{
const base=JSON.parse(baseRaw);
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const fixedRaw=review?fs.readFileSync(resolve(bridge,'build/publisher-studio-review.json')):await buildProviderOwnership(base,host);
if(review)assert.equal(sha256Hex(fixedRaw),'574b3a3e86670c20c8a132b7dc3a34cd826d56224df8d4ae915dddb9759d8660');
const fixed=JSON.parse(fixedRaw);
const edge='/artifacts/edge-translator-shim.js';
assert.ok(fixed.assets[edge].bodyText===base.assets[edge].bodyText);
const makeKernel=async (bundle,portable)=>{
  const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
  const compiled=portable?{parsed:host.parseWasmPortable(decoded.wasmBytes)}:await host.compileKernel(decoded.wasmBytes);
  return {...store?.bindings,publisherDirectory:fixtureDirectory(),...decoded,compiled,chunkManifest:new Map(),trustedKeys:new Set()};
};
const makeBearer=(subject,publicKeyRaw,privateKey)=>{
  const claim=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const message='uor1.'+claim;
  return 'Bearer '+message+'.'+crypto.sign(null,Buffer.from(message),privateKey).toString('base64url');
};
const apiTransport=async kernel=>{
  const call=async (path,method,headers={},body=null)=>{
    const init={method,headers:{'content-type':'application/json',...headers}};
    if(body!==null&&body!==undefined)init.body=typeof body==='string'?body:JSON.stringify(body);
    const request=new Request('https://prism.uor.foundation'+path,init);
    const response=await host.runKernelRequest(kernel,null,request,new URL(request.url));
    const text=await response.text();let json=null;try{json=JSON.parse(text)}catch{}
    return {status:response.status,text,json,result:json?.result,sc:json?.result?.structuredContent??json};
  };
  const mcp=(name,args,headers={})=>call('/mcp','POST',headers,
    {jsonrpc:'2.0',id:Date.now(),method:'tools/call',params:{name,arguments:args}});
  const gql=(query,variables={},headers={})=>mcp('execute_graphql',{query,variables},headers);
  const enroll=async handle=>{
    const keyPair=crypto.generateKeyPairSync('ed25519');
    const publicKeyRaw=keyPair.publicKey.export({format:'jwk'}).x;
    const prep=await gql('query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',
      {h:handle,pk:publicKeyRaw});
    const pe=prep.sc.data.prepareAccountEnrollmentStatement;
    const envelope={payloadType:pe.payloadType,payloadBase64:pe.payloadBase64,
      signatureBase64:crypto.sign(null,Buffer.from(pe.paeBase64,'base64'),keyPair.privateKey).toString('base64'),
      publicKeyRaw};
    const reply=await gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:envelope});
    assert.equal(reply.sc?.data?.registerUserAccount?.enrolled,true,JSON.stringify(reply.sc));
    return {handle,keyPair,publicKeyRaw,bearer:makeBearer('uor://'+handle,publicKeyRaw,keyPair.privateKey),subject:'uor://'+handle};
  };
  const update=async (account,query,variables,{linkProofs}={})=>{
    const prepReply=await gql(query,variables,{authorization:account.bearer});
    if(prepReply.sc?.errors)return {errors:prepReply.sc.errors,stage:'prepare'};
    const prepared=prepReply.sc.data.prepareAccountUpdateStatement;
    const envelope={payloadType:prepared.payloadType,payloadBase64:prepared.payloadBase64,
      signatureBase64:crypto.sign(null,Buffer.from(prepared.paeBase64,'base64'),account.keyPair.privateKey).toString('base64'),
      publicKeyRaw:account.publicKeyRaw};
    const variables2={d:envelope,...(linkProofs!==undefined?{lp:linkProofs}:{})};
    const reply=await gql('mutation($d:JSON!,$lp:JSON){updateUserAccount(dsseEnvelope:$d,linkProofs:$lp)}',
      variables2,{authorization:account.bearer});
    if(reply.sc?.errors)return {errors:reply.sc.errors,stage:'update',reply};
    return {prepared,envelope,reply};
  };
  const who=async token=>mcp('who_am_i',{}, {authorization:'Bearer '+token});
  const accountRead=async account=>gql('{ userAccount }',{}, {authorization:account.bearer});
  return {call,mcp,gql,enroll,update,who,accountRead};
};
const nonceFor=account=>sha256Hex(Buffer.from('uor.oidc-link.v1:'+account.subject+':'+account.publicKeyRaw));
const tokenFor=(account,sub,email)=>{
  const payload={iss:googleIssuer,aud:'prism-console-web.apps.googleusercontent.com',email_verified:true,
    exp:Math.floor(Date.now()/1000)+600,nonce:nonceFor(account),sub,email};
  const token=Buffer.from('{"alg":"RS256"}').toString('base64url')+'.'+
    Buffer.from(JSON.stringify(payload)).toString('base64url')+'.fixture';
  mockTokeninfo.set(token,{...payload,exp:String(payload.exp)});
  return token;
};
const link=async (transport,account,links,email)=>{
  const proofs=links.map(subject=>({idToken:tokenFor(account,subject,email)}));
  const result=await transport.update(account,
    'query($l:JSON,$lp:JSON){prepareAccountUpdateStatement(linkedIdentities:$l,linkProofs:$lp)}',
    {l:links.map(subject=>({issuer:googleIssuer,providerName:'Google',subject,email,verified:true})),lp:proofs},
    {linkProofs:proofs});
  return {result,tokens:proofs.map(proof=>proof.idToken)};
};
const linkedCount=async (transport,account)=>
  (await transport.accountRead(account)).sc.data.userAccount.account.linkedIdentities.filter(row=>row.verified===true).length;

const report={
  type:'prism.provider-link.ownership.v1',
  scope:bridge?'Private SQLite and mock tokeninfo with the Studio Testnet translator. No hosted observation.':'Isolated fixture ledger and mock tokeninfo on both engines; per-engine synthetic inputs keep the shared fixture store independent; no hosted observation',
  baseBundleSha256:crypto.createHash('sha256').update(baseRaw).digest('hex'),
  fixedBundleSha256:crypto.createHash('sha256').update(fixedRaw).digest('hex'),
  code:'IDENTITY_PROOF_REQUIRED',
  baseline:[],
  engines:[],
  redaction:'No provider id_tokens, account bearers, raw provider subjects, handles or contact addresses are recorded.'
};
// Before the fix, the second account's own valid proof is accepted.
for(const portable of [false,true]){
  const engine=portable?'portable':'native';
  const transport=await apiTransport(await makeKernel(base,portable));
  const a=await transport.enroll('own-base-a-'+engine);
  const b=await transport.enroll('own-base-b-'+engine);
  const email='base-shared-'+engine+'@example.invalid',subject='provider-base-subject-'+engine;
  const first=await link(transport,a,[subject],email);
  assert.ok(!first.result.errors,JSON.stringify(first.result.errors));
  const second=await link(transport,b,[subject],email);
  const accepted=!second.result.errors;
  assert.equal(accepted,true,'baseline did not reproduce the accepted duplicate binding');
  assert.equal(await linkedCount(transport,a),1);
  assert.equal(await linkedCount(transport,b),1);
  report.baseline.push({engine,duplicateAccepted:accepted,firstAccountVerified:1,secondAccountVerified:1});
}
// Fixed image: refuse another account while linked, allow after unlink, preserve A.
for(const portable of [false,true]){
  const engine=portable?'portable':'native';
  const writesStart=posts();
  const transport=await apiTransport(await makeKernel(fixed,portable));
  const a=await transport.enroll('own-fix-a-'+engine);
  const b=await transport.enroll('own-fix-b-'+engine);
  const c=await transport.enroll('own-fix-c-'+engine);
  const email='shared-'+engine+'@example.invalid',subject='provider-shared-subject-'+engine;
  const first=await link(transport,a,[subject],email);
  assert.ok(!first.result.errors,engine+' '+JSON.stringify(first.result.errors));
  const tokenA=first.tokens[0];
  let login=await transport.who(tokenA);
  assert.equal(login.sc?.authenticated,true);
  assert.equal(login.sc?.uri,a.subject);
  const writesBefore=posts();
  const duplicate=await link(transport,b,[subject],email);
  assert.ok(duplicate.result.errors,'second account accepted the linked provider subject');
  assert.equal(duplicate.result.errors[0].extensions?.code,'IDENTITY_PROOF_REQUIRED');
  const conflictWrites=posts()-writesBefore;
  assert.equal(conflictWrites,0,'refused conflict wrote a ledger entry');
  assert.equal(await linkedCount(transport,b),0);
  assert.equal(await linkedCount(transport,a),1);
  login=await transport.who(tokenA);
  assert.equal(login.sc?.authenticated,true);
  assert.equal(login.sc?.uri,a.subject);
  const bKey=await transport.who(b.bearer.slice(7));
  assert.equal(bKey.sc?.authenticated,true);
  assert.equal(bKey.sc?.uri,b.subject);
  // The owner may renew the same binding and update other profile fields.
  const relink=await link(transport,a,[subject],email);
  assert.ok(!relink.result.errors,JSON.stringify(relink.result.errors));
  assert.equal(await linkedCount(transport,a),1);
  login=await transport.who(relink.tokens[0]);
  assert.equal(login.sc?.authenticated,true);
  assert.equal(login.sc?.uri,a.subject);
  const aCurrent=(await transport.accountRead(a)).sc.data.userAccount.account;
  const contact={issuer:googleIssuer,providerName:'Google',email:'owner-contact-'+engine+'@example.invalid',verified:false};
  const ownerUpdate=await transport.update(a,
    'query($l:JSON){prepareAccountUpdateStatement(linkedIdentities:$l)}',
    {l:[...aCurrent.linkedIdentities,contact]});
  assert.ok(!ownerUpdate.reply.sc?.errors,JSON.stringify(ownerUpdate.reply.sc));
  assert.equal(await linkedCount(transport,a),1);
  // Unlink releases the subject while retaining the typed contact; the former
  // owner's provider token stops working.
  const beforeUnlink=(await transport.accountRead(a)).sc.data.userAccount.account;
  const removed=await transport.update(a,
    'query($l:JSON){prepareAccountUpdateStatement(linkedIdentities:$l)}',
    {l:beforeUnlink.linkedIdentities.filter(row=>row.verified!==true)});
  assert.ok(!removed.reply.sc?.errors,JSON.stringify(removed.reply.sc));
  assert.equal(await linkedCount(transport,a),0);
  const aAfterUnlink=(await transport.accountRead(a)).sc.data.userAccount.account;
  assert.equal(aAfterUnlink.linkedIdentities.filter(row=>row.verified!==true).length,1,
    'unlink did not retain the separate typed contact');
  const aKey=await transport.who(a.bearer.slice(7));
  assert.equal(aKey.sc?.authenticated,true);
  assert.equal(aKey.sc?.uri,a.subject);
  const old=await transport.who(tokenA);
  assert.equal(old.status,401);
  // Now another account can link and use the released provider subject.
  const afterUnlink=await link(transport,b,[subject],email);
  assert.ok(!afterUnlink.result.errors,JSON.stringify(afterUnlink.result.errors));
  assert.equal(await linkedCount(transport,b),1);
  const tokenB=afterUnlink.tokens[0];
  login=await transport.who(tokenB);
  assert.equal(login.sc?.authenticated,true);
  assert.equal(login.sc?.uri,b.subject);
  const oldNow=await transport.who(tokenA);
  assert.equal(oldNow.sc?.authenticated,true);
  assert.equal(oldNow.sc?.uri,b.subject);
  // More than one new provider identity in one update advances through the loop.
  const [s1,s2]=['provider-loop-1-'+engine,'provider-loop-2-'+engine];
  const loop=await link(transport,c,[s1,s2],'loop@example.invalid');
  assert.ok(!loop.result.errors,JSON.stringify(loop.result.errors));
  assert.equal(await linkedCount(transport,c),2);
  const loopLogin=await transport.who(loop.tokens[1]);
  assert.equal(loopLogin.sc?.authenticated,true);
  assert.equal(loopLogin.sc?.uri,c.subject);
  const d=await transport.enroll('own-fix-d-'+engine);
  const fresh='provider-loop-new-'+engine;
  const atomic=await link(transport,d,[fresh,s1],'loop@example.invalid');
  assert.ok(atomic.result.errors,'second subject of a multi-identity binding was not protected');
  assert.equal(atomic.result.errors[0].extensions?.code,'IDENTITY_PROOF_REQUIRED');
  assert.equal(await linkedCount(transport,d),0,'refused multi-identity update partially wrote a binding');
  const freshLink=await link(transport,d,[fresh],'loop@example.invalid');
  assert.ok(!freshLink.result.errors,JSON.stringify(freshLink.result.errors));
  assert.equal(await linkedCount(transport,d),1);
  report.engines.push({
    engine,
    subjectFingerprints:{
      primary:subjectDigest(subject),
      loop:[subjectDigest(s1),subjectDigest(s2),subjectDigest(fresh)],
      email:emailDigest(email)
    },
    duplicateRefused:{code:duplicate.result.errors[0].extensions.code,wrote:conflictWrites>0,secondAccountVerified:0,firstAccountVerified:1},
    firstAccountLoginAfterRefusal:{authenticated:true,subject:subjectDigest(a.subject)},
    secondAccountKeyAfterRefusal:{authenticated:true,uri:subjectDigest(b.subject)},
    ownerRelink:{verified:1,login:true,profileUpdateWithContact:true},
    unlinkThenSecondAccountLinked:{verified:1,secondAccountLogin:b.subject===login.sc?.uri,ownerContactRetained:true},
    firstAccountProviderLoginAfterUnlink:old.status,
    firstAccountKeyAfterUnlink:{status:aKey.status,subject:subjectDigest(aKey.sc?.uri)},
    previousOwnerProviderTokenNow:{subject:subjectDigest(oldNow.sc?.uri),notOriginalOwner:oldNow.sc?.uri!==a.subject},
    multiIdentityLoop:{linked:2,secondIdentityLogin:true,atomicConflictRefused:true,afterRefusalVerified:0},
    ledgerWrites:posts()-writesStart
  });
}
if(store){
  assert.equal(capturedPosts.length,0);
  assert.ok(report.engines.every(e=>e.ledgerWrites>0));
  if(!review)assert.equal(report.fixedBundleSha256,'6fc8df340d263315602d705caa52de1ba2618f455c1f6cd355df10cd88ad0bbe');
}
const output=review?'studio-review-ownership':bridge?'studio-private-ownership':'provider-link-ownership';
fs.writeFileSync(new URL('../build/'+output+'.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
}finally{globalThis.fetch=mockFetch;await store?.close()}
