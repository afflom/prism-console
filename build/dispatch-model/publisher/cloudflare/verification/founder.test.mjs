import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createPublicKey,generateKeyPairSync} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {releaseSigner,appoint,foundingDirectory,checkFirstInstall} from '../founder.mjs';
import {publisherHost} from '../worker/shim52.mjs';

const host=publisherHost(null),subject='uor://fixture-steward';
const key=generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}).x;
const name='fixture-worker';
const id='01234567-0000-0000-0000-000000000000';
const active=[{version_id:id,percentage:100}];
const query=(versions,bindings,versionId=id)=>args=>args[0]==='deployments'?
  {versions}:{id:versionId,resources:{bindings}};

test('displayed key corresponds to the unique 1.52.0 edge kernel head in the pinned public record',()=>{
 const log=readFileSync(new URL('./public-log.json',import.meta.url));
 assert.equal(createHash('sha256').update(log).digest('hex'),'a9cdd44c985c0a0d4616eb6e56ca25ef1d030b99ed6a77111fba4bd65e361d14');
 const heads=Object.values(JSON.parse(log)).filter(row=>{
   const p=JSON.parse(Buffer.from(row.attestation.data,'base64'));
   return p.predicateType==='https://uor.foundation/predicates/edge-kernel-head/v1'&&p.predicate.version==='1.52.0';
 });
 assert.equal(heads.length,1);
 const {signatures}=JSON.parse(Buffer.from(heads[0].body,'base64')).spec.content.envelope;
 assert.equal(signatures.length,1);
 const jwk=createPublicKey(Buffer.from(signatures[0].publicKey,'base64')).export({format:'jwk'});
 assert.equal(jwk.crv,'Ed25519');
 assert.equal(jwk.x,releaseSigner);
});

test('one explicit human appointment is accepted by the generated directory reader',async()=>{
 const prompts=[],entries=[subject,'APPOINT '+subject+' ON '+name];
 const result=await appoint(host,name,true,prompt=>{prompts.push(prompt);return entries.shift()});
 assert.ok(prompts.at(-1).includes(releaseSigner));
 assert.ok(prompts.at(-1).includes(host.PRIVATE_DIRECTORY.publisher));
 assert.deepEqual(host.readDirectory(result).issuedCertificates,[{certificate:{
   subject,issuer:'uor://uor.foundation',publicKey:{raw:releaseSigner},role:'maintainer',revoked:false
 }}]);
 for(const response of ['', 'yes','APPOINT '+subject+' ON other']){
   const answers=[subject,response];
   await assert.rejects(appoint(host,name,true,()=>answers.shift()),/cancelled/);
 }
});

test('refuse agent, publisher, truncated, noncanonical and empty inputs',()=>{
 assert.equal(host.readDirectory(foundingDirectory(host,subject,key)).issuedCertificates.length,1);
 for(const bad of ['',subject+'/agents/demo',host.PRIVATE_DIRECTORY.publisher,'someone@example.org'])
   assert.throws(()=>foundingDirectory(host,bad,key));
 for(const bad of ['',key.slice(0,10),key+'=','A'.repeat(43),key.slice(0,-1)+'B'])
   assert.throws(()=>foundingDirectory(host,subject,bad));
});

test('refuse unknown, split or configured deployments, including persisted storage',()=>{
 assert.equal(checkFirstInstall(query(active,[])),id);
 const migrated=args=>({...query(active,[])(args),metadata:{migration_tag:'prior'}});
 for(const bad of [migrated,query([],[]),query(active,undefined),query(active,[],'other'),
   query([...active,...active],[]),query([{version_id:id,percentage:90}],[]),
   ...['PRISM_DIRECTORY','PRISM_DIRECTORY_SEED','PRISM_OAUTH_GRANTS','other'].map(name=>query(active,[{name}]))])
    assert.throws(()=>checkFirstInstall(bad),/No upload/);
});
