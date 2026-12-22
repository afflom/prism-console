// Run the authored predicates against the actual generated compiler and
// browser code. The fixtures differ only in the two fields being authored.
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {loadHost,boot} from './runtime.mjs';
import {browserGuardProgram} from '../verifier/interfaces.mjs';
export async function checkReceiptEdits(doc,expected){
 const author=JSON.parse(doc.assets['/artifacts/prism-workspace-source.json'].bodyText).graph.authoring;
 const program=browserGuardProgram(author,author.browserGuards.upload);
 assert.equal(doc.assets['/manager-app.js'].bodyText.split(program).length,2);
 const check=runInNewContext(program+'workspaceGuards.namedBuild',Object.create(null),{timeout:1000});
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const wasm=Buffer.from(doc.wasmBase64,'base64');
 const compiler={parentRevision:'1'.repeat(64),sourceBlake3:'blake3:'+'2'.repeat(64),bundleBlake3:'blake3:'+'3'.repeat(64)};
 const name='author',owner='uor://owner',selection={owner,reference:'private',head:'4'.repeat(64),instance:compiler.bundleBlake3};
 const source='blake3:'+'5'.repeat(64),kernel='6'.repeat(64),bundle='blake3:'+'7'.repeat(64);
 const successor={generated:true,releaseReady:false,sourceBlake3:source,baseSource:compiler.sourceBlake3,parentRevision:compiler.parentRevision,
   checkpoint:{resultSource:source,baseSource:compiler.sourceBlake3},kernel:{sha256:kernel},bundleBlake3:bundle,
   bundle:{manifest:{sha256:kernel,sourceBlake3:source}},reviewSubject:{bundleBlake3:bundle,kernelSha256:kernel,sourceBlake3:source,parentRevision:compiler.parentRevision}};
 for(const portable of [false,true]){
   const compiled=portable?{parsed:host.parseWasmPortable(wasm)}:await host.compileKernel(wasm);
   const env=host.createHostEnv(),vm=await host.instantiateKernel(compiled,env.imports);env.attach(vm);
   for(const [idx,field] of [null,'sourceBlake3','parentRevision'].entries()){
     const candidate=structuredClone(successor);
     if(field)candidate.reviewSubject[field]='different';
     const request={name:'prism_workspace_draft',arguments:{action:'run_testnet',draftId:name,edits:[{op:'setTitle',value:'next'}]}};
     const plan=env.get(vm.exports.workspace_dispatch(env.alloc(request),env.alloc({state:{phase:'observed',receipt:compiler,selection},reply:{successor:{candidate}}})));
     const want=idx===0||!expected.includes(field);
     if(want)assert.equal(plan.result?.type,'prism.testnet.workspace-build.v1');
     else assert.equal(plan.error,'TESTNET_BUILD_MISMATCH');
     const result={type:'prism.testnet.workspace-build.v1',...selection,name,compiler,successor:candidate,releaseReady:false};
     assert.equal(check({result,name,owner,selected:{head:selection.head,selected:selection}}),want);
   }
 }
 return {acceptedComplete:true,rejectedFields:expected,engines:['native','portable'],browser:true};
}
export async function invalidComparisons(doc){
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const call=await boot(host,decoded.wasmBytes,decoded.assets);
 const base={op:'requireTestnetMatch',control:'builtSource',value:'reviewedSource'};
 const invalid=[base,{...base,control:'reviewedSource',value:'builtSource'},{...base,value:'builtParent'},
   {...base,value:'builtSource'},{...base,value:'missingField'},{...base,service:'agent.workspace'}];
 for(const edit of invalid){
   const r=await call({action:'rebuild_workspace',context:{view:'edit',edits:[edit],expectedSource:doc.manifest.sourceBlake3}});
   assert.ok(r.isError&&r.structuredContent.generated===false,'Accepted invalid receipt comparison');
 }
 return invalid.length;
}
