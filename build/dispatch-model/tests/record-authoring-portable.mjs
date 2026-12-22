// Exercise the graphical form through the portable kernel's normal MCP handler.
// Reopen each edit from its checkpoint and compare to the Chromium build.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import Ajv from 'ajv';
import {boot,loadHost} from './runtime.mjs';
import {recordInstallation} from '../verifier/record-authoring.mjs';

const read=name=>JSON.parse(readFileSync('build/record-authoring-'+name+'.json'));
const manager=read('seed'),{subjects}=read('browser'),sha=data=>createHash('sha256').update(data).digest('hex');
assert.equal(sha(JSON.stringify(manager)),recordInstallation);
const expectedSource=manager.manifest.sourceBlake3,context={expectedSource};
const form=(state,selected,text)=>({op:'submitForm',control:'factorRecord',value:{text,selected,path:[],state}});
const manifest=JSON.parse(manager.assets['/mcp-manifest.json'].bodyText);
for(const spec of [manifest.tools.find(t=>t.name==='prism_compile').inputSchema.then.properties.context.properties.edits.items,
 manifest.tools.find(t=>t.name==='prism_workspace_draft').inputSchema.properties.edits.items]){
 const validate=new Ajv({strict:false}).compile(spec);
 const five=form('compiler.record.BuildLineage',Array.from({length:5},(_,i)=>'column'+i),'Example');
 assert.equal(validate(five),true);
 assert.equal(validate({...five,control:'setTitle'}),false);
 assert.equal(validate(form(five.value.state,Array(17).fill('column'),'Example')),false);
}
const host=await loadHost(manager.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(manager,null,manager.manifest.sha256,0,new Set(),'fixture');
const call=await boot(host,decoded.wasmBytes,decoded.assets,true);
const run=fields=>call({action:'rebuild_workspace',context:{...context,...fields}});
const observed=[];
for(const subject of subjects){
 const {source,columns,name}=subject.operations.at(-1).value;
 const r=(await run({view:'bundle',edits:[form(source,columns,name)]})).structuredContent;
 assert.deepEqual(r.checkpoint?.operations,subject.operations,r.code);
 assert.equal(sha(JSON.stringify(r.bundle)),subject.bundle);
 assert.equal(r.kernel.sha256,subject.kernel);assert.equal(r.releaseReady,false);
 Object.assign(context,{checkpoint:r.checkpoint,checkpointBlake3:r.checkpointBlake3});
 const view=(await run({view:'model'})).structuredContent;
 assert.deepEqual(view.recordSources['compiler.record.'+name],columns);
 assert.ok(!Object.hasOwn(view.recordSources,source));
 observed.push({name,kernel:r.kernel.sha256,bundle:subject.bundle});globalThis.gc?.();
}
const invalid=form('compiler.record.KernelIdentity',['absent'],'Next');
const refusal=await run({view:'edit',edits:[invalid]});assert.equal(refusal.structuredContent.code,'STALE_PROJECTION_TARGET');
writeFileSync('build/record-authoring-portable.json',JSON.stringify({installation:recordInstallation,observed,
 missingFieldRefusal:refusal.structuredContent.code,releaseReady:false},null,2)+'\n');
