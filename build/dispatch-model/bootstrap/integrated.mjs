// Install the reviewed catalog on the original 24-function workspace. No
// model that implements one of the nine edits is copied from a child here.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {loadHost,boot,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const read=(path,expected)=>{
 const bytes=readFileSync('build/'+path+'.json');
 assert.equal(sha(bytes),expected);
 return JSON.parse(bytes);
};
const old=read('workspace-seed','42cc0f4c7f3bf0f9b87bdd1163df25f485641ac092c0f363047bbdaba5030900');
const definition=read('audit-seed','1218327aea90481e499cf42c6b6377f61e2a01605ee6fb2725bfb7ceefd11751');
const library='/artifacts/prism-runtime-library.json',ui='/artifacts/console-ui-model.json';
const model=b=>JSON.parse(b.assets[sourcePath].bodyText);
const root=model(old),template=model(definition),lib=JSON.parse(old.assets[library].bodyText);
const host=await loadHost(old.assets['/artifacts/edge-translator-shim.js'].bodyText);
const pack=x=>Buffer.from(JSON.stringify(x)),key=bytes=>host.blake3Hex(Buffer.from(bytes));
root.runtime.projectionContracts=template.runtime.projectionContracts;
for(const rule of Object.values(root.runtime.projectionContracts)){
 assert.ok(!Object.hasOwn(root.runtime.services,rule.name)&&!Object.hasOwn(root.runtime,rule.property));
 assert.equal(rule.seed,key(canonical(lib.kernel.functions[rule.slot])));
}
assert.equal(Object.keys(root.runtime.projectionContracts).length,9);
for(const n of [496,796]){
 const f=lib.kernel.functions[n];
 const rule=template.runtime.services[f.service];
 root.runtime.services[f.service]=rule;
 f.layouts=[key(canonical(rule))];
}
root.graph.contextSchema.properties.edits.items.allOf=template.graph.contextSchema.properties.edits.items.allOf;
root.models[ui].document=template.models[ui].document;
root.library='blake3:'+key(pack(lib));
const inputs=new Map([[library,{body:pack(lib)}],[sourcePath,{body:pack(root)}]]);
const run=await boot(host,Buffer.from(old.wasmBase64,'base64'),inputs);
const res=await run({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!res.isError,res.structuredContent.code);
const {bundle,releaseReady}=res.structuredContent;
assert.equal(releaseReady,false);
assert.equal(sha(bundle.assets[library].bodyText),sha(pack(lib)));
assert.equal(sha(bundle.assets[sourcePath].bodyText),sha(pack(root)));
console.log('Integrated installation',sha(pack(bundle)),bundle.manifest.sha256);
writeFileSync('build/integrated-seed.json',pack(bundle));
