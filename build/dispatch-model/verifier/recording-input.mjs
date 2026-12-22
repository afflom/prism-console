// Independent review of the bootstrap delta and of the recorded input bytes.
import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {digest} from './lowering.mjs';
export const recordingInstallation='60c4000fb0bdcf6af4614d684e5f5689c6d188957c39aa07e0b312f487e59dc5';
export const recordingPath='/media/layers.mp3';
export const recordingLayouts={
 'compiler.workspaceCall':'0fa26b910581310ea8c1f2631a17bee75e2fff76570c25d416936a83f616bbd3',
 'compiler.continue':'eda70b389d995920837314d3aae0fb314af32433a38c81f7dd0ac6bc9b2790b3',
 'compiler.assetDocuments':'d183e7a85bf7d5da1e86132b7478f627d60f5902caad3ef9d4d5c98ae0582042'
};
const catalog='/catalog/uor-foundation.json';
export function checkRecordingInstallation(base,candidate,parent,source,oldLibrary,library){
 const expected=structuredClone(parent),expectedLib=structuredClone(oldLibrary);
 const records=expected.models[catalog].items.flatMap(item=>(item.embeds??[]).filter(e=>e.recording).map(e=>e.recording));
 assert.equal(records.length,1);
 const [record]=records,asset=base.assets[recordingPath];
 assert.equal(record.path,recordingPath);
 assert.equal(asset.contentType,record.encodingFormat);
 assert.equal(asset.bodyBase64,record.bodyBase64);
 const bytes=Buffer.from(asset.bodyBase64,'base64');
 assert.equal(bytes.toString('base64'),asset.bodyBase64);
 delete record.bodyBase64;
 record.bytes=bytes.length;
 record.contentDigest='blake3:'+Buffer.from(blake3(bytes)).toString('hex');
 const published=JSON.parse(base.assets[catalog].bodyText).items.flatMap(item=>item.embeds??[])
   .filter(embed=>embed.contentUrl==='https://prism.uor.foundation'+recordingPath);
 assert.equal(published.length,1);
 assert.equal(published[0].contentDigest,record.contentDigest);
 assert.deepEqual(candidate.assets[catalog],base.assets[catalog]);
 assert.deepEqual(candidate.assets[recordingPath],asset);
 for(const [service,pin] of Object.entries(recordingLayouts)){
  const rule=source.runtime.services[service];
  assert.equal(digest(rule),pin);
  expected.runtime.services[service].output=rule.output;
  const bindings=expectedLib.kernel.functions.filter(f=>f.service===service);
  assert.equal(bindings.length,1);bindings[0].layouts=[pin];
 }
 expected.library=source.library;
 assert.deepEqual(source,expected);assert.deepEqual(library,expectedLib);
}
