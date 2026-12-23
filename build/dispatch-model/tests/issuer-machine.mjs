// From the #35 model directory, run this script with the #27 model directory.
// Both worker opens use the same disposable package. No private key is persisted.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {canonical} from '../verifier/canonical.mjs';
import {prepareReplay} from './machine-slot-replay.mjs';
import {inventory,outcomes} from '../verifier/machine-journeys.mjs';
const {buildIssuerPeer}=await import(resolve('tests/issuer-peer.mjs'));
const {publisherResolver}=await import(resolve('tests/publisher-resolver.mjs'));
const {fixtureDirectory}=await import(resolve('tests/runtime.mjs'));
const {bindSlotPackage,verifyModeledInstallation,modeledRequest}=await import(resolve('verifier/publisher-installation.mjs'));
const sha=b=>createHash('sha256').update(b).digest('hex');
const pack=o=>Buffer.from(canonical(o));
const dir=mkdtempSync(join(tmpdir(),'machine-issuer-'));
try{
 const bound=process.argv.includes('--bound-issuer');
 const built=await buildIssuerPeer(join(dir,'issuer'),resolve(process.argv[2]),bound,false,bound);
 const bytes=readFileSync(join(built.root,'publisher-testnet.json'));
 const imageSha256=bound?'2b0322378581f74030ed89302dee1c676ede0bb971afc9bac57ddbb3ab59c211':'9657c7658720a644db2f1d6f363b07c497b053e94a60f5ea814f88e307648ad6';
 assert.equal(sha(bytes),imageSha256);
 const model=readFileSync(join(dir,'issuer/origin.json')),modelSha256=sha(model);
 const request=modeledRequest(bytes,model,{imageSha256,modelSha256}),requestSha256=sha(pack(request));
 const ledgerSha256=sha('fixture ledger'),slotSha256=sha('fixture slot');
 const receipt=pack({type:'prism.publisher.installation.v1',publisher:request.publisher,requestSha256,
   scope:'isolated-testnet',status:'installed',bundleSha256:imageSha256,entryPointSha256:request.entryPointSha256,
   slotSha256,ledgerSha256,recoveryReportSha256:sha('fixture recovery')});
 const verified=verifyModeledInstallation(bytes,model,{imageSha256,modelSha256,requestSha256},receipt,sha(receipt));
 const installation=bindSlotPackage(verified,requestSha256,{PRISM_PACKAGE_DIR:built.root,
   PRISM_PACKAGE_PIN:built.manifest,PRISM_SLOT_PIN:slotSha256});
 const {initialize}=await import(join(built.root,'storage.mjs'));
 const {openSlot}=await import(join(built.root,'slot.mjs'));
 const database=join(dir,'slot.sqlite');
 initialize(database,ledgerSha256);
 await publisherResolver(bytes,async()=>{throw Error('External request')},false,undefined,false,undefined,bound?'issuer-bound':'issuer-peer');
 const replay=await prepareReplay(bytes,installation);
 const bundle=JSON.parse(bytes),context=inventory(bundle);
 // A distinct valid issuer can use identical image bytes. Its response
 // must fail against the first installation's verified public key digest.
 const other=JSON.parse(model);
 const {publicKey}=generateKeyPairSync('ed25519');
 other.openid.keys[1]={...publicKey.export({format:'jwk'}),alg:'EdDSA',use:'sig',
   kid:'issuer-'+sha(publicKey.export({type:'spki',format:'der'}))};
 const second=modeledRequest(bytes,pack(other),{imageSha256,modelSha256:sha(pack(other))});
 assert.notEqual(sha(pack(second)),requestSha256);
 for(let n=0;n<2;n++){
   const slot=await openSlot({origin:installation.origin,ledgerSha256,database,directory:fixtureDirectory(),openid:{keys:built.keys}});
   try{
     const rows=await replay(slot.fetch);
     const values=rows[1].evidence.map(r=>r.value);
     const publisher={jwks:values[0],issuerKeysSha256:installation.jwksSha256};
     values[1].issuer={keys:second.openid.keys};
     assert.throws(()=>outcomes('MJ-20',values,{bundle,...context,publisher}),/Unreviewed issuer keys/);
   }finally{await slot.close()}
 }
 console.log('Two opens, namespace and issuer verified separately. Other issuer refused on the same image.');
}finally{rmSync(dir,{recursive:true,force:true})}
