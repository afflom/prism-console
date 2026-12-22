// Explicit development root and reviewer choices, independent of any
// operator key, publisher directory, generated receipts or uploaded evidence.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {checkWorkspace} from '../verifier/check.mjs';
const planner=process.argv.includes('--plan');
const integrated=process.argv.includes('--integrated');
const prefix=planner?'build/plan-':integrated?'build/integrated-':'build/workspace-';
const {edits}=await import(planner?'./plan-inputs.mjs':integrated?'./integrated-inputs.mjs':'./workspace-inputs.mjs');
const read=n=>readFileSync(prefix+n+'.json','utf8');
const seed=read('seed'),raw=read('child'),choices=edits.map(x=>x.value);
const report=checkWorkspace(seed,raw,choices);
assert.equal(report.releaseReady,false);
assert.equal(report.bundleSha256,JSON.parse(read('review')).results.at(planner?1:-1).bundle);
assert.equal(report.unresolved.compilerFunctions,planner?14:integrated?15:16);
assert.equal(report.built.recordChecks,4950);
assert.equal(report.assets,42);
assert.throws(()=>checkWorkspace(raw,raw,choices));
assert.throws(()=>checkWorkspace(seed,raw,choices.slice(1)));
const reordered=structuredClone(choices);
reordered.at(-1).columns=planner?choices[0].columns.toReversed():['model','producer','client','output','evidence'];
assert.throws(()=>checkWorkspace(seed,raw,reordered));
const spoof=JSON.parse(raw);
spoof.assets['/artifacts/standards-conformance-witness.json'].bodyText='{"allPassed":true}';
assert.throws(()=>checkWorkspace(seed,JSON.stringify(spoof),choices),/Projection bundle drift/);
writeFileSync(prefix+'inspection.json',JSON.stringify(report,null,2)+'\n');
console.log(report.bundleSha256,report.unresolved,report.inventories,report.missingEvidence);
