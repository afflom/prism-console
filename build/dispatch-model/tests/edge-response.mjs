import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {loadHost,boot,sourcePath} from './runtime.mjs';
import {edgeProtocol} from '../verifier/protocol.mjs';
import {replayPublisherTitle} from '../verifier/testnet-image.mjs';
const edge='/artifacts/edge-translator-shim.js',driver='/artifacts/prism-runtime-library.json';
const raw=readFileSync('build/edge-response.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),'51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e');
const image=JSON.parse(raw),source=JSON.parse(image.assets[sourcePath].bodyText);
const render=b=>loadHost(b.assets[edge].bodyText+'\nexport {renderBootstrapAnchorHtml};');
const host=await render(image),parent=await render(JSON.parse(readFileSync('build/combined-live-preview.json')));
const args=['example','local',[],'offline'];
for(const keys of [[],['one','two']]){
 const values=['a & b','local',keys,'offline'];
 assert.equal(host.renderBootstrapAnchorHtml(...values),parent.renderBootstrapAnchorHtml(...values));
}
edgeProtocol(source.runtime);
for(const section of ['headers','status',null]){
 const preview=source.runtime.edgeDisplay.preview;
 for(const key of Object.keys(section?preview[section]:preview)){
   const altered=structuredClone(source.runtime),policy=altered.edgeDisplay.preview;
   delete (section?policy[section]:policy)[key];
   assert.throws(()=>edgeProtocol(altered));
 }
}
const op='setBootstrapTitle';
const schema=JSON.parse(image.assets['/mcp-manifest.json'].bodyText).tools.find(t=>t.name==='prism_compile').inputSchema;
assert.ok(JSON.stringify(schema).includes('"'+op+'"'));
assert.ok(image.assets['/index.html'].bodyText.includes('value="'+op+'"'));
const kernel=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const portable=process.argv.includes('--portable');
const run=await boot(host,kernel.wasmBytes,kernel.assets,portable);
const edit=(value,view)=>run({action:'rebuild_workspace',context:{view,expectedSource:image.manifest.sourceBlake3,edits:[{op,value}]}});
for(const value of ['<script>', 'x'.repeat(65),'ü'.repeat(33),'',7]){
 assert.throws(()=>replayPublisherTitle(source,{op,value}));
 const denied=await edit(value,'edit');
 assert.equal(denied.isError,true);
 assert.match(denied.structuredContent.code,/^(INVALID_TITLE|INVALID_EDIT_TEXT|MISSING_TEXT)$/);
 globalThis.gc?.();
}
const value='Local recovery & inspection';
const result=await edit(value,'bundle');
assert.ok(!result.isError,result.structuredContent?.code);
assert.deepEqual(result.structuredContent.checkpoint.operations,[{op,value}]);
const child=result.structuredContent.bundle;
replayPublisherTitle(source,{op,value});
assert.ok(child.wasmBase64===image.wasmBase64);
assert.ok(child.assets[driver].bodyText===image.assets[driver].bodyText);
assert.deepEqual(JSON.parse(child.assets[sourcePath].bodyText).runtime.edgeDisplay,source.runtime.edgeDisplay);
const rebuilt=await render(child);
assert.ok(rebuilt.renderBootstrapAnchorHtml(...args).includes('<h1>Local recovery &amp; inspection</h1>'));
assert.equal(rebuilt.renderBootstrapAnchorHtml(...args,image.manifest),host.renderBootstrapAnchorHtml(...args,image.manifest));
console.log(portable?'portable':'native','offline title changed independently, five invalid edits and missing preview fields refused');
