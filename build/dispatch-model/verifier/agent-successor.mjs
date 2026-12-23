import {sharedBrowser,issuerTransport,combinedBrowser,signingBrowser,enrollmentBrowser,combinedEnrollmentBrowser,sharedEnrollmentBrowser} from './combined-origin.mjs';
// Independent J-29 title, peer lifetime and directory projections. The signed-in SDK and browser are
// observers of the result. Neither supplies bytes to the reconstruction.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {assembleComponent} from './component.mjs';
import {canonical} from './canonical.mjs';
import {sourceDistribution,titleDistribution} from './handoff.mjs';
import {identify,matchReview} from './subject.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const digest=b=>'blake3:'+Buffer.from(blake3(Buffer.from(b))).toString('hex');

export function titleSuccessor(image,pin,context){
 assert.deepEqual(context.edits,[{op:'setTitle',value:'SCM Δ'}]);
 return project(image,pin,context,(seed,baseSource,source)=>{
   source.title=context.edits[0].value;
   return titleDistribution(seed,baseSource,source);
 });
}
// Reconstruct the two projections directly from the installed source.
// Neither a compiler response nor a plan supplies the expected values.
export function peerSuccessor(image,pin,context){
 assert.deepEqual(context.edits,[{op:'setPeerFreshness',value:15}]);
 return project(image,pin,context,(seed,baseSource,source)=>{
   const policy=source.runtime.interop;
   assert.equal(policy.maxAgeSeconds,30);
   const prior=JSON.stringify(policy);
   policy.maxAgeSeconds=context.edits[0].value;
   const {child,update}=sourceDistribution(seed,baseSource,source);
   const browser='/manager-app.js',worker='/artifacts/edge-translator-shim.js';
   for(const [path,name] of [[browser,'identityPolicy'],[worker,'INTEROP']]){
     const asset=child.assets[path],prefix='const '+name+'=';
     const parts=asset.bodyText.split(prefix+prior+';');
     assert.equal(parts.length,2,'Expected one installed policy in '+path);
     asset.bodyText=parts.join(prefix+JSON.stringify(policy)+';');
   }
   update('/artifacts/prism-app-bundle-manifest.json',app=>{
     assert.equal(app.entries[browser],digest(seed.assets[browser].bodyText));
     app.entries[browser]=digest(child.assets[browser].bodyText);
   });
   return child;
 });
}
// Disable both optional directory behaviors. The installed worker is the
// only consumer of this policy. The derived service worker carries the
// new source identifier, but the browser and Wasm must remain unchanged.
export function directorySuccessor(image,pin,context){
 assert.deepEqual(context.edits,[{op:'setStreamWildcard',value:0},{op:'setLegacyClaims',value:0}]);
 return project(image,pin,context,(seed,baseSource,source)=>{
   const policy=source.runtime.directory;
   assert.equal(policy.grants.wildcard,'stream');
   assert.equal(policy.legacyClaimsEnabled,1);
   const previous=JSON.stringify(policy);
   policy.grants.wildcard='disabled';
   policy.legacyClaimsEnabled=0;
   const {child}=sourceDistribution(seed,baseSource,source);
   const worker=child.assets['/artifacts/edge-translator-shim.js'],prefix='const PRIVATE_DIRECTORY=';
   const parts=worker.bodyText.split(prefix+previous+';');
   assert.equal(parts.length,2,'Expected one installed directory projection');
   worker.bodyText=parts.join(prefix+JSON.stringify(policy)+';');
   return child;
 });
}
// The independent operator assembler supplies the entire successor.
// Both the installation and successor pins are fixed by the test reviewer.
export function operatorSuccessor(image,context,bytes){
 const installation=sha(image);
 const signing=[signingBrowser,enrollmentBrowser,combinedEnrollmentBrowser,sharedEnrollmentBrowser].find(profile=>installation===profile.projected);
 const shared=installation===sharedBrowser.projected,combined=installation===combinedBrowser.projected;
 assert.equal(sha(bytes),signing?signing.successor:combined?'df1b9a928986f343cba6f84d9603a4bdeb7a474c830158a5971143cd4a53b487':shared?'afcd3f268a6c8c694d352bca1cc234305b9f4484b35d67903c8082235a34132b':'e2e594fb723790ed0d6bcaea5b911f4af01d52bad86952b78910ec9f0d6bd830');
 return project(image,signing?signing.projected:combined?combinedBrowser.projected:shared?sharedBrowser.projected:issuerTransport.projected,context,()=>JSON.parse(bytes));
}
function project(image,pin,context,distribution){
 assert.equal(sha(image),pin,'Different installation');
 const seed=JSON.parse(image);
 const doc=name=>JSON.parse(seed.assets['/artifacts/'+name+'.json'].bodyText);
 const source=doc('prism-workspace-source'),policy=source.graph.handoff;
 const baseSource=digest(JSON.stringify(source));
 assert.equal(seed.manifest.sourceBlake3,baseSource);
 assert.equal(context.expectedSource,baseSource);
 const kernel=Buffer.from(seed.wasmBase64,'base64');
 assert.equal(sha(kernel),seed.manifest.sha256);
 const bundle=distribution(seed,baseSource,source);
 const bytes=Buffer.from(JSON.stringify(bundle));
 const rebuilt=name=>JSON.parse(bundle.assets['/artifacts/prism-'+name+'.json'].bodyText);
 const component=assembleComponent(rebuilt('runtime-library').kernel,rebuilt('workspace-source'),Buffer.from(bundle.wasmBase64,'base64'));
 const checked=identify(bytes.toString(),component);
 const {reviewSubject:subject,reviewSubjectBlake3}=checked;
 const {parentRevision,sourceBlake3,libraryBlake3,bundleBlake3,kernelSha256,ruleTableKappa}=subject;
 const checkpoint={type:'prism.workspace.edit.v1',operations:structuredClone(context.edits),parentRevision,
   baseSource,resultSource:sourceBlake3};
 const checkpointText=canonical(checkpoint),checkpointBlake3=digest(checkpointText);
 const {type,target,publisher}=policy;
 const binding={parentRevision,sourceBlake3,baseSource,libraryBlake3,bundleBlake3,checkpointBlake3,
   type,target,publisher,operations:structuredClone(context.operations),summary:context.summary,
   targetVersion:subject.version,kernelSha256,ruleTableKappa,reviewSubjectBlake3};
 const draftId='release-'+digest(canonical(binding)).slice(7);
 const files=policy.files.map(({path,role})=>{
   const asset=role==='revision'?{contentType:'application/json',bodyText:checkpointText}:bundle.assets[path];
   const raw=Buffer.from(asset.bodyText);
   return {path,contentType:asset.contentType,rawBytes:raw.length,blake3:digest(raw)};
 });
 function compare(plan){
   matchReview(checked,plan);
   assert.equal(plan.releaseReady,false);
   assert.equal(plan.bundleBytes,bytes.length);
   assert.deepEqual(plan.checkpoint,checkpoint);
   assert.equal(plan.checkpointBlake3,checkpointBlake3);
   assert.deepEqual(plan.binding,binding);
   const header=plan.finish.arguments;
   assert.equal(header.draftId,draftId);
   assert.equal(header.kind,type);
   assert.equal(header.targetVersion,subject.version);
   assert.equal(header.bundleRebuild,true);
   assert.deepEqual(header.artifactManifest.map(({path,contentType,rawBytes,blake3})=>
     ({path,contentType,rawBytes,blake3})),files);
 }
 return {bytes,sha256:sha(bytes),reviewSubjectBlake3,compare};
}
