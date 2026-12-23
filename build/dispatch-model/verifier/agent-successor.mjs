// Independent J-29 title projection. The signed-in SDK and browser are
// observers of the result. Neither supplies bytes to the reconstruction.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {assembleComponent} from './component.mjs';
import {canonical} from './canonical.mjs';
import {titleDistribution} from './handoff.mjs';
import {identify,matchReview} from './subject.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const digest=b=>'blake3:'+Buffer.from(blake3(Buffer.from(b))).toString('hex');

export function titleSuccessor(image,pin,context){
 assert.equal(sha(image),pin,'Different installation');
 assert.deepEqual(context.edits,[{op:'setTitle',value:'SCM Δ'}]);
 const seed=JSON.parse(image);
 const doc=name=>JSON.parse(seed.assets['/artifacts/'+name+'.json'].bodyText);
 const source=doc('prism-workspace-source'),policy=source.graph.handoff;
 const baseSource=digest(JSON.stringify(source));
 assert.equal(seed.manifest.sourceBlake3,baseSource);
 assert.equal(context.expectedSource,baseSource);
 const kernel=Buffer.from(seed.wasmBase64,'base64');
 assert.equal(sha(kernel),seed.manifest.sha256);
 source.title=context.edits[0].value;
 const bundle=titleDistribution(seed,baseSource,source);
 const bytes=Buffer.from(JSON.stringify(bundle));
 const component=assembleComponent(doc('prism-runtime-library').kernel,source,kernel);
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
