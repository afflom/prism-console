import {candidatePath} from './candidate-path.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {driverRegister} from '../verifier/driver-register.mjs';
const bundle=JSON.parse(fs.readFileSync(candidatePath('child')));
const result=driverRegister(bundle);
const {definitions,operations,outputs,unresolved}=result;
for(const {operation,consumers} of operations){
 assert.deepEqual(definitions.filter(x=>x.operations.includes(operation)).map(x=>x.id).sort(),consumers);
}
for(const {id,operations:ops} of definitions)
 assert.deepEqual(operations.filter(x=>x.consumers.includes(id)).map(x=>x.operation).sort(),ops);
const total=unresolved.reduce((n,x)=>n+x.library+x.mixed,0);
const nodes=definitions.reduce((n,x)=>n+x.nodes,0);
assert.deepEqual([outputs.length,definitions.length,operations.length,nodes],[8,120,88,1513]);
const asset=bundle.assets['/artifacts/prism-workspace-source.json'];
const source=JSON.parse(asset.bodyText);
const record=source.runtime.services['compiler.driverModule'].output.$let[3][1].$data.issuerBindings[0];
// Inserting a well-formed unused row leaves the emitted JavaScript unchanged.
record.rows.unshift({operation:'literal',value:false});record.output++;
asset.bodyText=JSON.stringify(source);
assert.throws(()=>driverRegister(bundle),/unused operands/);
fs.writeFileSync(candidatePath('driver-register'),JSON.stringify(result,null,2)+'\n');
console.log(operations.length,'operations,',definitions.length,'definitions,',nodes,'rows,',total,'library or mixed functions.');
