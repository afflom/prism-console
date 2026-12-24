import {parse} from 'acorn';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {surfaceParts,marker} from '../verifier/surface-bindings.mjs';
import {reviewAdapters} from '../verifier/adapters.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {traceOperations} from '../verifier/browser-operations.mjs';
const report=[];
for(const name of ['surface-client','surface-bindings','bindings-native',...(process.argv.includes('--integrated')?['compact-integration','integration-45']:[])]){
 const bundle=JSON.parse(readFileSync('build/'+name+'.json'));
 const doc=p=>JSON.parse(bundle.assets['/artifacts/'+p+'.json'].bodyText);
 const source=doc('prism-workspace-source'),{drivers}=doc('prism-runtime-library');
 const {callbacks,decisions}=runtimeReview(bundle);
 const group=callbacks.modules.flatMap(m=>m.rows).find(r=>r.entry==='verifyEmissionBeforeRender');
 const record={name,counts:decisions.counts,model:group.model,remaining:group.callbacks.map(r=>r.name)};
 report.push(record);
 if(name==='surface-client'){
   assert.equal(group.library,8);assert.equal(group.model,0);
   continue;
 }
 assert.equal(group.model,5);
 assert.equal(group.classification.category,'generic-interpreter');
 assert.equal(decisions.modelTargets.some(r=>r.entry===group.entry),false);
 record.helpers=group.callbacks.map(({name,sha256})=>({name,sha256}));
 const module=reviewAdapters(bundle).scripts['/manager-app.js'];
 assert.equal(module.functionOrigins.surfaceBindings,5);
 const exports=parse(surfaceParts(source,drivers)[0],{sourceType:'module',ecmaVersion:'latest'}).body.map(f=>({origin:'surfaceBindings',scope:f.declaration.id.name}));
 assert.equal(exports.length,5);
 record.bindings=traceOperations(exports,source);
 assert.deepEqual(record.remaining,['graphValue','checkGraphValue','invokeGraphPlan']);
 const ui=source.models['/artifacts/console-ui-model.json'];
 const config=ui.configuration.surfaceClient;
 const original=JSON.parse(readFileSync('models/surface-client.json'));
 original.bindings=JSON.parse(readFileSync('models/surface-bindings.json'));
 if(name==='bindings-native')original.emit.defaults.accept='image/svg+xml';
 assert.equal(canonical(config),canonical(original));
 const [program]=surfaceParts(source,drivers);
 const code=bundle.assets['/manager-app.js'];
 assert.ok(code.bodyText.includes(program));
 const reject=change=>{
   const copy=structuredClone(source),lib=structuredClone(drivers);
   change(copy.models['/artifacts/console-ui-model.json'].configuration.surfaceClient,copy.runtime.services['compiler.controller'].output,lib);
   assert.throws(()=>surfaceParts(copy,lib));
 };
 reject(model=>model.bindings.advanceFlowRun.reverse());
 reject(model=>delete model.bindings.getFlowControlModel);
 reject((_,plan)=>plan.bindings.find(([k])=>k==='surfacePorts')[1].$join=[program]);
 reject((_,plan,lib)=>lib.controller.push(marker));
 reject((_,plan,lib)=>lib.controller.splice(lib.controller.indexOf(marker),1));
 code.bodyText=code.bodyText.replace(program,program.replace('args[2]','4'));
 assert.throws(()=>reviewAdapters(bundle),/Mismatch in surfaceBindings/);
 code.bodyText=code.bodyText.replace(program.replace('args[2]','4'),program);
 const library=bundle.assets['/artifacts/prism-runtime-library.json'];
 const originalLibrary=library.bodyText,originalCode=code.bodyText;
 for(const [from,to] of [
   ['return value;', 'return value??4;'],
   ['if(graphValue(value,path)!==expected)', 'if(false)'],
   ['values.input=input;', 'input.initialCredits=4;values.input=input;']
 ]){
   const lib=JSON.parse(originalLibrary),parts=lib.drivers.controller;
   const before=parts.at(-2),changed=before.replace(from,to);
   assert.notEqual(changed,before);
   parts[parts.length-2]=changed;
   library.bodyText=JSON.stringify(lib);
   code.bodyText=originalCode.replace(before,()=>changed);
   assert.throws(()=>runtimeReview(bundle),/Unreviewed surface helper/);
 }
 record.refused=9;
}
writeFileSync('build/bindings-inventory.json',JSON.stringify(report,null,2)+'\n');
console.log(report);
