// Upgrade the installed SCM controller input. The release policy owns the
// payload type. Never modify a returned statement or its DSSE bytes.
import assert from 'node:assert/strict';

export function installPublisherHead(library){
 const parts=library.drivers.controller;
 const before='const khPrep=khRes?.prepareKernelHead;';
 const match=parts.filter(x=>typeof x==='string'&&x.includes(before));
 assert.equal(match.length,1);
 const input=match[0];
 assert.equal(input.split(before).length,2);
 const read='const head=preparedStatement(khPrep).predicate;';
 assert.equal(input.split(read).length,2);
 parts[parts.indexOf(input)]=input.replace(before,`
const khWire=khRes?.prepareKernelHead;
const khPrep=Object.freeze({...khWire,
payloadType:khWire?.payloadType??reviewProtocol.policy.payloadType,
paeBase64:khWire?.dssePaeBase64??khWire?.paeBase64});
requireMatch(khWire?.prepared===true&&(!Object.hasOwn(khWire,'paeBase64')||khWire.paeBase64===khPrep.paeBase64),
'Invalid kernel head signing input.');`).replace(read,`
const khDocument=preparedStatement(khPrep);
requireMatch(khDocument._type===reviewProtocol.envelope&&
khDocument.predicateType==='https://uor.foundation/predicates/staged-edge-kernel-head/v1'&&
khDocument.subject?.[0]?.name===reviewProtocol.namespace&&
khDocument.subject[0].digest?.sha256===khPrep.tagSha256&&
khDocument.subject[1]?.digest?.sha256===blobTag&&
sameRecord(khDocument,khPrep.statement),'Prepared kernel statement changed.');
const head=khDocument.predicate;`);
}
