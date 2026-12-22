// No access to the verifier, the approved inputs or the installer's sources.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {boot,loadHost} from './runtime.mjs';
assert.equal(process.permission.has('fs.read','verifier'),false);
assert.equal(process.permission.has('fs.read','tests/policy-intent.json'),false);
assert.equal(process.permission.has('child'),false);
const doc=JSON.parse(readFileSync('build/policy-seed.json'));
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const d=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const run=await boot(host,d.wasmBytes,d.assets);
const edits=[{op:'defineContract',control:'SegmentLimit',value:['ceiling/chunkIndex']},
 {op:'applyContract',control:'SegmentLimit',value:47}];
const response=await run({action:'rebuild_workspace',context:{view:'bundle',edits,expectedSource:doc.manifest.sourceBlake3}});
assert.ok(!response.isError,response.structuredContent.code);
assert.equal(response.structuredContent.releaseReady,false);
process.stdout.write(JSON.stringify(response.structuredContent.bundle));
