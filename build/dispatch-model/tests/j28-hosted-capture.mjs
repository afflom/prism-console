// Practical operator/holder handoff helper and review-part verifier for J-28.
// Never prints raw bearer tokens, private origins, or account identifiers.
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {browserInstallation} from '../verifier/browser-installation.mjs';
import {reviewHostedBrowser} from '../verifier/hosted-browser.mjs';
import {createJ28Handoff} from '../verifier/j28-handoff.mjs';

const option=name=>{const i=process.argv.indexOf('--'+name);return i<0?null:process.argv[i+1]};

export async function attachRetainedJ28({bridgeRoot,installationDir,receiptBytes,env=process.env,outDir,checkoutRoot}){
  const verifier=await import(resolve(bridgeRoot,'verifier/publisher-installation.mjs'));
  const {bytes,installation}=browserInstallation(bridgeRoot,verifier,installationDir,receiptBytes,env);
  return createJ28Handoff({bundleBytes:bytes,installation,outDir,checkoutRoot});
}

function usage(){
  console.log([
    'J-28 retained-installation holder handoff:',
    '  1. Before materializedOperator, set config.onExchange to forward to the active handoff when set.',
    '     Keep the route closed on first activation. After recovery, in the resumed config.attach,',
    '     readInstallation and exportInstallation. Read receiptBytes from the exported receipt.json.',
    '     Set the active handoff with await attachRetainedJ28({bridgeRoot, installationDir, receiptBytes, env, outDir}).',
    '     Use independent installation pins and a fresh private outDir. Run HTTPS preflight before holder access.',
    '  2. In the action browser tab call handoff.attachActionPage(page), click #acct-oidc-link-btn,',
    '     and call handoff.observeAuthorizeSelector(page) on /oauth/authorize.',
    '  3. After both consenting holders finish ChatGPT PKCE + MCP calls (and userAccount reads',
    '     showing verified Google linkedIdentities), call handoff.beginReadback().',
    '  4. After clean readback with fresh tokens for both holders, call',
    '     handoff.finalize({engine, holderConfirmations:{actionConfirmed, readbackConfirmed, interceptedRedirect:false}}).',
    '  5. Verify the private output directory:',
    '     node tests/j28-hosted-capture.mjs --verify-part <outDir> --installation <exported-dir> --bridge <prism-34-dispatch-model> --pin <independently-verified-reviewPin>',
    '  6. Pass {folder:<outDir>, reviewPin} in PRISM_BROWSER_REVIEW_PARTS to tests/browser-hosted.mjs.',
  ].join('\n'));
}

async function verifyPart(){
  const partDir=resolve(option('verify-part'));
  const instDir=resolve(option('installation')??partDir);
  const bridgeRoot=resolve(option('bridge'));
  const reviewPin=option('pin');
  assert.ok(typeof reviewPin==='string'&&/^[a-f0-9]{64}$/.test(reviewPin),'Supply --pin with the independent browser review digest');
  const receiptPath=existsSync(join(instDir,'receipt.json'))?join(instDir,'receipt.json'):join(instDir,'installation.json');
  const receiptBytes=readFileSync(receiptPath);
  const verifier=await import(resolve(bridgeRoot,'verifier/publisher-installation.mjs'));
  const {bytes,installation}=browserInstallation(bridgeRoot,verifier,partDir,receiptBytes,process.env);
  const indexBytes=readFileSync(join(partDir,'review.json'));
  const report=reviewHostedBrowser({
    bytes,installation,indexBytes,reviewPin,
    load:hash=>readFileSync(join(partDir,hash+'.json')),
  });
  console.log(JSON.stringify({
    reviewPin:report.reviewSha256,
    observed:report.observed,
    incomplete:report.incomplete.length,
    releaseReady:report.releaseReady,
  }));
}

if(process.argv[1]===import.meta.filename){
  if(process.argv.includes('--verify-part')){
    try{await verifyPart()}
    catch{
      console.error('J-28 review refused. Check --pin, private inputs and installation.');
      process.exitCode=1;
    }
  }else usage();
}
