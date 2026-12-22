import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {parse} from 'parse5';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {verifyViews} from '../verifier/views.mjs';

const raw=readFileSync(process.argv.slice(2).find(x=>!x.startsWith('--'))??'build/handoff-files-child.json'),bundle=JSON.parse(raw);
const sha=x=>createHash('sha256').update(x).digest('hex');
const body=p=>bundle.assets[p].bodyText;
const read=p=>JSON.parse(body(p));
const capsPath='/artifacts/runtime-capabilities.json';
const source=read(sourcePath),table=read('/artifacts/uorc-rule-table-v1.json');
const rules=table.ranks.filter(r=>r.rank===30||r.rank===32);
assert.deepEqual(rules.map(r=>r.rank),[30,32]);
const review=runtimeReview(bundle);
const frozen=JSON.parse(readFileSync('../../docs/evidence/runtime-interface.v1.json'));
assert.equal(review.interfaceSha256,frozen.interfaceSha256);
assert.deepEqual(review.interface.imports,frozen.imports);
assert.deepEqual(review.interface.exports,frozen.exports);
const {modelKappa:prior,...declared}=source.models[capsPath];
const targets=review.decisions.modelTargets.filter(x=>x.library+x.mixed>0);
function controls(html){
  const values=new Set();
  function walk(node,active=false){
    const attr=name=>node.attrs?.find(a=>a.name===name)?.value;
    if(attr('id')==='workspace-target')active=true;
    if(active&&node.tagName==='option')values.add(attr('value'));
    node.childNodes?.forEach(child=>walk(child,active));
  }
  walk(parse(html));
  const required=Object.keys(source.graph.authoring.forms);
  for(const key of required)assert.ok(values.has(key),'Unbound editor form '+key);
  return {required:required.length,options:values.size};
}
verifyViews(bundle);
const html=body('/index.html');
const graphical=controls(html);
assert.throws(()=>controls(html.replace('value="factorRecord"','value="missing"')),/Unbound editor form factorRecord/);
function declaration(fields){
  const modelKappa='blake3:'+Buffer.from(blake3(Buffer.from(canonical(fields)))).toString('hex');
  return {...fields,modelKappa};
}
// The existing development inventory still contains application callbacks.
// Never upgrade a negative declaration from a function count or a rule probe.
const {generated,inherited}=review.boundary;
assert.equal(generated+inherited.length,read('/artifacts/prism-runtime-library.json').kernel.functions.length);
const blockers=inherited.length+targets.length;
assert.ok(Number.isSafeInteger(blockers));
assert.equal(review.callbacks.totals.libraryAndMixed,
  review.decisions.counts.genericCallbacks+review.decisions.counts.modelTargetCallbacks);
const caps=declaration({...declared,
  inPrismRuntimeComplete:!blockers&&declared.inPrismRuntimeComplete,
  graphicalAuthoringOnly:!blockers&&declared.graphicalAuthoringOnly});
assert.equal(JSON.stringify(caps),body(capsPath),'Unsubstantiated capabilities declaration');
const host=await loadHost(body('/artifacts/edge-translator-shim.js'));
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const client=JSON.parse(readFileSync('tests/chatgpt-client.json'));
const engines=[];
for(const portable of [false,true]){
  const call=await boot(host,decoded.wasmBytes,decoded.assets,portable);
  const evaluate=async(ruleExpr,context)=>{
    const r=await call({action:'eval_rule',ruleExpr,context});
    assert.ok(!r.isError,r.structuredContent?.code);
    return r.structuredContent;
  };
  const ranks=[];
  for(const {rank,ruleExpr,violationId} of rules){
    const actual=await evaluate(ruleExpr,caps);
    // Isolate each fault in a counterfactual test input, never a release declaration.
    const fault={...caps,inPrismRuntimeComplete:true,graphicalAuthoringOnly:rank===30,hostToolchainRequired:rank===30};
    const counterexample=await evaluate(ruleExpr,fault);
    assert.equal(counterexample.admissible,false);
    ranks.push({rank,violationId,actual,counterexample});
  }
  const previous=globalThis.fetch;
  try{
    globalThis.fetch=async url=>{
      assert.equal(String(url),client.client_id);
      return Response.json(client);
    };
    const response=await call({},'prism_replay_vectors');
    assert.ok(!response.isError);
    const runtime=response.structuredContent.checks.find(x=>x.id==='runtime.accepted');
    assert.equal(runtime.pass,ranks.every(r=>r.actual.admissible));
    engines.push({engine:portable?'portable':'native',ranks,runtime});
  }finally{globalThis.fetch=previous}
}
assert.deepEqual(engines[0].ranks,engines[1].ranks);
assert.deepEqual(engines[0].runtime,engines[1].runtime);
const report={bundleSha256:sha(raw),declarationSha256:sha(body(capsPath)),ruleRevision:table.kappa,
  interfaceSha256:review.interfaceSha256,inheritedWasm:inherited.length,functions:generated,
  counts:review.decisions.counts,generic:review.decisions.generic,targets,graphical,engines};
writeFileSync('build/runtime-admission.json',JSON.stringify(report,null,2)+'\n');
writeFileSync('build/runtime-declaration.json',body(capsPath));
console.log(report.counts,graphical,engines[0].runtime);
// A live verdict applies to one exact declaration and rule revision.
const publisher=JSON.parse(readFileSync('../../docs/evidence/runtime-publisher.json'));
assert.equal(publisher.declarationSha256,report.declarationSha256,'Obtain fresh publisher evaluation');
assert.equal(publisher.ruleRevision,report.ruleRevision,'Publisher evaluated a different rule table');
assert.deepEqual(publisher.ranks,engines[0].ranks,'Publisher and local responses differ');
if(process.argv.includes('--require-acceptance')){
  assert.equal(blockers,0,'Unresolved runtime inventory');
  assert.ok(engines.every(x=>x.runtime.pass),'Runtime admission refused');
}
