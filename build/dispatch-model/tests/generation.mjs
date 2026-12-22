// Reject substitutions at the boundary before executing any untrusted code.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {services} from '../verifier/services.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const raw=readFileSync('build/bundle.json'),doc=JSON.parse(raw);
const digest=b=>createHash('sha256').update(b).digest('hex');
const library='/artifacts/prism-runtime-library.json',read=path=>JSON.parse(doc.assets[path].bodyText);
const {kernel}=read(library),source=read(sourcePath),stages=['generate','configure','lower','inspect','publish','editOne','replay','vectorPrograms','machineProgram','compileService','servicePrograms','planeProgram','planeDocument','planeInstruction','spanPrograms','vocabulary','bytePredicate','language','emitAction','programStep'].map(x=>'compiler.'+x);
const entries=kernel.functions.filter(x=>stages.includes(x.service));
assert.equal(entries.length,20);
const redirected=[],modified=[];
const validate=k=>services(structuredClone(k),source);
validate(kernel);
for(const entry of entries){
 for(const [name,{target}]of Object.entries(entry.observers??{})){
   const at=target-kernel.imports.length,original=kernel.functions[at];
   const alternative=kernel.functions.findIndex((f,i)=>i!==at&&f.type===original.type);
   const address=kernel.imports.length+alternative;
   if(alternative>=0){
     const altered=structuredClone(kernel);
     altered.functions.find(f=>f.service===entry.service).observers[name].target=address;
     assert.throws(()=>validate(altered),e=>e.code==='ERR_ASSERTION'&&e.message.includes('target'));
     redirected.push({stage:entry.service,name,target,address});
   }else assert.equal(name,'serving');
   if(original.derive||modified.some(row=>row.target===target))continue;
   const altered=structuredClone(kernel);
   altered.functions[at].body+='\nnop';
   assert.throws(()=>validate(altered),e=>e.code==='ERR_ASSERTION'&&e.message.includes('Unresolved generation target '+name));
   modified.push({stage:entry.service,name,target});
 }
}
assert.equal(redirected.length,39);
assert.equal(modified.length,3);
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const refused=[];
for(const portable of [false,true]){
 for(const stage of [...stages,'compiler.installProjection','compiler.emitLiteral','compiler.emitSpan','compiler.guestBytes','compiler.guestModule','compiler.guestOperator','compiler.guestProgram','compiler.mediaProgram','compiler.mediaBlock','compiler.markupProgram','compiler.waveProgram','compiler.midiProgram','compiler.pngProgram','compiler.sample','compiler.formProgram','compiler.archiveProgram','compiler.archiveRecord','compiler.treeProgram','compiler.emitProgram','compiler.grammar','compiler.words','compiler.actionInstruction','compiler.actionSelection','compiler.actionPolicy','compiler.actionConstraints','compiler.lexicon','compiler.byteClasses','compiler.portableTables','compiler.planeFields','compiler.instructions','compiler.vectorPredicate','compiler.vectorClosure','compiler.part','syntax.workspaceTitle']){
   const changed=structuredClone(source);
   const service=changed.runtime.services[stage];
   if(service.action==='recognize')service.output.classes.letter+='/';
   else service.output={value:{generated:true,releaseReady:true}};
   const inputs=new Map([[sourcePath,{body:Buffer.from(JSON.stringify(changed))}],[library,{body:Buffer.from(doc.assets[library].bodyText)}]]);
   const call=await boot(host,Buffer.from(doc.wasmBase64,'base64'),inputs,portable);
   const r=await call({action:'rebuild_workspace',context:{view:'receipt'}});
   assert.equal(r.isError,true);
   assert.deepEqual(r.structuredContent,{generated:false,code:'UNREVIEWED_COMPILER_LAYOUT'});
   refused.push({stage,portable,code:r.structuredContent.code});
 }
}
writeFileSync('build/generation-report.json',JSON.stringify({bundleSha256:digest(raw),modified,redirected,refused},null,2)+'\n');
console.log(redirected.length,'rerouted calls,',modified.length,'changed inherited bodies and',refused.length,'unapproved model changes rejected');
