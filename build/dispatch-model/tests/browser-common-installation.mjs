// Verify common-package (packageCommon / verifyCommonInstallation) support in
// verifier/browser-installation.mjs and tests/browser-hosted.mjs (including
// PRISM_BROWSER_REVIEW_PARTS) using a real exported operator receipt from #34's
// on-demand materializedOperator lifecycle on the inventory or peer image.
// Confirms the reviewed subject matches discoveryForHandoff and refuses
// missing, empty, mismatched, legacy-unexpected, and inside-evidence OAuth keys.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {chmodSync,mkdirSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {browserInstallation} from '../verifier/browser-installation.mjs';
import {captureSubject} from '../verifier/browser-capture.mjs';
import {composeBrowserReviews,reviewHostedBrowser,sha} from '../verifier/hosted-browser.mjs';
import {canonical} from '../verifier/canonical.mjs';

const bridgeArg=process.argv[2];
const stableArg=process.argv[3];
assert.ok(bridgeArg&&stableArg,'Usage: node tests/browser-common-installation.mjs <prism-34-dispatch-model> <prism-38-dispatch-model>');
const bridge=resolve(bridgeArg),stable=resolve(stableArg);
const load=rel=>import(pathToFileURL(join(bridge,rel)).href);
const pack=x=>Buffer.from(canonical(x));

const verifier=await load('verifier/publisher-installation.mjs');
const {discoveryForHandoff}=await load('verifier/installation-discovery.mjs');
const {reconstructParent151}=await load('verifier/publisher-rehearsal.mjs');
const {packageCommon}=await load('bootstrap/package-common.mjs');
const {materializedOperator}=await load('publisher/adapter.mjs');
const {createWorkspace,recoverWorkspace,startWorkspace}=await load('publisher/on-demand.mjs');
const {exportInstallation,readInstallation}=await load('publisher/export-installation.mjs');
const {disposableIssuer}=await load('tests/disposable-issuer.mjs');
const {fixtureDirectory}=await load('tests/runtime.mjs');

import {generations} from './replay-generations.mjs';
const peer=process.argv.includes('--peer-inventory');
const consent=process.argv.includes('--consent-inventory');
assert.ok(!(peer&&consent));
const generation=consent?generations.consent:peer?generations.peer:generations.compact;
const imagePath=join(bridge,'build/'+generation.input+'.json');
const bytes=readFileSync(imagePath);
const imageSha256=createHash('sha256').update(bytes).digest('hex');
assert.equal(imageSha256,generation.image);

const archive=reconstructParent151();
const {model,keys}=await disposableIssuer();
const modelBytes=Buffer.from(JSON.stringify(model));
const modelSha256=sha(modelBytes);
const makeOauthKeys=()=>({keys:[{...generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}),kid:'fixture',alg:'EdDSA',use:'sig'}]});
const oauthKeys=makeOauthKeys();
const spec=verifier.commonSlotRequest(bytes,modelBytes,oauthKeys,{imageSha256,modelSha256},archive);
const requestSha256=sha(pack(spec));

const dir=mkdtempSync(join(tmpdir(),'browser-common-inst-'));
chmodSync(dir,0o700);
const packageDirectory=join(dir,'package'),workspace=join(dir,'workspace'),exported=join(dir,'exported');
const modelFile=join(dir,'model.json'),oauthFile=join(dir,'oauth-keys.json'),wrongOauthFile=join(dir,'wrong-oauth-keys.json');
const ev1=join(dir,'evidence-1'),ev2=join(dir,'evidence-2');
mkdirSync(ev1,{mode:0o700});
mkdirSync(ev2,{mode:0o700});
writeFileSync(modelFile,modelBytes,{mode:0o600});
writeFileSync(oauthFile,pack(oauthKeys),{mode:0o600});
writeFileSync(wrongOauthFile,pack(makeOauthKeys()),{mode:0o600});
try{
 // Produce a real exported operator receipt via #34's materializedOperator lifecycle.
 const review=packageCommon(packageDirectory,bytes,modelBytes,oauthKeys,{imageSha256,modelSha256,requestSha256});
 const pins=createWorkspace(workspace,{packageDirectory,review});
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const directory=fixtureDirectory();
 const config={review,packageDirectory,authorizationKey:publicKey.export({format:'jwk'}),modelBytes,oauthKeys,
   authorize:async msg=>sign(null,msg,privateKey).toString('base64url'),
   bindings:()=>({directory,openid:{keys}})};
 const op=materializedOperator(workspace,config);
 await op.activate(pins,packageDirectory);
 await recoverWorkspace(workspace,op);
 const running=await startWorkspace(workspace,op);
 let exportedReceipt;
 try{
   exportedReceipt=readInstallation(workspace,config);
   exportInstallation(workspace,config,exported);
 }finally{
   await running.stop();
 }
 await recoverWorkspace(workspace,op,true);

 const receipt=readFileSync(join(exported,'receipt.json'));
 assert.equal(sha(receipt),exportedReceipt.installed.receiptSha256);
 const env={
   PRISM_TESTNET_IMAGE:imagePath,
   PRISM_TESTNET_MODEL:modelFile,
   PRISM_OAUTH_JWKS:oauthFile,
   PRISM_MODEL_PIN:modelSha256,
   PRISM_IMAGE_PIN:imageSha256,
   PRISM_REQUEST_PIN:requestSha256,
   PRISM_RECEIPT_PIN:sha(receipt),
   PRISM_PACKAGE_DIR:packageDirectory,
   PRISM_PACKAGE_PIN:pins.packageManifestSha256,
   PRISM_SLOT_PIN:pins.slotSha256,
 };

 // 1. Positive verification + discoveryForHandoff agreement.
 const checked=browserInstallation(bridge,verifier,ev1,receipt,env);
 assert.ok(checked.bytes.equals(bytes));
 const projected=discoveryForHandoff(bytes,exportedReceipt.installed,{modelBytes,oauthKeys});
 assert.deepEqual(captureSubject(checked.installation),captureSubject(projected));
 assert.equal(checked.installation.origin,model.origin);
 assert.equal(checked.installation.oauthJwksSha256,spec.oauthJwksSha256);
 console.log('1. browserInstallation accepted exported common-package receipt; captureSubject matches discoveryForHandoff');

 // 2. Negative controls: missing, empty, mismatched, inside-evidence, symlink, pin mismatches.
 const {PRISM_OAUTH_JWKS:_omit,...noOauthEnv}=env;
 assert.throws(()=>browserInstallation(bridge,verifier,ev1,receipt,noOauthEnv),/Missing PRISM_OAUTH_JWKS for common-slot package/);
 assert.throws(()=>browserInstallation(bridge,verifier,ev1,receipt,{...env,PRISM_OAUTH_JWKS:''}),/Missing PRISM_OAUTH_JWKS path/);
 assert.throws(()=>browserInstallation(bridge,verifier,ev1,receipt,{...env,PRISM_OAUTH_JWKS:wrongOauthFile}));
 const insideOauth=join(ev1,'oauth-keys.json');
 writeFileSync(insideOauth,pack(oauthKeys),{mode:0o600});
 assert.throws(()=>browserInstallation(bridge,verifier,ev1,receipt,{...env,PRISM_OAUTH_JWKS:insideOauth}),/inside evidence directory/);
 const linkOauth=join(dir,'oauth-link.json');
 symlinkSync(insideOauth,linkOauth);
 assert.throws(()=>browserInstallation(bridge,verifier,ev1,receipt,{...env,PRISM_OAUTH_JWKS:linkOauth}),/inside evidence directory/);
 assert.throws(()=>browserInstallation(bridge,verifier,ev1,receipt,{...env,PRISM_REQUEST_PIN:sha('wrong')}));
 assert.throws(()=>browserInstallation(bridge,verifier,ev1,receipt,{...env,PRISM_RECEIPT_PIN:sha('wrong')}));
 assert.throws(()=>browserInstallation(bridge,verifier,ev1,receipt,{...env,PRISM_PACKAGE_PIN:sha('wrong')}));
 assert.throws(()=>browserInstallation(bridge,verifier,ev1,receipt,{...env,PRISM_SLOT_PIN:sha('wrong')}));
 // Unexpected PRISM_OAUTH_JWKS on legacy modeled package must fail.
 assert.throws(()=>browserInstallation(bridge,verifier,ev1,receipt,{
   PRISM_TESTNET_IMAGE:join(bridge,'build/review-slot.json'),
   PRISM_TESTNET_MODEL:join(bridge,'tests/review-origin.json'),
   PRISM_OAUTH_JWKS:oauthFile,
   PRISM_MODEL_PIN:'8829fb49d2aeab4b7460cd7739fa1db7dac3660ee42228f67af85dee5f07f10c',
   PRISM_IMAGE_PIN:'6dec2709385b40d13271df05cbdcbcbff8735a12accbd8e0c424747ee38f6998',
   PRISM_REQUEST_PIN:'4c17b0b1c16116b106db41cd6f18c98e9dacdc9dd28ca4dfa2b922a706715672',
   PRISM_RECEIPT_PIN:sha(receipt),
 }));
 console.log('2. All 10 negative controls refused (missing/empty/wrong/inside/symlink/pins/legacy-unexpected)');

 // 3. Real tests/browser-hosted.mjs CLI replay (single folder + PRISM_BROWSER_REVIEW_PARTS
 //    independence check refusing OAuth keys inside ev2).
 const subject=captureSubject(checked.installation);
 const idx1=pack({type:'prism.browser.review.v1',subject,engine:'Chromium 156.0.8078.79',rows:[]});
 const idx2=pack({type:'prism.browser.review.v1',subject,engine:'Chromium 156.0.8078.79',rows:[]});
 writeFileSync(join(ev1,'installation.json'),receipt,{mode:0o600});
 writeFileSync(join(ev1,'review.json'),idx1,{mode:0o600});
 writeFileSync(join(ev2,'installation.json'),receipt,{mode:0o600});
 writeFileSync(join(ev2,'review.json'),idx2,{mode:0o600});
 const singleReport=reviewHostedBrowser({bytes,installation:checked.installation,indexBytes:idx1,reviewPin:sha(idx1)});
 assert.equal(singleReport.incomplete.length,37);
 assert.equal(singleReport.environment.packageManifestSha256,pins.packageManifestSha256);

 const dirFile=join(dir,'directory.json');
 writeFileSync(dirFile,pack(directory),{mode:0o600});
 const reportPath=join('build','browser-hosted-'+singleReport.reviewSha256+'.json');
 rmSync(reportPath,{force:true});
 try{
   // tests/browser-hosted.mjs exits 1 because releaseReady is false (37 incomplete),
   // while still writing build/browser-hosted-<reviewSha256>.json.
   let cliExit=0,stdout='',stderr='';
   try{
     stdout=execFileSync(process.execPath,['tests/browser-hosted.mjs',bridge,stable,ev1],{
       env:{...process.env,...env,PRISM_TRUSTED_DIRECTORY:dirFile,PRISM_BROWSER_REVIEW_PIN:sha(idx1)},
       encoding:'utf8',stdio:'pipe'
     });
   }catch(err){cliExit=err.status;stdout=String(err.stdout??'');stderr=String(err.stderr??'');}
   assert.equal(cliExit,1,'Expected exit 1 for incomplete 37-journey review: '+stderr);
   assert.ok(stdout.includes('0 observed'),JSON.stringify({stdout,stderr}));
   const written=JSON.parse(readFileSync(reportPath,'utf8'));
   assert.equal(written.environment.origin,model.origin);
   assert.equal(written.environment.packageManifestSha256,pins.packageManifestSha256);
   assert.equal(written.incomplete.length,37);
 }finally{rmSync(reportPath,{force:true});}

 // Verify PRISM_BROWSER_REVIEW_PARTS runs browserInstallation on EVERY part
 // directory: placing OAuth keys inside ev2 must be refused before composition.
 const partsJson=JSON.stringify([{folder:ev1,reviewPin:sha(idx1)},{folder:ev2,reviewPin:sha(idx2)}]);
 const insideEv2=join(ev2,'oauth-keys.json');
 writeFileSync(insideEv2,pack(oauthKeys),{mode:0o600});
 let partsErr='';
 try{
   execFileSync(process.execPath,['tests/browser-hosted.mjs',bridge,stable,ev1],{
     env:{...process.env,...env,PRISM_OAUTH_JWKS:insideEv2,PRISM_TRUSTED_DIRECTORY:dirFile,PRISM_BROWSER_REVIEW_PARTS:partsJson,PRISM_BROWSER_REVIEW_PIN:sha(idx1)},
     encoding:'utf8',stdio:'pipe'
   });
   assert.fail('Expected refusal for OAuth keys inside ev2');
 }catch(err){partsErr=String(err.stderr??'');assert.match(partsErr,/Hosted review refused/);}
 // Confirm non-empty-row composeBrowserReviews check works on common package.
 assert.throws(()=>composeBrowserReviews({bytes,installation:checked.installation},
   [{indexBytes:idx1,reviewPin:sha(idx1),load:()=>Buffer.alloc(0)},{indexBytes:idx2,reviewPin:sha(idx2),load:()=>Buffer.alloc(0)}]));
 console.log('3. tests/browser-hosted.mjs CLI verified (single folder report + PRISM_BROWSER_REVIEW_PARTS ev2 refusal)');
}finally{
 rmSync(dir,{recursive:true,force:true});
}
