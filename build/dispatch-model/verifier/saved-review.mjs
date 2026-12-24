// Check the signature on a review record that was saved earlier. This opens no
// connection and repeats no review: a new run would be another record, which the
// envelope does not cover. The directory, reviewer, installation identity and
// receipt come from the operator, never from the record or the envelope.
// It proves who signed these exact bytes for which installation. Whether the
// record's findings suffice is for the reviewer of that record type to judge.
// node verifier/saved-review.mjs RECORD ENVELOPE DIRECTORY SUBJECT IDENTITY RECEIPT
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {canonical} from './canonical.mjs';
import {authenticateReview} from './evidence-review.mjs';
import {installationReceipt,reviewerCertificate} from './publisher-review.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
// Each statement type names its record file and what else it must cover.
const types={
 'https://uor.foundation/predicates/prism-publisher-review/v1':['independent-review.json',record=>({'reviewed-bundle.json':record.evidence.reopened.bundleSha256})],
 'https://uor.foundation/predicates/prism-hosted-self-generation/v1':['self-generation.json',record=>Object.fromEntries(record.reviews.map(r=>[r.generation+'-generation.json',r.bundleSha256]))]
};
export function checkSavedReview(record,envelope,{directory,reviewer:subject,installation,receipt}){
 const reviewer=reviewerCertificate(directory,subject),installed=installationReceipt(installation,receipt);
 assert.equal(typeof envelope?.payloadBase64,'string','The envelope has no statement');
 const statement=JSON.parse(Buffer.from(envelope.payloadBase64,'base64'));
 // This refuses another key, another encoding and a changed statement.
 authenticateReview(envelope,statement,reviewer.publicKey);
 assert.ok(Object.hasOwn(types,statement.predicateType),'Unknown review statement');
 const [file,covers]=types[statement.predicateType];
 // The record may already carry this envelope. It must not carry another one.
 const {review:_,publisher:{envelope:kept,...publisher},...rest}=record;
 if(kept!==undefined)assert.deepEqual(kept,envelope,'The record carries another signature');
 const expected={...covers(record),[file]:sha(canonical({...rest,publisher}))};
 const names=statement.subject.map(row=>row.name);
 assert.equal(new Set(names).size,names.length);
 assert.deepEqual(Object.fromEntries(statement.subject.map(({name,digest})=>[name,digest.sha256])),expected,'The signature covers another record');
 const {predicate}=statement;
 assert.equal(predicate.publisher,directory.publisher,'The statement names another publisher');
 assert.deepEqual(predicate.reviewer,{subject:reviewer.subject,certificateSha256:reviewer.certificateSha256},'The statement names another reviewer');
 assert.deepEqual(predicate.installation,installed,'The statement names another installation');
 return {recordSha256:expected[file],predicateType:statement.predicateType,reviewer:reviewer.subject,keySha256:reviewer.keySha256,...installed,signatureVerified:true,releaseReady:false};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [record,envelope,directory,reviewer,installation,receipt,...more]=process.argv.slice(2),json=file=>JSON.parse(readFileSync(file));
 assert.ok(receipt&&!more.length,'Usage: saved-review.mjs RECORD ENVELOPE DIRECTORY SUBJECT IDENTITY RECEIPT');
 console.log(JSON.stringify(checkSavedReview(json(record),json(envelope),{directory:json(directory),reviewer,installation:json(installation),receipt:readFileSync(receipt)}),null,1));
}
