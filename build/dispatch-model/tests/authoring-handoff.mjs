// Build a private review package from the compiler edits. Never execute the
// emitted write requests. A successful handoff does not authorize a release.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost} from './runtime.mjs';
import {verifyEditedReview} from './subject.mjs';
import {canonical} from '../verifier/canonical.mjs';
const read=id=>JSON.parse(fs.readFileSync('build/'+id+'.json'));
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const decisions=process.argv.includes('--decisions');
const factor=process.argv.includes('--factor');
const planner=process.argv.includes('--plan');
const integrated=process.argv.includes('--integrated');
const target=decisions?'decisions':factor?'factor':planner?'plan':integrated?'integrated':'workspace';
const workspace=decisions||factor||planner||integrated||process.argv.includes('--workspace');
const seed=read(workspace?target+'-seed':'bundle'),revision=read(workspace?target+'-child':'revision');
const report=read(workspace?target+'-review':'authoring-review');
assert.equal(hash(seed),workspace?report.results[0].bundle:report.parent);
assert.equal(hash(revision),workspace?report.results.at(planner?1:-1).bundle:report.revisions[1].bundle);
const host=await loadHost(seed.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(seed,null,seed.manifest.sha256,0,new Set(),'fixture');
const call=await boot(host,decoded.wasmBytes,decoded.assets);
const edits=workspace?(await import('./'+target+'-inputs.mjs')).edits:[{contract:'expression.dispatch.v1',columns:['scalars','containers']},{contract:'expression.dispatch.v1',columns:['boolean','integer','text','array','object']}].map(value=>({op:'defineProjection',value}));
const context={view:'handoff',expectedSource:seed.manifest.sourceBlake3,edits,includeUploads:true,
 summary:decisions?'Review the generated Testnet and Studio drawer assignments':factor?'Review draft arguments and build lineage projections':planner?'Review the model-generated expression planner':integrated?'Review nine model-generated compiler services':workspace?'Review eight model-generated compiler services':'Review the model-generated expression dispatcher',
 operations:[{op:'upsert_concern',prism:'otel',payload:{id:'review-handoff',summary:'Review the compiler preview',pattern:'pat.independent-verifier-evidence-closure'}}]};
const result=await call({action:'rebuild_workspace',context});
const plan=result.structuredContent;
assert.ok(!result.isError,plan.code);
assert.equal(plan.releaseReady,false);
assert.deepEqual(plan.checkpoint.operations,edits);
const subject=verifyEditedReview(revision,plan);
if(decisions){
 const reviewed=read('decisions-inspection');
 assert.equal(subject,reviewed.reviewSubjectBlake3);
 assert.equal(hash(revision),reviewed.bundleSha256);
 assert.equal(seed.manifest.sha256,revision.manifest.sha256);
 // Even with an identical kernel, a receipt for the successor cannot
 // establish the result of the original build.
 assert.throws(()=>verifyEditedReview(seed,plan),{code:'ERR_ASSERTION'});
}
assert.equal(plan.binding.reviewSubjectBlake3,subject);
assert.equal(plan.binding.publisher,'uor://uor.foundation');
assert.equal(plan.binding.target,'uor://uor/containers');
assert.equal(plan.binding.libraryBlake3,plan.libraryBlake3);
assert.equal(plan.finish.arguments.expectedRevision,plan.parentRevision);
assert.equal(plan.finish.arguments.releaseKappa,plan.bundleBlake3);
assert.equal(plan.finish.arguments.candidateRevision,revision.manifest.sourceBlake3);
assert.equal(plan.finish.arguments.visibility,'private');
assert.equal(plan.uploads.length,plan.uploadCount);
const files=new Map();
for(const {name,arguments:part} of plan.uploads){
 assert.equal(name,'prism_workspace_draft');
 assert.equal(part.visibility,'private');
 assert.equal(part.action,'put_artifact');
 assert.equal(part.draftId,plan.finish.arguments.draftId);
 const chunks=files.get(part.path)??[];
 assert.equal(part.chunkIndex,chunks.length);
 chunks.push(Buffer.from(part.contentBase64,'base64'));files.set(part.path,chunks);
}
assert.deepEqual([...files.keys()],['/workspace/edit.json','/artifacts/console-ui-model.json','/manager-app.js']);
for(const [p,parts] of files){
 const text=p==='/workspace/edit.json'?canonical(plan.checkpoint):revision.assets[p].bodyText;
 assert.ok(Buffer.concat(parts).equals(Buffer.from(text)),p);
}
const summary={scope:'private handoff plan only, no uploads',bundleSha256:hash(revision),subject,releaseReady:plan.releaseReady,files:[...files.keys()],parts:plan.uploads.length};
fs.writeFileSync(workspace?'build/'+target+'-handoff.json':'build/authoring-handoff.json',JSON.stringify(summary,null,2)+'\n');
console.log('Private handoff matches the independently reviewed compiler revision');
