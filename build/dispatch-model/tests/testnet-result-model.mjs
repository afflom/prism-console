// Deliver observed results through the installed workspace ABI and execute its
// independently printed browser guards against the same receipt comparisons.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {resultInstallation} from '../verifier/testnet-result-model.mjs';
import {browserGuardProgram} from '../verifier/interfaces.mjs';
import {loadHost} from './runtime.mjs';
const bytes=readFileSync('build/testnet-result-model-seed.json'),doc=JSON.parse(bytes);
assert.equal(createHash('sha256').update(bytes).digest('hex'),resultInstallation);
const author=JSON.parse(doc.assets['/artifacts/prism-workspace-source.json'].bodyText).graph.authoring;
const script=browserGuardProgram(author,author.browserGuards.upload);
assert.equal(doc.assets['/manager-app.js'].bodyText.split(script).length,2);
const guards=runInNewContext(script+'workspaceGuards',Object.create(null),{timeout:1000});
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const wasm=Buffer.from(doc.wasmBase64,'base64'),name='policy-test',owner='uor://owner';
const id=n=>'blake3:'+String(n).repeat(64);
const receipt={bundleBlake3:id(1),sourceBlake3:id(2),parentRevision:'3'.repeat(64),kernelSha256:'4'.repeat(64),modelKappa:id(5)};
const selection={owner,head:'6'.repeat(64),instance:receipt.bundleBlake3,reference:'edit-'+'7'.repeat(64)+'@'+'8'.repeat(64)};
const successor={generated:true,releaseReady:false,parentRevision:receipt.parentRevision,baseSource:receipt.sourceBlake3,sourceBlake3:id(7),
 bundleBlake3:id(8),kernel:{sha256:'9'.repeat(64)},checkpoint:{baseSource:receipt.sourceBlake3,resultSource:id(7)},
 reviewSubject:{kernelSha256:'9'.repeat(64),bundleBlake3:id(8)},bundle:{manifest:{sha256:'9'.repeat(64),sourceBlake3:id(7)}}};
const observed={startup:{candidate:{prism:'prism-testnet',event:'summon'}},graph:{candidate:{userOperationsEvaluated:false}},
 standards:{candidate:{kernelSha256:receipt.kernelSha256,consoleUiModelKappa:receipt.modelKappa}}};
const cases=[];
function example(label,mode,mutate,want){
 const state={phase:'observed',selection:structuredClone(selection),receipt:structuredClone(receipt)};
 const reply=mode==='build'?{successor:{candidate:structuredClone(successor)}}:structuredClone(observed);
 mutate(state,reply.successor?.candidate);
 const args={action:'run_testnet',draftId:name,...(mode==='build'?{edits:[{op:'setTitle',value:'next'}]}:{})};
 const common={name,owner:state.selection.owner,head:state.selection.head,reference:state.selection.reference,releaseReady:false};
 const projected=mode==='build'?{...common,type:'prism.testnet.workspace-build.v1',compiler:state.receipt,successor:reply.successor.candidate}:
   {...common,type:'prism.testnet.instance-observation.v1',instance:state.selection.instance,subject:state.receipt};
 const facts={result:projected,name,owner:state.selection.owner,selected:{head:state.selection.head,selected:state.selection}};
 assert.equal(guards[mode==='build'?'namedBuild':'namedObservation'](facts),want,label);
 cases.push({label,request:{name:'prism_workspace_draft',arguments:args},frame:{state,reply},want});
}
for(const mode of ['run','build']){
 example(mode+' accepted',mode,()=>{},true);
 example(mode+' changed selection',mode,state=>{state.selection.instance=id(0)},false);
 example(mode+' missing reference on both sides',mode,state=>{delete state.selection.reference},false);
 example(mode+' missing head',mode,state=>{delete state.selection.head},false);
}
for(const key of ['generated','releaseReady','parentRevision','baseSource','checkpoint.baseSource','checkpoint.resultSource',
 'kernel.sha256','reviewSubject.kernelSha256','reviewSubject.bundleBlake3','bundle.manifest.sha256','bundle.manifest.sourceBlake3']){
 example('changed '+key,'build',(_,candidate)=>{
  const parts=key.split('.'),field=parts.pop(),target=parts.reduce((x,p)=>x[p],candidate);
  target[field]=typeof target[field]==='boolean'?!target[field]:'different';
 },false);
}
example('two missing source bindings','build',(state,candidate)=>{
 delete state.receipt.sourceBlake3;delete candidate.baseSource;delete candidate.checkpoint.baseSource;
},false);
const engines=[];
for(const portable of [false,true]){
 const compiled=portable?{parsed:host.parseWasmPortable(wasm)}:await host.compileKernel(wasm);
 const env=host.createHostEnv(),instance=await host.instantiateKernel(compiled,env.imports);env.attach(instance);
 for(const {label,request,frame,want} of cases){
   const answer=env.get(instance.exports.workspace_dispatch(env.alloc(request),env.alloc(frame)));
   if(want)assert.equal(answer.result?.releaseReady,false,label+' '+JSON.stringify(answer).slice(0,150));
   else assert.equal(answer.error,request.arguments.edits?'TESTNET_BUILD_MISMATCH':'TESTNET_OBSERVATION_MISMATCH',label);
 }
 engines.push({engine:portable?'portable':'native',comparisons:cases.length});
}
writeFileSync('build/testnet-result-model-check.json',JSON.stringify({installation:resultInstallation,engines,
 browserComparisons:cases.length,cases:cases.map(c=>c.label),releaseReady:false},null,2)+'\n');
