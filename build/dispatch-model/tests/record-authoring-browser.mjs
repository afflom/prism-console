import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFileSync} from 'node:fs';
import {digest} from '../verifier/lowering.mjs';
import {previewPolicy} from './browser-draft.mjs';

// Reconstruct the menu from the actual compiler bindings, independently of its
// picker and inspection projection. Compare every offered source and exercise
// the installer's digest change on both sides of the new dependency.
function eligibleSources(bundle){
 const model=name=>JSON.parse(bundle.assets['/artifacts/'+name+'.json'].bodyText);
 const rules=model('prism-workspace-source').runtime.services,ports=model('prism-runtime-library').kernel.functions;
 const records={};
 for(const port of ports){
   const name=port.service,rule=rules[name];
   if(!name?.startsWith('compiler.')||port.derive!=='projection'||port.action!=='return'||rule.action!=='return'||
      Object.keys(port).length!==8||Object.keys(rule).length!==3||port.context.length||port.dependencies.length||
      !['v','vv','vvv'].includes(port.kinds)||port.kinds.length!==rule.inputs.length||rule.inputs.includes('selectedMembers')||
      port.layouts?.length!==1||port.layouts[0]!==digest(rule)||!rule.output||Array.isArray(rule.output)||typeof rule.output!=='object')continue;
   const fields=Object.keys(rule.output);
   if(fields.length&&fields.every(k=>!k.startsWith('$')))records[name]=fields;
 }
 return records;
}
export async function exerciseRecordAuthoring({profile,page,kernel,manager,getRestored,revisions,errors}){
 const {open,go}=await previewPolicy(page,kernel,true);
 const target=page.locator('#workspace-target'),source=page.locator('#workspace-next-state');
 const columns=page.locator('#workspace-field'),value=page.locator('#workspace-value'),draft=page.locator('#workspace-draft');
 const subjects=[],edits=[];
 let expectedMenu=eligibleSources(manager);
 async function choose(sourceName,fields,name){
   await target.selectOption('factorRecord');
   await page.waitForFunction(()=>document.querySelector('#workspace-next-state').options.length>0||
     document.querySelector('#workspace-status').textContent.length>0,null,{timeout:60000});
   assert.equal(await page.locator('#workspace-status').textContent(),'');
   const names=await source.locator('option').evaluateAll(rows=>rows.map(row=>row.value));
   assert.deepEqual(names,Object.keys(expectedMenu).sort());
   await source.selectOption(sourceName);
   await page.waitForFunction(field=>Array.from(document.querySelector('#workspace-field').options).some(row=>row.value===field),fields[0]);
   const available=await columns.locator('option').evaluateAll(rows=>rows.map(row=>row.value));
   assert.deepEqual([...available].sort(),[...expectedMenu[sourceName]].sort());
   await columns.selectOption(fields);await value.fill(name);
   const selected=await columns.evaluate(el=>Array.from(el.selectedOptions,row=>row.value));
   await go('preview',/^Previewed/);
   edits.push({op:'defineProjection',value:{contract:'factor.record.v1',name,source:sourceName,columns:selected}});
   const output=async()=>JSON.parse(await page.locator('#comp-output').textContent());
   const shown=await output();assert.deepEqual(shown.operations,edits);
   const bundle=getRestored().bundle,library=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText);
   const before=library.kernel.functions.find(row=>row.service===sourceName);
   assert.deepEqual(before.dependencies,['compiler.record.'+name]);
   const after=library.kernel.functions.find(row=>row.service==='compiler.record.'+name);
   assert.deepEqual(after.dependencies,[]);
   subjects.push({operations:structuredClone(edits),bundle:createHash('sha256').update(JSON.stringify(bundle)).digest('hex'),
     kernel:bundle.manifest.sha256,sourceBinding:before.layouts[0],definitionBinding:after.layouts[0]});
   expectedMenu=eligibleSources(bundle);
   assert.ok(!Object.hasOwn(expectedMenu,sourceName));assert.ok(Object.hasOwn(expectedMenu,'compiler.record.'+name));
   await go('save',/^Saved private/);
   const reference=await draft.inputValue();await open();await draft.fill(reference);await go('restore',/^Restored/);
   assert.deepEqual(await output(),shown);
 }
 const initialSources=Object.keys(expectedMenu).length;
 await choose('compiler.record.BuildLineage',['sourceBlake3','kernelSha256'],'CompilerIdentity');
 await choose('compiler.record.CompilerIdentity',['kernelSha256'],'KernelIdentity');
 assert.deepEqual(revisions.map(row=>row.action),['save_revision','open_revision','save_revision','open_revision']);
 assert.deepEqual(errors,[]);
 writeFileSync('build/'+profile+'-browser.json',JSON.stringify({subjects,initialSources,privateRevisionsReopened:2,
   sourceCatalogMatched:true,releaseReady:false},null,2)+'\n');
}
