// Compare the emitted client with the current review inputs. This does not
// classify the adapter as generic or give a release an admission verdict.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const adapter=readFileSync('src/surface-client.js','utf8');
const plan=JSON.parse(readFileSync('models/surface-client.json'));
const ui='/artifacts/console-ui-model.json';
function verify(code,model){
 assert.ok(code.endsWith(adapter),'Unreviewed surface client implementation');
 assert.deepEqual(model,plan);
}
for(const file of ['surface-client','surface-native','surface-portable']){
 const bundle=JSON.parse(readFileSync('build/'+file+'.json'));
 const code=bundle.assets['/manager-app.js'].bodyText;
 const config=JSON.parse(bundle.assets[ui].bodyText).configuration;
 const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const model=source.models[ui].configuration.surfaceClient;
 assert.deepEqual(config.surfaceClient,model);
 verify(code,model);
 for(const [from,to] of [
   ['createFlowRun(flowId,steps,initialCredits)','createFlowRun(flowId,steps,initialCredits=4)'],
   ['if(step.check)checkGraphValue','if(false)checkGraphValue']
 ])assert.throws(()=>verify(code.replace(from,to),model),/Unreviewed/);
 for(const mutate of [
   p=>p.emit.steps.pop(),
   p=>p.emit.steps[0].variables.route='input.accept',
   p=>p.checks.origin.required.pop(),
   p=>p.advance.steps[0].variables.flowState='input.event',
   p=>p.create.steps[0].variables.initialCredits='input.flowId'
 ]){
   const altered=structuredClone(model);
   mutate(altered);
   assert.throws(()=>verify(code,altered),assert.AssertionError);
 }
 console.log(file,'refused two unreviewed adapters and five altered plans');
}

// The five export bindings have no predicates after this change. Trace
// declarations from the callback inventory and decisions from the AST.
import {traceOperations} from '../verifier/browser-operations.mjs';
import {inventory} from '../verifier/browser-inventory.mjs';
import {classifyCallbacks} from '../verifier/runtime-interface.mjs';
import {writeFileSync} from 'node:fs';
const reports=[];
for(const file of ['surface-client','surface-native']){
 const bundle=JSON.parse(readFileSync('build/'+file+'.json'));
 const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const group=classifyCallbacks(bundle).modules.flatMap(m=>m.rows).find(r=>r.entry==='verifyEmissionBeforeRender');
 const declarations=group.callbacks.map(({name,sha256})=>({scope:name,origin:'library',sha256}));
 assert.equal(declarations.length,8);
 const names=new Set(declarations.map(r=>r.scope));
 const decisions=inventory(bundle).filter(r=>names.has(r.scope.split('.')[0]));
 assert.deepEqual([...new Set(decisions.map(r=>r.scope))].sort(),['checkGraphValue','graphValue','invokeGraphPlan']);
 const records=traceOperations([...declarations,...decisions],source);
 for(const r of records)assert.ok(r.inputs.includes('ui.configuration.surfaceClient'));
 reports.push({file,functions:records.slice(0,8),decisions:records.length-8});
 delete source.models[ui].configuration.surfaceClient;
 assert.throws(()=>traceOperations(decisions,source),/Missing browser input ui.configuration.surfaceClient/);
}
writeFileSync('build/surface-client-trace.json',JSON.stringify(reports,null,2)+'\n');
