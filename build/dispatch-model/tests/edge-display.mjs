import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {parse} from 'parse5';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import display from '../models/edge-display.json' with {type:'json'};
const bytes=readFileSync('build/edge-display.json'),bundle=JSON.parse(bytes);
const sha=x=>createHash('sha256').update(x).digest('hex');
const edge='/artifacts/edge-translator-shim.js',program=bundle.assets[edge].bodyText;
const baseline=JSON.parse(readFileSync('build/runtime-expanded.json'));
const host=await loadHost(program);
const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const model=JSON.parse(bundle.assets[sourcePath].bodyText);
const id='a'.repeat(80);
const proposal={candidateUuid:id,status:'ready_to_sign',candidateRevision:sha('revision'),
 expectedRevision:model.parentRevision,releaseKappa:'blake3:'+sha('release'),operations:[{op:'example'}],
 admission:{eligible:true,admissible:true,predecessorOk:true}};
function find(tree,name){
 if(tree.tagName===name)return tree;
 for(const node of tree.childNodes??[]){const match=find(node,name);if(match)return match}
}
const label='Review "this" <sample> & confirm';
const edits=[{op:'setProjection',service:'release.preview',path:['$let',2,'$when',1,'heading'],value:label}];
async function check(image,portable,heading){
 const code=image.assets[edge].bodyText;
 // Substitute just the ledger read. The real workspace_preview function
 // still decides eligibility using the compiled model.
 const call='const response=await runKernelRequest(kernel,cidPath,new Request(query,';
 assert.equal(code.split(call).length,2);
 const adapter=await loadHost(code.replace(call,call.replace('runKernelRequest','readProposals'))+
   '\nfunction readProposals(kernel){return Response.json({data:{releaseProposals:kernel.rows}})}\nexport {serveGraphPreview,renderBootstrapAnchorHtml};');
 const decoded=await adapter.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
 const compiled=portable?{parsed:adapter.parseWasmPortable(decoded.wasmBytes)}:await adapter.compileKernel(decoded.wasmBytes);
 const url=new URL('https://prism.uor.foundation/?candidate='+id);
 const preview=(rows,method='GET')=>adapter.serveGraphPreview({...decoded,compiled,rows},null,url,method);
 const response=await preview([proposal]);
 assert.equal(response.status,200);
 const aside=find(parse(await response.text()),'aside');
 assert.deepEqual(aside.attrs,[{name:'id',value:'graph-preview'},{name:'aria-label',value:heading}]);
 assert.equal(find(aside,'summary').childNodes[0].value,heading+' · ');
 assert.equal(find(aside,'sample'),undefined);
 for(const rows of [[],[proposal,proposal],[{...proposal,status:'dismissed'}]]){
  assert.equal((await preview(rows)).status,404);
 }
 const head=await preview([proposal],'HEAD');
 assert.equal(head.status,200);
 assert.equal(await head.text(),'');
 const args=['sample','tag',[],'unavailable'];
 const html=adapter.renderBootstrapAnchorHtml(...args);
 const original=await loadHost(baseline.assets[edge].bodyText+'\nexport {renderBootstrapAnchorHtml};');
 assert.equal(html,original.renderBootstrapAnchorHtml(...args));
 assert.equal(find(parse(html),'title').childNodes[0].value,display.title);
}
const report={sha256:sha(bytes),scope:'Fixture proposal reader, no signing or submission',engines:[]};
for(const portable of [false,true]){
 await check(bundle,portable,'Graph preview');
 const run=await boot(host,wasmBytes,assets,portable);
 const result=await run({action:'rebuild_workspace',context:{view:'bundle',expectedSource:bundle.manifest.sourceBlake3,edits}});
 assert.ok(!result.isError,result.structuredContent.code);
 const {bundle:child,checkpoint}=result.structuredContent;
 assert.deepEqual(checkpoint.operations,edits);
 await check(child,portable,label);
 report.engines.push({engine:portable?'portable':'native',child:sha(JSON.stringify(child)),heading:label,refused:['absent','duplicate','dismissed'],bootstrapUnchanged:true});
 console.log(report.engines.at(-1));
}
assert.equal(report.engines[0].child,report.engines[1].child);
writeFileSync('build/edge-display-review.json',JSON.stringify(report,null,2)+'\n');
