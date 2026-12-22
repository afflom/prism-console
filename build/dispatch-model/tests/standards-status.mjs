import {candidatePath} from './candidate-path.mjs';
// The catalog describes the intended scope. Only independent evidence can
// establish verification for the candidate. No test creates a signed witness.
import {boot,loadHost} from './runtime.mjs';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const bytes=fs.readFileSync(candidatePath('child')),bundle=JSON.parse(bytes);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const kernel=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const path='/artifacts/standards-conformance-witness.json';
const catalog=JSON.parse(bundle.assets['/artifacts/standards-catalog.json'].bodyText);
const pending=JSON.parse(bundle.assets[path].bodyText);
const count=catalog.standards.length;
assert.equal(count,36);assert.equal(pending.allPassed,false);
const untrusted={...pending,type:'uor.standards-conformance-witness.v1',catalogKappa:catalog.kappa,allPassed:true,conformanceLevel:'full',failedChecks:0};
const padded={...untrusted,verifications:Array(count).fill({standardId:catalog.standards[0].id,validatorRef:'candidate',validatorVersion:'1',positiveChecks:1,negativeChecks:1,failedChecks:0})};
const cases=[
 ['pending',pending,/must have type/],
 ['missing',null,/Missing standards-conformance-witness/],
 ['catalog mismatch',{...untrusted,catalogKappa:'blake3:'+'c'.repeat(64)},/catalogKappa does not match/],
 ['kernel mismatch',{...untrusted,kernelSha256:'e'.repeat(64)},/kernelSha256 does not match/],
 ['duplicate records',padded,/duplicate/i],
 ['truncated', '{',/Missing standards-conformance-witness/]
];
const observed=[];
for(const portable of [false,true]){
 const assets=new Map(kernel.assets);
 const call=await boot(host,kernel.wasmBytes,assets,portable);
 const summaries=[];
 for(const [name,evidence,problem]of cases){
   if(evidence===null)assets.delete(path);
   else{
    const bodyText=typeof evidence==='string'?evidence:JSON.stringify(evidence);
    assets.set(path,{...kernel.assets.get(path),bodyText,body:Buffer.from(bodyText)});
   }
   const result=(await call({},'prism_verify_standards')).structuredContent;
   assert.equal(result.catalogCount,count,name);
   assert.equal(result.verifiedCount,0,name);assert.equal(result.negativeChecksTotal,0,name);
   assert.equal(result.conformanceLevel,'unverified',name);assert.equal(result.allPassed,false,name);
   assert.deepEqual(result.verifications,[],name);
   assert.ok(result.contradictions.some(x=>problem.test(x.message)),name+': '+result.contradictions.map(x=>x.message).join(' ').slice(0,550));
   const query='query { verifyPrismStandards }';
   const graph=(await call({query,variables:{}},'execute_graphql')).structuredContent;
   assert.deepEqual(graph.data.verifyPrismStandards,result,name);
   summaries.push(result);
 }
 observed.push(summaries);
 console.log(portable?'Portable':'Native','rejected',cases.length,'missing or untrusted evidence inputs over both transports.');
}
assert.deepEqual(observed[0],observed[1]);
console.log('Bundle SHA-256',createHash('sha256').update(bytes).digest('hex'));
