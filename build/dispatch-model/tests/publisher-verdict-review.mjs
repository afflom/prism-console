// Independently evaluate both declaration encodings through the pinned
// candidate's engines, then compare with the live publisher records.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost} from './runtime.mjs';
import {runtimeRuleInput} from './runtime-rule-input.mjs';
import {verifyRuntimePublisher} from './publisher-verdict.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const files=process.argv.slice(2);
assert.equal(files.length,2,'Supply the development and declared images');
for(const [i,path] of files.entries()){
 const bytes=readFileSync(path);
 assert.equal(sha(bytes),['9962ec634cb747c63e9e30b658c590a4847de560fab97357cca82ce80109898f',
  'b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909'][i]);
 const bundle=JSON.parse(bytes),body=name=>bundle.assets['/artifacts/'+name].bodyText;
 const declaration=body('runtime-capabilities.json');
 const {caps,kappa,ranks}=runtimeRuleInput(declaration,body('uorc-rule-table-v1.json'));
 const host=await loadHost(body('edge-translator-shim.js'));
 const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const report={declarationSha256:sha(declaration),ruleRevision:kappa,engines:[]};
 for(const engine of ['native','portable']){
  const call=await boot(host,wasmBytes,new Map(assets),engine==='portable');
  const results=[];
  for(const {rank,violationId,ruleExpr} of ranks.filter(r=>[30,32].includes(r.rank))){
   const run=async context=>{
    const reply=await call({action:'eval_rule',ruleExpr,context});
    assert.ok(!reply.isError);
    return reply.structuredContent;
   };
   const actual=await run(caps);
   assert.equal(actual.admissible,i===1);
   const counterexample=await run({...caps,inPrismRuntimeComplete:true,hostToolchainRequired:rank===30,graphicalAuthoringOnly:rank===30});
   results.push({rank,violationId,actual,counterexample});
  }
  report.engines.push({engine,ranks:results});
 }
 verifyRuntimePublisher(report);
 for(const mutate of [r=>r.declarationSha256='0'.repeat(64),r=>r.ruleRevision+='x',
   r=>r.engines.reverse(),r=>r.engines[0].ranks[0].actual.admissible=i===0,
   r=>r.engines[1].ranks[1].counterexample.admissible=true]){
  const other=structuredClone(report);
  mutate(other);
  assert.throws(()=>verifyRuntimePublisher(other),assert.AssertionError);
 }
 console.log(report.declarationSha256,'both engines matched, five substitutions refused');
}
