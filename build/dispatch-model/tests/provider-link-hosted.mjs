// J-32 against an isolated served build with live Google tokeninfo
// verification and no request interception. Real provider id_tokens are read
// from private files and never written to the report:
//
//   node tests/provider-link-hosted.mjs --prepare <private-state.json>
//   node tests/provider-link-hosted.mjs --state <private-state.json> --local \
//     --link-token <private-link.jwt> --fresh-token <private-fresh.jwt> \
//     [--write <report.json>]
//
// Or use an already running isolated origin. A supplied origin must carry the
// supplied ledger header on every /mcp response. An installation result from
// #35 may pin the image and publisher ledger:
//
//   node tests/provider-link-hosted.mjs --state <private-state.json> \
//     --origin https://<origin> --candidate <sha256> --ledger <sha256> \
//     --link-token <private-link.jwt> --fresh-token <private-fresh.jwt>
//
// The prepare step chooses a fresh handle and Ed25519 key and prints the nonce
// that binds the Google id_token to that account. Obtain two distinct real
// Google id_tokens for the same Google account, the first carrying that nonce,
// using an existing supported provider client and its registered origin and
// redirect rules. Keep both files private (mode 0600). Nothing in this runner
// mocks tokeninfo or seeds provider claims.
import {providerTarget} from './provider-target.mjs';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {chromium} from 'playwright';
import {googleIssuer,sha256Hex,subjectDigest,emailDigest,checkLinkedIdentities,
  providerProofDigest,sealProviderEvent,checkProviderLinkReport} from '../verifier/provider-link.mjs';

const network=globalThis.fetch; // capture before runtime.mjs replaces global fetch
const option=name=>{const at=process.argv.indexOf('--'+name);return at<0?null:process.argv[at+1]};
const flag=name=>process.argv.includes('--'+name);
const sha256=value=>crypto.createHash('sha256').update(value).digest('hex');
const browserPath=process.env.CHROMIUM??['/usr/bin/google-chrome','/usr/bin/chromium-browser','/snap/bin/chromium']
  .find(file=>fs.existsSync(file))??chromium.executablePath();
const rejectReason='Google account link was revoked or is not verified';
const randomDigest=()=>crypto.randomBytes(32).toString('hex');
const bearerToken=(origin,subject,publicKeyRaw,privateKey)=>{
  const claim=Buffer.from(JSON.stringify({sub:subject,publicKeyRaw,...(origin?{aud:origin+'/mcp'}:{}),iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const message='uor1.'+claim;
  return message+'.'+crypto.sign(null,Buffer.from(message),privateKey).toString('base64url');
};
const evidence=option('browser-evidence');
if(flag('browser-evidence')){
  assert.ok(evidence&&option('installation')&&option('image')&&option('origin')&&!flag('local')&&!flag('prepare'),
    'Browser capture requires --origin, --installation, --image and a new --browser-evidence directory');
  assert.ok(!fs.existsSync(evidence),'Use a new evidence directory');
}
if(flag('image'))assert.ok(option('image'),'Missing --image path');
const childRaw=fs.readFileSync(option('image')??new URL('../build/handoff-files-child.json',import.meta.url));
const childBundle=JSON.parse(childRaw);
const oauthModel=JSON.parse(childBundle.assets['/artifacts/oauth-protocol-model.json'].bodyText);
const providerPolicy=oauthModel.externalIdentityProviders?.find(row=>row.issuer===googleIssuer);
assert.ok(providerPolicy&&Array.isArray(providerPolicy.clientIds),'Google provider policy missing');
const acceptedAudiences=providerPolicy.clientIds;
const privateFile=file=>{
  assert.ok(file,'Missing private file path');
  const stat=fs.statSync(file);
  assert.equal(stat.mode&0o077,0,'Private file must not be accessible to group or others: '+file);
  return fs.readFileSync(file,'utf8').trim();
};
const writePrivate=(file,text,overwrite=false)=>{
  if(!overwrite){
    fs.writeFileSync(file,text,{mode:0o600,flag:'wx'});
    return;
  }
  fs.writeFileSync(file,text,{mode:0o600});
  fs.chmodSync(file,0o600);
};
const tokenClaims=(token,label)=>{
  const parts=String(token??'').trim().split('.');
  assert.equal(parts.length,3,label+' is not a compact JWT');
  let claims;
  try{claims=JSON.parse(Buffer.from(parts[1],'base64url').toString('utf8'));}
  catch{throw Error(label+' payload is not JSON');}
  assert.ok(claims&&typeof claims==='object'&&!Array.isArray(claims),label+' payload is not an object');
  return claims;
};
const checkProviderClaims=(claims,{label,nonce})=>{
  assert.equal(claims.iss,googleIssuer,label+' issuer is not Google');
  assert.ok(typeof claims.aud==='string'&&acceptedAudiences.includes(claims.aud),
    label+' audience is not registered for this Prism Console');
  assert.ok(typeof claims.sub==='string'&&claims.sub.length>0,label+' subject is missing');
  assert.ok(typeof claims.email==='string'&&claims.email.length>0,label+' verified email is missing');
  assert.ok(claims.email_verified===true||claims.email_verified==='true',label+' email is not verified');
  assert.ok(Number.isFinite(Number(claims.exp))&&Number(claims.exp)>Math.floor(Date.now()/1000),label+' is expired');
  if(nonce!==undefined)assert.ok(claims.nonce===nonce,label+' nonce does not bind the Prism account and key');
};

if(flag('preflight')){
  assert.ok(!flag('loopback-port')&&!flag('loopback-cert'),'Temporary TLS is checked during the hosted run');
  if(flag('operator-root')||flag('workspace')){
    assert.ok(option('operator-root')&&option('workspace')&&option('image')&&process.env.PRISM_OPERATOR_CONFIG,
      'Operator preflight needs a private workspace, operator root, config and reviewed image');
    assert.ok(['origin','candidate','ledger','installation','local'].every(k=>!flag(k)),'Do not override operator pins');
    try{
      const {pathToFileURL}=await import('node:url');
      const load=file=>import(pathToFileURL(path.resolve(file)));
      const {checkHolderRoute}=await load(path.join(option('operator-root'),'publisher/holder-preflight.mjs'));
      const {default:config}=await load(process.env.PRISM_OPERATOR_CONFIG);
      await checkHolderRoute(path.resolve(option('workspace')),config,childRaw,
        target=>providerTarget({...target,send:network}));
    }catch{
      throw Error('Operator preflight failed. Check the active installation, signed handoff, HTTPS route and pins privately.');
    }
  }else await providerTarget({origin:option('origin'),candidate:option('candidate'),ledger:option('ledger'),bytes:childRaw,send:network});
  console.log('Account page, MCP installation, ledger and invalid bearer refusal checked. No account or provider credentials used.');
  process.exit(0);
}
const preparePath=option('prepare');
if(preparePath){
  const handle=option('handle')??'j32-h-'+crypto.randomBytes(4).toString('hex');
  assert.match(handle,/^[a-z][a-z0-9-]{2,31}$/,'Handle does not match the account handle syntax');
  const {publicKey,privateKey}=crypto.generateKeyPairSync('ed25519');
  const publicKeyRaw=publicKey.export({format:'jwk'}).x;
  const subject='uor://'+handle;
  const nonce=sha256Hex(Buffer.from(providerPolicy.bindingNoncePrefix+subject+':'+publicKeyRaw));
  const state={
    type:'prism.provider-link.hosted-state.v1',
    handle,subject,publicKeyRaw,
    privateKeyPkcs8:privateKey.export({format:'der',type:'pkcs8'}).toString('base64'),
    nonce,bundleSha256:sha256(childRaw),enrolled:false,createdAt:new Date().toISOString()
  };
  writePrivate(preparePath,JSON.stringify(state,null,2)+'\n');
  console.log(JSON.stringify({
    type:'prism.provider-link.prepare.v1',state:path.resolve(preparePath),
    handle,subject,publicKeyRaw,nonce,issuer:googleIssuer,
    acceptedAudiences,
    next:'Obtain two distinct real Google id_tokens for the same Google account using the openid email scope (iss, aud, sub, email, email_verified, exp and nonce claims). The first must carry nonce above. Keep the token files private (chmod 600).'
  },null,2));
  process.exit(0);
}

const statePath=option('state');
const linkToken=option('link-token')?privateFile(option('link-token')):null;
const freshToken=option('fresh-token')?privateFile(option('fresh-token')):null;
assert.ok(statePath&&linkToken&&freshToken,
  'Usage: --prepare <private-state.json>, or --state <state.json> --local|--origin <url> --link-token <file> --fresh-token <file>');
const state=JSON.parse(privateFile(statePath));
assert.equal(state.type,'prism.provider-link.hosted-state.v1');
if(state.bundleSha256||option('image'))assert.equal(state.bundleSha256,sha256(childRaw),'Prepare and run with the same reviewed bundle');
assert.equal(state.subject,'uor://'+state.handle);
assert.equal(state.nonce,sha256Hex(Buffer.from(providerPolicy.bindingNoncePrefix+state.subject+':'+state.publicKeyRaw)));
const privateKey=crypto.createPrivateKey({key:Buffer.from(state.privateKeyPkcs8,'base64'),format:'der',type:'pkcs8'});
const publicFromKey=crypto.createPublicKey(privateKey).export({format:'jwk'}).x;
assert.equal(publicFromKey,state.publicKeyRaw,'State public key does not match private key');
const linkClaims=tokenClaims(linkToken,'Link token');
checkProviderClaims(linkClaims,{label:'Link token',nonce:state.nonce});
const freshClaims=tokenClaims(freshToken,'Fresh token');
checkProviderClaims(freshClaims,{label:'Fresh token'});
assert.ok(freshClaims.sub===linkClaims.sub,'Fresh token is for another Google subject');
assert.ok(freshClaims.email===linkClaims.email,'Fresh token is for another verified Google email');
assert.ok(freshToken!==linkToken,'Fresh sign-in must use a new provider proof');
const initialProof=providerProofDigest(linkToken),freshProof=providerProofDigest(freshToken);
assert.notEqual(initialProof,freshProof);

const local=flag('local');
const originOption=option('origin');
assert.ok(local!==Boolean(originOption),'Choose either --local or --origin <url>');
let origin,scope,mode,expectedLedger,candidateSha256,ledgerReport,localRuntime=null;
const opened=[];
let server=null,capture,store;
const seen={checked:0,off:0};
const observeHeaders=headers=>{
  seen.checked++;
  if(headers.get('x-prism-ledger')!==expectedLedger||(!local&&headers.get('x-prism-installation')!==candidateSha256))seen.off++;
};
try{
  if(local){
    const localLedgerId=sha256('prism.provider-link.local-ledger.v1');
    expectedLedger=localLedgerId;
    scope='isolated-local-live-provider';
    mode='local-http-server';
    candidateSha256=sha256(childRaw);
    ledgerReport={kind:'local-in-memory',ledgerSha256:localLedgerId};
    const rekorDb=new Map(),rekorIdx=new Map();
    let nextLogIndex=4456000000,tokeninfoRequests=0;
    const {loadHost,fixtureDirectory}=await import('./runtime.mjs');
    globalThis.fetch=async (input,init={})=>{
      const uStr=String(input);
      if(uStr.startsWith('https://oauth2.googleapis.com/tokeninfo?id_token=')){
        tokeninfoRequests++;
        try{return await network(input,init)}
        catch{throw Error('Live tokeninfo verification request failed')}
      }
      if(uStr.startsWith('https://rekor.sigstore.dev/api/v1/index/retrieve')){
        const body=JSON.parse(init.body||'{}');
        return new Response(JSON.stringify(rekorIdx.get(body.hash)||[]),{status:200,headers:{'content-type':'application/json'}});
      }
      if(uStr.startsWith('https://rekor.sigstore.dev/api/v1/log/entries/retrieve')){
        const body=JSON.parse(init.body||'{}');
        const rows=(body.entryUUIDs||[]).filter(uuid=>rekorDb.has(uuid)).map(uuid=>({[uuid]:rekorDb.get(uuid)}));
        return new Response(JSON.stringify(rows),{status:200,headers:{'content-type':'application/json'}});
      }
      if(uStr==='https://rekor.sigstore.dev/api/v1/log/entries'&&init.method==='POST'){
        const bodyObj=JSON.parse(init.body||'{}');
        const statement=JSON.parse(Buffer.from(Buffer.from(bodyObj.spec.content.envelope.payload,'base64').toString('utf8'),'base64').toString('utf8'));
        const statementText=JSON.stringify(statement);
        const uuid='3f28651b144fe93c'+sha256(statementText);
        const entry={logIndex:nextLogIndex++,integratedTime:Math.floor(Date.now()/1000),
          body:Buffer.from(JSON.stringify(bodyObj)).toString('base64'),
          attestation:{data:Buffer.from(statementText).toString('base64')}};
        rekorDb.set(uuid,entry);
        for(const subject of statement.subject||[]){
          const digest=subject?.digest?.sha256;
          if(!digest)continue;
          const tag='sha256:'+digest;
          const ids=rekorIdx.get(tag)||[];
          if(!ids.includes(uuid))ids.push(uuid);
          rekorIdx.set(tag,ids);
        }
        return new Response(JSON.stringify({[uuid]:entry}),{status:201,headers:{'content-type':'application/json'}});
      }
      throw Error('Unexpected network request in isolated environment');
    };
    const host=await loadHost(childBundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
    const decoded=await host.decodeKernelBundle(childBundle,null,childBundle.manifest.sha256,0,new Set(),'fixture');
    const kernel={publisherDirectory:fixtureDirectory(),...decoded,
      compiled:await host.compileKernel(decoded.wasmBytes),chunkManifest:new Map(),trustedKeys:new Set()};
    server=http.createServer(async (request,response)=>{
      try{
        const url=new URL(request.url,'https://prism.uor.foundation');
        if(url.pathname==='/mcp'||url.pathname==='/graphql'){
          const chunks=[];
          for await(const chunk of request)chunks.push(chunk);
          const headers=new Headers(Object.entries(request.headers)
            .filter(([name])=>!['host','connection','content-length'].includes(name)));
          const init={method:request.method,headers};
          if(chunks.length)init.body=Buffer.concat(chunks);
          const reply=await host.runKernelRequest(kernel,null,new Request(url,init),url);
          response.writeHead(reply.status,{
            'content-type':reply.headers.get('content-type')??'application/json',
            'x-prism-ledger':localLedgerId
          });
          return response.end(Buffer.from(await reply.arrayBuffer()));
        }
        const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
        if(!asset){response.writeHead(404);return response.end('{}');}
        response.writeHead(200,{'content-type':asset.contentType});
        response.end(Buffer.from(asset.body));
      }catch{
        response.writeHead(500,{'content-type':'text/plain'});
        response.end('Isolated worker error');
      }
    });
    await new Promise(done=>server.listen(0,'127.0.0.1',done));
    origin='http://127.0.0.1:'+server.address().port;
    localRuntime={tokeninfoRequests:()=>tokeninfoRequests};
  }else{
    const parsed=new URL(originOption);
    const loopback=['127.0.0.1','localhost','[::1]'].includes(parsed.hostname);
    assert.ok(parsed.protocol==='https:'||(parsed.protocol==='http:'&&loopback),'Origin must use https or a loopback address');
    origin=parsed.origin;
    mode='supplied-origin';
    const installationPath=option('installation');
    if(installationPath){
      const verified=JSON.parse(fs.readFileSync(installationPath,'utf8'));
      assert.match(String(verified.imageSha256),/^[a-f0-9]{64}$/,'Verified image digest missing');
      assert.match(String(verified.receiptSha256),/^[a-f0-9]{64}$/,'Verified receipt digest missing');
      const ledger=verified.ledger;
      assert.equal(ledger?.kind,'publisher-testnet','Verified publisher ledger identity missing');
      assert.equal(ledger.publisher,'uor://uor.foundation');
      assert.match(String(ledger.installationSha256),/^[a-f0-9]{64}$/);
      assert.match(String(ledger.ledgerSha256),/^[a-f0-9]{64}$/);
      assert.equal(ledger.installationSha256,verified.receiptSha256,'Ledger identity names another receipt');
      assert.notEqual(ledger.installationSha256,ledger.ledgerSha256);
      if(option('candidate'))assert.equal(option('candidate'),verified.imageSha256,'Candidate differs from verified image');
      if(verified.origin!==undefined)assert.equal(verified.origin,origin,'Different installation origin');
      if(option('image'))assert.equal(sha256(childRaw),verified.imageSha256,'Different installation image');
      if(evidence){
        const {providerBrowser}=await import('./provider-browser.mjs');
        const {createEvidenceStore}=await import('../verifier/browser-capture.mjs');
        capture=providerBrowser({installation:verified,origin,bytes:childRaw});
        store=createEvidenceStore(evidence,{checkoutRoot:path.resolve(import.meta.dirname,'../../..'),
          forbid:[linkToken,freshToken,state.subject,state.publicKeyRaw,state.privateKeyPkcs8,linkClaims.email]});
      }
      candidateSha256=verified.imageSha256;
      expectedLedger=ledger.ledgerSha256;
      ledgerReport={...ledger};
      scope='publisher-testnet';
    }else{
      candidateSha256=option('candidate');
      expectedLedger=option('ledger');
      assert.match(String(candidateSha256),/^[a-f0-9]{64}$/,'Supply --candidate <sha256> or --installation <verified.json>');
      assert.match(String(expectedLedger),/^[a-f0-9]{64}$/,'Supply --ledger <sha256> for the isolated origin');
      ledgerReport={kind:'isolated-ledger',ledgerSha256:expectedLedger};
      scope='isolated-live-provider';
    }
  }
  let transport;
  if(flag('loopback-port')||flag('loopback-cert')){
    assert.ok(capture&&!local,'Temporary HTTPS requires a verified installation and browser capture');
    const {loopback}=await import('./provider-loopback.mjs');
    transport=loopback(origin,Number(option('loopback-port')),option('loopback-cert'),candidateSha256);
    const probe=await transport.post(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})});
    assert.equal(probe.status,200);
    assert.equal(probe.headers.get('x-prism-ledger'),expectedLedger);
    assert.equal(probe.headers.get('x-prism-installation'),candidateSha256);
    assert.ok((await probe.json()).result.tools.length);
  }
  if(!local)await providerTarget({origin:originOption,candidate:candidateSha256,ledger:expectedLedger,bytes:childRaw,send:transport?.send??network});
  const api=async (name,args,headers={})=>{
    const response=await (transport?.post??network)(origin+'/mcp',{method:'POST',redirect:'error',cache:'no-store',
      headers:{'content-type':'application/json',accept:'application/json, text/event-stream',...headers},
      body:JSON.stringify({jsonrpc:'2.0',id:crypto.randomUUID(),method:'tools/call',params:{name,arguments:args}})});
    observeHeaders(response.headers);
    assert.equal(seen.off,0,'Installation or ledger changed');
    const text=await response.text();let json=null;try{json=JSON.parse(text);}catch{}
    return {status:response.status,json,sc:json?.result?.structuredContent??json};
  };
  const gql=(query,variables={},headers={})=>api('execute_graphql',{query,variables},headers);
  const who=token=>api('who_am_i',{}, {authorization:'Bearer '+token});
  const readAccount=async token=>{
    const reply=await gql('{ userAccount }',{}, {authorization:'Bearer '+token});
    assert.ok(reply.sc?.data?.userAccount,'Account readback failed');
    return reply.sc.data.userAccount;
  };
  const ownerToken=bearerToken(local?null:origin,state.subject,state.publicKeyRaw,privateKey);
  if(!state.enrolled){
    const prepared=await gql('query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',
      {h:state.handle,pk:state.publicKeyRaw});
    const statement=prepared.sc?.data?.prepareAccountEnrollmentStatement;
    assert.ok(statement?.paeBase64,'Enrollment was not prepared: '+JSON.stringify(prepared.sc?.errors??prepared.status));
    const envelope={payloadType:statement.payloadType,payloadBase64:statement.payloadBase64,
      signatureBase64:crypto.sign(null,Buffer.from(statement.paeBase64,'base64'),privateKey).toString('base64'),
      publicKeyRaw:state.publicKeyRaw};
    const registered=await gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d:envelope});
    const result=registered.sc?.data?.registerUserAccount;
    assert.equal(result?.enrolled,true,'Enrollment was refused: '+JSON.stringify(registered.sc?.errors??registered.status));
    assert.equal(result.subject,state.subject);
    assert.equal(result.publicKeyRaw,state.publicKeyRaw);
    state.enrolled=true;
    writePrivate(statePath,JSON.stringify(state,null,2)+'\n',true);
  }
  const enrolledAccount=await readAccount(ownerToken);
  assert.equal(enrolledAccount?.handle,state.handle,'Enrolled handle differs from the prepared state');
  assert.equal(enrolledAccount?.account?.publicKeyRaw,state.publicKeyRaw,'Enrolled key differs from the prepared state');
  const openBrowser=async (seed,id)=>{
    const profile=fs.mkdtempSync(path.join(os.tmpdir(),'j32-profile-'));
    const context=await chromium.launchPersistentContext(profile,{headless:true,executablePath:browserPath,
      args:['--no-sandbox',...transport?.args??[]],serviceWorkers:'block'});
    const page=context.pages()[0]??await context.newPage();
    page.setDefaultTimeout(60000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('response',response=>{
      try{
        const url=new URL(response.url());
        if(url.origin===origin&&(url.pathname==='/mcp'||url.pathname==='/graphql'))
          observeHeaders(new Headers(response.headers()));
      }catch{}
    });
    const entry={profile,context,page,errors};
    opened.push(entry);
    const navigate=async suffix=>{
      const response=await page.goto(origin+suffix);
      assert.ok(response?.ok()&&!response.request().redirectedFrom()&&new URL(page.url()).origin===origin,'Unexpected provider navigation');
      if(!local){
        assert.equal(response.headers()['x-prism-installation'],candidateSha256);
        assert.equal(sha256(await response.body()),sha256(childBundle.assets['/index.html'].bodyText));
      }
      assert.equal(seen.off,0,'Installation or ledger changed');
    };
    if(capture)await capture.attach(page,id);
    if(seed){
      await navigate('/');
      await page.evaluate(async ({privateKeyPkcs8,publicKeyRaw})=>{
        const bytes=value=>Uint8Array.from(atob(value),char=>char.charCodeAt(0));
        const privateKey=await crypto.subtle.importKey('pkcs8',bytes(privateKeyPkcs8).buffer,{name:'Ed25519'},false,['sign']);
        const record={keyPair:{privateKey},publicKeyRaw};
        const db=await new Promise((resolve,reject)=>{
          const request=indexedDB.open('uor-identity-custody-v1',1);
          request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('keys'))request.result.createObjectStore('keys');};
          request.onsuccess=()=>resolve(request.result);
          request.onerror=()=>reject(request.error);
        });
        await new Promise((resolve,reject)=>{
          const tx=db.transaction('keys','readwrite');
          const store=tx.objectStore('keys');
          store.put(record,'vault:'+publicKeyRaw);
          store.put(record,'ed25519-keypair');
          store.put([publicKeyRaw],'vault-index');
          store.put(publicKeyRaw,'active-key-id');
          tx.oncomplete=resolve;
          tx.onerror=()=>reject(tx.error);
        });
        db.close();
      },{privateKeyPkcs8:state.privateKeyPkcs8,publicKeyRaw:state.publicKeyRaw});
      await page.goto('about:blank');
      await navigate('/#account');
      await page.waitForFunction(handle=>document.querySelector('#noti-custody-text')?.textContent.includes(handle),state.handle);
    }else{
      await navigate('/');
    }
    return entry;
  };
  const pageMcp=async (page,token,tool='who_am_i',args={})=>await page.evaluate(async ({token,tool,args})=>{
    const response=await fetch('/mcp',{method:'POST',redirect:'error',cache:'no-store',
      headers:{'content-type':'application/json',accept:'application/json, text/event-stream',
        authorization:'Bearer '+token},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:tool,arguments:args}})});
    const text=await response.text();let json=null;try{json=JSON.parse(text);}catch{}
    return {status:response.status,json,sc:json?.result?.structuredContent??json};
  },{token,tool,args});
  const contactEmail='j32-contact-'+crypto.randomBytes(4).toString('hex')+'@example.invalid';
  const browserDigest={initial:randomDigest(),recovery:randomDigest(),fresh:randomDigest()};
  const linkedSession=randomDigest(),freshSession=randomDigest();
  const initialAttempt=randomDigest(),freshAttempt=randomDigest();
  assert.equal(new Set([browserDigest.initial,browserDigest.recovery,browserDigest.fresh,
    linkedSession,freshSession,initialAttempt,freshAttempt,initialProof,freshProof]).size,9);

  // Original browser: save contact as a typed entry, then link the live proof.
  const first=await openBrowser(true,browserDigest.initial);
  if(capture)await capture.contact(first.page,contactEmail);
  else{
    await first.page.locator('#acct-oidc-email').fill(contactEmail);
    const contactWrite=first.page.waitForResponse(response=>response.url()===origin+'/mcp'&&
      response.request().postData()?.includes('updateUserAccount('));
    await first.page.locator('#acct-oidc-link-btn').click();
    assert.equal((await contactWrite).status(),200);
  }
  await first.page.locator('#acct-providers-list').getByText(/Contact \(unverified\)/).waitFor();
  let account=await readAccount(ownerToken);
  let counts=checkLinkedIdentities({...account.account,onboardingProgress:account.onboardingProgress});
  assert.deepEqual(counts,{verified:0,contacts:1,identitiesLinked:false});
  assert.equal(account.onboardingProgress.contactIdentitiesCount,1);
  assert.equal(account.onboardingProgress.identitiesLinked,false);

  await first.page.locator('#acct-oidc-email').fill(linkClaims.email);
  await first.page.locator('#acct-oidc-idtoken-input').fill(linkToken);
  const linkWrite=first.page.waitForResponse(response=>response.url()===origin+'/mcp'&&
    response.request().postData()?.includes('updateUserAccount('));
  await first.page.locator('#acct-oidc-link-btn').click();
  assert.equal((await linkWrite).status(),200);
  await first.page.locator('#acct-providers-list').getByText(/Verified ×/).waitFor();
  await first.page.locator('#acct-providers-list').getByText(/Contact \(unverified\)/).waitFor();
  account=await readAccount(ownerToken);
  counts=checkLinkedIdentities({...account.account,onboardingProgress:account.onboardingProgress});
  assert.deepEqual(counts,{verified:1,contacts:1,identitiesLinked:true});
  const verifiedRow=account.account.linkedIdentities.find(row=>row.verified===true);
  assert.equal(verifiedRow.issuer,googleIssuer);
  assert.ok(verifiedRow.subject===linkClaims.sub,'Linked subject differs from the provider proof');
  assert.ok(verifiedRow.email===linkClaims.email,'Linked email differs from the verified proof email');
  assert.equal(verifiedRow.assurance,'openid.oidc-core-1.0:id_token');
  assert.equal(account.onboardingProgress.verifiedIdentitiesCount,1);
  assert.equal(account.onboardingProgress.contactIdentitiesCount,1);
  const loginLookup=await pageMcp(first.page,linkToken);
  assert.equal(loginLookup.status,200);
  assert.equal(loginLookup.sc?.authenticated,true);
  assert.equal(loginLookup.sc?.uri,state.subject);
  assert.equal(loginLookup.sc?.authMethod,'oidc-federated');
  assert.equal(loginLookup.sc?.oidcIssuer,googleIssuer);

  // Separate clean browser recovers the same verified identity and contact.
  const second=await openBrowser(true,browserDigest.recovery);
  await second.page.locator('#acct-providers-list').getByText(/Verified ×/).waitFor();
  await second.page.locator('#acct-providers-list').getByText(/Contact \(unverified\)/).waitFor();
  const recovered=await readAccount(ownerToken);
  assert.deepEqual(checkLinkedIdentities({...recovered.account,onboardingProgress:recovered.onboardingProgress}),
    {verified:1,contacts:1,identitiesLinked:true});
  const recoveredRow=recovered.account.linkedIdentities.find(row=>row.verified===true);
  assert.equal(recoveredRow.issuer,googleIssuer);
  assert.ok(recoveredRow.subject===linkClaims.sub,'Recovered subject differs from the verified identity');
  assert.ok(recoveredRow.email===linkClaims.email,'Recovered email differs from the verified contact');

  // Unlink in the second browser; typed contact and owner custody remain.
  const unlinkWrite=second.page.waitForResponse(response=>response.url()===origin+'/mcp'&&
    response.request().postData()?.includes('updateUserAccount('));
  await second.page.locator('#acct-providers-list button').filter({hasText:'Verified ×'}).click();
  assert.equal((await unlinkWrite).status(),200);
  await second.page.waitForFunction(()=>![...document.querySelectorAll('#acct-providers-list button')]
    .some(button=>button.textContent.includes('Verified ×')));
  await second.page.waitForFunction(handle=>document.querySelector('#noti-custody-text')?.textContent.includes(handle),state.handle);
  const unlinked=await readAccount(ownerToken);
  assert.deepEqual(checkLinkedIdentities({...unlinked.account,onboardingProgress:unlinked.onboardingProgress}),
    {verified:0,contacts:1,identitiesLinked:false});
  assert.ok(!unlinked.account.linkedIdentities.some(row=>row.subject===linkClaims.sub));
  const ownerStill=await who(ownerToken);
  assert.equal(ownerStill.status,200);
  assert.equal(ownerStill.sc?.authenticated,true);
  assert.equal(ownerStill.sc?.uri,state.subject);

  // Existing MCP session on the original provider proof is denied immediately.
  const revoked=await pageMcp(first.page,linkToken);
  assert.equal(revoked.status,401);
  assert.match(JSON.stringify(revoked.json),new RegExp(rejectReason));
  // A fresh provider sign-in using a new proof in a third browser is denied too.
  const third=await openBrowser(false,browserDigest.fresh);
  const fresh=await pageMcp(third.page,freshToken);
  assert.equal(fresh.status,401);
  assert.match(JSON.stringify(fresh.json),new RegExp(rejectReason));
  const finalAccount=await readAccount(ownerToken);
  assert.deepEqual(checkLinkedIdentities({...finalAccount.account,onboardingProgress:finalAccount.onboardingProgress}),
    {verified:0,contacts:1,identitiesLinked:false});
  for(const browser of opened)assert.deepEqual(browser.errors,[],'Browser page error');

  const ownerDigest=subjectDigest(state.subject),providerSubject=subjectDigest(linkClaims.sub);
  const contactDigest=emailDigest(contactEmail),verifiedEmailDigest=emailDigest(linkClaims.email);
  const base={ledgerHeader:expectedLedger,issuer:googleIssuer,providerSubject,owner:ownerDigest};
  const initial={...base,session:linkedSession,attempt:initialAttempt,proof:initialProof};
  const denied={status:401,reason:rejectReason};
  const events=[
    sealProviderEvent({...initial,action:'provider-login',browser:browserDigest.initial,status:200}),
    sealProviderEvent({...base,action:'recover',browser:browserDigest.recovery,verified:1,
      unverifiedContact:contactDigest,providerLinked:true}),
    sealProviderEvent({...base,action:'unlink',browser:browserDigest.recovery,verified:0,
      unverifiedContact:contactDigest,providerLinked:false,ownerAuthenticated:true}),
    sealProviderEvent({...initial,action:'existing-mcp',browser:browserDigest.initial,...denied}),
    sealProviderEvent({...base,action:'fresh-login',browser:browserDigest.fresh,session:freshSession,
      attempt:freshAttempt,proof:freshProof,...denied})
  ];
  const environment={mode,candidateSha256,ledger:ledgerReport,
    responsesChecked:seen.checked,responsesOffLedger:seen.off};
  if(localRuntime)environment.tokeninfoRequests=localRuntime.tokeninfoRequests();
  const report={
    type:'prism.provider-link.hosted.v1',
    scope,
    journey:'J-32-onboarding-oidc-link-and-verify',
    issuer:googleIssuer,
    environment,
    facts:{
      provider:'Google',tokenSource:'live',issuerVerified:true,audienceVerified:true,
      subjectVerified:true,nonceVerified:true,unprovedEmailIsContactOnly:true,
      separateBrowserRecovery:true,verifiedIdentitiesBeforeUnlink:1,contactIdentitiesBeforeUnlink:1,
      identitiesLinkedBeforeUnlink:true,verifiedIdentitiesAfterUnlink:0,contactIdentitiesAfterUnlink:1,
      identitiesLinkedAfterUnlink:false,ownerKeyStillAuthenticated:true,
      linkedSession,revokedSession:linkedSession,afterUnlink:revoked.status,
      freshProviderProofDistinct:freshToken!==linkToken&&initialProof!==freshProof,
      freshProviderLoginStatus:fresh.status,existingMcpProviderStatus:revoked.status
    },
    owner:ownerDigest,providerSubject,contact:contactDigest,verifiedEmail:verifiedEmailDigest,
    events,
    redaction:'No provider tokens, bearer tokens, raw provider subjects, email addresses or personal contact data are recorded.'
  };
  checkProviderLinkReport(report);
  if(capture){
    store.addForbidden(contactEmail,ownerToken,...opened.map(b=>b.profile));
    const reviewPin=await capture.finish(report,store);
    console.error('J-32 private browser review SHA-256 '+reviewPin);
  }
  const text=JSON.stringify(report,null,2)+'\n';
  if(option('write')){
    fs.writeFileSync(option('write'),text);
    console.error('J-32 hosted run completed with live provider verification. '+
      seen.checked+' responses checked, '+seen.off+' off ledger, '+events.length+' redacted events.');
  }else{
    process.stdout.write(text);
  }
}finally{
  for(const browser of opened){
    await browser.context.close().catch(()=>{});
    fs.rmSync(browser.profile,{recursive:true,force:true});
  }
  if(server)await new Promise(done=>server.close(done));
}
