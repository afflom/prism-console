// Trace the declared residual functions through the actual final module.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {origins} from '../verifier/origins.mjs';
const planner=process.argv.includes('--plan');
const target=planner?'plan':'integrated';
const {bootstrap}=await import('./'+target+'-inputs.mjs');
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=name=>fs.readFileSync('build/'+target+'-'+name+'.json','utf8');
const inspection=JSON.parse(read('inspection'));
const seed=read('seed'),child=read('child');
assert.equal(sha(seed),bootstrap);
assert.equal(sha(child),inspection.bundleSha256);
const doc=JSON.parse(child),before=boundary(JSON.parse(seed)),after=boundary(doc);
const resolved=planner?[448]:[477,472,446,447,442,568,569,483,469];
assert.deepEqual(after.abi,before.abi);
assert.equal(after.driverSha256,before.driverSha256);
assert.deepEqual(after.modules,before.modules);
assert.deepEqual(after.inherited,before.inherited.filter(f=>!resolved.includes(f.slot)));
assert.equal(after.generated,before.generated+resolved.length);
const {rows,summary,frontier}=origins(doc,inspection);
const kernel=JSON.parse(doc.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const runtime=JSON.parse(doc.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime;
const migrated=resolved.map(slot=>{
 const fn=kernel.functions[slot];
 assert.equal(fn.derive,'projection');assert.ok(runtime.services[fn.service]);
 return {slot,service:fn.service,dependsOnInherited:rows[slot].importedDependencies};
});
const inherited=after.inherited.map(item=>{
 const {slot}=item,row=rows[slot];
 return {...item,instructions:row.instructions,host:row.host,reachable:row.reachable,
  callers:rows.filter(r=>r.calls.includes(slot)).map(r=>r.definition||r.slot)};
});
const report={...after,bundle:sha(child),kernel:inspection.kernelSha256,modelServices:Object.keys(runtime.services).length,
 migrated,inherited,summary,frontier};
fs.writeFileSync('build/'+target+'-boundary.json',JSON.stringify(report,null,2)+'\n');
console.log(report.modelServices,report.generated,report.inherited.length,report.libraryOrMixed,report.interfaceSha256);
console.log(report.summary.modeledWithoutImportedCallees,frontier.blockedInstructions,frontier.total);
