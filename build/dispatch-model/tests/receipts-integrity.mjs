// Exercise the emitted checks against a real kernel-produced plan. No ledger
// credentials, network, browser state or publisher authority are available.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {parse} from 'acorn';
import {blake3} from '@noble/hashes/blake3';
import assert from 'node:assert/strict';
import {loadHost,boot,sourcePath} from './runtime.mjs';
const protocol=process.argv.includes('--protocol'),sealed=protocol||process.argv.includes('--sealed'),route=sealed||process.argv.includes('--route'),scoped=route||process.argv.includes('--interface'),compose=scoped||process.argv.includes('--compose'),limits=compose||process.argv.includes('--policy');
const records=limits||process.argv.includes('--records'),relations=records||process.argv.includes('--relations');
const manifest=relations||process.argv.includes('--manifest-rules');
const profile=protocol?'protocol':sealed?'sealed':route?'route':scoped?'interface':compose?'compose':limits?'policy':records?'records':relations?'relation':manifest?'manifest':'receipts';
const {bootstrap:installation,edits,summary='Check private manifest rules'}=await import('./'+profile+'-inputs.mjs');
import {operations,parameters} from './replay-inputs.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {verifyEditedReview} from './subject.mjs';
const read=name=>readFileSync('build/'+profile+'-'+name+'.json');
const sha=x=>createHash('sha256').update(x).digest('hex');
const digest=bytes=>'blake3:'+Buffer.from(blake3(bytes)).toString('hex');
assert.equal(sha(read('seed')),installation);
const seed=JSON.parse(read('seed')),child=JSON.parse(read('child')),inspection=JSON.parse(read(sealed?'child-inspection':'inspection'));
assert.equal(sha(read('child')),inspection.bundleSha256);
const browser=seed.assets['/manager-app.js'].bodyText,edge=seed.assets['/artifacts/edge-translator-shim.js'].bodyText;
function functions(text,names){
 const top=parse(text,{ecmaVersion:'latest',sourceType:'module'}).body.filter(n=>n.type==='FunctionDeclaration'&&names.includes(n.id.name));
 assert.equal(top.length,names.length);
 const policy=records&&names.includes('checkPrivatePlan')?text.match(scoped?/^const workspaceGuards=.*;$/m:/^const uploadChecks=.*;$/m)[0]+'\n':'';
 const program=policy+top.map(n=>text.slice(n.start,n.end)).join('\n')+'\n({'+names.join(',')+'})';
 return runInNewContext(program,{releaseDigest:digest,canonJsonStr:canonical,b64d:s=>Buffer.from(s,'base64'),UOR_TE:new TextEncoder()},{timeout:1000});
}
const names=[...(relations?['checkPrivateRelations']:[]),'committedPrivatePart','confirmedBytes','confirmedRevision','confirmedHeader','checkpointSource','privateHeader','privateUpload','handoffIdentity','draftFiles','requireMatch','checkPrivatePlan','sameRecord'];
const checks=functions(browser,names);
const transport=functions(edge,['committedPrivatePart','workspaceEnvelope']);
const host=await loadHost(edge);
const d=await host.decodeKernelBundle(seed,null,seed.manifest.sha256,0,new Set(),'fixture');
const run=await boot(host,d.wasmBytes,d.assets,process.argv.includes('--portable'));
const expectedSource=seed.manifest.sourceBlake3;
const context={view:'handoff',expectedSource,edits,summary,operations,includeUploads:true};
const response=await run({action:'rebuild_workspace',context}),plan=response.structuredContent;
assert.ok(!response.isError,plan.code);
assert.equal(plan.releaseReady,false);
assert.equal(verifyEditedReview(child,plan),inspection.reviewSubjectBlake3);
const {uploads,checkpoint,checkpointBlake3}=plan;
const receipt={...plan,reviewSubject:inspection.reviewSubject,reviewSubjectBlake3:inspection.reviewSubjectBlake3,
  parentRevision:inspection.parent,sourceBlake3:inspection.source,bundleBlake3:inspection.bundleBlake3,libraryBlake3:inspection.library};
const preview={result:{checkpoint,checkpointBlake3},receipt,handoff:JSON.parse(child.assets[sourcePath].bodyText).graph.handoff};
if(records)preview.contracts=JSON.parse(child.assets[sourcePath].bodyText).graph.authoring.contracts;
const validate=p=>checks.checkPrivatePlan(preview,p,summary,operations);
let recordChanges=0;
if(records){
 const header=plan.finish.arguments;
 assert.equal(plan.uploadRecords.length,uploads.length);
 for(const [n,{arguments:a}] of uploads.entries()){
   const {path,chunkIndex,chunkCount,contentType}=a;
   const {rawBytes,blake3}=header.artifactManifest.find(x=>x.path===path).chunks[chunkIndex];
   const {draftId,targetVersion}=header;
   assert.deepEqual(plan.uploadRecords[n],{PartReceipt:{path,chunkIndex,rawBytes,blake3},DraftTarget:{contentType,chunkCount,draftId,targetVersion},...(limits?{PartPosition:{path,chunkCount,chunkIndex},PartVersion:{blake3,targetVersion}}:{})});
   assert.equal(Object.keys(a).length,8);
 }
 for(const [key,row] of Object.entries(plan.uploadRecords[0]))for(const col of Object.keys(row)){
   for(const change of ['missing','changed']){
     const copy=structuredClone(plan);
     if(change==='missing')delete copy.uploadRecords[0][key][col];
     else copy.uploadRecords[0][key][col]='other';
     assert.throws(()=>validate(copy),/Private record mismatch/);
     recordChanges++;
   }
 }
 for(const mutate of [p=>p.uploadRecords.pop(),p=>p.uploadRecords.reverse(),p=>p.uploadRecords[0].shadow={},p=>delete p.uploadRecords]){
   const copy=structuredClone(plan);mutate(copy);
   assert.throws(()=>validate(copy),/Private (record|handoff)/);recordChanges++;
 }
}
assert.equal(validate(plan).size,3);
const corruptions={
 'wrong subject':p=>p.binding.reviewSubjectBlake3='missing',
 'wrong source':p=>p.sourceBlake3='other',
 'wrong checkpoint':p=>p.checkpointBlake3='other',
 'wrong parent':p=>p.parentRevision='other',
 'wrong operations':p=>p.finish.arguments.operations=[],
 'unexpected field':p=>p.finish.arguments.draftKey='unexpected',
 'public manifest':p=>p.finish.arguments.visibility='public',
 'unknown tool':p=>p.finish.name='unexpected',
 'wrong target':p=>p.binding.target='unrelated',
 'wrong draft':p=>p.finish.arguments.draftId='different',
 'wrong summary':p=>p.finish.arguments.summary='changed',
 'missing upload':p=>{p.uploads.pop();p.uploadCount--},
 'duplicate upload':p=>p.uploads[1]=p.uploads[0],
 'unreviewed part':p=>p.uploads[0].arguments.other=1,
 'public part':p=>p.uploads[0].arguments.visibility='public',
 'other path':p=>p.uploads[0].arguments.path='/other',
 'changed part':p=>p.uploads[0].arguments.contentBase64='AQ==',
 'extra chunk':p=>{p.uploads.push(p.uploads[0]);p.uploadCount++},
 'missing file':p=>p.finish.arguments.artifactManifest.pop(),
 'prior reference':p=>p.finish.arguments.artifactManifest[0].chunks[0].recordUuid='a'.repeat(64),
 'rewritten file':p=>p.finish.arguments.artifactManifest[0].blake3='changed',
 'forged part digest':p=>{
   const a=p.uploads.at(-1).arguments,part=p.finish.arguments.artifactManifest.at(-1).chunks.at(-1);
   const bytes=Buffer.from(a.contentBase64,'base64');bytes[0]^=1;
   part.blake3=digest(bytes);a.contentBase64=bytes.toString('base64');
 }
};
for(const [name,mutate] of Object.entries(corruptions)){
 const copy=structuredClone(plan);mutate(copy);assert.throws(()=>validate(copy),/private|handoff/i,name);
}
let testedRules=0;
if(manifest){
 const revised=functions(child.assets['/manager-app.js'].bodyText,['draftFiles','requireMatch']);
 const list=plan.finish.arguments.artifactManifest;
 assert.equal(revised.draftFiles(list).size,3);
 for(const [id,alter] of [
   ['path',f=>f.path=''],['count',f=>f.chunkCount++],['media',f=>f.contentType=''],
   ['order',f=>f.chunks[0].chunkIndex=1],['size',f=>f.chunks[0].rawBytes=0],
   ['total',f=>f.rawBytes++],['digest',f=>f.blake3='x'],['digest',f=>f.chunks[0].blake3='x']
 ]){
   const copy=structuredClone(list);
   alter(copy[0]);
   if(!relations&&testedRules>=3)assert.equal(checks.draftFiles(copy).size,list.length);
   assert.throws(()=>revised.draftFiles(copy),new RegExp('manifest/'+id));
   testedRules++;
 }
 assert.throws(()=>revised.draftFiles([...list,list[0]]),/Repeated/);
 assert.throws(()=>revised.draftFiles([]),/Missing/);
}
let changes=0;
if(relations){
 const revised=functions(child.assets['/manager-app.js'].bodyText,names);
 const validateChild=p=>revised.checkPrivatePlan(preview,p,summary,operations);
 assert.equal(validateChild(plan).size,3);
 for(const input of ['libraryBlake3','baseSource']){
   assert.equal(typeof plan[input],'string');
   for(const value of [null,undefined,'','mismatch',42]){
     const p=structuredClone(plan);p[input]=value;
     if(value===undefined)delete p[input];
     if(records)assert.throws(()=>validate(p),/Private handoff mismatch/);
     else assert.equal(validate(p).size,3);
     assert.throws(()=>validateChild(p),new RegExp('Private handoff mismatch · plan.'+input));
     changes++;
   }
 }
 const fields={plan,receipt,binding:plan.binding,header:plan.finish.arguments,request:{summary},checkpoint,preview:preview.result,policy:preview.handoff};
 const catalog=JSON.parse(child.assets[sourcePath].bodyText).graph.authoring;
 const required=catalog.requiredRelations,selected=Object.values(catalog.contracts).filter(x=>x.type==='match');
 assert.equal(required.length,10);assert.equal(selected.length,2);
 revised.checkPrivateRelations(fields);
 for(const pair of [...required,...selected.map(x=>x.inputs)]){
   for(const {record,field} of pair){
     const copy=structuredClone(fields);
     copy[record]={...copy[record],[field]:'changed'};
     assert.throws(()=>revised.checkPrivateRelations(copy),/Private handoff mismatch/);
     changes++;
   }
   const missing=structuredClone(fields);
   for(const {record,field} of pair)delete missing[record][field];
   assert.throws(()=>revised.checkPrivateRelations(missing),/Private handoff mismatch/);
   changes++;
 }
}
const stored={stored:true,sealed:true,durable:true};
let alterations=0;
function verify(fn,record,...peers){
 assert.equal(fn(record,...peers),true);
 for(const field of Object.keys(record)){
   const missing={...record};delete missing[field];
   assert.equal(fn(missing,...peers),false,field);
   assert.equal(fn({...record,[field]:'altered'},...peers),false,field);
   alterations+=2;
 }
 assert.equal(fn({},...peers.map(()=>({}))),false);
}
const a=uploads[0].arguments;
const part={...stored,visibility:'private',draftId:a.draftId,path:a.path,chunkIndex:a.chunkIndex,chunkCount:a.chunkCount,contentType:a.contentType};
verify(checks.committedPrivatePart,part,a);verify(transport.committedPrivatePart,part,a);
verify(transport.workspaceEnvelope,{jsonrpc:'2.0',id:0},{id:0});
verify(checks.confirmedHeader,{...stored,targetLayer:'system',visibility:'private',draftId:a.draftId},a);
verify(checks.confirmedRevision,{...stored,sourceBlake3:plan.sourceBlake3,checkpointBlake3},plan);
verify(checks.checkpointSource,{baseSource:expectedSource,resultSource:plan.sourceBlake3},{expectedSource},plan);
const chunk=plan.finish.arguments.artifactManifest[0].chunks[0];
verify(checks.confirmedBytes,chunk,chunk);
const report={...(records?{recordChanges}:{}),...(relations?{relationChanges:changes}:{}),...(manifest?{testedRules}:{}),installation,bundle:inspection.bundleSha256,subject:plan.reviewSubjectBlake3,
 engine:process.argv.includes('--portable')?'portable':'native',draft:plan.finish.arguments.draftId,
 checkpoint:checkpointBlake3,parts:uploads.length,alterations,refused:Object.keys(corruptions),releaseReady:false};
if(sealed){
 const {challenge}=await import('./sealed-review.mjs');
 report.replayMutations=await challenge(browser,plan,receipt,child,preview.handoff);
}
if(manifest){
 const {capturedPosts}=await import('./fixtures.mjs');
 const request=parameters(plan);
 globalThis.gc?.();
 const result=await run(request,'prism_verify_testnet');
 const obs=result.structuredContent;
 assert.ok(!result.isError,obs?.code);
 assert.equal(obs.allPassed,true);
 assert.equal(obs.replay.matched,true);
 assert.equal(obs.userAdmissible,true);
 assert.equal(obs.releaseReady,false);
 assert.equal(obs.standards.allPassed,false);
 assert.equal(obs.plantedDefectsCaught,52);
 for(const k of ['sourceBlake3','bundleBlake3','kernelSha256','checkpointBlake3','reviewSubjectBlake3'])
   assert.equal(obs[k],request.revision[k]);
 assert.equal(capturedPosts.length,0);
 report.graph=obs;
 if(protocol)report.evidence=await (await import('./protocol-review.mjs')).reviewProtocol(seed,plan,request,obs);
}
if(limits&&!process.argv.includes('--portable')){
 globalThis.gc?.();
 const gate=route?[
  {op:'defineInterface',control:'Transfer',value:{destination:'handoff',fields:['handoff.parts']}},
  {op:'defineProjection',control:'compose',value:{name:'OnePart',scope:'custom.Transfer',mode:'require',operator:'minimum',inputs:['number.one','handoff.parts']}}
 ]:null;
 const denied=await run({action:'rebuild_workspace',context:sealed?{...context,operations:[...operations,{...operations[0],payload:{...operations[0].payload,id:'another'}}]}:route?{...context,edits:gate}:scoped?{...context,summary:'1234567'}:{...context,edits:[edits[0],{...edits[1],value:compose?{...edits[1].value,inputs:['file.parts','PathSize']}:1}]}});
 assert.equal(denied.isError,true);
 assert.equal(denied.structuredContent.code,'PRIVATE_MANIFEST_RULE_FAILED');
 assert.equal(denied.structuredContent.uploads,undefined);
 report.impossibleHandoffRefused=true;
 if(scoped){
   const policy=runInNewContext(browser.match(/^const workspaceGuards=.*;$/m)[0]+'\nworkspaceGuards',{},{timeout:1000});
   const pending={failed:true,code:'REVISION_PENDING',action:'save_revision'};
   assert.equal(policy.pending(pending),true);
   for(const bad of [{failed:false},{action:'get_artifact'},{code:'REVISION_WRITE_MISMATCH'}])assert.equal(policy.pending({...pending,...bad}),false);
   const header={name:'prism_workspace_draft',arity:12,hasUploads:true,hasRecords:true,records:21,parts:21,count:21};
   assert.ok(policy.handoff(header));
   const upload={call:'prism_workspace_draft',arity:8,part:2,index:2,sequence:2,assigned:false,encoding:'string',characters:52000};
   assert.ok(policy.upload(upload));
   let denied=0;
   for(const [test,entry] of [[policy.handoff,header],[policy.upload,upload]])for(const [k,v] of Object.entries(entry)){
     const bad=typeof v==='boolean'?!v:typeof v==='string'?'unknown':v+1;
     assert.equal(test({...entry,[k]:bad}),false,k);
     denied++;
   }
   report.mutatedGuardInputs=denied+3;
 }
}
writeFileSync('build/'+profile+'-'+report.engine+'.json',JSON.stringify(report,null,2)+'\n');
console.log(report.engine,report.draft,report.parts,report.alterations,report.refused.length);
