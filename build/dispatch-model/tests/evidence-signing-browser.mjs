// Real Chromium test for the #38 browser evidence-review signing action on
// the archived 1.51.0 #scm page. Uses disposable non-extractable WebCrypto
// custody and an in-memory { whoAmI } verifier only (zero mutations, zero Rekor,
// zero live release approval or publication).
import assert from 'node:assert/strict';
import {createHash,createPublicKey,generateKeyPairSync,verify} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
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
const plan=evidenceSigningPlan({
  statementBytes,paeBytes,directory,reviewer,
  publicKeyRaw:maintainerJwk.x,parentRevision,
});
const planBytes=Buffer.from(JSON.stringify(plan));
const action=readFileSync(new URL('../publisher/evidence-signing-action.mjs',import.meta.url));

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
let activeWhoAmI=null;
const baseFetch=async req=>{
  const url=new URL(req.url);
  if(url.pathname==='/mcp'&&req.method==='POST'){
    const rpc=JSON.parse(await req.text());
    if(rpc.params?.name==='execute_graphql'&&rpc.params?.arguments?.query==='{ whoAmI }'){
      mcpWhoAmICalls++;
      const ok=verifyBearer(req.headers.get('authorization'),maintainerJwk.x);
      const who=activeWhoAmI??(ok?{authenticated:true,uri:reviewer,role:'maintainer'}:{authenticated:false});
      return new Response(JSON.stringify({result:{structuredContent:{data:{whoAmI:who}}}}),{
        status:200,headers:{'content-type':'application/json'},
      });
    }
    mcpOtherCalls.push({tool:rpc.params?.name??rpc.method,query:String(rpc.params?.arguments?.query??'').slice(0,80),hasAuth:Boolean(req.headers.get('authorization'))});
    return new Response(JSON.stringify({error:{message:'Forbidden in evidence signing test'}}),{
      status:403,headers:{'content-type':'application/json'},
    });
  }
  const key=url.pathname==='/'?'/index.html':url.pathname;
  const asset=archive.assets[key];
  if(!asset)return new Response('',{status:404});
  return new Response(assetBytes(asset),{status:200,headers:{'content-type':asset.contentType??'application/octet-stream'}});
};

const wrapped=await withEvidenceSigning({origin,fetch:baseFetch,plan:planBytes,statement:statementBytes,action});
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

const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
  // Positive flow with active maintainer non-extractable custody.
  const ctx=await browser.newContext({acceptDownloads:true,serviceWorkers:'block'});
  const page=await ctx.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  let outboundEnvelopeLeak=false;
  await page.route('**/*',async route=>{
    const req=route.request();
    const rawBody=req.postData()??'';
    if(/signatureBase64|payloadBase64/.test(rawBody))outboundEnvelopeLeak=true;
    return routeHandler(route);
  });
  await seedCustody(page,maintainerJwk);
  await page.goto(origin+'/#scm');
  const card=page.locator('#evidence-signing');
  await card.waitFor({state:'visible'});
  const status=card.getByRole('status');
  await status.filter({hasText:'Ready for private detached evidence review signing'}).waitFor();

  // Blocked release button.
  await page.locator('#scm-sign-top-btn').click();
  await status.filter({hasText:'That button is off while evidence review signing is open'}).waitFor();

  // Unchecked confirmation refuses to sign or download.
  let unexpectedDownloads=0;
  const onUnexpected=()=>unexpectedDownloads++;
  page.on('download',onUnexpected);
  const code=plan.statementSha256.slice(0,12);
  await page.locator('#evidence-code').fill(code);
  await page.locator('#evidence-sign-btn').click();
  await status.filter({hasText:'Confirm that you independently reviewed'}).waitFor();
  assert.equal(unexpectedDownloads,0);

  // Refresh resets controls; wrong code refuses to sign or download.
  await card.getByRole('button',{name:'Check again'}).click();
  await status.filter({hasText:'Ready for private detached evidence review signing'}).waitFor();
  assert.equal(await page.locator('#evidence-confirm').isChecked(),false);
  await page.locator('#evidence-confirm').check();
  await page.locator('#evidence-code').fill('000000000000');
  await page.locator('#evidence-sign-btn').click();
  await status.filter({hasText:'Confirm the statement digest first'}).waitFor();
  assert.equal(unexpectedDownloads,0);
  page.off('download',onUnexpected);

  // Valid confirmation + exact 12-char digest downloads private envelope.
  await card.getByRole('button',{name:'Check again'}).click();
  await status.filter({hasText:'Ready for private detached evidence review signing'}).waitFor();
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

  // Zero envelope/token leakage in DOM and outbound requests; key stays non-extractable.
  const domText=await page.evaluate(()=>document.body.innerText+'\n'+document.documentElement.innerHTML);
  assert.doesNotMatch(domText,/signatureBase64|payloadBase64|Bearer |"d":/);
  assert.ok(!domText.includes(envelope.signatureBase64),'Signature leaked into DOM');
  assert.ok(!domText.includes(envelope.payloadBase64),'Payload leaked into DOM');
  assert.equal(outboundEnvelopeLeak,false,'Envelope leaked over network');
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
  console.log('mcpOtherCalls from page bootstrap:',JSON.stringify(mcpOtherCalls));
  assert.ok(mcpOtherCalls.every(c=>!/^\s*mutation\b/i.test(c.query)),'Zero GraphQL mutations allowed');
  assert.ok(mcpWhoAmICalls>=1);
  assert.deepEqual(errors,[]);
  await ctx.close();

  // Negative context: different non-extractable device key must fail closed.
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
    mcpWhoAmICalls,
    mcpOtherCalls,
    crossVerified34:Boolean(releaseEvidenceRoot),
    extractable:false,
    wrongKeyRefused:true,
  }));
}finally{await browser.close()}
