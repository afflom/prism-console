// Check a saved record against its detached signature, for both record types.
// All keys, receipts and records here are synthetic.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,createPrivateKey,generateKeyPairSync,sign} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {canonical} from '../verifier/canonical.mjs';
import {signingBytes,payloadType} from '../verifier/evidence-review.mjs';
import {installationReceipt,receiptType,reviewerCertificate} from '../verifier/publisher-review.mjs';
import {checkSavedReview} from '../verifier/saved-review.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex'),digest=x=>x.repeat(64),publisher='uor://uor.foundation',subject='uor://reviewer';
const newKey=()=>generateKeyPairSync('ed25519').privateKey.export({format:'jwk'}),key=newKey(),stranger=newKey();
const certify=(by,change)=>({type:'prism.publisher.directory.v1',publisher,issuedCertificates:[{certificate:{issuer:publisher,revoked:false,role:'maintainer',subject,publicKey:{raw:by.x},...change}}]});
const install=change=>{const receipt=Buffer.from(JSON.stringify({type:receiptType,publisher,bundleSha256:digest('a'),entryPointSha256:digest('b'),ledgerSha256:digest('c'),...change}));
 return {receipt,installation:{kind:'publisher-testnet',publisher,installationSha256:sha(receipt),ledgerSha256:JSON.parse(receipt).ledgerSha256}}};
const trusted={directory:certify(key),reviewer:subject,...install()};
const records={
 review:['prism-publisher-review','independent-review.json',{evidence:{reopened:{bundleSha256:digest('d')}},publisher:{sessions:[{step:'reopen',responses:4}]}},{'reviewed-bundle.json':digest('d')}],
 generations:['prism-hosted-self-generation','self-generation.json',{journey:{environment:'publisher'},reviews:[{generation:'first',bundleSha256:digest('d')},{generation:'second',bundleSha256:digest('e')}],publisher:{sessions:[{step:'first-review',responses:4}]}},
   {'first-generation.json':digest('d'),'second-generation.json':digest('e')}]
};
function seal([type,file,record,covers],by=key,change=()=>{}){
 const reviewer=reviewerCertificate(trusted.directory,subject);
 const statement={_type:'https://in-toto.io/Statement/v1',subject:[...Object.entries(covers),[file,sha(canonical(record))]].map(([name,sha256])=>({name,digest:{sha256}})),
   predicateType:'https://uor.foundation/predicates/'+type+'/v1',predicate:{publisher,reviewer:{subject,certificateSha256:reviewer.certificateSha256},installation:installationReceipt(trusted.installation,trusted.receipt)}};
 change(statement);const payload=Buffer.from(canonical(statement));
 return {payloadType,payloadBase64:payload.toString('base64'),publicKeyRaw:by.x,signatureBase64:sign(null,signingBytes(payload),createPrivateKey({key:by,format:'jwk'})).toString('base64')};
}
const flip=text=>{const bytes=Buffer.from(text,'base64');bytes[0]^=1;return bytes.toString('base64')};
for(const [name,parts] of Object.entries(records)){
 const [,,record]=parts,envelope=seal(parts),check=(r=record,e=envelope,t=trusted)=>checkSavedReview(r,e,t);
 test('accepts a saved '+name+' record',()=>{
   const result=check();
   assert.deepEqual([result.recordSha256,result.keySha256,result.signatureVerified,result.releaseReady],[sha(canonical(record)),sha(key.x),true,false]);
   // Neither an attached copy of the envelope nor a derived verdict is covered.
   assert.deepEqual(check({...record,review:{any:'verdict'},publisher:{...record.publisher,envelope}}),result);
 });
 const refused={
   'a changed record':()=>[{...record,note:1}],
   'a changed session':()=>[{...record,publisher:{sessions:[]}}],
   'another attached envelope':()=>[{...record,publisher:{...record.publisher,envelope:seal(parts,stranger)}}],
   'another signer':()=>[,seal(parts,stranger)],
   'a relabeled signer':()=>[,{...seal(parts,stranger),publicKeyRaw:key.x}],
   'a changed signature':()=>[,{...envelope,signatureBase64:flip(envelope.signatureBase64)}],
   'a changed statement':()=>[,{...envelope,payloadBase64:Buffer.from(Buffer.from(envelope.payloadBase64,'base64').toString().replace(digest('d'),digest('f'))).toString('base64')}],
   'another encoding':()=>[,{...envelope,payloadBase64:Buffer.from(JSON.stringify(JSON.parse(Buffer.from(envelope.payloadBase64,'base64')),null,1)).toString('base64')}],
   'another payload type':()=>[,{...envelope,payloadType:'text/plain'}],
   'no envelope':()=>[,{}],
   'a certificate for another key':()=>[,,{...trusted,directory:certify(stranger)}],
   'a revoked certificate':()=>[,,{...trusted,directory:certify(key,{revoked:true})}],
   'a reissued certificate':()=>[,,{...trusted,directory:certify(key,{note:'reissued'})}],
   'another reviewer':()=>[,,{...trusted,reviewer:'uor://other'}],
   'another installation':()=>[,,{...trusted,...install({recovery:'another'})}],
   'a receipt for another identity':()=>[,,{...trusted,receipt:install({recovery:'another'}).receipt}],
   // The certified key signs these, but the statement says something else.
   'another statement type':()=>[,seal(parts,key,s=>{s.predicateType='https://uor.foundation/predicates/other/v1'})],
   'an inherited statement type':()=>[,seal(parts,key,s=>{s.predicateType='constructor'})],
   'a missing subject':()=>[,seal(parts,key,s=>{s.subject.shift()})],
   'an added subject':()=>[,seal(parts,key,s=>{s.subject.push({name:'more',digest:{sha256:digest('1')}})})],
   'a repeated subject':()=>[,seal(parts,key,s=>{s.subject.push(s.subject[0])})],
   'another publisher':()=>[,seal(parts,key,s=>{s.predicate.publisher='uor://other'})],
   'another named reviewer':()=>[,seal(parts,key,s=>{s.predicate.reviewer.subject='uor://other'})],
   'another named installation':()=>[,seal(parts,key,s=>{s.predicate.installation.bundleSha256=digest('9')})]
 };
 for(const [reason,change] of Object.entries(refused))test(name+' refuses '+reason,()=>{
   assert.throws(()=>check(...change()),assert.AssertionError);
 });
}
test('does not accept one record type as the other',()=>{
 const envelope=seal(records.review);
 assert.throws(()=>checkSavedReview(records.generations[2],envelope,trusted));
});
test('checks saved files without a connection',()=>{
 const dir=mkdtempSync(join(tmpdir(),'prism-saved-')),cli=fileURLToPath(new URL('../verifier/saved-review.mjs',import.meta.url));
 try{
   const save=(name,value)=>{writeFileSync(join(dir,name),Buffer.isBuffer(value)?value:JSON.stringify(value,null,1));return join(dir,name)};
   const files=[save('record',records.generations[2]),save('envelope',seal(records.generations)),save('directory',trusted.directory),subject,save('identity',trusted.installation),save('receipt',trusted.receipt)];
   const run=args=>execFileSync(process.execPath,[cli,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
   assert.equal(JSON.parse(run(files)).signatureVerified,true);
   save('record',{...records.generations[2],note:1});
   assert.throws(()=>run(files),/covers another record/);assert.throws(()=>run(files.slice(1)),/Usage/);
   assert.deepEqual(readFileSync(files[5]),trusted.receipt);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
