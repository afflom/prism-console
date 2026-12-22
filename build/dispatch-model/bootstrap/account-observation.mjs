// Apply to #8's editor before release inventory integration.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x));
const sha=x=>createHash('sha256').update(x).digest('hex');
export function installAccountObservation(source,lib,host){
 const ui=source.models['/artifacts/console-ui-model.json'];
 const op='setAccountReads',label='Enrollment account reads (2–4)';
 const item=source.graph.contextSchema.properties.edits.items;
 assert.ok(!ui.configuration.accountObservation);
 ui.configuration.accountObservation={reads:2};
 source.graph.authoring.fields[op]={label,type:'integer',edit:{op}};
 item.properties.op.enum.push(op);
 item.allOf.find(x=>x.if?.properties?.op?.const==='defineContract').then.properties.value.items.enum.push(op);
 let added=0;
 function visit(nodes){
   if(!Array.isArray(nodes))return;
   const i=nodes.findIndex(n=>n?.attributes?.value==='setDraftFrameLimit'&&n.element==='option');
   if(i>=0){nodes.splice(i+1,0,{element:'option',attributes:{value:op},children:[label]});added++}
   for(const n of nodes)visit(n?.children);
 }
 visit(ui.document);
 assert.equal(added,1);
 const name='compiler.editDecision',service=source.runtime.services[name],plan=service.output;
 const fn=lib.kernel.functions.find(f=>f.service===name);
 const layout=()=>host.blake3Hex(Buffer.from(canonical(service)));
 assert.deepEqual(fn.layouts,[layout()]);
 const input=$input=>({$input}),isRead={$equal:[input('input.op'),op]},value=input('input.value');
 plan.bindings.find(([k])=>k==='allowed')[1].$get[0].$data[op]=[];
 plan.bindings.find(([k])=>k==='nonTextEdit')[1].$any.push(isRead);
 plan.checks.find(c=>c.error==='UNSUPPORTED_EDIT').unless.$all.push(
   {$any:[{$not:isRead},... [2,3,4].map(n=>({$equal:[value,n]}))]});
 const decision=plan.value.$branch;
 decision[0].$any.push(isRead);
 decision[1]={$branch:[isRead,{target:{$get:[input('ui'),'configuration','accountObservation']},key:'reads',value},decision[1]]};
 fn.layouts=[layout()];
 const controller=lib.drivers.controller;
 function replace(before,after){
   assert.equal(controller[6].split(before).length,2);
   controller[6]=controller[6].replace(before,after);
 }
 // The marker can never reduce the configured number of authenticated reads.
 replace('if(kind!==\'enrollment\'||reply.enrolled!==true)return;',`if(kind!=='enrollment'||reply.enrolled!==true)return;mark.reads=config.accountObservation.reads;`);
 replace('const after=await account();',`const reads=config.accountObservation.reads;requireStep([2,3,4].includes(reads)&&mark.reads===reads,'Account read policy changed');let after;for(let i=1;i<reads;i++)after=await account();`);
}
if(import.meta.main){
 const raw=readFileSync(process.argv[2]);
 assert.equal(sha(raw),'663412174e1e19c1db38825b7628ac9345ee9972c15fc28dc45998503ea5db73');
 const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
 const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
 installAccountObservation(source,lib,host);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 const request={action:'rebuild_workspace',context:{view:'bundle'}};
 const compile=async wasm=>{
   const run=await boot(host,wasm,assets);
   const result=await run(request);
   assert.ok(!result.isError,JSON.stringify(result.structuredContent).slice(0,350));
   return result.structuredContent.bundle;
 };
 const first=await compile(wasmBytes);
 const child=await compile(Buffer.from(first.wasmBase64,'base64'));
 assert.ok(child.wasmBase64===first.wasmBase64);
 const output=pack(child);
 assert.ok(output.length<8388608);
 writeFileSync('build/account-observation.json',output);
 console.log(sha(output),output.length);
}
