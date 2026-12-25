// Reproduce the Prism-emitted UORC application bundle before publishing
// its unsigned artifacts. This is deliberately separate from SCM promotion.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {membershipHost} from './membership-image.mjs';
import {stagedBytes} from '../verifier/uorc.mjs';
const model=file=>JSON.parse(readFileSync(new URL('../models/ledger-'+file+'.json',import.meta.url)));
test('Prism assembles the ledger app and its models with reproducible UORC seals',async()=>{
 const prismModel=model('transition-app'),call=await membershipHost();
 const document=id=>({path:'/artifacts/ledger-'+id+'.json',mediaType:'application/json',
   contentType:'application/json',contentText:JSON.stringify(model(id))});
 const artifacts=[document('transition-app'),{path:'/artifacts/ledger-transition.wasm',
   mediaType:'application/wasm',contentType:'application/wasm',prismModel},
   ...['genesis','membership','transition'].map(document)];
 const reply=await call({artifacts},'prism_assemble_bundle');
 const result=reply.structuredContent;
 assert.ok(!reply.isError&&result?.assembled===true&&result.admissionPassed===true,result?.code);
 assert.deepEqual(result.contradictions,[]);
 assert.deepEqual(result.emissionReceipt,model('transition-receipt'));
 const expected=artifacts.flatMap(({path,contentType,contentText})=>{
   const raw=contentText===undefined?Buffer.from(model('transition-emission').wasmBase64,'base64'):Buffer.from(contentText);
   return stagedBytes(path,contentType,raw,46000).chunks;
 });
 assert.equal(result.totalArtifacts,artifacts.length);
 assert.equal(result.totalChunks,expected.length);
 assert.equal(result.chunks.length,expected.length);
 // response.assembly seals the ordered tag list. The independent bytes
 // comparison below also covers the full frames selected by those tags.
 const proof=await call({receipt:result.emissionReceipt,
   contentText:JSON.stringify(result.requiredChunkTags)},'prism_verify_emission');
 const seal=proof.structuredContent;
 assert.equal(seal?.verified,true);
 assert.equal(seal.code,'EMISSION_VERIFIED');
 assert.equal(seal.computedSeal,result.emissionReceipt.emissionTagSha256);
 assert.equal(seal.computedContentBlake3,result.emissionReceipt.outputBlake3);
 assert.deepEqual(result.requiredChunkTags,expected.map(t=>t.tagSha256));
 for(const [i,chunk] of expected.entries()){
   const actual=result.chunks[i];
   assert.ok(isDeepStrictEqual(actual,chunk),chunk.path+' mismatched '+
     Object.keys(chunk).filter(k=>!isDeepStrictEqual(actual[k],chunk[k])).join(','));
 }
 if(process.env.PRISM_LEDGER_BUNDLE_OUTPUT){
   writeFileSync(process.env.PRISM_LEDGER_BUNDLE_OUTPUT,JSON.stringify(result)+'\n',{flag:'wx'});
 }
});
