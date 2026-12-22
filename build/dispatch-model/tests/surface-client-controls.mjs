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
