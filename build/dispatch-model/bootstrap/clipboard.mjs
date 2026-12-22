// Build a reviewable successor without overwriting the pinned contributor image.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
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
const model=name=>JSON.parse(readFileSync('models/'+name+'.json'));
const ui=source.models['/artifacts/console-ui-model.json'];
const flow=ui.interactionFlows.copy;
const [write]=flow.steps;
assert.equal(write.service,'clipboard.write');
assert.equal(flow.steps.length,1);
const {pending,completed,refused,unavailable,manual}=model('clipboard-feedback');
write.args=[{parameter:'source'},{parameter:'description'},pending,completed,refused,unavailable,{parameter:'manual'}];
for(const binding of ui.interactions.filter(r=>r.operation==='copy')){
  binding.parameters.manual=manual.includes(binding.parameters.description);
  delete binding.parameters.output;
}

// Keep the observed value separate from feedback. A newer selection owns the
// status even if the previous clipboard promise settles last.
const controller=lib.drivers.controller;
function replace(before,after){
  const parts=controller.filter(s=>typeof s==='string'&&s.includes(before));
  assert.equal(parts.length,1,before);
  assert.equal(parts[0].split(before).length,2,before);
  controller[controller.indexOf(parts[0])]=parts[0].replace(before,()=>after);
}
const driver=controller.find(x=>typeof x==='string'&&x.includes('async function copyTextWithFeedback('));
const start=driver.indexOf('async function copyTextWithFeedback('),stop=driver.indexOf('function b64uD(',start);
assert.ok(stop>start);
replace(driver.slice(start,stop),`let copyStatus;
async function copyTextWithFeedback(text,label,pending,completed,refused,unavailable,manual,control,current){
const value=String(text??'');
copyStatus?.remove();
const status=document.createElement('output');
copyStatus=status;
status.id=control.id+'-feedback';
status.setAttribute('aria-live','polite');
status.textContent=pending+label;
control.after(status);
let copied=false,message=unavailable;
try{
if(typeof navigator.clipboard?.writeText==='function'){
message=refused;
await navigator.clipboard.writeText(value);
copied=true;
}
}catch{message=refused}
if(status!==copyStatus||!control.isConnected||String(current()??'')!==value){
status.remove();
return{copied,value,stale:true};
}
status.textContent=(copied?completed:message)+label;
if(!copied&&manual){
const field=document.createElement('textarea');
field.readOnly=true;
field.setAttribute('aria-label',label);
field.value=value;
status.append(field);
field.focus();
field.select();
}
return{copied,value};
}
`);
replace("const unique=event==='click'||event==='submit';",
  "const unique=(event==='click'||event==='submit')&&operation!=='copy';");
replace("result=await lookup(services,step.service)(...args);",`if(step.service==='clipboard.write')args.push(receiver,()=>get('args')[0]);
              result=await lookup(services,step.service)(...args);`);
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const run=await boot(host,wasmBytes,assets);
const edits=[...model('witness-catalog-authority'),...model('handoff-release-files')];
const result=await run({action:'rebuild_workspace',context:{view:'bundle',expectedSource:'blake3:'+host.blake3Hex(pack(source)),edits}});
assert.ok(!result.isError,result.structuredContent.code);
assert.deepEqual(result.structuredContent.checkpoint.operations,edits);
const bundle=pack(result.structuredContent.bundle);
assert.ok(bundle.length<8388608);
writeFileSync('build/clipboard.json',bundle);
console.log(sha(bundle),bundle.length);
