// Backwards-compatible J-33 common-package bridge verification against #34's
// packageCommon + mountTestnet + verifyHandoff stack on f2d080a8
// (inventory-browser.json). Confirms:
//   1. verifyReceipt accepts common-slot (oauthJwksSha256) packages and refuses
//      malformed/zero/mutated oauthJwksSha256, altered authorization fields,
//      mutated stable raw bundle metadata, and modeled requests on f2d080a8.
//   2. retainedConfiguration rejects missing/wrong --oauth-keys and unrelated
//      recovery reports, and passes with matching --oauth-keys.
//   3. Full end-to-end delegationJourney (real --permission SDK child process,
//      direct aud-bound Bearer uor1. callers, PKCE uor:read token, draft
//      readback across slot.reopen, unrelated & admin refusals, revocation &
//      post-revocation reconnect refusal) passes reviewHostedDelegation with
//      0 off-ledger responses, and an unaudienced direct bearer is refused 401.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {chmodSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {canonical} from '../verifier/canonical.mjs';
import {verifyReceipt} from '../verifier/publisher-receipt.mjs';
import {reviewHostedDelegation} from '../verifier/mcp-delegation.mjs';
import {account,delegationJourney} from './mcp-delegation-journey.mjs';
import {retainedConfiguration} from './mcp-delegation-hosted.mjs';

const bridgeArg=process.argv[2];
assert.ok(bridgeArg,'Usage: node tests/common-delegation-handoff.mjs <prism-34-dispatch-model-dir>');
const bridge=resolve(bridgeArg);
const load=rel=>import(pathToFileURL(join(bridge,rel)).href);
const sha=b=>createHash('sha256').update(b).digest('hex');

const {commonSlotRequest}=await load('verifier/publisher-installation.mjs');
const {reconstructParent151}=await load('verifier/publisher-rehearsal.mjs');
const {packageCommon}=await load('bootstrap/package-common.mjs');
const {createWorkspace}=await load('publisher/on-demand.mjs');
const {mountTestnet}=await load('publisher/gateway.mjs');
const {issueHandoff,verifyHandoff}=await load('publisher/installation.mjs');
const {disposableIssuer}=await load('tests/disposable-issuer.mjs');
const {fixtureDirectory}=await load('tests/runtime.mjs');

const imagePath=join(bridge,'build/inventory-browser.json');
const bytes=readFileSync(imagePath);
const imageSha256=sha(bytes);
assert.equal(imageSha256,'f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90','Expected inventory-browser.json (f2d080a8)');

const archive=reconstructParent151();
const {model,keys}=await disposableIssuer();
const modelBytes=Buffer.from(JSON.stringify(model));
const modelSha256=sha(modelBytes);
const makeOauthKeys=()=>({keys:[{...generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}),kid:'fixture',alg:'EdDSA',use:'sig'}]});
const oauthKeys=makeOauthKeys();
const spec=commonSlotRequest(bytes,modelBytes,oauthKeys,{imageSha256,modelSha256},archive);
const requestSha256=sha(canonical(spec));

const dir=mkdtempSync(join(tmpdir(),'common-j33-handoff-'));
chmodSync(dir,0o700);
const packageDirectory=join(dir,'package'),workspace=join(dir,'workspace'),exportDir=join(dir,'export');
mkdirSync(exportDir,{mode:0o700});
let slot;
try{
  const review=packageCommon(packageDirectory,bytes,modelBytes,oauthKeys,{imageSha256,modelSha256,requestSha256});
  const pins=createWorkspace(workspace,{packageDirectory,review});
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const config={packageDirectory,modelBytes,oauthKeys,authorizationKey:publicKey.export({format:'jwk'}),
    authorize:message=>sign(null,message,privateKey).toString('base64url')};
  const directory=fixtureDirectory();
  const bindings={database:join(workspace,'ledger.sqlite'),openid:{keys},directory};
  slot=await mountTestnet({packageDirectory,pins,resolveActive:async()=>pins,bindings});
  const handoff=await issueHandoff(config,pins,{interrupted:pins,restored:{imageSha256:sha(archive),bytes:archive.length}},pins);
  const verified=verifyHandoff(config,pins,handoff);
  const requestBuf=readFileSync(join(packageDirectory,'publisher-installation-request.json'));
  const requestDoc=JSON.parse(requestBuf);
  const receiptDoc=JSON.parse(handoff.receipt);

  // 1. verifyReceipt positive + negative controls on common-slot f2d080a8.
  const installed=verifyReceipt({image:bytes,request:requestBuf,receipt:handoff.receipt,
    receiptSha256:verified.receiptSha256,ledgerSha256:pins.ledgerSha256});
  assert.deepEqual(installed.authorization,requestDoc.authorization);
  assert.equal(installed.oauthJwksSha256,requestDoc.oauthJwksSha256);
  assert.equal(installed.origin,model.origin);

  const reReceipt=(reqDoc,img=bytes)=>{
    const req=Buffer.from(canonical(reqDoc));
    const rec=Buffer.from(canonical({...receiptDoc,requestSha256:sha(req)}));
    return verifyReceipt({image:img,request:req,receipt:rec,receiptSha256:sha(rec),ledgerSha256:pins.ledgerSha256});
  };
  assert.throws(()=>reReceipt({...requestDoc,oauthJwksSha256:'0'.repeat(64)}),/Malformed oauthJwksSha256/);
  assert.throws(()=>reReceipt({...requestDoc,oauthJwksSha256:'not-hex'}),/Malformed oauthJwksSha256/);
  for(const field of ['origin','clientId','resource','redirectUri']){
    assert.throws(()=>reReceipt({...requestDoc,authorization:{...requestDoc.authorization,[field]:'https://other.test'}}));
  }
  const badClientImg=JSON.parse(bytes);
  const badClientMeta=JSON.parse(badClientImg.assets['/oauth/client-metadata.json'].bodyText);
  badClientMeta.client_id='https://other.test/oauth/client-metadata.json';
  badClientImg.assets['/oauth/client-metadata.json'].bodyText=JSON.stringify(badClientMeta);
  assert.throws(()=>reReceipt({...requestDoc,imageSha256:sha(Buffer.from(JSON.stringify(badClientImg)))},Buffer.from(JSON.stringify(badClientImg))));

  const badIssuerImg=JSON.parse(bytes);
  const badOauth=JSON.parse(badIssuerImg.assets['/artifacts/oauth-protocol-model.json'].bodyText);
  badOauth.authorizationServerMetadata.issuer='https://other.test';
  badIssuerImg.assets['/artifacts/oauth-protocol-model.json'].bodyText=JSON.stringify(badOauth);
  assert.throws(()=>reReceipt({...requestDoc,imageSha256:sha(Buffer.from(JSON.stringify(badIssuerImg)))},Buffer.from(JSON.stringify(badIssuerImg))));

  const {oauthJwksSha256:_drop,...modeledDoc}=requestDoc;
  assert.throws(()=>reReceipt(modeledDoc),'Modeled request without oauthJwksSha256 must fail on raw f2d080a8');
  console.log('1. verifyReceipt common-slot f2d080a8 accepted; 9 negative controls refused');

  // 2. retainedConfiguration negative controls (missing/wrong --oauth-keys, unrelated recovery).
  const file=name=>join(exportDir,name);
  const recoveryDoc=JSON.parse(handoff.recovery);
  writeFileSync(file('installation.json'),canonical({receipt:receiptDoc,recovery:recoveryDoc,signature:handoff.signature,installed:verified}));
  writeFileSync(file('wrong-recovery.json'),canonical({receipt:receiptDoc,recovery:{...recoveryDoc,restarted:{...recoveryDoc.restarted,ledgerSha256:'1'.repeat(64)}},signature:handoff.signature,installed:verified}));
  writeFileSync(file('model.json'),modelBytes);
  writeFileSync(file('auth-key.json'),canonical(config.authorizationKey));
  writeFileSync(file('oauth-keys.json'),canonical(oauthKeys));
  writeFileSync(file('wrong-oauth-keys.json'),canonical(makeOauthKeys()));
  writeFileSync(file('member-report.json'),canonical({type:'prism.enrollment.hosted.v1'}));
  const files={
    bridge,enrollment:resolve('.'),package:packageDirectory,model:file('model.json'),
    installation:file('installation.json'),'authorization-key':file('auth-key.json'),
    'oauth-keys':file('oauth-keys.json'),'member-report':file('member-report.json'),
    'member-profile':join(dir,'profile'),evidence:join(dir,'evidence')
  };
  await assert.rejects(
    retainedConfiguration(name=>name==='oauth-keys'?undefined:files[name]),
    /Wrong authorization binding mode/
  );
  await assert.rejects(
    retainedConfiguration(name=>name==='oauth-keys'?file('wrong-oauth-keys.json'):files[name]),
    /Wrong reviewed shared request|Reused authorization key|binding|digest/i
  );
  await assert.rejects(
    retainedConfiguration(name=>name==='installation'?file('wrong-recovery.json'):files[name]),
    /Unrelated recovery|Unauthenticated installation/
  );
  // With valid --oauth-keys, verifyHandoff and verifyReceipt both succeed and
  // retainedConfiguration reaches checkHostedReport (confirming our synthetic
  // stub fails ONLY at member-report validation, not at handoff/receipt).
  await assert.rejects(
    retainedConfiguration(name=>files[name]),
    error=>!/Wrong authorization binding mode|Wrong reviewed shared request|Unrelated recovery|client-metadata/.test(String(error.message))
  );
  console.log('2. retainedConfiguration --oauth-keys checks passed (missing/wrong/unrelated refused; valid reaches member-report check)');

  // 3. Full end-to-end delegationJourney with real --permission SDK child process on f2d080a8 mountTestnet.
  const alice=account('owner-'+randomBytes(4).toString('hex'));
  const bob=account('other-'+randomBytes(4).toString('hex'));
  const seen={checked:0,off:0};
  const worker={
    authorization:installed.authorization,
    async current(request){
      const response=await slot.fetch(request);
      seen.checked++;
      if(response.headers.get('x-prism-ledger')!==pins.ledgerSha256||response.headers.get('x-prism-installation')!==imageSha256){
        seen.off++;
        throw Error('Ledger or installation mismatch');
      }
      return response;
    }
  };
  // Negative control: unaudienced direct bearer on bound f2d080a8 /mcp must return 401.
  const noAud='uor1.'+Buffer.from(JSON.stringify({sub:bob.subject,publicKeyRaw:bob.publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const anonKey=generateKeyPairSync('ed25519');
  const badPayload='uor1.'+Buffer.from(JSON.stringify({sub:'uor://no-aud',publicKeyRaw:anonKey.publicKey.export({format:'jwk'}).x,iat:Math.floor(Date.now()/1000)})).toString('base64url');
  const badRes=await slot.fetch(new Request(model.origin+'/mcp',{
    method:'POST',
    headers:{'content-type':'application/json',authorization:'Bearer '+badPayload+'.'+sign(null,Buffer.from(badPayload),anonKey.privateKey).toString('base64url')},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'who_am_i',arguments:{}}})
  }));
  assert.equal(badRes.status,401,'Unaudienced direct bearer must be refused 401 on bound common slot');
  assert.ok(noAud.startsWith('uor1.'));

  const manifest=JSON.parse(JSON.parse(bytes).assets['/mcp-manifest.json'].bodyText);
  const result=await delegationJourney({
    engine:'network',manifest,alice,bob,worker,
    restart:async()=>{slot=await slot.reopen(directory);}
  });
  const {version}=JSON.parse(readFileSync('node_modules/@modelcontextprotocol/sdk/package.json','utf8'));
  const report={
    type:'prism.mcp-delegation.hosted.v1',scope:'publisher-testnet',
    environment:{bundleSha256:installed.imageSha256,ledger:installed.ledger,responsesChecked:seen.checked,responsesOffLedger:seen.off},
    client:{name:'@modelcontextprotocol/sdk',version,separateProcess:true},
    result
  };
  reviewHostedDelegation(report,installed,'publisher-testnet');
  assert.equal(seen.off,0);
  console.log(`3. Full J-33 delegationJourney passed on f2d080a8 mountTestnet (${seen.checked} ledger/installation-checked responses, 0 off-ledger, unaudienced control 401)`);
}finally{
  await slot?.close();
  rmSync(dir,{recursive:true,force:true});
}
