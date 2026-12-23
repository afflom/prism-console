// Disposable issuer exercise. No private key material leaves this process.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {exerciseConsent} from './issuer-slot-browser.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {modeledRequest} from '../verifier/publisher-installation.mjs';
import {projectVisibility} from '../bootstrap/project-visibility.mjs';
import {sourcePath} from './runtime.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');

import {disposableIssuer} from './disposable-issuer.mjs';
export {disposableIssuer};

export async function buildIssuerPeer(dir,journeys,grants=false,signing=false,bound=false,reviewed=false,materialized=false){
 assert.ok(!reviewed||bound);
 assert.ok(!(signing&&bound));
 mkdirSync(dir,{mode:0o700});
 const {model,keys}=await disposableIssuer();
 const root=join(dir,'package'),path=join(dir,'origin.json'),image=join(dir,'bundle.json');
 const modelBytes=Buffer.from(canonical(model)),modelSha256=sha(modelBytes);
 writeFileSync(path,modelBytes);
 const run=(cmd,...args)=>execFileSync(process.execPath,[cmd,...args],{encoding:'utf8'});
 run('bootstrap/isolated-oauth.mjs',reviewed?'--reviewed-origin':bound?'--bound-issuer':signing?'--model-signing':'--model-ownership',path,modelSha256,image);
 const {fixed,bytes,imageSha256,requestSha256}=await projectVisibility(dir,journeys,modelBytes,modelSha256,signing);
 // The origin model must reject alternate endpoints even under a matching fixture hash.
 for(const jwksPath of ['/.well-known/jwks.json','https://other.test/keys','/oauth/identity/jwks.json?x']){
   const invalid=Buffer.from(canonical({...model,openid:{...model.openid,jwksPath}}));
   assert.throws(()=>modeledRequest(bytes,invalid,{modelSha256:sha(invalid),imageSha256}),assert.AssertionError);
 }
 const shared=structuredClone(model);
 delete shared.openid.jwksPath;
 const sharedBytes=Buffer.from(canonical(shared));
 assert.throws(()=>modeledRequest(bytes,sharedBytes,{modelSha256:sha(sharedBytes),imageSha256}),assert.AssertionError);
 const manifest=run('bootstrap/package-slot.mjs',root,materialized?'--model-materialized':grants?'--model-grants':'--model-shell',path,modelSha256,fixed,imageSha256,requestSha256).trim();
 assert.match(manifest,/^[a-f0-9]{64}$/);
 console.log({modelSha256,imageSha256,requestSha256,manifest});
 return {root,keys,manifest,imageSha256};
}

// Use the same manifest-checked package, database and keys after the peer
// worker closes. Skip no discovery steps when changing issuer routes.
export async function consentAfterReplay(built,probe,raw){
 const manifest=readFileSync(join(built.root,'SHA256SUMS'));
 assert.equal(sha(manifest),built.manifest);
 for(const line of manifest.toString().trim().split('\n')){
   const [pin,name]=line.split('  ');
   assert.equal(sha(readFileSync(join(built.root,name))),pin);
 }
 const {openSlot}=await import(resolve(built.root,'slot.mjs'));
 const {issuer}=JSON.parse(JSON.parse(raw).assets[sourcePath].bodyText).runtime;
 const {openid:{clients}}=JSON.parse(readFileSync(join(built.root,'publisher-installation-request.json')));
 const options={origin:'https://bridge.test',database:probe.database,ledgerSha256:probe.ledgerSha256,openid:{keys:built.keys}};
 await assert.rejects(openSlot({...options,openid:null}),/Invalid isolated/);
 await exerciseConsent(openSlot,options,clients,issuer.discovery);
}
