import {authorizedEdits} from '../verifier/recovery.mjs';
import {reviewRecords,resolveRecords} from '../verifier/upload-records.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {rebuild} from '../verifier/kernel.mjs';
import {deriveManifest,checkManifest,manifestProfile} from '../verifier/check.mjs';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {reviewPolicy,resolvePolicy} from '../verifier/policy.mjs';
const policy=process.argv.includes('--policy');
const recovery=process.argv.includes('--recovery'),records=policy||recovery||process.argv.includes('--records'),relations=policy?'policy':recovery?'recovery':records?'records':process.argv.includes('--relations'),profile=policy?'policy':recovery?'recovery':records?'records':relations?'relation':'manifest';
const {edits,bootstrap}=await import('./'+profile+'-inputs.mjs');
import {resolveRelations,reviewBindings} from '../verifier/relations.mjs';
import {resolveRules} from '../verifier/manifest-rules.mjs';
const read=name=>readFileSync('build/'+name+'.json','utf8');
const sha=x=>createHash('sha256').update(x).digest('hex');
const seed=read(profile+'-seed'),prior=read('factor-seed');
assert.equal(sha(seed),bootstrap);
const log=readFileSync('build/'+profile+'-loop.log','utf8');
const observations=[];
const [first]=edits;
if(policy){
 const other={...first,value:['ceiling/chunkIndex']};
 assert.ok(resolvePolicy({},[other]));
 for(const intent of [[other],[edits[1]],[{...first,approved:true}],[first,first],edits.toReversed(),[first,{...edits[1],value:65}]])
   assert.throws(()=>reviewPolicy(bootstrap,intent,{}),/Unreviewed limit edit/);
 assert.throws(()=>reviewPolicy('stale',edits,{}));
 for(const value of [0,8192,8193,'64'])assert.throws(()=>resolvePolicy({},[first,{...edits[1],value}]));
}else if(recovery){
 const other={...first,value:['upload/chunkCount']};
 assert.ok(resolveRecords([other]));
 for(const intent of [[other],[edits[1]],[{...first,approved:true}],[first,first],edits.toReversed()])
   assert.throws(()=>authorizedEdits(bootstrap,intent),/Unreviewed recovery edit/);
 assert.throws(()=>authorizedEdits('stale',edits));
}else if(records){
 const other={...first,value:['upload/chunkCount']};
 assert.ok(resolveRecords([other]));
 for(const intent of [[other],[edits[1]],[{...first,approved:true}],[first,first],edits.toReversed()])
   assert.throws(()=>reviewRecords(bootstrap,intent,{}),/Unreviewed record/);
 assert.throws(()=>reviewRecords('changed',edits,{}));
 for(const value of [['upload/path','upload/path'],['upload/draftKey'],['upload/path','manifest/path']])
   assert.throws(()=>resolveRecords([{...first,value}]));
}else if(relations){
 const other={...first,value:['binding.libraryBlake3','receipt.libraryBlake3']};
 assert.ok(resolveRelations([other]));
 for(const intent of [[other],[edits[1]],[{...first,approved:true}],[first,first],edits.toReversed()])
   assert.throws(()=>reviewBindings(bootstrap,intent),/Unreviewed binding/);
 assert.throws(()=>reviewBindings('changed',edits));
 for(const value of [['plan.baseSource','receipt.libraryBlake3'],['plan.libraryBlake3','receipt.draftKey'],['plan.baseSource']])
   assert.throws(()=>resolveRelations([{...first,value}]));
}
for(const invalid of [{...first,approved:true},{...first,value:['manifest/shadow']},{...first,value:['manifest/count','setTitle']},
 {...first,control:'constructor'},{...first,value:['manifest/size','manifest/size']}]){
 assert.throws(()=>resolveRules([invalid]));
}
assert.throws(()=>resolveRules([first,first]));
for(const [label,intent] of [['Installation',[]],['Child',[first]],['Revision',edits]]){
 const [_,bundle,kernel,source]=log.split('\n').find(row=>row.startsWith(label+' ')).split(' ');
 const doc=JSON.parse(seed),asset=name=>JSON.parse(doc.assets['/artifacts/'+name+'.json'].bodyText);
 function assemble(k,s){
   const resolved=structuredClone(s);
   resolved.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(s.runtime.services);
   let bytes;
   rebuild(k,asset('console-ui-model').builtInPrisms,s.graph.transport.partBytes,kernel,
    asset('runtime-capabilities'),JSON.parse(doc.assets['/simd-lowering-manifest.json'].bodyText),
    s.graph.identityKeys,doc.manifest.admissionKernelVersion,resolved,x=>bytes=x,manifestProfile(prior,relations));
   assert.ok(bytes);return bytes;
 }
 const expected=deriveManifest(seed,intent,intent.length?assemble:Buffer.from(doc.wasmBase64,'base64'),relations);
 const raw=JSON.stringify(expected);
 assert.equal(sha(raw),bundle);
 assert.equal(expected.manifest.sourceBlake3,source);
 const report=checkManifest(prior,seed,raw,intent,relations);
 assert.deepEqual([report.built.functions,report.assets,report.releaseReady,report.built.byteIdentical],[821,42,false,true]);
 observations.push({label,bundle,kernel,source,subject:report.reviewSubjectBlake3,bytes:Buffer.byteLength(raw)});
 console.log(label,bundle,report.reviewSubjectBlake3);
 if(intent.length===2){
   assert.throws(()=>checkManifest(prior,seed,raw,[first],relations),/Projection bundle drift/);
   writeFileSync('build/'+profile+'-boundary.json',JSON.stringify(boundary(expected),null,2)+'\n');
   writeFileSync('build/'+profile+'-inspection.json',JSON.stringify(report,null,2)+'\n');
   writeFileSync('build/'+profile+'-child.json',raw);
 }
 globalThis.gc?.();
}
assert.equal(new Set(observations.map(o=>o.subject)).size,3);
writeFileSync('build/'+profile+'-review.json',JSON.stringify({observations,releaseReady:false},null,2)+'\n');
