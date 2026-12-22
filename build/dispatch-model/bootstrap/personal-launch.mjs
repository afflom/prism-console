import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';

const raw=readFileSync('build/handoff-files-seed.json');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(raw),'41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
const pack=x=>Buffer.from(JSON.stringify(x));
const driver=lib.drivers.controller;
function replace(before,after){
  assert.equal(driver[4].split(before).length,2,before);
  driver[4]=driver[4].replace(before,()=>after);
}
replace('async function openPersonalAppStage(rawUri,meta=null){',
  readFileSync('src/personal-launch.js','utf8')+'\nasync function openPersonalAppStage(rawUri,meta=null){'+`
const launch=++launchSequence,owner=privateIdentity();
state.browser.appStage=null;`);
replace('const[mediaRes,runRes,docRes]=await Promise.all([','const[mediaRes,docRes]=await Promise.all([');
replace("mcpCall('tools/call',{name:'prism_run_app',arguments:{uri}},callOpts),",'');
replace('b.doc?.uri===uri?Promise.resolve({resolveResource:b.doc}):','');
replace('const exec=runRes?.structuredContent || runRes;','');
const prior=driver[4].slice(driver[4].indexOf('if(exec?.modelKappa && media.'),driver[4].indexOf('const vr=await gql('));
replace(prior,'');
replace('if(docRes?.resolveResource)b.doc=docRes.resolveResource;',`
const personal=uri.includes('/prisms/')&&!uri.startsWith('uor://prism/prisms/');
const verified=personal?await checkedPersonalModule(uri,docRes?.resolveResource,media,callOpts):null;
const current=()=>launch===launchSequence&&owner===privateIdentity()&&b.uri===uri;
if(!current())return;
const runRes=await mcpCall('tools/call',{name:'prism_run_app',arguments:{uri}},callOpts);
if(!current())return;
const exec=runRes?.structuredContent || runRes;
requireMatch(exec.modelKappa===media.emissionReceipt.sourceModelKappa,'App model mismatch.');
verified?.check(exec);
const guest=verified?new WebAssembly.Instance(verified.module).exports:null;
if(docRes?.resolveResource)b.doc=docRes.resolveResource;`);
replace('const initIdx=0;','const initIdx=guest?guest.uml_initial_state():0;');
replace('b.appStage={\ncheckedMedia:', 'b.appStage={verified,guest,\ncheckedMedia:');
replace("if(stage)stage.replaceChildren(mkEl('div','reader-card','App Stage error: '",`if(launch!==launchSequence)return;
b.appStage=null;
if(stage)stage.replaceChildren(mkEl('div','reader-card','App Stage error: '`);
replace('const prior=st.exec;',`if(st!==state.browser.appStage)return;
if(st.verified){
  try{
    st.verified.check(exec);
    if(args.event){
      const event=exec.umlEventIndex[args.event];
      const next=st.guest.uml_step(args.state,event);
      requireMatch(Number.isInteger(event)&&er.state===args.state&&er.event===event&&next===er.nextState&&
        exec.umlStateIndex[er.nextStateName]===next,'App transition mismatch.');
    }
  }catch(error){
    state.browser.appStage=null;
    el('browser-stage').replaceChildren(mkEl('div','reader-card','App Stage error: '+error.message));
    return;
  }
}
const prior=st.exec;`);
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const run=await boot(host,wasmBytes,assets);
const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,result.structuredContent.code);
const bundle=pack(result.structuredContent.bundle);
assert.ok(bundle.length<8388608);
writeFileSync('build/personal-launch.json',bundle);
console.log(sha(bundle),bundle.length);
