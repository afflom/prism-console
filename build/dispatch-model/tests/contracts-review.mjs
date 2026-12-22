import {rebuild} from '../verifier/kernel.mjs';
import {deriveContracts,checkContracts,contractProfile} from '../verifier/check.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import {define,apply,bootstrap,profile,formDefinition,formApplication} from './contracts-inputs.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=name=>readFileSync('build/'+name+'.json','utf8');
const forms=profile==='forms';
const seed=read(profile+'-seed'),prior=read('factor-seed');
assert.equal(sha(seed),bootstrap);
const manifest=JSON.parse(JSON.parse(seed).assets['/mcp-manifest.json'].bodyText);
const schema=tool=>manifest.tools.find(t=>t.name===tool).inputSchema;
const publicEdit=schema('prism_compile').then.properties.context.properties.edits.items;
assert.deepEqual(publicEdit,schema('prism_workspace_draft').properties.edits.items);
const valid=new Ajv({strict:false}).compile(publicEdit);
for(const edit of [define,apply])assert.equal(valid(edit),true,JSON.stringify(valid.errors));
for(const bad of [{...define,control:'prototype'},{...apply,value:true},{...define,slot:2},{...define,value:[define.value[0],define.value[0]]},{...define,value:['compiler.editOne']}])assert.equal(valid(bad),false);
if(forms){
 for(const example of [formDefinition,formApplication])assert.equal(valid(example),true,JSON.stringify(valid.errors));
 for(const example of [{...formDefinition,authority:'issuer'},{...formApplication,value:{...formApplication.value,edit:apply}},
    {...formDefinition,value:{...formDefinition.value,selected:['a','b','c','d','e']}}])assert.equal(valid(example),false);
}
const records=[];
const log=readFileSync('build/'+profile+'-loop.log','utf8');
for(const [label,ops] of [['Installed',[]],['Child',[define]],['Revision',[define,apply]]]){
 const doc=JSON.parse(seed),asset=name=>JSON.parse(doc.assets['/artifacts/'+name+'.json'].bodyText);
 const kernel=ops.length?log.split('\n').find(row=>row.startsWith(label+' ')).split(' ')[2]:doc.manifest.sha256;
 const assemble=(k,s)=>{
   const resolved=structuredClone(s);
   resolved.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(s.runtime.services);
   let bytes;
   rebuild(k,asset('console-ui-model').builtInPrisms,s.graph.transport.partBytes,kernel,
    asset('runtime-capabilities'),JSON.parse(doc.assets['/simd-lowering-manifest.json'].bodyText),
    s.graph.identityKeys,doc.manifest.admissionKernelVersion,resolved,x=>bytes=x,contractProfile(prior,forms));
   assert.ok(bytes);return bytes;
 };
 const raw=JSON.stringify(deriveContracts(seed,ops,ops.length?assemble:undefined,forms)),digest=sha(raw);
 console.log(label,digest);
 if(!ops.length)assert.equal(digest,bootstrap);
 else assert.ok(log.includes(label+' '+digest+' '),'Independent reconstruction drift for '+label);
 const review=checkContracts(prior,seed,raw,ops,forms);
 assert.deepEqual([review.built.functions,review.assets,review.releaseReady,review.built.byteIdentical],[forms?821:819,42,false,true]);
 records.push({label,bundle:digest,kernel:review.kernelSha256,source:review.source,subject:review.reviewSubjectBlake3});
 if(ops.length===2)writeFileSync('build/'+profile+'-child.json',raw);
 if(ops.length===2)writeFileSync('build/'+profile+'-inspection.json',JSON.stringify(review,null,2)+'\n');
 globalThis.gc?.();
}
assert.equal(new Set(records.map(o=>o.subject)).size,3);
assert.equal(new Set(records.map(o=>o.kernel)).size,3);
assert.ok(log.includes('Restored '+records[2].bundle));
writeFileSync('build/'+profile+'-review.json',JSON.stringify({records,releaseReady:false},null,2)+'\n');
