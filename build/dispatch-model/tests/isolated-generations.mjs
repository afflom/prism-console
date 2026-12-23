import {scoped,scopePath,scopePin,reportScope} from './scope-image.mjs';
// The outer process provides only a distribution, the two edit requests
// and a small transport harness. No compiler code is imported from disk
// by the generation process. Compare with the separately run #36 cases.
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {replaceWidth,reviseWidth,asset} from './chunk-policy-inputs.mjs';
const expected=JSON.parse(readFileSync('../../docs/evidence/expanded-lineage.json'));
const view=process.argv.includes('--publisher-view');
const pin=scoped?scopePin:view?'dc37ea013f4ced337c78c79717ce95154e64f56db7994d28936bce71bb581703':expected.generations[0].bundleSha256;
const raw=readFileSync(scoped?scopePath:view?'build/publisher-combined-view.json':'build/runtime-expanded.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),pin);
const model=JSON.parse(JSON.parse(raw).assets[asset].bodyText);
const records=JSON.parse(readFileSync('models/compiler-release-lineage.json'));
const edits=[[records[0],replaceWidth(model.runtime.services['compiler.chunks'])],[records[1],reviseWidth]];
const input=JSON.stringify({image:JSON.parse(raw),edits});
const harness=readFileSync('tests/runtime.mjs','utf8');
const driver=`
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const denied=['fs.read','fs.write','child','worker','addons','wasi'];
for(const scope of denied)assert.equal(process.permission.has(scope),false);
for(const path of ['bootstrap/rebuild.mjs','models/compiler-release-lineage.json','tests/runtime.mjs']){
 assert.throws(()=>readFileSync(path),{code:'ERR_ACCESS_DENIED'});
}
assert.throws(()=>spawnSync(process.execPath,['--version']),{code:'ERR_ACCESS_DENIED'});
let fetchAttempts=0;
globalThis.fetch=async()=>{fetchAttempts++;throw Error('External fetch denied')};
const chunks=[];
for await(const b of process.stdin)chunks.push(b);
const {image,edits:[first,second]}=JSON.parse(Buffer.concat(chunks));
const engine=process.argv[1],parentRefusals=[],generations=[];
let current=image;
for(const [generation,next] of [['parent',first],['first',second],['second',null]]){
 const host=await loadHost(current.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(current,null,current.manifest.sha256,0,new Set(),'fixture');
 const call=await boot(host,wasmBytes,assets,engine==='portable');
 const rebuild=edits=>call({action:'rebuild_workspace',context:{view:'bundle',expectedSource:current.manifest.sourceBlake3,edits}});
 if(generation==='parent'){
   for(const edits of [[second[0]],[second[1]],second]){
     const refused=await rebuild(edits);
     assert.ok(refused.isError);
     parentRefusals.push(refused.structuredContent.code);
   }
 }
 const widths=[];
 for(const [path,requested] of [[sourcePath,null],['/index.html',null],[sourcePath,1024],[sourcePath,60001]]){
   for(const action of ['chunk_plan','chunk']){
     const {structuredContent:r}=await call({action,path,contentText:'Ω'.repeat(23005),...requested?{maxChunkBytes:requested}:{}});
     assert.equal(r.chunks.reduce((n,c)=>n+c.bytes,0),46010);
     widths.push({action,path,requested,used:r.maxChunkBytes,chunks:r.chunkCount});
   }
 }
 const bundleSha256=createHash('sha256').update(JSON.stringify(current)).digest('hex');
 generations.push({generation,bundleSha256,kernelSha256:current.manifest.sha256,widths});
 if(next){
   const result=await rebuild(next);
   assert.ok(!result.isError,result.structuredContent.code);
   assert.equal(result.structuredContent.releaseReady,false);
   current=result.structuredContent.bundle;
 }
}
assert.equal(fetchAttempts,0);
console.log(JSON.stringify({node:process.version,denied,sourceReadsRefused:3,subprocessRefused:true,fetchAttempts,parentRefusals,generations}));
`;
const runs=[];
for(const engine of ['native','portable']){
 const run=JSON.parse(execFileSync(process.execPath,['--permission','--max-old-space-size=2300','--input-type=module','-e',harness+driver,engine],{env:{},cwd:'/',input}));
 assert.equal(run.generations[0].bundleSha256,pin);
 assert.equal(new Set(run.generations.map(g=>g.bundleSha256)).size,3);
 assert.deepEqual(run.parentRefusals,expected.parentRefusals);
 assert.deepEqual(run.generations.map(g=>g.widths),expected.generations.map(g=>g.widths));
 if(!view&&!scoped)assert.deepEqual(run.generations,expected.generations);
 if(runs.length)assert.deepEqual(run,runs[0]);
 runs.push(run);
 console.log(engine,run.generations.map(g=>g.bundleSha256));
}
writeFileSync('build/'+(scoped?reportScope:view?'publisher-view':'expanded')+'-isolated-generations.json',JSON.stringify({engines:['native','portable'],...runs[0]},null,2)+'\n');
