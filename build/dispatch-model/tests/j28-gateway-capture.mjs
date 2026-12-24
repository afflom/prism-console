// End-to-end signed-gateway J-28 capture test over testnet.sock.
// Remote MCP calls never pass through the Playwright browser tab.
// Isolated runs always report live ChatGPT consent as incomplete.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs';
import http from 'node:http';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import {
  assertRedacted,
  createSessionRecorder,
  sha,
} from '../verifier/browser-capture.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {createJ28Handoff,deriveJ28Facts} from '../verifier/j28-handoff.mjs';
import {attachRetainedJ28} from './j28-hosted-capture.mjs';
import {browserTransport} from './installed-browser.mjs';

const releaseRoot=process.argv[2];
assert.ok(releaseRoot,'Usage: node tests/j28-gateway-capture.mjs <prism-34-dispatch-model>');
const load34=rel=>import(pathToFileURL(resolve(releaseRoot,rel)));

const {commonSlotRequest}=await load34('verifier/publisher-installation.mjs');
const {discoveryForHandoff}=await load34('verifier/installation-discovery.mjs');
const {reconstructParent151}=await load34('verifier/publisher-rehearsal.mjs');
const {packageCommon}=await load34('bootstrap/package-common.mjs');
const {materializedOperator}=await load34('publisher/adapter.mjs');
const {createWorkspace,recoverWorkspace,startWorkspace}=await load34('publisher/on-demand.mjs');
const {exportInstallation,readInstallation}=await load34('publisher/export-installation.mjs');
const {disposableIssuer}=await load34('tests/disposable-issuer.mjs');
const {fixtureDirectory}=await load34('tests/runtime.mjs');

const J28_ID='J-28-multi-account-oidc-and-chatgpt-mcp-auth';
const CONSENT_SHA256='505676f6b7196727afaf77a95b1e2d3049370a31a2ae2d62794dd8852603620e';
const bundleFlag=process.argv.indexOf('--bundle');
const bundlePath=bundleFlag>=0
  ?resolve(process.argv[bundleFlag+1])
  :[resolve(releaseRoot,'build/consent-inventory.json'),resolve(releaseRoot,'build/peer-inventory.json'),resolve(releaseRoot,'build/inventory-browser.json')].find(p=>existsSync(p));
assert.ok(bundlePath&&existsSync(bundlePath),'Missing candidate bundle');
const bytes=readFileSync(bundlePath),imageSha256=sha(bytes);
const archive=reconstructParent151();
const {model,keys}=await disposableIssuer(),{origin}=model,modelBytes=Buffer.from(JSON.stringify(model));
const modelSha256=sha(modelBytes);
const oauthKeys={keys:[{...generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}),kid:'fixture-mcp',alg:'EdDSA',use:'sig'}]};
const spec=commonSlotRequest(bytes,modelBytes,oauthKeys,{imageSha256,modelSha256},archive);
const requestSha256=sha(canonical(spec));
const authorization={
  origin,
  clientId:origin+'/oauth/client-metadata.json',
  resource:origin+'/mcp',
  redirectUri:origin+'/oauth/callback',
  key:oauthKeys.keys[0],
};

function makeActor(handle){
  const pair=generateKeyPairSync('ed25519');
  const publicKeyRaw=pair.publicKey.export({format:'jwk'}).x;
  const subject='uor://'+handle;
  const bearer=()=>{
    const msg='uor1.'+Buffer.from(JSON.stringify({
      sub:subject,publicKeyRaw,aud:origin+'/mcp',iat:Math.floor(Date.now()/1000),jti:randomBytes(8).toString('hex'),
    })).toString('base64url');
    return 'Bearer '+msg+'.'+sign(null,Buffer.from(msg),pair.privateKey).toString('base64url');
  };
  return {handle,subject,publicKeyRaw,pair,bearer};
}

function sendSocket(socketPath,host,method,path,headers,body){
  return new Promise((resolveReq,rejectReq)=>{
    const payload=body==null?null:Buffer.from(body);
    const req=http.request({
      socketPath,method,path,
      headers:{host,...headers,...(payload?{'content-length':payload.length}:{})},
    },res=>{
      const chunks=[];
      res.on('data',c=>chunks.push(c));
      res.on('end',()=>resolveReq({
        status:res.statusCode,
        headers:new Headers(Object.entries(res.headers).flatMap(([k,v])=>Array.isArray(v)?v.map(x=>[k,x]):v===undefined?[]:[[k,String(v)]])),
        body:Buffer.concat(chunks),
      }));
    });
    req.on('error',rejectReq);
    if(payload)req.write(payload);
    req.end();
  });
}

const dir=mkdtempSync(join(tmpdir(),'j28-gateway-'));
const packageDirectory=join(dir,'package'),workspace=join(dir,'workspace');
const outDir=join(dir,'j28-part'),pkceOutDir=join(dir,'j28-pkce-part'),exportDir=join(dir,'exported');
mkdirSync(outDir,{mode:0o700});
mkdirSync(pkceOutDir,{mode:0o700});
let running;
let handoff=null;
let pkceHandoff=null;
let activeHandoff=null;
const observedRawExchanges=[];
try{
  const review=packageCommon(packageDirectory,bytes,modelBytes,oauthKeys,{imageSha256,modelSha256,requestSha256});
  const pins=createWorkspace(workspace,{packageDirectory,review});
  const authKey=generateKeyPairSync('ed25519');
  const one=makeActor('j28-holder-one'),two=makeActor('j28-holder-two');
  const directory=fixtureDirectory(
    {subject:one.subject,publicKey:{raw:one.publicKeyRaw},role:'contributor'},
    {subject:two.subject,publicKey:{raw:two.publicKeyRaw},role:'contributor'},
  );
  const modelPath=join(dir,'model.json');
  const oauthPath=join(dir,'oauth-jwks.json');
  writeFileSync(modelPath,modelBytes,{mode:0o600});
  writeFileSync(oauthPath,JSON.stringify(oauthKeys),{mode:0o600});
  let reviewEnv,resuming=false;
  const config={
    async attach(){
      // The first activation has no signed receipt. Keep the holder route closed.
      if(!resuming)return;
      const read=readInstallation(workspace,config);
      exportInstallation(workspace,config,exportDir);
      reviewEnv={
        PRISM_TESTNET_IMAGE:bundlePath,
        PRISM_TESTNET_MODEL:modelPath,
        PRISM_OAUTH_JWKS:oauthPath,
        PRISM_IMAGE_PIN:imageSha256,
        PRISM_MODEL_PIN:modelSha256,
        PRISM_REQUEST_PIN:requestSha256,
        PRISM_RECEIPT_PIN:read.installed.receiptSha256,
        PRISM_PACKAGE_DIR:packageDirectory,
        PRISM_PACKAGE_PIN:review.packageManifestSha256,
        PRISM_SLOT_PIN:read.installed.slotSha256,
      };
      handoff=await attachRetainedJ28({bridgeRoot:releaseRoot,installationDir:exportDir,
        receiptBytes:readFileSync(join(exportDir,'receipt.json')),env:reviewEnv,outDir});
      activeHandoff=handoff;
    },
    packageDirectory,review,modelBytes,oauthKeys,
    authorizationKey:authKey.publicKey.export({format:'jwk'}),
    authorize:message=>sign(null,message,authKey.privateKey).toString('base64url'),
    onExchange:async(req,res)=>{
      observedRawExchanges.push({method:req.method,status:res.status});
      if(activeHandoff)await activeHandoff.onExchange(req,res);
    },
    bindings:p=>({database:join(workspace,'ledger.sqlite'),openid:{keys},directory,authorization}),
  };
  const op=materializedOperator(workspace,config);
  await op.activate(pins,packageDirectory);
  await recoverWorkspace(workspace,op);
  assert.equal(activeHandoff,null);
  resuming=true;
  running=await startWorkspace(workspace,op);
  const sockPath=join(workspace,'testnet.sock');
  const hostHeader=new URL(origin).host;
  const read=readInstallation(workspace,config);
  const installation=discoveryForHandoff(bytes,read.installed,config);
  const transport=browserTransport({origin,installation,gateway:req=>running.route.fetch(req)});
  assert.ok(handoff&&activeHandoff===handoff);
  assert.equal(reviewEnv.PRISM_RECEIPT_PIN,read.installed.receiptSha256);
  const {sessionRec,readbackRec}=handoff;

  const mcpPost=async(bearer,tool,args={})=>{
    const headers={'content-type':'application/json',...(bearer?{authorization:bearer}:{})};
    const body=JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:tool,arguments:args}});
    return sendSocket(sockPath,hostHeader,'POST','/mcp',headers,body);
  };
  // Negative controls: anonymous 200 and invalid-bearer 401 over testnet.sock are never tapped.
  const anonRes=await mcpPost(null,'who_am_i');
  assert.equal(anonRes.status,200);
  assert.equal(JSON.parse(anonRes.body).result.structuredContent.authenticated,false);
  assert.equal((await mcpPost('Bearer invalid','execute_graphql',{query:'{ userAgents }'})).status,401);
  assert.equal(observedRawExchanges.length,0);

  // Action session: browser handles #account link button & /oauth/authorize#ksel ONLY.
  // Remote MCP client calls arrive directly over testnet.sock.
  let engine;
  let kselPopulated=false;
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
  try{
    const ctx=await browser.newContext({serviceWorkers:'block'});
    engine='Chromium '+browser.version();
    try{
      const page=await ctx.newPage();
      await ctx.route('**/*',r=>transport.route(r));
      await handoff.attachActionPage(page);
      await page.goto(origin+'/#account');
      // Seed disposable vault key so /oauth/authorize can attempt key listing.
      await page.evaluate(async({jwk,holderSubject})=>{
        const publicKeyRaw=jwk.x;
        const keyPair={
          privateKey:await crypto.subtle.importKey('jwk',jwk,'Ed25519',false,['sign']),
          publicKey:await crypto.subtle.importKey('jwk',{kty:'OKP',crv:'Ed25519',x:jwk.x},'Ed25519',true,['verify']),
        };
        const db=await new Promise((res,rej)=>{
          const r=indexedDB.open('uor-identity-custody-v1',1);
          r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('keys'))r.result.createObjectStore('keys')};
          r.onsuccess=()=>res(r.result);
          r.onerror=rej;
        });
        try{
          const tx=db.transaction('keys','readwrite'),keysStore=tx.objectStore('keys');
          keysStore.put({keyPair,publicKeyRaw},'vault:'+publicKeyRaw);
          keysStore.put([publicKeyRaw],'vault-index');
          keysStore.put({certificate:{subject:holderSubject,publicKey:{raw:publicKeyRaw}}},'vault-issuance:'+publicKeyRaw);
          await new Promise((res,rej)=>{tx.oncomplete=res;tx.onerror=rej});
        }finally{db.close()}
      },{jwk:one.pair.privateKey.export({format:'jwk'}),holderSubject:one.subject});
      await page.locator('#acct-oidc-link-btn').click();
      await sessionRec.flush();
      assert.equal(sessionRec.evidenceForStep('#account#acct-oidc-link-btn')?.event,'click');

      const challenge=createHash('sha256').update(randomBytes(48).toString('base64url')).digest('base64url');
      const authQuery=new URLSearchParams({
        response_type:'code',code_challenge_method:'S256',code_challenge:challenge,
        client_id:authorization.clientId,redirect_uri:authorization.redirectUri,
        resource:authorization.resource,scope:'uor:read',state:'j28-state',
      });
      await page.goto(origin+'/oauth/authorize?'+authQuery.toString());
      await page.locator('select#ksel').waitFor({state:'visible'});
      await page.waitForFunction(()=>{
        const hasOption=Array.from(document.querySelectorAll('select#ksel option')).some(o=>!o.disabled&&o.value.trim());
        const status=document.querySelector('output[role="status"]')?.textContent??'';
        return hasOption||(status.length>0&&!status.includes('Checking accounts'));
      });
      kselPopulated=await page.locator('select#ksel').evaluate(el=>Array.from(el.options).some(o=>!o.disabled&&o.value.trim()));
      if(imageSha256===CONSENT_SHA256)assert.equal(kselPopulated,true,'consent-inventory must populate select#ksel');
      if(kselPopulated){
        await handoff.observeAuthorizeSelector(page);
      }else{
        // On f2d080a8/ffe562d1, edgeHost[2] runConsentDialog signs an unaudienced
        // Bearer uor1. token for POST /graphql, which checkInstallationBearer refuses (401).
        await assert.rejects(handoff.observeAuthorizeSelector(page));
      }
      // Browser tab made zero /mcp#who_am_i or /mcp#prismSummaries calls.
      assert.equal(sessionRec.evidenceForStep('/mcp#who_am_i'),null);
      assert.equal(sessionRec.evidenceForStep('/mcp#prismSummaries'),null);
    }finally{await ctx.close()}
  }finally{await browser.close()}

  // Remote client calls arrive directly over testnet.sock (not through Playwright).
  const tok1a=one.bearer(),tok1b=one.bearer(),tok2a=two.bearer();
  const res1aWho=await mcpPost(tok1a,'who_am_i');
  const res1aSum=await mcpPost(tok1a,'execute_graphql',{query:'query { prismSummaries }'});
  assert.equal(res1aWho.status,200);
  assert.equal(res1aSum.status,200);
  assert.equal(sessionRec.evidenceForStep('/mcp#who_am_i'),null,'Single subject must not complete J-28');

  // Second token for the SAME subject must still be incomplete.
  assert.equal((await mcpPost(tok1b,'who_am_i')).status,200);
  assert.equal((await mcpPost(tok1b,'execute_graphql',{query:'query { prismSummaries }'})).status,200);
  assert.equal(sessionRec.evidenceForStep('/mcp#who_am_i'),null,'Same subject with second token must not complete J-28');

  // Distinct second subject completes the action session.
  assert.equal((await mcpPost(tok2a,'who_am_i')).status,200);
  assert.equal((await mcpPost(tok2a,'execute_graphql',{query:'query { prismSummaries }'})).status,200);
  const actionPairs=sessionRec.evidenceForStep('/mcp#who_am_i')?.pairs;
  assert.deepEqual(actionPairs.map(p=>p.subjectSha256),[sha(one.subject),sha(two.subject)]);
  assert.deepEqual(actionPairs,sessionRec.evidenceForStep('/mcp#prismSummaries')?.pairs);

  // Tampered x-prism-installation / x-prism-ledger controls on a fresh recorder.
  const badInstRec=createSessionRecorder({bundleBytes:bytes,ledger:installation.ledger});
  await badInstRec.observeExchange(
    {url:origin+'/mcp',method:'POST',headers:{authorization:one.bearer(),'content-type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'who_am_i',arguments:{}}})},
    new Response(res1aWho.body,{status:200,headers:{'content-type':'application/json','x-prism-ledger':pins.ledgerSha256,'x-prism-installation':sha('wrong')}}),
    origin,
  );
  assert.equal(badInstRec.responsesOffLedger,1);
  assert.ok(badInstRec.ledgerError);

  // Clean readback session: switch handoff phase (cannot revert), two fresh tokens over testnet.sock.
  handoff.beginReadback();
  const tok1r=one.bearer(),tok2r=two.bearer();
  assert.equal((await mcpPost(tok1r,'who_am_i')).status,200);
  assert.equal((await mcpPost(tok1r,'execute_graphql',{query:'query { prismSummaries }'})).status,200);
  assert.equal(readbackRec.evidenceForStep('/mcp#who_am_i'),null,'Single readback subject must not complete J-28');
  assert.equal((await mcpPost(tok2r,'who_am_i')).status,200);
  assert.equal((await mcpPost(tok2r,'execute_graphql',{query:'query { prismSummaries }'})).status,200);

  // Verify zero raw bearer tokens or subject URIs anywhere in captured step objects.
  const forbidden=[tok1a,tok1b,tok2a,tok1r,tok2r,one.subject,two.subject,one.handle,two.handle];
  const checkClean=encoded=>{
    const text=encoded.toString('utf8');
    assertRedacted(text,forbidden);
    for(const secret of forbidden)assert.ok(!text.includes(secret),'Secret leaked in evidence');
  };
  for(const rec of [sessionRec,readbackRec]){
    const whoEv=rec.evidenceForStep('/mcp#who_am_i');
    const sumEv=rec.evidenceForStep('/mcp#prismSummaries');
    assert.equal(whoEv.pairs.length,2);
    assert.equal(sumEv.pairs.length,2);
    assert.deepEqual(whoEv.pairs.map(p=>p.subjectSha256),[sha(one.subject),sha(two.subject)]);
    assert.deepEqual(whoEv.pairs,sumEv.pairs);
    checkClean(Buffer.from(canonical(whoEv)));
    checkClean(Buffer.from(canonical(sumEv)));
    checkClean(Buffer.from(canonical(rec.j28Observation())));
  }

  // Even with holder confirmations true, disposable direct-bearer + unlinked
  // accounts MUST derive client:'disposable', provider:'disposable'.
  const confirmations={actionConfirmed:true,readbackConfirmed:true,interceptedRedirect:false};
  if(!kselPopulated){
    await assert.rejects(
      ()=>handoff.finalize({engine,holderConfirmations:confirmations}),
      /Missing required journey step evidence.*\/oauth\/authorize#ksel/,
    );
    console.log('Signed-gateway J-28 remote MCP capture over testnet.sock verified (2 distinct subjects, clean readback, zero leakage); /oauth/authorize#ksel failed closed due to empty selector (edgeHost[2] runConsentDialog missing aud)');
  }else{
    const result=await handoff.finalize({engine,holderConfirmations:confirmations});
    assert.equal(result.client,'disposable','Disposable direct-bearer run must never derive ChatGPT');
    assert.equal(result.provider,'disposable','Unlinked accounts must never derive live provider');
    assert.ok(sessionRec.j28Observation().pairs.every(p=>p.hasPkce===false),'Direct 3-segment bearers must have hasPkce=false');
    assert.ok(readbackRec.j28Observation().pairs.every(p=>p.hasPkce===false),'Direct 3-segment readback bearers must have hasPkce=false');
    assert.ok(result.reasons.length>=3);
    assert.deepEqual(result.observed,[]);
    assert.equal(result.incomplete,37);
    assert.equal(result.releaseReady,false);

    // Every exported review file must be mode 0600 and free of raw secrets.
    for(const name of readdirSync(outDir)){
      const full=join(outDir,name);
      assert.equal(statSync(full).mode&0o077,0,'Review file must be mode 0600: '+name);
      checkClean(readFileSync(full));
    }

    // Independently verify the private review part via tests/j28-hosted-capture.mjs CLI.
    const verifyPart=(...pin)=>execFileSync(process.execPath,[
      'tests/j28-hosted-capture.mjs',
      '--verify-part',outDir,
      '--installation',exportDir,
      '--bridge',releaseRoot,
      ...pin,
    ],{
      encoding:'utf8',
      env:{...process.env,...reviewEnv},stdio:'pipe',
    });
    for(const args of [[],['--pin','0'.repeat(64)]]){
      assert.throws(()=>verifyPart(...args),err=>err.status===1&&err.stdout===''&&
        err.stderr.trim()==='J-28 review refused. Check --pin, private inputs and installation.');
    }
    const verified=JSON.parse(verifyPart('--pin',result.reviewPin));
    assert.equal(verified.reviewPin,result.reviewPin);
    assert.deepEqual(verified.observed,[]);
    assert.equal(verified.incomplete,37);
    assert.equal(verified.releaseReady,false);

    // Real 5-segment PKCE authorization-code exchange over testnet.sock.
    pkceHandoff=createJ28Handoff({bundleBytes:bytes,installation,outDir:pkceOutDir});
    activeHandoff=pkceHandoff;
    const pkceVerifier1a=randomBytes(48).toString('base64url');
    const pkceChallenge1a=createHash('sha256').update(pkceVerifier1a).digest('base64url');
    let browserCode1a=null;
    const pkceBrowser=await chromium.launch({executablePath:process.env.CHROMIUM});
    try{
      const ctx=await pkceBrowser.newContext({serviceWorkers:'block'});
      try{
        const page=await ctx.newPage();
        await ctx.route('**/*',r=>{
          const u=new URL(r.request().url());
          if(u.origin===origin&&u.pathname==='/oauth/callback'){
            browserCode1a=u.searchParams.get('code');
            return r.fulfill({status:200,contentType:'text/html',body:'<html><body>callback</body></html>'});
          }
          return transport.route(r);
        });
        await pkceHandoff.attachActionPage(page);
        await page.goto(origin+'/#account');
        await page.evaluate(async({jwk,holderSubject})=>{
          const publicKeyRaw=jwk.x;
          const keyPair={
            privateKey:await crypto.subtle.importKey('jwk',jwk,'Ed25519',false,['sign']),
            publicKey:await crypto.subtle.importKey('jwk',{kty:'OKP',crv:'Ed25519',x:jwk.x},'Ed25519',true,['verify']),
          };
          const db=await new Promise((res,rej)=>{
            const r=indexedDB.open('uor-identity-custody-v1',1);
            r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('keys'))r.result.createObjectStore('keys')};
            r.onsuccess=()=>res(r.result);
            r.onerror=rej;
          });
          try{
            const tx=db.transaction('keys','readwrite'),keysStore=tx.objectStore('keys');
            keysStore.put({keyPair,publicKeyRaw},'vault:'+publicKeyRaw);
            keysStore.put([publicKeyRaw],'vault-index');
            keysStore.put({certificate:{subject:holderSubject,publicKey:{raw:publicKeyRaw}}},'vault-issuance:'+publicKeyRaw);
            await new Promise((res,rej)=>{tx.oncomplete=res;tx.onerror=rej});
          }finally{db.close()}
        },{jwk:one.pair.privateKey.export({format:'jwk'}),holderSubject:one.subject});
        await page.locator('#acct-oidc-link-btn').click();
        await pkceHandoff.sessionRec.flush();
        const pkceAuthQuery=new URLSearchParams({
          response_type:'code',code_challenge_method:'S256',code_challenge:pkceChallenge1a,
          client_id:authorization.clientId,redirect_uri:authorization.redirectUri,
          resource:authorization.resource,scope:'uor:read',state:'j28-pkce-state',
        });
        await page.goto(origin+'/oauth/authorize?'+pkceAuthQuery.toString());
        await page.locator('select#ksel').waitFor({state:'visible'});
        await page.waitForFunction(()=>Array.from(document.querySelectorAll('select#ksel option')).some(o=>!o.disabled&&o.value.trim()));
        await pkceHandoff.observeAuthorizeSelector(page);
        await page.locator('#ok').waitFor({state:'visible'});
        await page.waitForFunction(()=>!document.querySelector('#ok')?.disabled);
        await page.locator('#ok').click();
        await page.waitForURL(url=>url.origin===origin&&url.pathname==='/oauth/callback');
      }finally{await ctx.close()}
    }finally{await pkceBrowser.close()}
    assert.ok(browserCode1a&&browserCode1a.startsWith('uor_code1.'),'Expected browser-emitted uor_code1. authorization code');

    const tokenExchange=async(code,code_verifier)=>sendSocket(
      sockPath,hostHeader,'POST','/oauth/token',
      {'content-type':'application/x-www-form-urlencoded'},
      new URLSearchParams({
        grant_type:'authorization_code',
        client_id:authorization.clientId,
        redirect_uri:authorization.redirectUri,
        resource:authorization.resource,
        code_verifier,
        code,
      }).toString(),
    );
    const ex1a=await tokenExchange(browserCode1a,pkceVerifier1a);
    assert.equal(ex1a.status,200,'Browser-emitted code exchange must succeed');
    const pkceTok1a=JSON.parse(ex1a.body.toString('utf8')).access_token;
    assert.equal((await tokenExchange(browserCode1a,pkceVerifier1a)).status,400,'Authorization code replay must return 400');

    const pkceCodes=[browserCode1a];
    const pkceVerifiers=[pkceVerifier1a];
    const mintPkceToken=async actor=>{
      const verifier=randomBytes(48).toString('base64url');
      const challenge=createHash('sha256').update(verifier).digest('base64url');
      const authParams=new URLSearchParams({
        response_type:'code',code_challenge_method:'S256',code_challenge:challenge,
        client_id:authorization.clientId,redirect_uri:authorization.redirectUri,
        resource:authorization.resource,scope:'uor:read',state:'j28-pkce-'+randomBytes(4).toString('hex'),
      });
      const authRes=await sendSocket(sockPath,hostHeader,'GET','/oauth/authorize?'+authParams.toString(),{accept:'application/json'});
      assert.equal(authRes.status,200);
      assert.equal(JSON.parse(authRes.body.toString('utf8')).verified,true);
      const iat=Math.floor(Date.now()/1000);
      const claims={
        sub:actor.subject,jti:randomBytes(16).toString('base64url'),publicKeyRaw:actor.publicKeyRaw,
        aud:authorization.resource,client_id:authorization.clientId,redirect_uri:authorization.redirectUri,
        scope:'uor:read',iat,exp:iat+86400,refresh_exp:iat+2592000,pkce_s256:challenge,
      };
      const payload=Buffer.from(JSON.stringify(claims)).toString('base64url');
      const code='uor_code1.'+payload+'.'+sign(null,Buffer.from('uor1.'+payload),actor.pair.privateKey).toString('base64url');
      const ex=await tokenExchange(code,verifier);
      assert.equal(ex.status,200,'Signed code exchange must succeed');
      pkceCodes.push(code);
      pkceVerifiers.push(verifier);
      return JSON.parse(ex.body.toString('utf8')).access_token;
    };
    const pkceTok2a=await mintPkceToken(two);
    const pkceTok1r=await mintPkceToken(one);
    const pkceTok2r=await mintPkceToken(two);
    const allPkceToks=[pkceTok1a,pkceTok2a,pkceTok1r,pkceTok2r];
    assert.equal(new Set(allPkceToks).size,4,'All four PKCE tokens must be distinct');
    for(const tok of allPkceToks){
      const parts=tok.split('.');
      assert.equal(parts.length,5,'Gateway-issued PKCE access_token must have 5 segments');
      assert.match(parts[4],/^[A-Za-z0-9_-]{43}$/,'PKCE binding segment must be 43 base64url chars');
    }

    for(const tok of [pkceTok1a,pkceTok2a]){
      assert.equal((await mcpPost('Bearer '+tok,'who_am_i')).status,200);
      assert.equal((await mcpPost('Bearer '+tok,'execute_graphql',{query:'query { prismSummaries }'})).status,200);
    }
    pkceHandoff.beginReadback();
    for(const tok of [pkceTok1r,pkceTok2r]){
      assert.equal((await mcpPost('Bearer '+tok,'who_am_i')).status,200);
      assert.equal((await mcpPost('Bearer '+tok,'execute_graphql',{query:'query { prismSummaries }'})).status,200);
    }
    const pkceActionPairs=pkceHandoff.sessionRec.j28Observation().pairs;
    const pkceReadbackPairs=pkceHandoff.readbackRec.j28Observation().pairs;
    assert.equal(pkceActionPairs.length,2);
    assert.equal(pkceReadbackPairs.length,2);
    for(const pair of [...pkceActionPairs,...pkceReadbackPairs]){
      assert.equal(pair.hasPkce,true,'5-segment PKCE token must preserve hasPkce');
      assert.equal(pair.clientId,authorization.clientId,'5-segment PKCE token must preserve clientId');
      assert.equal(pair.redirectUri,authorization.redirectUri,'5-segment PKCE token must preserve redirectUri');
      assert.equal(pair.aud,origin+'/mcp','5-segment PKCE token must preserve aud');
      assert.equal(pair.subjectMatchesClaim,true,'5-segment PKCE token must preserve subjectMatchesClaim');
    }
    const interceptedDerived=deriveJ28Facts({
      origin,sessionRec:pkceHandoff.sessionRec,readbackRec:pkceHandoff.readbackRec,
      holderConfirmations:{actionConfirmed:true,readbackConfirmed:true,interceptedRedirect:true},
    });
    assert.equal(interceptedDerived.facts.client,'disposable','Intercepted redirect must never derive ChatGPT');
    const pkceResult=await pkceHandoff.finalize({engine,holderConfirmations:confirmations});
    assert.equal(pkceResult.client,'disposable','Local package client must never derive ChatGPT');
    assert.equal(pkceResult.provider,'disposable','Unlinked accounts must never derive live provider');
    assert.deepEqual(pkceResult.observed,[]);
    assert.equal(pkceResult.incomplete,37);
    assert.equal(pkceResult.releaseReady,false);

    const pkceForbidden=[...forbidden,...allPkceToks,...pkceCodes,...pkceVerifiers];
    for(const name of readdirSync(pkceOutDir)){
      const full=join(pkceOutDir,name);
      assert.equal(statSync(full).mode&0o077,0,'PKCE review file must be mode 0600: '+name);
      const text=readFileSync(full,'utf8');
      assertRedacted(text,pkceForbidden);
      for(const secret of pkceForbidden)assert.ok(!text.includes(secret),'Secret leaked in PKCE evidence');
    }

    console.log('Signed-gateway J-28 handoff over testnet.sock verified: direct 3-segment (hasPkce=false) and real 5-segment PKCE (all 5 claims preserved, replay 400, intercepted refused) both derived disposable/disposable, 0600 review parts verified, zero leakage');
  }
}finally{
  activeHandoff=null;
  handoff=null;
  pkceHandoff=null;
  await running?.stop();
  rmSync(dir,{recursive:true,force:true});
}
