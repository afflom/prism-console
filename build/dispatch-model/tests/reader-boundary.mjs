// Independent probes of the combined reader. Only the local test copy gains
// an export. No changed image, declaration or approval is emitted.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {parse} from 'acorn';
import {loadHost} from './runtime.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const shared=process.argv[2]==='--shared-enrollment',combined=shared||process.argv[2]==='--enrollment';
assert.equal(process.argv.length,combined?3:2);
const raw=readFileSync(shared?'build/shared-enrollment.json':combined?'build/enrollment.json':'build/reader-signing.json');
assert.equal(sha(raw),shared?'5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2':combined?'3eb80adff31555b29a5df2cbc29ee27355c1891fbd7d9abbf301c17a65ac7de1':'d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0');
const {assets,manifest,wasmBase64}=JSON.parse(raw);
const {kernel,drivers}=JSON.parse(assets['/artifacts/prism-runtime-library.json'].bodyText);
const binary=Buffer.from(wasmBase64,'base64');
assert.equal(sha(binary),manifest.sha256);
const groups={
 text:'str_to_mem str_slice str_concat str_split_get mem_to_str str_contains str_starts_with',
 values:'val_len val_eq',
 json:'json_new_obj json_parse json_stringify json_set json_to_i32 json_type json_new_arr json_get json_push json_at json_keys json_from_bool json_clone json_del json_from_i32 json_get_path',
 binary:'bytes_to_mem b64_decode mem_to_bytes b64_encode',
 hash:'blake3_hex',
 clock:'now_sec'
};
const allowed=Object.values(groups).flatMap(s=>s.split(' ')).sort();
const imports=WebAssembly.Module.imports(new WebAssembly.Module(binary));
function audit(rows){
 assert.deepEqual(rows.map(r=>r.name).sort(),allowed);
 assert.deepEqual(rows,kernel.imports.map(([name])=>({module:'uor_host',kind:'function',name})));
}
audit(imports);
for(const changed of [imports.slice(1),[...imports,imports[0]],imports.toReversed(),
 imports.with(0,{...imports[0],module:'other'}),imports.with(0,{...imports[0],kind:'memory'}),
 imports.with(0,{...imports[0],name:'compile'})])assert.throws(()=>audit(changed),assert.AssertionError);
console.log(imports.length,'kernel imports in',Object.keys(groups),'and six refusals');

const app=assets['/manager-app.js'].bodyText;
const tree=parse(app,{ecmaVersion:'latest',sourceType:'module'});
function emitted(name){
 const hits=tree.body.filter(n=>n.id?.name===name||n.declarations?.some(d=>d.id.name===name));
 assert.equal(hits.length,1);
 return app.slice(hits[0].start,hits[0].end);
}
const review=emitted('releaseReview');
assert.ok(drivers.controller.some(fragment=>typeof fragment==='string'&&fragment.includes(review)));
const {candidate,graphTarget}=Function([emitted('reviewProtocol'),emitted('testnetReview'),review,
 'return {candidate:reviewProtocol.candidate,graphTarget:releaseReview(reviewProtocol,testnetReview,{}).graphTarget}'].join('\n'))();
assert.equal(candidate.baseVersion,'1.52.0');
assert.equal(candidate.defaultVersion,'1.53.0');
const slot=kernel.functions.findIndex(row=>row.service==='release.nextMinor');
assert.ok(slot>=0);
const op=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:24<<20});
const wat=op('print',binary).toString();
const bytes=op('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "probe" (func '+(slot+imports.length)+')))');
const host=await loadHost(assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
for(const portable of [false,true]){
 const env=host.createHostEnv();
 const mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
 const instance=await host.instantiateKernel(mod,env.imports);
 env.attach(instance);
 const next=v=>env.get(instance.exports.probe(env.alloc(v)));
 for(const [input,target] of [['1.52.0','1.53.0'],['1.53.9','1.54.0'],['2.99.8','2.100.0']]){
  assert.equal(next(input),target);
  assert.equal(graphTarget(input),target);
 }
 // This service computes a value. The browser independently decides
 // whether an input is eligible, including syntax and a version floor.
 assert.equal(next('1.51.0'),'1.52.0');
 assert.throws(()=>graphTarget('1.51.0'),/successor version/);
 assert.equal(next('v1.53.0'),'1.54.0');
 assert.throws(()=>graphTarget('v1.53.0'),/Invalid version/);
 // Synthetic arithmetic boundary, outside the observed deployment.
 assert.equal(next('1.2147483647.0'),'1.-2147483648.0');
 assert.equal(graphTarget('1.2147483647.0'),'1.2147483648.0');
 console.log(portable?'portable':'native','three matching successors, two browser guards and one arithmetic difference');
}

// Determine whether a staged proposal can reach the later graph policy.
// The probe throws at that branch. Stop every other route at its first
// guard, without constructing an artifact claim or signing anything.
const marker='function graphTarget(version){';
assert.equal(review.split(marker).length,2);
const instrumented=review.replace(marker,marker+"throw Error('graph fallback reached');");
const {compare}=Function([emitted('reviewProtocol'),emitted('testnetReview'),instrumented,
 'return releaseReview(reviewProtocol,testnetReview,{})'].join('\n'))();
for(const route of ['scm','mcp']){
 const probe=(kind,version,targetVersion)=>compare(null,{kind,route,version,
  vars:{expectedRevision:'a'.repeat(64),targetVersion}});
 await assert.rejects(probe('kernel','1.51.0','1.52.0'),/Refresh the proposal parent/);
 await assert.rejects(probe('kernel','1.52.0'),/Version and release intent disagree/);
 await assert.rejects(probe('kernel','1.52.0','1.53.0'),/Reviewed changes are required/);
 await assert.rejects(probe('graph','1.52.0'),/graph fallback reached/);
}
console.log('SCM and MCP require explicit kernel targets. Both graph controls reached graphTarget.');
