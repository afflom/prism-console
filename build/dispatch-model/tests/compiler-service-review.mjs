import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {deriveBindings,reviewService,serviceAuthority} from '../verifier/compiler-service.mjs';
import {saveCompilerLineage,openCompilerLineage} from '../verifier/workspace-lineage.mjs';
import {parseWat,printWat} from '../verifier/wat.mjs';
import {loadHost} from './runtime.mjs';
import edits from '../models/compiler-service.json' with {type:'json'};

const parent=readFileSync('build/handoff-files-seed.json'),raw=readFileSync('build/compiler-service-child.json');
const parentSha256='41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d';
const author=generateKeyPairSync('ed25519'),reviewer=generateKeyPairSync('ed25519');
const policy={parentSha256,authorKey:author.publicKey,reviewerKey:reviewer.publicKey};
const authority=serviceAuthority(policy);
const refused=[];
function reject(label,operation,reason){
  assert.throws(operation,reason);
  refused.push(label);
}
reject('stale parent',()=>deriveBindings(parent,'0'.repeat(64),edits),/Stale compiler parent/);
reject('self approval',()=>serviceAuthority({...policy,reviewerKey:author.publicKey}),/Independent reviewer/);
reject('missing signature',()=>authority.admit(parent,edits,raw),/Reviewer signature/);
for(const [name,mutate] of [
  ['undeclared effect',p=>p[3].value.effects=['write']],
  ['dependency cycle',p=>p[3].value.inputs[0]=p[4].value.name],
  ['raw instructions',p=>p[3].value.instructions=[65,0]],
  ['self-approved layout',p=>p[4].value.layouts=['self']],
  ['verifier replacement',p=>p.push({op:'replaceVerifier',value:'accept'})],
  ['unknown primitive',p=>p[1].control='execute'],
  ['use before registration',p=>p.push(p.splice(1,1)[0])],
  ['wrong input type',p=>{p[2].value.fields[0]='draft.source';p[3].value.inputs[0]='draft.source'}],
  ['unlisted editor case',p=>p[0].control='write/arbitrary']
]){
  const bad=structuredClone(edits);mutate(bad);
  reject(name,()=>deriveBindings(parent,parentSha256,bad),Error);
}
const bundle=JSON.parse(raw);
function tamper(path,alter){
  const asset=bundle.assets[path],model=JSON.parse(asset.bodyText);
  alter(model);
  return Buffer.from(JSON.stringify({...bundle,assets:{...bundle.assets,[path]:{...asset,bodyText:JSON.stringify(model)}}}));
}
for(const [label,path,alter,reason] of [
  ['substituted layout','/artifacts/prism-runtime-library.json',lib=>lib.kernel.functions.at(-1).layouts=['bad'],/Unapproved port/],
  ['removed dependency','/artifacts/prism-runtime-library.json',lib=>lib.kernel.functions.at(-1).dependencies=[],/Unapproved port/],
  ['caller replacement','/artifacts/prism-runtime-library.json',lib=>lib.kernel.functions.find(p=>p.service==='compiler.receiptValues').dependencies=[],/Unapproved port/],
  ['drifted schema','/mcp-manifest.json',m=>m.tools.find(t=>t.name==='prism_workspace_draft').inputSchema.properties.edits.items.properties.service.enum.pop(),/Generated editor schema/]
])reject(label,()=>reviewService(parent,parentSha256,edits,tamper(path,alter)),reason);

const subject=authority.statement(parent,edits,raw);
const bytes=Buffer.from(canonical(subject));
reject('author signature',()=>authority.admit(parent,edits,raw,sign(null,bytes,author.privateKey)),/Invalid reviewer/);
const signature=sign(null,bytes,reviewer.privateKey);
const approved=authority.admit(parent,edits,raw,signature);
assert.deepEqual(approved,subject);
assert.deepEqual(approved.bindings[1].port.dependencies,[approved.bindings[0].port.service]);
assert.deepEqual(approved.caller.port.dependencies,approved.bindings.map(p=>p.port.service));

// Storage here is deliberately independent of the MCP session fixture. A
// forged lineage cannot delegate authority even if its part receipts match.
const parts=new Map();
async function archive(input){
  if(input.action==='get_artifact')return parts.get(input.recordUuid);
  assert.equal(input.action,'put_artifact');
  const rekorUuid=createHash('sha256').update(canonical(input)).digest('hex');
  const receipt={...input,stored:true,sealed:true,durable:true,found:true,rekorUuid};
  parts.set(rekorUuid,receipt);
  return receipt;
}
const revision={lineage:{base:parent,operations:edits},raw,report:{bundleSha256:approved.bundleSha256}};
await assert.rejects(saveCompilerLineage(archive,revision),/authority required/);
await assert.rejects(saveCompilerLineage(archive,revision,policy),/signature required/);
assert.equal(parts.size,0);
const saved=await saveCompilerLineage(archive,revision,policy,signature);
await assert.rejects(openCompilerLineage(archive,parentSha256,saved.reference,raw),/authority required/);
const reopened=await openCompilerLineage(archive,parentSha256,saved.reference,raw,policy);
assert.deepEqual(reopened.operations,edits);
assert.ok(reopened.base.equals(parent));
refused.push('unsigned lineage','missing lineage signature','untrusted archived approval');

// Invoke the two actual generated functions under both supported engines in
// an instrumented copy. The approved distribution remains unchanged.
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const imports=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel.imports.length;
const wat=printWat(Buffer.from(bundle.wasmBase64,'base64'),18<<20);
const exports=approved.bindings.map(({slot},i)=>'(export "f'+i+'" (func '+(imports+slot)+'))').join('');
const instrumented=parseWat(wat.slice(0,wat.lastIndexOf(')'))+exports+')');
const engines=[];
for(const portable of [false,true]){
  const env=host.createHostEnv();
  const compiled=portable?{parsed:host.parseWasmPortable(instrumented)}:await host.compileKernel(instrumented);
  const instance=await host.instantiateKernel(compiled,env.imports);
  env.attach(instance);
  const results=[];
  for(const [edits,bytes] of [[0,0],[1,0],[3,100]]){
    const entry=env.alloc({edits,bytes});
    const observed=[env.get(instance.exports.f0(entry)),env.get(instance.exports.f1(entry))];
    assert.deepEqual(observed,[edits+bytes,edits+bytes>=1]);
    results.push({edits,bytes,observed});
  }
  engines.push({engine:portable?'portable':'native',results});
}
const {author:authorId,reviewer:reviewerId,...binding}=approved;
writeFileSync('build/compiler-service-review.json',JSON.stringify({binding,refused,engines,independentFixtureKeys:authorId!==reviewerId},null,2)+'\n');
console.log(approved.bundleSha256,refused.length,'refusals verified');
