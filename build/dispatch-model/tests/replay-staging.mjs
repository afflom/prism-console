// Local attachment rehearsal for the materialized worker, never a hosted
// installation receipt. The reviewer signs only this disposable ledger.
import {generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import {sha} from '../verifier/hosted-browser.mjs';

export async function localStaging({root,origin,imageSha256,ledgerSha256,modelBytes,directory,doc,signal,checkpoint,bound,compact,peer=false,pins}){
 const load=file=>import(resolve(root,file+'.mjs'));
 const {observationFiles,payloadType}=await load('verifier/evidence-review');
 const {prepareTestnetStaging,serveTestnetStaging}=await load('verifier/testnet-staging-review');
 const {replayCapabilityReport}=await load('tests/staging-vectors');
 const name=peer?'peer-successor':compact?'compact-successor':bound?'bound-successor':checkpoint?'parent-successor':signal?'signal-successor':'replay-successor';
 const read=file=>readFileSync(resolve(root,'build/'+name+file));
 const raw=read('.json'),pin=peer?'ee481a58e072ccccbd32a97353abec9b388495f23e89793392750e97932ad789':compact?'b49e4ad42f19bc89592e61a5713138e23364fb35c174c02be70caad28fa61a03':bound?'8664246ea7d4819ac6131a976b0310ba4f9a92b5924f8d0abd35636e119aec8a':checkpoint?'e74acbe89dddfbf19cce04747372356ac274e6a746294095d601d2a261107895':signal?'80a3fba7351298a8776130345d8ae9c9a9fa6cd0dc178cf41dc8bca1517d3c5f':'f43589e531150b41273e8dda4e2fee7413e94595dab800cee11f10ee134023bd';
 assert.equal(sha(raw),pin);
 const reviewer='uor://staging-reviewer',{privateKey,publicKey}=generateKeyPairSync('ed25519');
 const publicKeyRaw=publicKey.export({format:'jwk'}).x;
 directory.issuedCertificates.push({certificate:{issuer:directory.publisher,subject:reviewer,
   role:'maintainer',revoked:false,publicKey:{raw:publicKeyRaw}}});
 const request={type:'local-materialized-replay',origin,imageSha256,modelSha256:sha(modelBytes)};
 const requestSha256=sha(canonical(request));
 const packageManifestSha256=sha(canonical({requestSha256,manifest:doc.manifest,
   adapterSha256:sha(readFileSync(resolve(root,'publisher/materialized.mjs')))}));
 const slotSha256=sha(canonical({requestSha256,packageManifestSha256,ledgerSha256}));
 const installation=pins??{origin,imageSha256,ledgerSha256,requestSha256,packageManifestSha256,slotSha256};
 const capabilityReport=await replayCapabilityReport(raw);
 const capabilityTranscriptReport=JSON.parse(read('-capability-transcript-report.json')).report;
 const files=Object.fromEntries(Object.entries(observationFiles).map(([k,file])=>[k,k==='capabilities'?
   Buffer.from(canonical(capabilityReport)):read('-probes/'+file)]));
 const base={raw,pin,files,installation,directory,reviewer,publicKey,capabilityReport,capabilityTranscriptReport};
 const {statement,payload,pae,final}=await prepareTestnetStaging(base);
 assert.equal(statement.predicate.eligibleForStable,false);
 assert.equal(statement.predicate.releaseReady,false);
 assert.equal(statement.predicate.stagingBinding.journeys,null);
 const envelope={payloadType,publicKeyRaw,payloadBase64:payload.toString('base64'),
   signatureBase64:sign(null,pae,privateKey).toString('base64')};
 if(pins)return {final,stagingSuccessor:{...base,envelope,final}};
 const serve=await serveTestnetStaging({...base,envelope,final},installation,directory);
 console.log('Isolated staging prepared',sha(final));
 return {final,fetch:(request,slot)=>serve(request,{origin,slot,ledgerSha256,directory,installation})};
}
