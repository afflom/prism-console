import {protocolSeed} from '../verifier/protocol.mjs';
import {sealedSeed} from '../verifier/sealed.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {rebuild} from '../verifier/kernel.mjs';
import {deriveComposition,inspectComposition,compositionProfile} from '../verifier/check.mjs';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {driverRegister} from '../verifier/driver-register.mjs';
import {statementSeed,cutSeed,reviewProgram} from '../verifier/browser-release.mjs';
import {routeSeed} from '../verifier/routes.mjs';
const read=name=>readFileSync('build/'+name+'.json','utf8');
const sha=x=>createHash('sha256').update(x).digest('hex');
const protocol=process.argv.includes('--protocol'),sealed=protocol||process.argv.includes('--sealed'),cuts=sealed||process.argv.includes('--cuts');
const profile=protocol?'protocol':sealed?'sealed':cuts?'cuts':'statements',base=protocol?protocolSeed:sealed?sealedSeed:cuts?cutSeed:statementSeed,parent=protocol?'sealed':sealed?'cuts':cuts?'statements':'route',prior=read('factor-seed');
const seed=read(profile+'-seed'),doc=JSON.parse(seed);
const previous=read(parent+'-seed');
assert.equal(sha(previous),protocol?sealedSeed:sealed?cutSeed:cuts?statementSeed:routeSeed);
assert.equal(sha(seed),base);
const asset=(name,bundle=doc)=>JSON.parse(bundle.assets['/artifacts/'+name+'.json'].bodyText);
const old=JSON.parse(previous);
const src=asset('prism-workspace-source'),lib=asset('prism-runtime-library');
const before=asset('prism-workspace-source',old),original=asset('prism-runtime-library',old);
const program=reviewProgram(src);
assert.ok(program&&doc.assets['/manager-app.js'].bodyText.includes(program));
const invalid=structuredClone(src);
invalid.graph.handoff.target+='-other';
assert.throws(()=>reviewProgram(invalid));
for(const slot of (protocol?[572,589,590,798,799]:[572,590,799])){
 const rule=original.kernel.functions[slot].service;
 assert.notDeepEqual(src.runtime.services[rule],before.runtime.services[rule]);
 before.runtime.services[rule]=src.runtime.services[rule];
 original.kernel.functions[slot]=lib.kernel.functions[slot];
}
if(cuts){
 const policy=src.graph.authoring.partitions;
 assert.deepEqual(asset('agent-operating-context').workspaceGraph.authoring.partitions,policy);
 before.graph.authoring.partitions=policy;
 for(const change of [s=>s.graph.authoring.partitions.files[0].path='/',
    s=>s.runtime.services['emission.stage'].output.$branch[0].$all[3].$atLeast[0]++,
    s=>s.models['/catalog/uor-foundation.json'].items[5].embeds[1].recording.path='/other.mp3']){
   const copy=structuredClone(src);change(copy);assert.throws(()=>reviewProgram(copy));
 }
}
if(sealed){
 for(const name of ['replay','formSelection']){
   const expected=src.graph.authoring[name];
   assert.deepEqual(asset('agent-operating-context').workspaceGraph.authoring[name],expected);
   before.graph.authoring[name]=expected;
 }
 for(const change of [s=>s.graph.authoring.replay.required.sealed=false,
    s=>s.graph.authoring.replay.equal.subject.pop(),s=>s.graph.authoring.formSelection.applicable.push('record'),
    s=>s.runtime.services['compiler.record.DraftArguments'].output.arguments.visibility='public']){
   const copy=structuredClone(src);change(copy);assert.throws(()=>reviewProgram(copy));
 }
}
if(protocol){
 before.runtime.workspaceProtocol=src.runtime.workspaceProtocol;
 before.graph.authoring.verification=src.graph.authoring.verification;
 assert.deepEqual(asset('agent-operating-context').workspaceGraph.authoring.verification,src.graph.authoring.verification);
 original.drivers.edgeHost[3]=lib.drivers.edgeHost[3];
 for(const change of [s=>s.runtime.workspaceProtocol.channels.inbox.auth=false,
   s=>s.runtime.workspaceProtocol.channels.save.write=false,s=>s.runtime.workspaceProtocol.steps++,
   s=>s.graph.authoring.verification.standards.independent=false,
   s=>s.graph.authoring.verification.identity.pop(),s=>s.runtime.services['testnet.inventory'].output.$cases.reverse()]){
   const copy=structuredClone(src);change(copy);assert.throws(()=>reviewProgram(copy));
 }
}
before.library=src.library;
original.drivers.controller[4]=lib.drivers.controller[4];
for(const [a,b] of [[before,src],[original,lib]])assert.equal(sha(JSON.stringify(a)),sha(JSON.stringify(b)));
const edits=[],intent={base,edits};
function assemble(k,s){
 const resolved=structuredClone(s);
 resolved.graph.contextSchema.properties.edits.items.properties.service.enum=Object.keys(s.runtime.services);
 let bytes;
 rebuild(k,asset('console-ui-model').builtInPrisms,s.graph.transport.partBytes,doc.manifest.sha256,
  asset('runtime-capabilities'),JSON.parse(doc.assets['/simd-lowering-manifest.json'].bodyText),
  s.graph.identityKeys,doc.manifest.admissionKernelVersion,resolved,x=>bytes=x,compositionProfile(prior,edits,profile));
 assert.ok(bytes);return bytes;
}
const expected=deriveComposition(seed,intent,assemble,profile);
assert.ok(JSON.stringify(expected)===seed,'independent assembly differs');
const report=inspectComposition(prior,seed,seed,intent,profile);
assert.deepEqual([report.built.functions,report.assets,report.releaseReady,report.built.byteIdentical],[824,42,false,true]);
driverRegister(expected);
for(const [name,value] of [['boundary',boundary(expected)],['inspection',report]])
 writeFileSync('build/'+profile+'-'+name+'.json',JSON.stringify(value,null,2)+'\n');
console.log('Independent assembly',base,report.built.functions,report.assets,report.reviewSubjectBlake3);
