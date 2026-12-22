// Corrupt only the data registry. The resident code must reject the edit
// even when the caller supplies the correct hash of the changed source.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {edits,bootstrap} from './audit-inputs.mjs';
const raw=readFileSync('build/audit-seed.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),bootstrap);
const b=JSON.parse(raw),host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
const mutations=[
 c=>c['audit.rules.v1'].slot=559,
 c=>c['audit.rules.v1'].binding.observers.plan.target=31,
 c=>delete c['verification.subjects.v1'],
 c=>c['application.render.v1'].checks=[],
 c=>c['unlisted.v1']=c['audit.rules.v1'],
 c=>{const key=Object.keys(c)[0],v=c[key];delete c[key];c[key]=v}
];
for(const mutate of mutations){
 const source=JSON.parse(b.assets[sourcePath].bodyText);
 mutate(source.runtime.projectionContracts);
 const body=Buffer.from(JSON.stringify(source));
 const assets=new Map(decoded.assets);
 assets.set(sourcePath,{body,bodyText:body.toString(),contentType:'application/json'});
 const run=await boot(host,decoded.wasmBytes,assets);
 const expectedSource='blake3:'+host.blake3Hex(body);
 const res=await run({action:'rebuild_workspace',context:{view:'edit',expectedSource,edits}});
 assert.equal(res.isError,true);
 assert.equal(res.structuredContent.code,'INVALID_PROJECTION_CONTRACT');
 assert.equal(res.structuredContent.generated,false);
 assert.equal(res.structuredContent.checkpoint,undefined);
}
console.log('Rejected',mutations.length,'changed compiler registries without creating a checkpoint');
