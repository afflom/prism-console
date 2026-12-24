// Disposable issuer keys and public synthetic subjects, no external I/O.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {generateKeyPairSync,sign} from 'node:crypto';
import {cpSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {assemble} from '../foundation/delivery/prepare.mjs';
import {canonical} from '../../verifier/canonical.mjs';
import {released,rows,key,sha} from '../../tests/ledger-activation.mjs';

const read=path=>JSON.parse(readFileSync(path));
const installed=(path,file)=>import(pathToFileURL(join(path,file)).href);

test('only explicitly selected, signed and current reviewers enter an unsigned release model',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'prism-review-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const verified=join(dir,'verified'),isolated=join(dir,'isolated');
 assemble(fileURLToPath(new URL('../cloudflare/worker/shim52.mjs',import.meta.url)),verified);
 for(const [from,to] of [['./activation.mjs','activation.mjs'],
   ['../../models/ledger-genesis.json','issuer/models/ledger-genesis.json'],
   ['../../verifier/ledger-genesis.mjs','issuer/verifier/ledger-genesis.mjs']])
   cpSync(new URL(from,import.meta.url),join(verified,to));
 cpSync(verified,isolated,{recursive:true});
 const pair=generateKeyPairSync('ed25519'),raw=pair.publicKey.export({format:'jwk'}).x;
 const source=read(new URL('../../models/workspace.json',import.meta.url));
 const path='/mcp-snapshot.json',certPath='/uor-signature.json';
 const original=source.models[path];
 const current=structuredClone(released);
 const identity=JSON.parse(Buffer.from(current.assets.get(certPath).body));
 const cert=identity.certificate;
 cert.publicKey.raw=raw;
 current.assets.set(certPath,{body:Buffer.from(JSON.stringify(identity))});
 const policy=read(join(verified,'issuer/models/issuer-projection.json'));
 for(const name of ['issuer-certificate','authority-root','issuer-projection']){
   const dest=join(isolated,'issuer/models/'+name+'.json');
   writeFileSync(dest,JSON.stringify(name==='issuer-certificate'?cert:
     {...read(dest),certificateSha256:sha(canonical(cert))}));
 }
 const {prepareReplayActivation:prepare}=await installed(isolated,'activation.mjs');
 const {prepareReplayActivation:production}=await installed(verified,'activation.mjs');
 const {makeStatement}=await installed(isolated,'attested.mjs');
 const publisher=cert.subject;
 const people=[1,2,3].map(i=>({subject:'uor://sample-'+i,publicKeyRaw:key(i),role:i===3?'contributor':'maintainer'}));
 const directory={type:policy.directoryType,publisher,issuedCertificates:people.map(({subject,publicKeyRaw,role})=>
   ({certificate:{issuer:publisher,subject,role,publicKey:{raw:publicKeyRaw},revoked:false,attestedClaims:[]}}))};
 const head={publisher,authorityKappa:cert.authorityKappa,bindingHead:cert.bindingHead,
   revision:source.parentRevision,logIndex:8,receipt:{databaseId:sha('db'),sequence:3,digest:sha('receipt')},
   directorySha256:sha(JSON.stringify(directory)),grantContinuity:policy.grantContinuity};
 const now=Math.floor(Date.now()/1000);
 function proof(expiresAt=now+90){
   const data=Buffer.from(canonical(makeStatement({head,issuedAt:now-20,expiresAt,directory})));
   const payloadType=policy.payloadType;
   const pae=Buffer.concat([Buffer.from('DSSEv1 '+payloadType.length+' '+payloadType+' '+data.length+' '),data]);
   return {payloadType,payloadBase64:data.toString('base64'),publicKeyRaw:raw,
     signatureBase64:sign(null,pae,pair.privateKey).toString('base64')};
 }
 const input={workspace:source,readIssuerHead:()=>head,readActivation:()=>current,
   envelope:proof(),publicReviewers:[people[0]]};
 const result=prepare(input);
 assert.deepEqual(result,{...original,pureKappaGenesis:{...original.pureKappaGenesis,
   replayRoleBindings:rows(people[0].subject,people[0].publicKeyRaw)}});
 assert.equal(original.pureKappaGenesis.replayRoleBindings,undefined);
 assert.deepEqual(result.roleBindings,original.roleBindings);
 const text=JSON.stringify(result);
 for(const secret of ['issuedCertificates','attestedClaims',people[1].subject,people[1].publicKeyRaw,
   people[2].subject,head.directorySha256,head.receipt.digest,input.envelope.signatureBase64])assert.ok(!text.includes(secret));
 const both=reviewers=>prepare({...input,publicReviewers:reviewers}).pureKappaGenesis.replayRoleBindings;
 assert.deepEqual(both([people[0],people[1]]),both([people[1],people[0]]));
 const refused=/Replay activation evidence refused/;
 assert.throws(()=>production(input),refused);
 const changed=snapshot=>({...source,models:{[path]:snapshot}});
 for(const patch of [
   {publicReviewers:[]},{publicReviewers:[people[0].subject]},{publicReviewers:[people[0],people[0]]},
   {publicReviewers:[people[2]]},{publicReviewers:[{...people[2],role:'maintainer'}]},
   {publicReviewers:[{...people[0],publicKeyRaw:people[1].publicKeyRaw}]},
   {publicReviewers:[{...people[0],scope:policy.scope}]},{publicReviewers:[{...people[0],subject:publisher}]},
   {envelope:proof(now-1)},{envelope:{...proof(),signatureBase64:Buffer.alloc(64).toString('base64')}},
   {workspace:changed({...original,roleBindings:rows()})},{workspace:{...source,parentRevision:sha('old')}},
   {readActivation:()=>released},{readIssuerHead:()=>({...head,logIndex:head.logIndex+1})},
   {readIssuerHead:()=>({...head,receipt:{...head.receipt,digest:sha('stale')}})}
 ])assert.throws(()=>prepare({...input,...patch}),refused);
 let calls=0;
 assert.throws(()=>prepare({...input,readActivation:()=>calls++?released:current}),refused);
 calls=0;
 assert.throws(()=>prepare({...input,readIssuerHead:()=>calls++?null:head}),refused);
 const next=structuredClone(current),site=JSON.parse(Buffer.from(next.assets.get(path).body));
 site.pureKappaGenesis=result.pureKappaGenesis;
 next.assets.set(path,{body:Buffer.from(JSON.stringify(site))});
 const prior={...input,readActivation:()=>next,workspace:changed(result)};
 assert.throws(()=>prepare({...prior,publicReviewers:[people[1]]}),refused);
 assert.deepEqual(prepare(prior),result);
});
