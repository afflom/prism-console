import {authorityRequests} from './authority-requests.mjs';
import {verifiedReports} from './successor-reports.mjs';
import {successor,option,clockScopes,callScopes,selectionScopes,combinedScopes,reviewScopes,shortScopes,scopePin,reportScope} from './scope-image.mjs';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {parse} from 'parse5';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {verifyViews} from '../verifier/views.mjs';

const prepare=process.argv.includes('--prepare-declaration');
if(prepare){
 assert.ok(successor,'Preparation requires a pinned successor and reviewed reports');
 assert.ok(!process.argv.includes('--require-acceptance'),'Preparation cannot attest acceptance');
}
const positional=process.argv.slice(2).filter(x=>!x.startsWith('--'));
if(successor)assert.equal(positional.length,0,'Give only one image');
else for(const name of ['reports','index','index-pin'])assert.equal(option(name),undefined);
const raw=readFileSync(successor??positional[0]??'build/handoff-files-child.json'),bundle=JSON.parse(raw);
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
const scoped=sha(raw)===scopePin;
if(shortScopes){
  assert.ok(scoped,'Unexpected short-scopes image');
  const functions=read('/artifacts/prism-runtime-library.json').kernel.functions;
  const named=Object.hasOwn(source.runtime.services,'text.present');
  assert.equal(functions.length,named?832:831);
  assert.equal(functions[830].service,'admission.inventory');
  assert.equal(functions[830].derive,'projection');
  assert.equal(functions.filter(f=>f.service==='text.present').length,Number(named));
  if(named){
    const value={$input:'value'};
    assert.deepEqual(source.runtime.services['text.present'],{inputs:['value'],action:'test',
      output:{$all:[{$equal:[{$type:value},'text']},{$atLeast:[{$length:value},1]}]}});
    assert.deepEqual(functions[831],{type:1,derive:'projection',service:'text.present',kinds:'v',
      action:'test',context:[],dependencies:[],
      layouts:['e118db7f4632efcf242c4038a0069dc2e1cad15388b100f9d77b6f7dfb5fe436']});
  }
}
const directFields=Object.entries(source.graph.authoring.fields).filter(([,field])=>field.edit);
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
  if(scoped)for(const [key] of directFields)assert.ok(values.has(key),'Unbound direct edit '+key);
  return {required:required.length,options:values.size};
}
verifyViews(bundle);
const html=body('/index.html');
const graphical=controls(html);
assert.throws(()=>controls(html.replace('value="factorRecord"','value="missing"')),/Unbound editor form factorRecord/);
if(scoped)assert.throws(()=>controls(html.replace('value="setAccountReads"','value="missing"')),/Unbound direct edit/);
const authority=successor?authorityRequests(source):{};
for(const name of Object.keys(authority)){
  const fields={...source.graph.authoring.fields};
  delete fields[name];
  assert.throws(()=>authorityRequests({runtime:source.runtime,graph:{authoring:{fields}}}),new RegExp('Missing field '+name));
  assert.throws(()=>controls(html.replace('value="'+name+'"','value="missing"')),new RegExp('Unbound direct edit '+name));
}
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
if(prepare)assert.equal(blockers,0,'Unresolved runtime inventory');
assert.equal(review.callbacks.totals.libraryAndMixed,
  review.decisions.counts.genericCallbacks+review.decisions.counts.modelTargetCallbacks);
// The contributor child has no integrated run. The development image has
// independent observations for both engines and the Chromium request boundary.
const expanded=sha(raw)==='89efdfd334f0bc5353d2978ab61ab2a458a46f1f480a168b193909e3caa92236';
const evidence=successor?verifiedReports(option('index'),option('index-pin'),scopePin,
  body('/artifacts/edge-translator-shim.js'),option('reports')):null;
const record=evidence?.record??(name=>JSON.parse(readFileSync('../../docs/evidence/'+(scoped?reportScope+'-':expanded?'expanded-':'runtime-')+name+'.json')));
const generation=record('generation');
const integrated=sha(raw)===generation.sha256;
function observations(bindings,isolation){
  assert.equal(bindings.bundleSha256,sha(raw));
  assert.deepEqual(bindings.controls,Object.keys(source.graph.authoring.forms));
  assert.equal(bindings.requestsSha256,evidence?evidence.requests.bindings:clockScopes?'daa47d96545ea45cf9288a772d6db6607d2598d2d2749e574ad0b079b43da4cd':callScopes?'23f58e22b91fab103ab29abbb38230ce6f5bbc563fcca69bef1c3f182df66cc7':selectionScopes?'f575974fdba4b3550db34fefd18034cc8567e65ee88b6e77f3caa0df5c76843a':combinedScopes?'89bbfa1d2263db693d9ca0779e63c9e351fa0c188f4f56a2db729c01a61e583b':reviewScopes?'a97bfbd79e67f21a984fb7182e939edbf0261e4c78706ff5d4debcade24e38b9':shortScopes?'58ddfe2fe3e8ffa5912dfe86d62042e65aea87d882a21b85c89496ea763c2a5a':scoped?'a3115528cdcd5ece4c500e3c3f56466f5f158393e93fcd5f11699745af1a2f3d':expanded?'66a03a9877e6dca1b90bd754b2fb2e3fbaac40413e70e01b243c953eb98c7280':'ae5f66a54e305d41536855eb971cf979576a9be5b335f079930b73a3851415ef');
  assert.deepEqual(isolation.map(r=>r.engine),['native','portable']);
  for(const row of isolation){
    assert.equal(row.sha256,sha(raw));
    assert.equal(row.bytes,raw.length);
    assert.deepEqual(row.denied,['fs.read','fs.write','child','worker','addons','wasi']);
    assert.equal(row.sourceReadsRefused,3);
    assert.equal(row.subprocessRefused,true);
  }
  assert.deepEqual(generation.engines,isolation.map(r=>r.engine));
  assert.equal(generation.outputs,Object.keys(bundle.assets).length);
  const models=read('/artifacts/console-ui-model.json').builtInPrisms;
  assert.deepEqual(Object.keys(generation.targets),models.map(m=>m.prism));
  const lineage=record('lineage');
  assert.deepEqual(lineage.engines,generation.engines);
  assert.equal(lineage.generations[0].bundleSha256,sha(raw));
  assert.equal(lineage.generations[0].kernelSha256,bundle.manifest.sha256);
  assert.equal(new Set(lineage.generations.map(g=>g.bundleSha256)).size,3);
  const result={submitted:bindings.controls.length,rebuilt:isolation.length};
  if(expanded||scoped){
    function checkRestricted(row){
      assert.deepEqual(row.engines,lineage.engines);
      assert.deepEqual(row.generations,lineage.generations);
      assert.deepEqual(row.parentRefusals,lineage.parentRefusals);
      assert.deepEqual(row.denied,isolation[0].denied);
      assert.equal(row.sourceReadsRefused,3);
      assert.equal(row.subprocessRefused,true);
      assert.equal(row.fetchAttempts,0);
    }
    const restricted=record('isolated-generations');
    checkRestricted(restricted);
    assert.throws(()=>checkRestricted({...restricted,fetchAttempts:1}),assert.AssertionError);
    const swapped=structuredClone(restricted);
    swapped.generations[2].bundleSha256=swapped.generations[1].bundleSha256;
    assert.throws(()=>checkRestricted(swapped),assert.AssertionError);
    result.isolatedSuccessors=restricted.generations.length-1;
  }
  return result;
}
function directObservations(record){
  assert.equal(record.bundleSha256,scopePin);
  assert.equal(record.requestsSha256,evidence?evidence.requests.fields:clockScopes?'c146413e4c1bfcdc784d3dbbad8ea754860c0a1468758a79c907822eb5edb313':callScopes?'a7429d0e2e6f4ad151f89897f6a8e199d3577f225dd813d6f673d9da14379425':selectionScopes?'67438538e500d63ffb53be4d4294b2f2525f00aaaf69a32d23d49065a31afef6':combinedScopes?'0ca5ea9ceeb62d1455eb87b64a363653d9ff5784cf5ec7d35023196340c5b18a':reviewScopes?'451bcb1ca1b6323e7910e93da78cf995b3068eabbd1f24989e33a847c840e0b2':shortScopes?'4c58da2f237cf3830a48a7346e8e6a9d67c4aa7a5889d4e2f38ba3576e8b6d34':'8b0dbacdd757940122063341c57935bb790e5b73295c1a46d02d03c9b6754ce3');
  assert.deepEqual(record.controls,directFields.map(([name])=>name));
  assert.equal(record.edits.length,directFields.length);
  for(const [index,[name,field]] of directFields.entries()){
    const value=({...authority,setStreamKeepalive:20000,setReleaseRefresh:120,setStudioOperation:'record_otel_signal',setReviewPartLimit:30000,setStudioPaths:'full',setDraftFrameLimit:65536,setAccountReads:3,setPartBytes:4096,setSurfaceFormat:'image/svg+xml',
      setRoute:'#testnet'})[field.edit.op]??(field.type==='integer'?2:'Observation');
    assert.deepEqual(record.edits[index],{op:'submitForm',control:name,
      value:{text:String(value),selected:[],path:[],state:''}},name);
  }
  return record.controls.length;
}
if(scoped){
  assert.ok(integrated);
  const observed=record('fields');
  graphical.directSubmitted=directObservations(observed);
  graphical.directRequired=directFields.length;
  assert.throws(()=>directObservations({...observed,controls:observed.controls.slice(1)}),assert.AssertionError);
  const altered=structuredClone(observed);
  altered.edits[0].op='other';
  assert.throws(()=>directObservations(altered),assert.AssertionError);
}
if(integrated){
  const bindings=record('bindings'),isolation=record('isolation');
  Object.assign(graphical,observations(bindings,isolation));
  assert.throws(()=>observations({...bindings,controls:bindings.controls.slice(1)},isolation),assert.AssertionError);
  const hidden=structuredClone(isolation);
  hidden[1].denied=hidden[1].denied.filter(p=>p!=='child');
  assert.throws(()=>observations(bindings,hidden),assert.AssertionError);
}else assert.equal(sha(raw),'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const caps=declaration({...declared,
  inPrismRuntimeComplete:!blockers&&graphical.rebuilt===2,
  graphicalAuthoringOnly:!blockers&&graphical.submitted===graphical.required&&(!scoped||graphical.directSubmitted===graphical.directRequired)});
if(prepare){
 assert.ok(integrated&&evidence&&scoped);
 const {prepareDeclaration}=await import('./prepare-declaration.mjs');
 await prepareDeclaration(bundle,caps);
 process.exit(0);
}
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
