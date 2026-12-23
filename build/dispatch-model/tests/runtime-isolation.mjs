import {edgeScopes,scoped,scopePath,scopePin,reportScope} from './scope-image.mjs';
// Only the outer test reads the image and harness. Neither a compiler checkout
// nor a separate assembler is available to the inner Node process.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const expanded=process.argv.includes('--expanded');
const input=readFileSync(scoped?scopePath:expanded?'build/runtime-expanded.json':'build/runtime-integration.json');
const pin=createHash('sha256').update(input).digest('hex');
assert.equal(pin,scoped?scopePin:expanded?'89efdfd334f0bc5353d2978ab61ab2a458a46f1f480a168b193909e3caa92236':'5d28454653f4c8d950093bcdeac62025e92fd8a9070776baa4c0440309dcef4b');
const harness=readFileSync('tests/runtime.mjs','utf8');
const test=`
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const denied=['fs.read','fs.write','child','worker','addons','wasi'];
for(const scope of denied)assert.equal(process.permission.has(scope),false,scope);
for(const path of ['${scoped?scopePath:'build/runtime-integration.json'}','bootstrap/rebuild.mjs','models/compiler-release-lineage.json']){
  assert.throws(()=>readFileSync(path),{code:'ERR_ACCESS_DENIED'});
}
assert.throws(()=>spawnSync(process.execPath,['--version']),{code:'ERR_ACCESS_DENIED'});
const chunks=[];
for await(const chunk of process.stdin)chunks.push(chunk);
const original=Buffer.concat(chunks),image=JSON.parse(original);
const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const portable=process.argv[1]==='portable';
const run=await boot(host,decoded.wasmBytes,decoded.assets,portable);
const response=await run({action:'rebuild_workspace',context:{view:'bundle',expectedSource:image.manifest.sourceBlake3}});
assert.ok(!response.isError);
const emitted=Buffer.from(JSON.stringify(response.structuredContent.bundle));
assert.ok(original.equals(emitted));
console.log(JSON.stringify({engine:process.argv[1],node:process.version,denied,
  sourceReadsRefused:3,subprocessRefused:true,bytes:emitted.length,sha256:createHash('sha256').update(emitted).digest('hex')}));
`;
const results=[];
for(const engine of ['native','portable']){
 const record=JSON.parse(execFileSync(process.execPath,['--permission','--max-old-space-size=2100','--input-type=module','-e',harness+test,engine],{env:{},input}));
 assert.equal(record.engine,engine);
 assert.equal(record.sha256,pin);
 console.log(engine,record.sha256);
 results.push(record);
}
writeFileSync(edgeScopes?'build/edge-scopes-isolation.json':scoped?'build/'+reportScope+'-isolation.json':expanded?'build/expanded-isolation.json':'build/runtime-isolation.json',JSON.stringify(results,null,2)+'\n');
