// One bridge update to the shared high-level input model. The installed
// compiler generates all public contracts, manifests and component bytes.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {reviewedChild} from '../tests/factor-inputs.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/factor-child.json');
assert.equal(sha(raw),reviewedChild);
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const root=JSON.parse(parent.assets[sourcePath].bodyText);
const alternatives=root.graph.contextSchema.properties.edits.items.allOf
 .find(v=>v.if.properties.op.const==='defineProjection').then.properties.value.oneOf;
const affected=[];
for(const {properties:{contract,columns}} of alternatives){
 if(!columns||columns.items)continue;
 assert.equal(columns.type,'array');
 assert.ok(columns.enum.every(choice=>Array.isArray(choice)&&choice.every(x=>typeof x==='string')));
 columns.items={type:'string'};
 affected.push(contract.const);
}
assert.equal(affected.length,8);
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const inputs=new Map([[sourcePath,{body:Buffer.from(JSON.stringify(root))}],[library,{body:Buffer.from(parent.assets[library].bodyText)}]]);
const call=await boot(host,Buffer.from(parent.wasmBase64,'base64'),inputs);
const response=await call({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!response.isError,response.structuredContent.code);
const {bundle,releaseReady}=response.structuredContent;
assert.equal(releaseReady,false);
assert.equal(bundle.assets[sourcePath].bodyText,JSON.stringify(root));
const bytes=JSON.stringify(bundle);
console.log('Rebuilt',sha(bytes),bundle.manifest.sha256,bundle.manifest.sourceBlake3);
console.log('Changed',Object.keys(bundle.assets).filter(k=>bundle.assets[k].bodyText!==parent.assets[k].bodyText));
writeFileSync('build/columns-child.json',bytes);
