// Real Chromium test for the #38 browser evidence-review signing action on
// the archived 1.51.0 #scm page. Verifies:
// - Anonymous browser context receives 404 for statement.json and request.pae
//   and sees ONLY public commitments in plan.json (no private bytes served).
// - Active maintainer with non-extractable custody selects local statement.json
//   (and optional request.pae) in-browser; missing/tampered/mismatched files,
//   unchecked confirmation, and wrong digest prefix all fail closed.
// - Valid signing downloads the private DSSE envelope locally without leaking
//   statement, PAE, payloadBase64, or signatureBase64 to the DOM or network.
// - Wrong non-extractable device key fails closed before controls appear.
import assert from 'node:assert/strict';
import {createHash,createPublicKey,generateKeyPairSync,verify} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {canonical} from '../verifier/canonical.mjs';
import {authenticateReview,signingBytes} from '../verifier/evidence-review.mjs';
import {evidenceSigningPlan,predicateType,verifyEvidenceEnvelope} from '../verifier/evidence-signing-plan.mjs';
import {reconstructParent151} from '../verifier/publisher-rehearsal.mjs';
import {withEvidenceSigning} from '../publisher/evidence-signing-route.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const args=process.argv.slice(2);
const reIdx=args.indexOf('--release-evidence');
const releaseEvidenceRoot=reIdx>=0?resolve(args[reIdx+1]):null;
assert.ok(process.env.CHROMIUM,'Set CHROMIUM to the Playwright Chromium executable path');

const origin='https://evidence-signing.test';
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

const maintainerPair=generateKeyPairSync('ed25519');
const maintainerJwk=maintainerPair.privateKey.export({format:'jwk'});
const otherPair=generateKeyPairSync('ed25519');
const otherJwk=otherPair.privateKey.export({format:'jwk'});

const directory={
  type:'prism.publisher.directory.v1',
  publisher,
  issuedCertificates:[{
    certificate:{
      subject:reviewer,issuer:publisher,role:'maintainer',revoked:false,
      publicKey:{raw:maintainerJwk.x},
    },
  }],
};
const statement={
  _type:'https://in-toto.io/Statement/v1',
  predicateType,
  predicate:{
    publisher,parentRevision,reviewSubjectBlake3,
    scope:'attached-evidence',
    releaseBinding:{reviewer},
  },
  subject:[
    {name:'reviewed-bundle.json',digest:{sha256:reviewedBundleSha256}},
    {name:'final-bundle.json',digest:{sha256:finalBundleSha256}},
  ],
};
const statementBytes=Buffer.from(canonical(statement));
const paeBytes=signingBytes(statementBytes);
const badStatementBytes=Buffer.from(canonical({
  ...statement,
  predicate:{...statement.predicate,reviewSubjectBlake3:'blake3:'+'e'.repeat(64)},
}));
const badPaeBytes=Buffer.from(paeBytes);
badPaeBytes[badPaeBytes.length-1]^=0x01;

const plan=evidenceSigningPlan({
  statementBytes,paeBytes,directory,reviewer,
  publicKeyRaw:maintainerJwk.x,parentRevision,
});
const planBytes=Buffer.from(JSON.stringify(plan));
const action=readFileSync(new URL('../publisher/evidence-signing-action.mjs',import.meta.url));
const root='/evidence-signing/'+sha(action)+'/'+sha(planBytes)+'/';

const archive=JSON.parse(reconstructParent151());
const assetBytes=asset=>typeof asset.bodyText==='string'?Buffer.from(asset.bodyText):Buffer.from(asset.bodyBase64,'base64');
const indexHtml=assetBytes(archive.assets['/index.html']);
assert.equal(sha(indexHtml),'ef3aa2709036c839f5449850947352c3e2add86a85c6680d178ca6fb86d6a338');

const verifyBearer=(authorization,expectedPub)=>{
  assert.match(authorization??'',/^Bearer uor1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
  const [,payload,sig]=authorization.slice(7).split('.');
  const claims=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
  const pub=createPublicKey({key:{kty:'OKP',crv:'Ed25519',x:claims.publicKeyRaw},format:'jwk'});
  assert.equal(verify(null,Buffer.from('uor1.'+payload),pub,Buffer.from(sig,'base64url')),true,'Invalid uor1 bearer signature');
  return claims.publicKeyRaw===expectedPub;
};

let mcpWhoAmICalls=0;
const mcpOtherCalls=[];
const baseFetch=async req=>{
  const url=new URL(req.url);
  if(url.pathname==='/mcp'&&req.method==='POST'){
    const rpc=JSON.parse(await req.text());
    if(rpc.params?.name==='execute_graphql'&&rpc.params?.arguments?.query==='{ whoAmI }'){
      mcpWhoAmICalls++;
      const ok=verifyBearer(req.headers.get('authorization'),maintainerJwk.x);
      const who=ok?{authenticated:true,uri:reviewer,role:'maintainer'}:{authenticated:false};
      return new Response(JSON.stringify({result:{structuredContent:{data:{whoAmI:who}}}}),{
        status:200,headers:{'content-type':'application/json'},
      });
    }
    mcpOtherCalls.push({tool:rpc.params?.name??rpc.method,query:String(rpc.params?.arguments?.query??'').slice(0,80)});
    return new Response(JSON.stringify({error:{message:'Forbidden in evidence signing test'}}),{
      status:403,headers:{'content-type':'application/json'},
    });
  }
  const key=url.pathname==='/'?'/index.html':url.pathname;
  const asset=archive.assets[key];
  if(!asset)return new Response('',{status:404});
  return new Response(assetBytes(asset),{status:200,headers:{'content-type':asset.contentType??'application/octet-stream'}});
};

// Public route mounts action.mjs and public-commitment plan.json ONLY.
const wrapped=await withEvidenceSigning({origin,fetch:baseFetch,plan:planBytes,action});
const seedCustody=async(page,jwk)=>{
  const init=await page.goto(origin+'/brand-theme.css');
  assert.equal(init.status(),200);
  await page.evaluate(async keyJwk=>{
    const pair={
      privateKey:await crypto.subtle.importKey('jwk',keyJwk,'Ed25519',false,['sign']),
      publicKey:await crypto.subtle.importKey('jwk',{kty:keyJwk.kty,crv:keyJwk.crv,x:keyJwk.x},'Ed25519',true,['verify']),
    };
    const opening=indexedDB.open('uor-identity-custody-v1',1);
    opening.onupgradeneeded=()=>opening.result.createObjectStore('keys');
    const db=await new Promise((done,fail)=>{opening.onsuccess=()=>done(opening.result);opening.onerror=()=>fail(opening.error)});
    const tx=db.transaction('keys','readwrite'),keys=tx.objectStore('keys');
    keys.put({keyPair:pair,publicKeyRaw:keyJwk.x},'vault:'+keyJwk.x);
    keys.put([keyJwk.x],'vault-index');
    keys.put(keyJwk.x,'active-key-id');
    await new Promise((done,fail)=>{tx.oncomplete=done;tx.onerror=()=>fail(tx.error)});
    db.close();
  },jwk);
};
const routeHandler=async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin!==origin)return route.abort();
  const body=req.postDataBuffer()??undefined;
  const res=await wrapped(new Request(url,{method:req.method(),headers:req.headers(),body}));
  const resHeaders={...Object.fromEntries(res.headers)};
  await route.fulfill({status:res.status,headers:resHeaders,body:Buffer.from(await res.arrayBuffer())});
};

const tempDir=mkdtempSync(join(tmpdir(),'ev-sign-'));
const statementPath=join(tempDir,'statement.json');
const paePath=join(tempDir,'request.pae');
const badStatementPath=join(tempDir,'bad-statement.json');
const badPaePath=join(tempDir,'bad-request.pae');
writeFileSync(statementPath,statementBytes,{mode:0o600});
writeFileSync(paePath,paeBytes,{mode:0o600});
writeFileSync(badStatementPath,badStatementBytes,{mode:0o600});
writeFileSync(badPaePath,badPaeBytes,{mode:0o600});

const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
  // Context 0: completely anonymous browser — no custody, no auth.
  const anonCtx=await browser.newContext({serviceWorkers:'block'});
  const anonPage=await anonCtx.newPage();
  await anonPage.route('**/*',routeHandler);
  await anonPage.goto(origin+'/#scm');
  await anonPage.getByRole('status').filter({hasText:'No device key. Sign in on this page first'}).waitFor();
  assert.equal(await anonPage.locator('#evidence-sign-btn').count(),0);
  const anonCheck=await anonPage.evaluate(async prefix=>{
    const [st,pae,pl]=await Promise.all([
      fetch(prefix+'statement.json'),
      fetch(prefix+'request.pae'),
      fetch(prefix+'plan.json'),
    ]);
    return {
      statementStatus:st.status,
      statementCache:st.headers.get('cache-control'),
      paeStatus:pae.status,
      paeCache:pae.headers.get('cache-control'),
      planStatus:pl.status,
      planText:await pl.text(),
    };
  },root);
  assert.equal(anonCheck.statementStatus,404,'Anonymous GET statement.json must return 404');
  assert.equal(anonCheck.statementCache,'no-store');
  assert.equal(anonCheck.paeStatus,404,'Anonymous GET request.pae must return 404');
  assert.equal(anonCheck.paeCache,'no-store');
  assert.equal(anonCheck.planStatus,200);
  assert.deepEqual(Object.keys(JSON.parse(anonCheck.planText)).sort(),expectedPlanKeys);
  assert.ok(!anonCheck.planText.includes(statementBytes.toString('utf8')));
  assert.ok(!anonCheck.planText.includes('DSSEv1 '));
  assert.ok(!/signatureBase64|payloadBase64/.test(anonCheck.planText));
  await anonCtx.close();

  // Context 1: active maintainer non-extractable custody with local file selection.
  const ctx=await browser.newContext({acceptDownloads:true,serviceWorkers:'block'});
  const page=await ctx.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  let outboundPrivateLeak=false;
  const statementText=statementBytes.toString('utf8');
  await page.route('**/*',async route=>{
    const req=route.request();
    const rawBody=req.postData()??'';
    if(/signatureBase64|payloadBase64|DSSEv1 /.test(rawBody)||rawBody.includes(statementText)){
      outboundPrivateLeak=true;
    }
    return routeHandler(route);
  });
  await seedCustody(page,maintainerJwk);
  await page.goto(origin+'/#scm');
  const card=page.locator('#evidence-signing');
  await card.waitFor({state:'visible'});
  const status=card.getByRole('status');
  const readyText='Ready for private detached evidence review signing';
  await status.filter({hasText:readyText}).waitFor();

  // Blocked release button.
  await page.locator('#scm-sign-top-btn').click();
  await status.filter({hasText:'That button is off while evidence review signing is open'}).waitFor();

  let unexpectedDownloads=0;
  const onUnexpected=()=>unexpectedDownloads++;
  page.on('download',onUnexpected);
  const code=plan.statementSha256.slice(0,12);
  const refresh=card.getByRole('button',{name:'Check again'});

  // 1) Missing local statement.json fails closed.
  await page.locator('#evidence-confirm').check();
  await page.locator('#evidence-code').fill(code);
  await page.locator('#evidence-sign-btn').click();
  await status.filter({hasText:'Select the reviewed local statement.json file first'}).waitFor();
  assert.equal(unexpectedDownloads,0);

  // 2) Tampered local statement.json fails full 64-hex digest check.
  await refresh.click();
  await status.filter({hasText:readyText}).waitFor();
  await page.locator('#evidence-statement-file').setInputFiles(badStatementPath);
  await page.locator('#evidence-confirm').check();
  await page.locator('#evidence-code').fill(code);
  await page.locator('#evidence-sign-btn').click();
  await status.filter({hasText:/Evidence statement (size|digest) changed/}).waitFor();
  assert.equal(unexpectedDownloads,0);

  // 3) Valid statement.json + mismatched request.pae fails closed.
  await refresh.click();
  await status.filter({hasText:readyText}).waitFor();
  await page.locator('#evidence-statement-file').setInputFiles(statementPath);
  await page.locator('#evidence-pae-file').setInputFiles(badPaePath);
  await page.locator('#evidence-confirm').check();
  await page.locator('#evidence-code').fill(code);
  await page.locator('#evidence-sign-btn').click();
  await status.filter({hasText:'Selected request.pae does not match'}).waitFor();
  assert.equal(unexpectedDownloads,0);

  // 4) Unchecked confirmation refuses to sign or download.
  await refresh.click();
  await status.filter({hasText:readyText}).waitFor();
  await page.locator('#evidence-statement-file').setInputFiles(statementPath);
  await page.locator('#evidence-code').fill(code);
  await page.locator('#evidence-sign-btn').click();
  await status.filter({hasText:'Confirm that you independently reviewed'}).waitFor();
  assert.equal(unexpectedDownloads,0);

  // 5) Wrong 12-char digest prefix refuses to sign or download.
  await refresh.click();
  await status.filter({hasText:readyText}).waitFor();
  assert.equal(await page.locator('#evidence-confirm').isChecked(),false);
  await page.locator('#evidence-statement-file').setInputFiles(statementPath);
  await page.locator('#evidence-confirm').check();
  await page.locator('#evidence-code').fill('000000000000');
  await page.locator('#evidence-sign-btn').click();
  await status.filter({hasText:'Confirm the statement digest first'}).waitFor();
  assert.equal(unexpectedDownloads,0);
  page.off('download',onUnexpected);

  // 6) Valid local statement.json + request.pae + confirm + prefix downloads private envelope.
  await refresh.click();
  await status.filter({hasText:readyText}).waitFor();
  await page.locator('#evidence-statement-file').setInputFiles(statementPath);
  await page.locator('#evidence-pae-file').setInputFiles(paePath);
  await page.locator('#evidence-confirm').check();
  await page.locator('#evidence-code').fill(code);
  const [download]=await Promise.all([
    page.waitForEvent('download'),
    page.locator('#evidence-sign-btn').click(),
  ]);
  await status.filter({hasText:'No release approval or publication occurred'}).waitFor();
  const downloadedPath=await download.path();
  assert.ok(downloadedPath,'Expected downloaded private envelope file');
  const envelope=JSON.parse(readFileSync(downloadedPath,'utf8'));
  verifyEvidenceEnvelope(envelope,{statementBytes,paeBytes,plan});
  assert.equal(authenticateReview(envelope,statement,maintainerPair.publicKey).length,64);
  if(releaseEvidenceRoot){
    const mod34=await import(pathToFileURL(resolve(releaseEvidenceRoot,'verifier/evidence-review.mjs')));
    assert.equal(mod34.authenticateReview(envelope,statement,maintainerPair.publicKey).length,64);
  }

  // Zero private statement/PAE/envelope leakage in DOM or outbound requests; key stays non-extractable.
  const domText=await page.evaluate(()=>document.body.innerText+'\n'+document.documentElement.innerHTML);
  assert.doesNotMatch(domText,/signatureBase64|payloadBase64|Bearer |"d":/);
  assert.ok(!domText.includes(envelope.signatureBase64),'Signature leaked into DOM');
  assert.ok(!domText.includes(envelope.payloadBase64),'Payload leaked into DOM');
  assert.ok(!domText.includes(statementText),'Statement leaked into DOM');
  assert.equal(outboundPrivateLeak,false,'Private statement/PAE/envelope leaked over network');
  const extractable=await page.evaluate(()=>new Promise((done,fail)=>{
    const opening=indexedDB.open('uor-identity-custody-v1',1);
    opening.onsuccess=()=>{
      const store=opening.result.transaction('keys').objectStore('keys');
      const id=store.get('active-key-id');
      id.onsuccess=()=>{
        const rec=store.get('vault:'+id.result);
        rec.onsuccess=()=>done(rec.result.keyPair.privateKey.extractable);
        rec.onerror=()=>fail(rec.error);
      };
      id.onerror=()=>fail(id.error);
    };
    opening.onerror=()=>fail(opening.error);
  }));
  assert.equal(extractable,false);
  assert.ok(mcpOtherCalls.every(c=>!/^\s*mutation\b/i.test(c.query)),'Zero GraphQL mutations allowed');
  assert.ok(mcpWhoAmICalls>=1);
  assert.deepEqual(errors,[]);
  await ctx.close();

  // Context 2: different non-extractable device key must fail closed.
  const ctx2=await browser.newContext({acceptDownloads:true,serviceWorkers:'block'});
  const page2=await ctx2.newPage();
  await page2.route('**/*',routeHandler);
  await seedCustody(page2,otherJwk);
  await page2.goto(origin+'/#scm');
  const card2=page2.locator('#evidence-signing');
  await card2.waitFor({state:'visible'});
  await card2.getByRole('status').filter({hasText:'Active device key does not match the pinned reviewer'}).waitFor();
  assert.equal(await page2.locator('#evidence-sign-btn').isVisible(),false);
  await ctx2.close();

  console.log(JSON.stringify({
    ok:true,
    chromium:browser.version(),
    anonymousStatementStatus:anonCheck.statementStatus,
    anonymousPaeStatus:anonCheck.paeStatus,
    mcpWhoAmICalls,
    mutations:0,
    crossVerified34:Boolean(releaseEvidenceRoot),
    extractable:false,
    wrongKeyRefused:true,
  }));
}finally{
  await browser.close();
  rmSync(tempDir,{recursive:true,force:true});
}
