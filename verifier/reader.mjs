import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {rebuild} from './kernel.mjs';
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const ordered=x=>JSON.stringify(x,(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?
 Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const checked=new Set();

export function reviewReader(report,edit,bundle,inspection,policy){
 const read=p=>JSON.parse(bundle.assets[p].bodyText);
 const model=read('/artifacts/prism-workspace-source.json');
 const op='setReaderLimit',limits=[
  ['releaseVersion.maxDigits','Digits per release component',9],
  ['queryVariable.limit','Query alias bytes',64],
  ['ordinal.readLimit','Ordinal input bytes',512],
  ['caseFold.maxBytes','Case folding input bytes',4096]];
 const settings=limits.map(([setting])=>setting);
 const schema=model.graph.contextSchema.properties.edits.items;
 assert.deepEqual(schema.properties.setting.enum,settings);
 const cond=schema.allOf.filter(c=>c.if.properties.op.const===op);
 assert.deepEqual(cond,[{if:{properties:{op:{const:op}}},then:{required:['setting'],oneOf:limits.map(([key,title,maximum])=>
   ({title,properties:{setting:{const:key},value:{type:'integer',minimum:1,maximum}}}))},else:{not:{required:['setting']}}}]);
 assert.equal(report.bundleSha256,inspection.bundleSha256);
 assert.deepEqual(report.choices,limits.map(([name,title])=>[op+'/'+name,title]));
 const rule=model.runtime.spans.releaseVersion;
 assert.equal(rule.maxDigits,9);
 rule.maxDigits=2;
 const resultSource=digest(JSON.stringify(model)),operations=[{op,setting:settings[0],value:2}];
 const checkpoint={type:'prism.workspace.edit.v1',parentRevision:inspection.parent,baseSource:inspection.source,operations,resultSource};
 const checkpointBlake3=digest(ordered(checkpoint));
 assert.deepEqual(report.checkpoint,checkpoint);
 assert.equal(report.checkpointBlake3,checkpointBlake3);
 assert.match(report.reference,/^edit-[a-f0-9]{64}@[a-f0-9]{64,128}$/);
 assert.equal(report.reference.split('@')[0],'edit-'+checkpointBlake3.slice(7));
 assert.deepEqual(edit,{settings,checkpoint,checkpointBlake3,
   refused:[...Array(6).fill('INVALID_READER_LIMIT'),...Array(3).fill('UNKNOWN_READER_LIMIT')]});
 const {kernel,bundle:bundleHash}=report.shown;
 assert.match(bundleHash,/^blake3:[a-f0-9]{64}$/);
 assert.notEqual(bundleHash,inspection.bundleBlake3);
 assert.match(kernel,/^[a-f0-9]{64}$/);
 assert.notEqual(kernel,inspection.kernelSha256);
 assert.deepEqual(report.shown,{operations,kernel,bundle:bundleHash,source:resultSource});
 assert.deepEqual(report.reopened,report.shown);
 const versions=['1.2.1','1.2.10','1.2.99','1.2.100','1.2.100000000','1.2.1000000000','1.2.01','1.3.1'];
 assert.deepEqual(report.results,[9,2].flatMap(limit=>['native','portable'].map(engine=>({
   engine,limit,versions,sourceBlake3:limit===9?inspection.source:resultSource,
   values:versions.map(v=>{const [major,minor,patch]=v.split('.');
     return +(major==='1'&&minor==='2'&&/^[1-9][0-9]*$/.test(patch)&&patch.length<=limit)})}))));
 const binding=JSON.stringify([inspection.bundleSha256,resultSource,kernel]);
 if(!checked.has(binding)){
   schema.properties.service.enum=Object.keys(model.runtime.services);
   rebuild(read('/artifacts/prism-runtime-library.json').kernel,model.models['/artifacts/console-ui-model.json'].builtInPrisms,
     model.graph.transport.partBytes,kernel,read('/artifacts/runtime-capabilities.json'),read('/simd-lowering-manifest.json'),
     model.graph.identityKeys,policy.kernel,model);
   checked.add(binding);
 }
 return {settings:settings.length,refusals:edit.refused.length,comparisons:report.results.length*versions.length,editedKernel:kernel};
}
