// Rehearse the size of the composed development build with #8. Local only.
// No publisher writes, positive attestations or change to the selected image.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parse} from 'acorn';
import {measurementInput} from './measurement-images.mjs';
import {measureEvidenceCapacity} from '../verifier/evidence-capacity.mjs';

assert.equal(process.argv.length,3,'Supply the build/dispatch-model directory from #8');
const bridge=resolve(process.argv[2]),load=name=>import(pathToFileURL(resolve(bridge,name+'.mjs')).href);
const {boot,loadHost,sourcePath}=await load('tests/runtime');
const {installEdgeDispatch}=await load('bootstrap/edge-dispatch');
const {installEditorFlows}=await load('bootstrap/editor-flows');
const {installNamespaceRefresh}=await load('bootstrap/namespace-refresh');
const {refreshDigest}=await load('verifier/signing-journey');
const sha=x=>createHash('sha256').update(x).digest('hex'),pack=x=>Buffer.from(JSON.stringify(x));
function read(name,pin){
 const raw=readFileSync(resolve(bridge,'build',name+'.json'));
 assert.equal(sha(raw),pin,name);
 return JSON.parse(raw);
}
const parent=read('stream-collection','2a91b5dac45233af73586435b9cf8dd63fdcfe8ad3d86ad0cdb319d02ff3c903');
const edge=read('edge-dispatch','0236dabf2bb9051482a4ba283433bbc1d90ddc1be7de3113205075f20d11d4f1');
const editor=read('editor-flows','e74f6a43b5b8954b63e5af6eb864df5ebc02ffbd7b242de21b82ea29eb54c451');
const worker='/artifacts/edge-translator-shim.js',library='/artifacts/prism-runtime-library.json';
const host=await loadHost(parent.assets[worker].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(parent,null,parent.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(parent.assets[p].bodyText));
installEdgeDispatch(source,lib,host);
const finishEditor=installEditorFlows(source,lib,host);
installNamespaceRefresh(source,lib);
source.library='blake3:'+host.blake3Hex(pack(lib));
async function generate(bytes,portable=false){
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 const r=await (await boot(host,bytes,assets,portable))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,160));
 assert.equal(r.structuredContent.releaseReady,false);
 return r.structuredContent.bundle;
}
const compiler=Buffer.from((await generate(wasmBytes)).wasmBase64,'base64');
finishEditor();
const first=await generate(compiler),kernel=Buffer.from(first.wasmBase64,'base64');
const combined=await generate(kernel);
assert.ok(first.wasmBase64===combined.wasmBase64);
assert.ok(combined.assets[worker].bodyText===edge.assets[worker].bodyText);
const runtime=b=>JSON.parse(b.assets[sourcePath].bodyText).runtime;
for(const [name,input] of [['browsing',parent],['workspaceEditor',editor],['edgeDispatch',edge]]){
 assert.deepEqual(runtime(combined)[name],runtime(input)[name],name);
}
const page=combined.assets['/manager-app.js'].bodyText;
const functions=parse(page,{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>n.declaration??n);
const refresh=functions.filter(n=>n.id?.name==='refreshPersonalNamespacePrisms');
assert.equal(refresh.length,1);
assert.equal(sha(page.slice(refresh[0].start,refresh[0].end)),refreshDigest);
const {reviewedChild,reviewedSource}=measurementInput('guarded-capacity'),raw=pack(combined);
assert.equal(sha(raw),reviewedChild);
assert.equal(combined.manifest.sourceBlake3,reviewedSource);
console.log(reviewedChild,measureEvidenceCapacity(combined));
assert.ok(pack(await generate(kernel,true)).equals(raw),'Portable rebuild drift');
const output='build/guarded-capacity.json';
if(existsSync(output))assert.ok(readFileSync(output).equals(raw),'Existing bytes differ');
else writeFileSync(output,raw,{flag:'wx'});
console.log('Native and portable bytes match');
