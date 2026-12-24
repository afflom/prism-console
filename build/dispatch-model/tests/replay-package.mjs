// Signed disposable package for a browser rehearsal. No receipt or private
// directory leaves this process, and every restart verifies the selection.
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {canonical} from '../verifier/canonical.mjs';
import {sha} from '../verifier/hosted-browser.mjs';

export async function signedReplay({root,folder,bytes,modelBytes,imageSha256,disposable,directory,authorization}){
 const load=path=>import(resolve(root,path+'.mjs'));
 const {commonSlotRequest}=await load('verifier/publisher-installation');
 const {reconstructParent151}=await load('verifier/publisher-rehearsal');
 const {packageCommon}=await load('bootstrap/package-common');
 const {createWorkspace}=await load('publisher/on-demand');
 const {mountTestnet}=await load('publisher/gateway');
 const {issueHandoff,verifyHandoff}=await load('publisher/installation');
 const {origin}=authorization;
 const oauthKeys={keys:[{...authorization.key,alg:'EdDSA',use:'sig'}]};
 const modelSha256=sha(modelBytes),archive=reconstructParent151();
 const spec=commonSlotRequest(bytes,modelBytes,oauthKeys,{imageSha256,modelSha256},archive);
 const requestSha256=sha(canonical(spec)),packageDirectory=join(folder,'package'),workspace=join(folder,'workspace');
 const review=packageCommon(packageDirectory,bytes,modelBytes,oauthKeys,{imageSha256,modelSha256,requestSha256});
 const pins=createWorkspace(workspace,{packageDirectory,review});
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const config={packageDirectory,modelBytes,oauthKeys,authorizationKey:publicKey.export({format:'jwk'}),
   authorize:message=>sign(null,message,privateKey).toString('base64url')};
 let active=pins;
 const mount=(stagingSuccessor,identityPeer)=>mountTestnet({packageDirectory,pins,resolveActive:async()=>active,stagingSuccessor,
   bindings:{database:join(workspace,'ledger.sqlite'),openid:{keys:disposable.keys},directory,identityPeer}});
 const first=await mount();
 try{
   assert.equal((await first.fetch(new Request(origin+'/'))).status,200);
   active=null;
   assert.equal((await first.fetch(new Request(origin+'/'))).status,503);
 }finally{await first.close()}
 const recovery=readFileSync(join(packageDirectory,'recovery-1.51.0.json'));
 assert.ok(recovery.equals(archive));
 active=pins;
 const restored={imageSha256:sha(recovery),bytes:recovery.length};
 const handoff=await issueHandoff(config,pins,{interrupted:pins,restored},active);
 const installed=verifyHandoff(config,pins,handoff);
 assert.equal(installed.imageSha256,imageSha256);
 // Run before signing the staging directory. The driver creates three
 // disposable subjects once. All later opens must use the same certificates.
 async function reviewMachine(){
   const {discoveryForHandoff}=await load('verifier/installation-discovery');
   const {signedSessions}=await load('tests/signed-machine-session');
   const {runMachine}=await load('tests/machine-journeys');
   const {requirePublisherReplay,compareJourneyInstallations}=await load('verifier/publisher-machine');
   const projection=discoveryForHandoff(bytes,installed,config);
   let identities,worker;
   const sessions=signedSessions(projection,join(workspace,'ledger.sqlite'),async actors=>{
     if(!identities){
       identities=structuredClone(actors);
       assert.equal(actors.publisher,directory.publisher);
       directory.issuedCertificates.push(...actors.issuedCertificates);
     }else assert.deepEqual(actors,identities);
     await worker?.close();
     worker=await mount();
     return worker;
   });
   try{
     const {result,proof}=await runMachine(sessions,readFileSync(join(packageDirectory,'publisher-testnet.json')));
     requirePublisherReplay(proof,result);
     const report=JSON.parse(result);
     assert.equal(report.totals.journeys,49);
     assert.equal(report.sharedActions.length,36);
     assert.equal(report.sweep.length,6);
     return browser=>{
       requirePublisherReplay(proof,result);
       assert.equal(browser.bundleSha256,report.candidate.sha256);
       assert.deepEqual(browser.environment.ledger,report.environment.ledger);
       compareJourneyInstallations(browser.environment,report.environment);
       assert.equal(browser.releaseReady,false);
       console.log('Matched machine and browser installation',report.totals.journeys,browser.observed.length);
     };
   }finally{await worker?.close()}
 }
 return {installed,pins,mount,reviewMachine};
}
