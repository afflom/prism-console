import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {transportFromModels} from '../verifier/authoring.mjs';
import {checkMeasures,measureProfile} from '../verifier/check.mjs';
import {installMeasure} from '../verifier/measure.mjs';
import {rebuild} from '../verifier/kernel.mjs';
import {bootstrap,edits} from './measure-inputs.mjs';
import Ajv from 'ajv';
const read=n=>readFileSync('build/'+n+'.json','utf8');
const raw=read('measure-seed'),previous=read('factor-seed');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(raw),bootstrap);
const seed=checkMeasures(previous,raw,raw,[]);
assert.deepEqual([seed.assets,seed.releaseReady,seed.built.functions],[42,false,809]);
let doc=JSON.parse(raw);
const results=[{bundle:bootstrap,kernel:doc.manifest.sha256,functions:809}];
const log=readFileSync('build/measure-loop.log','utf8').trim().split('\n');
const asset=name=>JSON.parse(doc.assets['/artifacts/'+name+'.json'].bodyText);
const schema=name=>JSON.parse(doc.assets['/mcp-manifest.json'].bodyText).tools.find(t=>t.name===name).inputSchema;
for(const item of [schema('prism_compile').then.properties.context.properties.edits.items,schema('prism_workspace_draft').properties.edits.items]){
 const validate=new Ajv({strict:false}).compile(item);
 for(const v of edits)assert.ok(validate(v),JSON.stringify(validate.errors).slice(0,200));
 for(const v of [{...edits[0],control:'measure.indirect'},{...edits[1],value:'bad.name compiler'},{...edits[3],value:'Only Two'}])assert.equal(validate(v),false);
}
console.log('Installation and both public schemas match');
const applied=[];
for(const [index,group] of [[edits[0]],edits.slice(1)].entries()){
 const [label,bundle,kernel]=log[index].split(' ');
 assert.equal(label,'Child');
 const source=asset('prism-workspace-source'),lib=asset('prism-runtime-library');
 const last=Object.keys(source.runtime.services).at(-1);
 const added=group.map(intent=>installMeasure(source,lib,intent));
 applied.push(...group);
 doc=transportFromModels(doc,source,lib,last,added,(k,s)=>{
   const resolved=structuredClone(s);
   resolved.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(s.runtime.services);
   let bytes;
   const report=rebuild(k,asset('console-ui-model').builtInPrisms,s.graph.transport.partBytes,kernel,
     asset('runtime-capabilities'),JSON.parse(doc.assets['/simd-lowering-manifest.json'].bodyText),
     s.graph.identityKeys,doc.manifest.admissionKernelVersion,resolved,x=>bytes=x,measureProfile(previous,applied));
   assert.deepEqual([report.recordChecks,report.transitionCases,report.functions],[4953,81,809+applied.length]);
   assert.ok(k.functions.every(f=>f.derive&&!f.fragments&&!f.body));
   return bytes;
 });
 assert.equal(sha(JSON.stringify(doc)),bundle);
 results.push({bundle,kernel,functions:809+applied.length,added});
 console.log('Rebuilt',added,bundle);
}
assert.equal(log[2],'Restored '+results.at(-1).bundle+' '+results.at(-1).kernel);
const final=JSON.stringify(doc),inspection=checkMeasures(previous,raw,final,edits);
assert.equal(inspection.bundleSha256,results.at(-1).bundle);
assert.deepEqual([inspection.releaseReady,inspection.assets,inspection.built.functions],[false,42,814]);
const src='/artifacts/prism-workspace-source.json',lib='/artifacts/prism-runtime-library.json';
for(const [path,mutate] of [[src,x=>x.runtime.services['compiler.measure.Build'].output=100],
 [lib,x=>x.kernel.functions.at(-1).dependencies.push('compiler.publish')],
 [src,x=>x.runtime.services['compiler.measurements'].output.releaseReady=true]]){
 const other=JSON.parse(final),asset=other.assets[path],data=JSON.parse(asset.bodyText);
 mutate(data);asset.bodyText=JSON.stringify(data);
 assert.throws(()=>checkMeasures(previous,raw,JSON.stringify(other),edits),{code:'ERR_ASSERTION'});
}
writeFileSync('build/measure-child.json',final);
writeFileSync('build/measure-inspection.json',JSON.stringify(inspection,null,2)+'\n');
writeFileSync('build/measure-review.json',JSON.stringify({scope:'Independent offline derivation and WAT assembly',results,releaseReady:false},null,2)+'\n');
