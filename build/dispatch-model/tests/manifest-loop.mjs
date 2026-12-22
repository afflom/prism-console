import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const policy=process.argv.includes('--policy');
const recovery=process.argv.includes('--recovery'),records=policy||recovery||process.argv.includes('--records');
const relation=records||process.argv.includes('--relations'),profile=policy?'policy':recovery?'recovery':records?'records':relation?'relation':'manifest';
const ledger=relation?await import('./fixtures.mjs'):null;
const {bootstrap,define,apply,formDefinition,formApplication}=await import('./'+profile+'-inputs.mjs');
import {loadHost,boot,sourcePath} from './runtime.mjs';
const digest=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const parent=JSON.parse(readFileSync('build/'+profile+'-seed.json'));
assert.equal(digest(parent),bootstrap);
assert.equal(process.permission.has('child'),false);
for(const path of ['verifier','bootstrap','build/'+profile+'-child.json','build/source.json'])
 assert.equal(process.permission.has('fs.read',path),false);
async function start(doc){
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const d=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const run=await boot(host,d.wasmBytes,d.assets,process.argv.includes('--portable'));
 if(relation){
   const path='/artifacts/agent-operating-context.json';
   const context=JSON.parse(doc.assets[path].bodyText);
   const resolved=(await run({uri:context.uri},'resolve_resource')).structuredContent;
   const plane=(await run({action:'synthesize_control_plane'})).structuredContent;
   const synthesized=JSON.parse(plane.artifacts[path].contentText);
   assert.equal(ledger.capturedPosts.length,0);
   assert.ok(JSON.stringify(resolved)===JSON.stringify(context),'Resolved context differs');
   assert.ok(JSON.stringify(synthesized)===JSON.stringify(context),'Synthesized context differs');
 }
 return async (view,context={},error)=>{
   globalThis.gc?.();
   const response=await run({action:'rebuild_workspace',context:{view,expectedSource:doc.manifest.sourceBlake3,...context}});
   const r=response.structuredContent;
   if(error){
     assert.equal(response.isError,true);assert.equal(r.code,error);
     assert.equal(r.bundle,undefined);assert.equal(r.checkpoint,undefined);
     return;
   }
   assert.ok(!response.isError,r?.code||'Compile failed');
   assert.equal(r.releaseReady,false);
   return r;
 };
}
function inspect(label,doc,edits){
 const source=JSON.parse(doc.assets[sourcePath].bodyText),browser=doc.assets['/manager-app.js'].bodyText;
 const expected=Object.fromEntries(edits.map(x=>[x.control,{type:'manifest',targets:x.value}]));
 if(relation){
   const installed=JSON.parse(parent.assets[sourcePath].bodyText).graph.authoring;
   assert.equal(installed.requiredRelations.length,10);
   Object.assign(expected,installed.contracts);
   for(const {control,value} of edits){
     if(policy){
       const maximum=edits.length===1?8192:64;
       expected[control]={type:'ceiling',targets:define.value,operator:'atMost',record:'file',field:'chunkCount',maximum,dependencies:['file']};
       for(const text of [browser,doc.assets['/artifacts/edge-translator-shim.js'].bodyText])
         assert.ok(text.includes('Number.isSafeInteger(p0?.["chunkCount"])&&p0?.["chunkCount"]<='+maximum),'Missing receipt limit');
       continue;
     }
     if(records){
       const columns=value.map(id=>{
         const {record,field,dataType}=installed.fields[id];return {record,field,dataType};
       });
       expected[control]={type:'record',targets:value,columns,dependencies:[...new Set(columns.map(c=>c.record))]};
       continue;
     }
     const inputs=value.map(key=>{const [record,field]=key.split('.');return {record,field}});
     expected[control]={type:'match',targets:value,domain:installed.fields[value[0]].domain,operator:'equal',
       inputs,dependencies:inputs.map(x=>x.record)};
   }
   assert.equal(browser.split('Private handoff mismatch · ').length,records?13:11+edits.length);
   if(!records)for(const {value} of edits)assert.ok(browser.includes('Private handoff mismatch · '+value.join(' = ')));
 }
 assert.deepEqual(source.graph.authoring.contracts,expected);
 assert.deepEqual(JSON.parse(doc.assets['/artifacts/agent-operating-context.json'].bodyText).workspaceGraph.authoring.contracts,expected);
 const names=['manifest/path','manifest/count','manifest/media',...Object.values(expected).filter(item=>item.type==='manifest').flatMap(x=>x.targets)];
 assert.deepEqual([...browser.matchAll(/Private file check failed · (manifest\/[a-z]+)/g)].map(m=>m[1]),names);
 if(edits.length)assert.notEqual(parent.manifest.sha256,doc.manifest.sha256);
 console.log(label,digest(doc),doc.manifest.sha256,doc.manifest.sourceBlake3);
}
inspect('Installation',parent,[]);
const seed=await start(parent);
const child=(await seed('bundle',{edits:[formDefinition]})).bundle;
inspect('Child',child,[define]);
const next=await start(child);
await next('edit',{edits:[define]},'CONTRACT_NAME_UNAVAILABLE');
await next('edit',{edits:[apply],expectedSource:parent.manifest.sourceBlake3},'STALE_WORKSPACE');
const revision=(await next('bundle',{edits:[formApplication]})).bundle;
inspect('Revision',revision,[define,apply]);
const cold=await start(revision);
assert.equal(digest((await cold('bundle')).bundle),digest(revision));
console.log('Restored',digest(revision));
if(!process.argv.includes('--portable')){
 if(policy){
   for(const value of [0,-1,8192,8193,'64'])await next('edit',{edits:[{...apply,value}]},'CONTRACT_VALUE_TYPE');
   for(const value of [['ceiling/chunkIndex','ceiling/chunkCount'],['ceiling/visibility'],['ceiling/chunkCount','upload/path']])
     await seed('edit',{edits:[{...define,value}]},'INVALID_CONTRACT_TARGETS');
 }
 if(records){
   for(const value of [['upload/path','manifest/path'],['upload/draftKey'],['upload/path','upload/path'],['upload/path','plan.baseSource']])
     await seed('edit',{edits:[{...define,value}]},'INVALID_CONTRACT_TARGETS');
   for(const attr of [{columns:[]},{dependencies:[]},{effect:'write'}])await seed('edit',{edits:[{...define,...attr}]},'INVALID_EDIT_CONTRACT');
 }
 if(relation){
   for(const value of [['plan.libraryBlake3'],['plan.libraryBlake3','plan.sourceBlake3'],
     ['plan.baseSource','checkpoint.resultSource'],['plan.baseSource','checkpoint.baseSource','binding.baseSource'],
     ['plan.baseSource','binding.draftKey'],['plan.baseSource','plan.baseSource']])
      await seed('edit',{edits:[{...define,value}]},'INVALID_CONTRACT_TARGETS');
   for(const attr of [{inputs:[]},{dependencies:[]},{layout:'other'},{effect:'write'}])
      await seed('edit',{edits:[{...define,...attr}]},'INVALID_EDIT_CONTRACT');
 }
 for(const value of [['manifest/order','setPartBytes'],['manifest/other'],['manifest/count','manifest/count']])
   await seed('edit',{edits:[{...define,value}]},'INVALID_CONTRACT_TARGETS');
 await seed('edit',{edits:[{...define,approved:true}]},'INVALID_EDIT_CONTRACT');
 await next('edit',{edits:[{op:'applyContract',control:define.control,value:'bypass'}]},'CONTRACT_VALUE_TYPE');
 const direct=await seed('bundle',{edits:[define,apply]});
 assert.equal(digest(direct.bundle),digest(revision));
 console.log('Direct',digest(direct.bundle));
}
