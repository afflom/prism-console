// One-time installation against the contributor seed: the ledger replay asks
// the audit evaluator as well as the pattern evaluator, so a logged candidate
// is judged by the rules preview uses. Run from build/dispatch-model.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';

const raw=readFileSync('build/handoff-files-seed.json');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(raw),'41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
const pack=value=>Buffer.from(JSON.stringify(value));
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
  // The Testnet witness is checked against the rule table, which this flow
  // loads only for admission requests. Without the table the witness cannot
  // be verified here, so the other rules are evaluated on the batch as given.
  ['loaded',{$equal:[{$type:get({$context:'ruleTable'},'kappa')},'text']}],
  ['audited',{$branch:[input('loaded'),input('changes'),{$filter:{from:input('changes'),as:'entry',where:{$not:{$all:[
    {$equal:[get(input('entry'),'op'),'record_otel_signal']},
    {$any:[{$equal:[get(input('entry'),'prism'),'testnet']},{$equal:[get(input('entry'),'payload','prism'),'testnet']}]}]}}}}]}],
  ['audit',{$observe:['evaluate',input('audited'),[],{$context:'ruleTable'},false]}],
  ['problems',{$flatMap:{from:[get(input('verdict'),'contradictions'),input('audit')],as:'group',where:true,select:input('group')}}],
  {$with:[input('verdict'),{contradictions:input('problems'),admissible:{$not:{$atLeast:[{$length:input('problems')},1]}}}]}
]};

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
