import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {rebuild} from '../verifier/kernel.mjs';
import {deriveComposition,inspectComposition,compositionProfile} from '../verifier/check.mjs';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {composeModel} from '../verifier/compose.mjs';
const read=name=>readFileSync('build/'+name+'.json','utf8');
const sha=x=>createHash('sha256').update(x).digest('hex');
const protocol=process.argv.includes('--protocol'),sealed=protocol||process.argv.includes('--sealed'),route=sealed||process.argv.includes('--route'),scoped=protocol?'protocol':sealed?'sealed':route?'route':process.argv.includes('--interface'),profile=protocol?'protocol':sealed?'sealed':route?'route':scoped?'interface':'compose';
const seed=read(profile+'-seed'),prior=read('factor-seed');
const {base:previous,edits}=JSON.parse(readFileSync('tests/'+(protocol?'sealed':profile)+'-intent.json'));
const base=protocol?(await import('../verifier/protocol.mjs')).protocolSeed:previous;
const log=readFileSync('build/'+profile+'-loop.log','utf8'),observations=[];
const [first,last]=edits;
for(const bad of [[last],edits.toReversed(),[first,first],[{...first,approved:true}],
 [first,{...last,value:{...last.value,inputs:['WithinLimit','file.parts']}}],
 [first,{...last,value:{...last.value,inputs:['file.media','file.parts']}}]])
 assert.throws(()=>composeModel(bad,route?'route':scoped));
for(const [label,intent] of [['Installation',[]],['Child',[first]],['Revision',edits]]){
 const [_,bundle,kernel,source]=log.split('\n').find(row=>row.startsWith(label+' ')).split(' ');
 const doc=JSON.parse(seed),asset=name=>JSON.parse(doc.assets['/artifacts/'+name+'.json'].bodyText);
 function assemble(k,s){
   const resolved=structuredClone(s);
   resolved.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(s.runtime.services);
   let bytes;
   rebuild(k,asset('console-ui-model').builtInPrisms,s.graph.transport.partBytes,kernel,
    asset('runtime-capabilities'),JSON.parse(doc.assets['/simd-lowering-manifest.json'].bodyText),
    s.graph.identityKeys,doc.manifest.admissionKernelVersion,resolved,x=>bytes=x,compositionProfile(prior,intent,scoped));
   assert.ok(bytes);return bytes;
 }
 const expected=deriveComposition(seed,{base,edits:intent},assemble,scoped);
 const raw=JSON.stringify(expected);
 assert.equal(sha(raw),bundle);
 assert.equal(expected.manifest.sourceBlake3,source);
 const report=inspectComposition(prior,seed,raw,{base,edits:intent},scoped);
 assert.deepEqual([report.built.functions,report.assets,report.releaseReady,report.built.byteIdentical],[824+intent.filter(e=>e.op==='defineProjection').length,42,false,true]);
 observations.push({label,bundle,kernel,source,subject:report.reviewSubjectBlake3,bytes:Buffer.byteLength(raw)});
 console.log(label,bundle,report.reviewSubjectBlake3);
 if(intent.length===2){
   assert.throws(()=>inspectComposition(prior,seed,raw,{base,edits:[first]},scoped),/Projection bundle drift/);
   if(route){
     const changed=structuredClone(edits);
     changed[0].value.destination='save_revision';
     if(sealed){
       assert.throws(()=>composeModel(changed,'route'));
       // A valid alternate destination must also fail the intent comparison.
       changed[0].value.fields=['draft.edits','draft.first'];
       changed[1].value.inputs[1]='draft.edits';
       composeModel(changed,'route');
     }
     assert.throws(()=>inspectComposition(prior,seed,raw,{base,edits:changed},scoped),/Projection bundle drift/);
   }
   writeFileSync('build/'+profile+(sealed?'-child':'')+'-boundary.json',JSON.stringify(boundary(expected),null,2)+'\n');
   writeFileSync('build/'+profile+(sealed?'-child':'')+'-inspection.json',JSON.stringify(report,null,2)+'\n');
   writeFileSync('build/'+profile+'-child.json',raw);
 }
 globalThis.gc?.();
}
assert.equal(new Set(observations.map(o=>o.subject)).size,3);
writeFileSync('build/'+profile+'-review.json',JSON.stringify({observations,releaseReady:false},null,2)+'\n');
