// One-time installation against the contributor seed: the ledger replay asks
// the audit evaluator as well as the pattern evaluator, so a logged candidate
// is judged by the rules preview uses. Run from build/dispatch-model.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';

export function installAdmissionParity(source,lib,host){
const rules=source.runtime.services,ports=lib.kernel.functions;
const port=name=>ports.find(row=>row.service===name);
const input=$input=>({$input}),get=(...$get)=>({$get});

// The replay wrapper: every reader of a logged candidate goes through it.
const name='admission.deltaEvaluation',wrapper=port(name),preview=port('admission.annotate');
assert.deepEqual(wrapper.dependencies,['admission.delta']);
assert.equal(wrapper.observers,undefined);
assert.deepEqual(rules[name].output,{$project:['admission.delta',input('workspace'),{$context:'admissionState'},
  {expectedRevision:input('revision'),operations:input('changes')}]});
for(const reader of ['ledger.proposal','ledger.advance','ledger.workspace','release.admissible'])
  assert.ok(port(reader).dependencies.includes(name),reader);
// Same observer and arguments as the public preview (admission.annotate).
wrapper.observers={evaluate:{...preview.observers.evaluate}};
wrapper.context=[...wrapper.context,'ruleTable'];
rules[name].output={$let:[
  ['verdict',rules[name].output],
  ['audit',{$observe:['evaluate',input('changes'),[],{$context:'ruleTable'},false]}],
  ['problems',{$flatMap:{from:[get(input('verdict'),'contradictions'),input('audit')],as:'group',where:true,select:input('group')}}],
  {$with:[input('verdict'),{contradictions:input('problems'),admissible:{$not:{$atLeast:[{$length:input('problems')},1]}}}]}
]};

// The Testnet witness in a logged candidate is checked against the rule
// table. Admission requests load that table; a plain ledger read did not, so
// the ledger flow now loads it once the directory is ready, before any
// reader runs.
{
  const digest=rule=>host.blake3Hex(Buffer.from(canonical(rule)));
  const table={op:'fetch_cid',path:'/artifacts/uorc-rule-table-v1.json'};
  assert.deepEqual(rules['admission.ruleTable'].output,table);
  const ready={$observe:['authorize']},phase=31;
  let sites=0;
  for(const service of ['ledger.index','ledger.entries','ledger.replay','ledger.resume']){
    const link=port(service);
    assert.deepEqual(link.layouts,[digest(rules[service])],service);
    (function defer(node){
      if(!node||typeof node!=='object')return;
      for(const [key,value] of Object.entries(node)){
        if(JSON.stringify(value)===JSON.stringify(ready)){node[key]={$transition:[{continueAt:phase},table]};sites++;}
        else defer(value);
      }
    })(rules[service]);
    link.changes={...link.changes,continueAt:['byte',691324]};
  }
  assert.ok(sites>=4,String(sites));
  const resume=port('ledger.resume'),machine=rules['ledger.resume'];
  assert.deepEqual(resume.changes.continueAt,['byte',691324]);
  let last=0;
  (function extend(node){
    if(!node||typeof node!=='object')return;
    const arms=node.$branch;
    if(Array.isArray(arms)&&JSON.stringify(arms[0])===JSON.stringify({$equal:[input('phase'),30]})){
      assert.equal(arms[2].$observe[0],'error');
      arms[2]={$branch:[{$equal:[input('phase'),phase]},
        {$transition:[{ruleTable:{$when:[{$equal:[{$integer:get(input('response'),'ok')},1]},{$observe:['parse',get(input('response'),'bodyText')]}]}},ready]},
        arms[2]]};
      last++;return;
    }
    Object.values(node).forEach(extend);
  })(machine);
  assert.equal(last,1);
  resume.changes={...resume.changes,ruleTable:['handle',1462440]};
  for(const service of ['ledger.index','ledger.entries','ledger.replay','ledger.resume'])port(service).layouts=[digest(rules[service])];
}

// Signed submission: one refusal, built where the pattern verdict is known,
// listing pattern issues then audit issues as the preview does. The earlier
// single-code refusal in admission.proof is removed; nothing is written
// before ledger.admit has judged the statement.
if(!process.argv.includes('--replay-only')){
  const digest=rule=>host.blake3Hex(Buffer.from(canonical(rule)));
  const proof=port('admission.proof'),admit=port('ledger.admit');
  assert.deepEqual(proof.layouts,[digest(rules['admission.proof'])]);
  assert.deepEqual(admit.layouts,[digest(rules['ledger.admit'])]);
  const predicate=get(get(get({$context:'releaseState'},'stmt'),'predicate'));
  let early=0,joined=0;
  (function drop(node){
    if(!node||typeof node!=='object')return;
    for(const [key,value] of Object.entries(node)){
      const scope=value?.$let;
      if(Array.isArray(scope)&&scope.length===2&&scope[0][0]==='issues'&&scope[0][1].$observe?.[0]==='evaluate'){
        const [test,refusal,proceed]=scope[1].$branch;
        assert.deepEqual(test,{$atLeast:[{$length:input('issues')},1]});
        assert.equal(refusal.$transition[1].$with[0].$project[0],'admission.failure');
        node[key]=proceed;early++;
      }else drop(value);
    }
  })(rules['admission.proof']);
  assert.equal(early,1);
  (function join(node){
    if(!node||typeof node!=='object')return;
    const scope=node.$let;
    if(Array.isArray(scope)&&scope[0][0]==='admission'&&scope[0][1].$project?.[0]==='admission.delta'){
      const operations=scope[0][1].$project[3].operations;
      node.$let=[['patterns',scope[0][1]],
        ['audit',{$observe:['evaluate',operations,{$get:[...predicate.$get,'stagedArtifacts']},{$context:'ruleTable'},1]}],
        ['problems',{$flatMap:{from:[get(input('patterns'),'contradictions'),input('audit')],as:'group',where:true,select:input('group')}}],
        ['admission',{$with:[input('patterns'),{contradictions:input('problems'),admissible:{$not:{$atLeast:[{$length:input('problems')},1]}}}]}],
        ...scope.slice(1)];
      joined++;return;
    }
    Object.values(node).forEach(join);
  })(rules['ledger.admit']);
  assert.equal(joined,1);
  admit.observers={...admit.observers,evaluate:{...preview.observers.evaluate}};
  admit.context=[...admit.context,'ruleTable'];
  proof.layouts=[digest(rules['admission.proof'])];
  admit.layouts=[digest(rules['ledger.admit'])];
}

}

if(import.meta.main){
const raw=readFileSync('build/handoff-files-seed.json');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(raw),'41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
const pack=value=>Buffer.from(JSON.stringify(value));
installAdmissionParity(source,lib,host);
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const run=await boot(host,wasmBytes,assets);
const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,JSON.stringify(result.structuredContent).slice(0,400));
const bundle=pack(result.structuredContent.bundle);
assert.ok(bundle.length<8388608);
writeFileSync('build/admission-parity.json',bundle);
console.log('build/admission-parity.json',bundle.length,sha(bundle));
}
