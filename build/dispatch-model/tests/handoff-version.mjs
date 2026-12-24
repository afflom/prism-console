// Probe the actual compiler and public workspace on the isolated operator
// image. No replaced workspace replies, edits to the image or ledger writes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {sha} from '../verifier/hosted-browser.mjs';
const raw=readFileSync('build/publisher-unsigned-review.json');
assert.equal(sha(raw),'23d751bf8682ea08c27addd5c99c495da0ead7de5768191c6ff2738cefb81294');
const bundle=JSON.parse(raw),asset=path=>bundle.assets[path].bodyText;
const source=JSON.parse(asset(sourcePath)),next='1.53.0';
const host=await loadHost(asset('/artifacts/edge-translator-shim.js'));
const {wasmBytes,assets}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const app=asset('/manager-app.js');
const comparator=parse(app,{ecmaVersion:'latest',sourceType:'module'}).body.find(n=>n.id?.name==='cmpSemver');
const compare=Function('return '+app.slice(comparator.start,comparator.end))();
const base={action:'rebuild_workspace',context:{view:'handoff',expectedSource:bundle.manifest.sourceBlake3,
 edits:JSON.parse(readFileSync('models/compiler-release-lineage.json')),summary:'Review a Testnet model edit',
 operations:[{op:'upsert_concern',prism:'otel',payload:{id:'review-handoff',summary:'Review the compiler preview',pattern:'pat.independent-verifier-evidence-closure'}}]}};
const {withDisposableWorkspace}=await import('./disposable-workspace.mjs');
process.env.PRISM_DISPOSABLE_IMAGE_SHA256=sha(raw);
const {graph}=source;
assert.equal(graph.contextSchema.properties.edits.items.properties.op.enum.length,52);
for(const field of ['targetVersion','version'])assert.ok(!Object.hasOwn(graph.contextSchema.properties,field));
assert.equal(graph.authoring.releasePolicy.purposes.kernel.version,'successor');
let workspace;
await withDisposableWorkspace(async slot=>{
 assert.equal(slot.imageSha256,sha(raw));
 assert.ok(slot.image.equals(raw));
 async function read(){
   const res=await slot.fetch(new Request(slot.installed.origin+'/mcp',{method:'POST',
     headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'get_workspace',arguments:{}}})}));
   assert.equal(res.status,200);
   assert.equal(res.headers.get('x-prism-installation'),sha(raw));
   assert.equal(res.headers.get('x-prism-ledger'),slot.installed.ledger.ledgerSha256);
   const reply=await res.json();
   assert.ok(reply.result&&!reply.result.isError);
   const {version,revision}=reply.result.structuredContent;
   return {version,revision};
 }
 workspace=await read();
 assert.deepEqual(workspace,{version:source.version,revision:source.parentRevision});
 await slot.restart();
 assert.deepEqual(await read(),workspace);
 console.log('Fresh and restarted publisher workspace',workspace);
});
const edit=e=>({edits:[...base.context.edits,e]});
const context=x=>({...base,context:{...base.context,...x}});
const refusals=[
 [{...base,targetVersion:next},'VERSION_MISMATCH'],
 [context({version:next}),'UNSUPPORTED_WORKSPACE_FIELD'],
 [context({targetVersion:next}),'UNSUPPORTED_WORKSPACE_FIELD'],
 [context(edit({op:'setVersion',value:next})),'UNSUPPORTED_EDIT'],
 [context(edit({op:'setProjection',service:'compiler.handoff',path:['version'],value:next})),'PROTECTED_COMPOSITION']
];
for(const portable of [false,true]){
 const send=await boot(host,wasmBytes,assets,portable);
 for(const [args,code] of refusals){
   const {structuredContent:r,isError}=await send(args);
   assert.equal(isError,true);
   assert.equal(r.code,code);
   assert.ok(!r.finish&&!r.uploads&&!r.bundle);
 }
 const {structuredContent:plan,isError}=await send({...base,targetVersion:source.version});
 assert.ok(!isError,plan.code);
 const {targetVersion}=plan.finish.arguments;
 assert.equal(plan.parentRevision,workspace.revision);
 assert.equal(plan.releaseReady,false);
 assert.equal(targetVersion,'1.52.0');
 assert.equal(compare(targetVersion,workspace.version),0);
 assert.ok(compare(next,workspace.version)>0);
 console.log(portable?'Portable':'Native',refusals.length,'refusals, handoff',targetVersion,'equals installed version');
}
