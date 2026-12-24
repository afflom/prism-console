// Build an isolated serving image. This command neither installs nor admits it.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {installReviewedSuccessor} from '../bootstrap/reviewed-successor.mjs';
import {loadHost,sourcePath,boot} from './runtime.mjs';
const [input,out]=process.argv.slice(2);
const sha=b=>createHash('sha256').update(b).digest('hex'),pack=o=>Buffer.from(JSON.stringify(o));
const raw=readFileSync(input);
assert.equal(sha(raw),'dd10b70172628177746a221727efc2beaf82ec2873084f0966b8bade42de24f6');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
installReviewedSuccessor(lib);
assert.throws(()=>installReviewedSuccessor(structuredClone(lib)),assert.AssertionError);
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
async function build(portable){
 const run=await boot(host,wasmBytes,assets,portable);
 const reply=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!reply.isError,reply.structuredContent?.code);
 const {bundle,releaseReady}=reply.structuredContent;
 assert.equal(releaseReady,false);
 const script=bundle.assets['/manager-app.js'].bodyText;
 assert.ok(script.includes('await attachSuccessor(release,replayLedgers.get(answer))'));
 const bytes=pack(bundle);
 assert.ok(bytes.length<8388608);
 console.log(portable?'portable':'native',sha(bytes),bytes.length);
 return bytes;
}
const built=await build(false);
assert.equal(sha(built),'013f8b9e2f6d052a433a89c869a8c0da4995cde0634eea1e462f468169417bb9');
assert.ok(built.equals(await build(true)));
writeFileSync(out,built,{flag:'wx',mode:0o600});
