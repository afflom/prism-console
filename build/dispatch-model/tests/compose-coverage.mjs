// Generate an unrelated graph with every operator. No reviewer code runs
// in the compiler process and the reviewer never imports the compiler.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadHost,boot} from './runtime.mjs';
assert.equal(process.permission.has('fs.read','verifier'),false);
assert.equal(process.permission.has('fs.read','tests/compose-coverage-review.mjs'),false);
assert.equal(process.permission.has('child'),false);
const doc=JSON.parse(readFileSync('build/compose-seed.json'));
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const d=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const run=await boot(host,d.wasmBytes,d.assets);
const edits=[];
function add(name,operator,inputs,mode='derive'){
 edits.push({op:'defineProjection',control:'compose',value:{name,operator,inputs,mode}});
}
add('Length','size',['file.path']);
add('Named','larger',['Length','number.one']);
add('Media','same',['file.media','file.path']);
add('TypePrefix','starts',['file.path','file.media']);
add('LooksLikeMedia','either',['Media','TypePrefix']);
add('Distinct','invert',['LooksLikeMedia']);
add('PathValid','both',['Named','Distinct']);
add('HasParts','minimum',['file.parts','number.one']);
add('AtStart','equal',['part.index','number.zero']);
add('Later','larger',['part.index','number.zero']);
add('KnownPosition','either',['AtStart','Later'],'require');
add('Allowed','both',['PathValid','HasParts'],'require');
const response=await run({action:'rebuild_workspace',context:{view:'bundle',expectedSource:doc.manifest.sourceBlake3,edits}});
assert.ok(!response.isError,response.structuredContent.code);
assert.equal(response.structuredContent.releaseReady,false);
process.stdout.write(JSON.stringify(response.structuredContent.bundle));
