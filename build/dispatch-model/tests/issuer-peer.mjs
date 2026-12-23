// Disposable issuer exercise. No private key material leaves this process.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash,KeyObject} from 'node:crypto';
import assert from 'node:assert/strict';
import {exerciseConsent} from './issuer-slot-browser.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {modeledRequest} from '../verifier/publisher-installation.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const pack=x=>Buffer.from(JSON.stringify(x));

export async function buildIssuerPeer(dir,journeys,grants=false,signing=false,bound=false){
 assert.ok(!(signing&&bound));
 mkdirSync(dir,{mode:0o700});
 const model=JSON.parse(readFileSync('tests/peer-origin.json'));
 const keys={
  RS256:await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},false,['sign','verify']),
  EdDSA:await crypto.subtle.generateKey('Ed25519',false,['sign','verify'])
 };
 const clients=Object.keys(keys).map(algorithm=>({client_id:'client-'+algorithm,redirect_uri:'https://client.example.test/'+algorithm,algorithm}));
 model.openid={jwksPath:'/oauth/identity/jwks.json',keys:Object.entries(keys).map(([alg,pair])=>{
  const pub=KeyObject.from(pair.publicKey);
  return {...pub.export({format:'jwk'}),alg,kid:'issuer-'+sha(pub.export({format:'der',type:'spki'})),use:'sig'};
 }),clients};
 const root=join(dir,'package'),path=join(dir,'origin.json'),image=join(dir,'bundle.json');
 const modelBytes=Buffer.from(canonical(model)),modelSha256=sha(modelBytes);
 writeFileSync(path,modelBytes);
 const run=(cmd,...args)=>execFileSync(process.execPath,[cmd,...args],{encoding:'utf8'});
 run('bootstrap/isolated-oauth.mjs',bound?'--bound-issuer':signing?'--model-signing':'--model-ownership',path,modelSha256,image);
 const {installVisibility}=await import(resolve(journeys,'bootstrap/profile-visibility.mjs'));
 const doc=JSON.parse(readFileSync(image));
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const library='/artifacts/prism-runtime-library.json';
 const [source,lib]=[sourcePath,library].map(p=>JSON.parse(doc.assets[p].bodyText));
 if(signing)assert.ok(lib.drivers.controller.some(part=>typeof part==='string'&&part.includes('const pendingAudience=new WeakMap()')));
 else installVisibility(lib);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 const r=await (await boot(host,wasmBytes,assets))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,r.structuredContent.code);
 const child=r.structuredContent.bundle;
 assert.ok(child.wasmBase64===doc.wasmBase64);
 const bytes=pack(child),imageSha256=sha(bytes);
 assert.ok(bytes.length<8388608);
 const fixed=join(dir,'visible.json');
 writeFileSync(fixed,bytes);
 const spec=modeledRequest(bytes,modelBytes,{modelSha256,imageSha256});
 const requestSha256=sha(canonical(spec));
 // The origin model must reject alternate endpoints even under a matching fixture hash.
 for(const jwksPath of ['/.well-known/jwks.json','https://other.test/keys','/oauth/identity/jwks.json?x']){
   const invalid=Buffer.from(canonical({...model,openid:{...model.openid,jwksPath}}));
   assert.throws(()=>modeledRequest(bytes,invalid,{modelSha256:sha(invalid),imageSha256}),assert.AssertionError);
 }
 const shared=structuredClone(model);
 delete shared.openid.jwksPath;
 const sharedBytes=Buffer.from(canonical(shared));
 assert.throws(()=>modeledRequest(bytes,sharedBytes,{modelSha256:sha(sharedBytes),imageSha256}),assert.AssertionError);
 const manifest=run('bootstrap/package-slot.mjs',root,grants?'--model-grants':'--model-shell',path,modelSha256,fixed,imageSha256,requestSha256).trim();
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
