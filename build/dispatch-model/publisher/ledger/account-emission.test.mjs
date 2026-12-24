// Reproduce only the changed public assets. Bind each exact byte sequence to
// the released 1.52 guest before anybody prepares a signed successor release.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {join} from 'node:path';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {membershipHost} from '../../tests/membership-image.mjs';
import {stagedBytes} from '../../verifier/uorc.mjs';
import {assembleAccountRestore} from './account-restore.mjs';
import {assembleConsent} from './device-consent.mjs';

const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const app=readFileSync(join(process.env.PRISM_PUBLIC_APP_DIR,'manager-app.js'),'utf8');
const translator=readFileSync(new URL('../cloudflare/worker/shim52.mjs',import.meta.url),'utf8');
const type='text/javascript; charset=utf-8';
const width=38000;
test('Prism reproduces and verifies the account and consent patch frames',async()=>{
 const call=await membershipHost();
 const invoke=async(name,args)=>{
   const {isError,structuredContent}=await call(args,name);
   assert.ok(!isError&&structuredContent,name);
   return structuredContent;
 };
 // Re-evaluate the exact change reviewed by the production 1.52 parent.
 const operations=JSON.parse(readFileSync(new URL('../../models/ledger-account-delta.json',import.meta.url)));
 const testnet=await invoke('prism_verify_testnet',{operations});
 assert.equal(testnet.allPassed,true);
 assert.equal(testnet.userAdmissible,true);
 assert.equal(testnet.userOperationsEvaluated,true);
 assert.equal(testnet.operationsKappa,'blake3:ff8d046b2a2d9d3cf76e29cf154ded1d3bc36da5bed0a3983c9d690f431d45fc');
 assert.equal(testnet.plantedDefectsCaught,52);
 assert.equal(testnet.plantedDefectsTotal,52);
 const revision='daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f';
 const verdict=await invoke('execute_graphql',{query:'query($ops:JSON!,$r:String){evaluateGraphDelta(operations:$ops,expectedRevision:$r)}',variables:{ops:operations,r:revision}});
 const decision=verdict.data.evaluateGraphDelta;
 assert.equal(decision.headRevision,revision);
 assert.equal(decision.admissible,true);
 assert.equal(decision.simdVerified,true);
 assert.deepEqual(decision.contradictions,[]);
 assert.deepEqual(decision.missingFacetsGraph,[]);
 assert.equal(decision.patternVerdict.monotonicImprovement,true);
 assert.equal(decision.patternVerdict.antiPatternHits,0);
 const inventory=[],outputs=new Map(),frames=[];
 const image=process.env.PRISM_ACCOUNT_BUNDLE&&readFileSync(process.env.PRISM_ACCOUNT_BUNDLE);
 if(image)assert.equal(sha(image),process.env.PRISM_ACCOUNT_BUNDLE_SHA256);
 const release=image&&JSON.parse(image);
 if(release){
   assert.ok(Buffer.from(JSON.stringify(release)).equals(image));
   const manifest=JSON.parse(release.assets['/mcp-manifest.json'].bodyText);
   assert.equal(manifest.version,'1.52.1');
   assert.equal(release.manifest.sha256,sha(Buffer.from(release.wasmBase64,'base64')));
 }
 for(const [path,base,build] of [
   ['/manager-app.js',app,assembleAccountRestore],
   ['/artifacts/edge-translator-shim.js',translator,assembleConsent]
 ]){
   const source=release?release.assets[path].bodyText:build(base);
   if(!release)assert.equal(build(base),source);
   else {
     assert.equal(release.assets[path].contentType,type);
     if(path==='/manager-app.js')assert.ok(source.includes('refreshSelectedAccount'));
     else assert.ok(source.includes('Choose an enrolled Prism account'));
   }
   assert.notEqual(source,base);
   assert.doesNotMatch(source,/github\.com\/afflom\/prism-console|fixture-reviewer|BEGIN [A-Z ]*PRIVATE[ ]KEY|activateGenesis/);
   const bytes=Buffer.from(source);
   const independent=stagedBytes(path,type,bytes,width).chunks;
   for(const [chunkIndex,expected] of independent.entries()){
     const raw=bytes.subarray(chunkIndex*width,(chunkIndex+1)*width);
     const encoded=await invoke('prism_encode_uorc_stage',{path,contentType:type,
       contentBase64:raw.toString('base64'),chunkIndex,chunkCount:independent.length,maxChunkBytes:width});
     assert.equal(encoded.encoded,true);
     assert.deepEqual(encoded.chunks,[expected]);
     frames.push(encoded.chunks[0]);
   }
   inventory.push({path,contentType:type,previousSha256:sha(base),sha256:sha(bytes),
     bytes:bytes.length,requiredChunkTags:independent.map(c=>c.tagSha256)});
   outputs.set(path,bytes);
 }
 const manifest={type:'uor.prism.account-patch.v1',publisher:'uor://uor.foundation',
   baseVersion:'1.52.0',...(release?{targetVersion:'1.52.1',bundleSha256:sha(image)}:{}),inventory};
 const artifact={path:'/artifacts/account-patch.json',mediaType:'application/json',
   contentType:'application/json',contentText:JSON.stringify(manifest)};
 const bundle=await invoke('prism_assemble_bundle',{artifacts:[artifact]});
 assert.equal(bundle.assembled,true);
 assert.equal(bundle.admissionPassed,true);
 assert.deepEqual(bundle.contradictions,[]);
 const expected=stagedBytes(artifact.path,artifact.contentType,Buffer.from(artifact.contentText),46000);
 assert.deepEqual(bundle.chunks,expected.chunks);
 const result=await invoke('prism_verify_emission',{receipt:bundle.emissionReceipt,
   contentText:JSON.stringify(expected.chunks.map(c=>c.tagSha256))});
 assert.equal(result.verified,true);
 assert.equal(result.computedSeal,bundle.emissionReceipt.emissionTagSha256);
 assert.equal(result.computedContentBlake3,bundle.emissionReceipt.outputBlake3);
 const destination=process.env.PRISM_ACCOUNT_REVIEW;
 if(destination){
   mkdirSync(destination);
   mkdirSync(join(destination,'artifacts'));
   const write=(name,data)=>writeFileSync(join(destination,name),data,{flag:'wx'});
   for(const [name,bytes] of outputs)write(name,bytes);
   write(artifact.path,artifact.contentText);
   write('operations.json',JSON.stringify(operations)+'\n');
   write('unsigned-frames.json',JSON.stringify({frames,bundle})+'\n');
 }
});
