// Run in the private operator process on the active, isolated installation.
// The operator provides signers for already enrolled subjects. No enrollment,
// directory approvals, generated identities or exported captures here.
import assert from 'node:assert/strict';
import {createHash,createPublicKey,verify} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {readInstallation} from './export-installation.mjs';
import {mountTestnet} from './gateway.mjs';
import {materializedOperator} from './adapter.mjs';
import {discoveryForHandoff} from '../verifier/installation-discovery.mjs';
import {reviewPublisherMachine,requirePublisherReplay} from '../verifier/publisher-machine.mjs';
import {storeMachineCapture} from './machine-capture.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

// These roles belong to the machine inventory only. They are never
// inferred from a deployed operator grant or added to a release directory.
const roles=new Map([
 ['uor://afflom/agents/antigravity','maintainer'],
 ['uor://afflom','maintainer'],
 ['uor://bob','contributor']
]);
export function checkMachineActors(directory,authorizationKey){
 const active=directory.issuedCertificates.map(r=>r.certificate)
   .filter(c=>c.issuer===directory.publisher&&c.revoked===false);
 const actors=new Map();
 for(const [subject,role] of roles){
   const matches=active.filter(c=>c.subject===subject);
   assert.ok(matches.length===1&&matches[0].role===role,'Missing or ambiguous isolated machine role');
   const [certificate]=matches,raw=certificate.publicKey.raw;
   assert.match(raw,/^[a-zA-Z0-9_-]{43}$/);
   assert.ok(raw!==authorizationKey.x&&active.filter(c=>c.publicKey.raw===raw).length===1,
     'Isolated machine keys must be distinct');
   const key=createPublicKey({key:{kty:'OKP',crv:'Ed25519',x:raw},format:'jwk'});
   assert.ok(key.export({format:'jwk'}).x===raw,'Invalid machine key encoding');
   actors.set(subject,{certificate,key,raw});
 }
 return actors;
}

export async function runOperatorMachine({workspace,config,running,signer}){
 assert.equal(typeof signer,'function');
 const {pins,installed}=readInstallation(workspace,config);
 assert.deepEqual(running.pins,pins);
 const {packageDirectory}=config;
 const bytes=readFileSync(join(packageDirectory,'publisher-testnet.json'));
 const installation=discoveryForHandoff(bytes,installed,config);
 assert.ok(installation.oauthJwksSha256);
 const {directory,nextSequence}=running.gateway;
 const current=()=>running.gateway.assertCurrent(pins,directory,nextSequence);
 current();
 const actors=checkMachineActors(directory,config.authorizationKey);
 const bindings=await config.bindings(pins);
 const database=join(workspace,'ledger.sqlite');
 const {resolveActive}=materializedOperator(workspace,config);
 const {signedSessions}=await import('../tests/signed-machine-session.mjs');
 const {runMachine}=await import('../tests/machine-journeys.mjs');
 let worker;
 const sessions=signedSessions(installation,database,async()=>{
   current();
   await worker?.close();
   worker=await mountTestnet({packageDirectory,pins,resolveActive,bindings:{...bindings,directory,database}});
   return worker;
 },{retained:true});
 sessions.identity=(subject,role)=>{
   assert.ok(actors.has(subject)&&roles.get(subject)===role,'Unexpected machine subject or role');
   const {certificate,key,raw}=actors.get(subject);
   const msg='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:raw,aud:pins.origin+'/mcp',
     iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const signature=signer(subject,Buffer.from(msg));
   assert.ok(Buffer.isBuffer(signature)&&verify(null,Buffer.from(msg),key,signature),'Wrong machine signer');
   return {subject,role,certificate,keySha256:sha(raw).slice(0,16),authorization:'Bearer '+msg+'.'+signature.toString('base64url')};
 };
 sessions.review=async(image,raw)=>{
   assert.ok(image.equals(bytes));
   const captureSha256=sha(raw);
   const {result,proof}=await reviewPublisherMachine(bytes,raw,{installation,captureSha256,jwksSha256:installation.jwksSha256});
   requirePublisherReplay(proof,result);
   assert.deepEqual(readInstallation(workspace,config).installed,installed);
   current();
   storeMachineCapture(workspace,raw,captureSha256);
   return {captureSha256,reviewSha256:sha(result)};
 };
 try{
   const review=await runMachine(sessions,bytes);
   assert.ok(review?.captureSha256,'Partial machine run cannot be retained');
   return review;
 }finally{await worker?.close()}
}
