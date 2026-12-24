import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {guard} from '../verifier/edge-dispatch.mjs';
import {changer} from './handoff-review.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),pack=x=>Buffer.from(JSON.stringify(x));
const raw=readFileSync('build/common-host.json');
assert.equal(sha(raw),'f8d4d399fcce4eac50bd287684a39cf401312b4326b91472d85e2d0cc7ad97f6');
const image=JSON.parse(raw),library='/artifacts/prism-runtime-library.json',edge='/artifacts/edge-translator-shim.js';
const host=await loadHost(image.assets[edge].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(image.assets[p].bodyText));

const dispatch=source.runtime.edgeDispatch;
const digest=()=>host.blake3Hex(Buffer.from(canonical(dispatch)));
const previous=digest();
assert.equal(previous,'cbab46e535fcdd53f5bb06310f22f06f05892e28352f25f5cddad615427aaf91');
const {proposalIpns}=JSON.parse(image.assets['/mcp-snapshot.json'].bodyText);
assert.ok(proposalIpns);
const original=structuredClone(dispatch);
const effects=dispatch.replay.effects;
assert.equal(effects.fetch_ipns,undefined);
assert.equal(effects.ed25519_verify,undefined);
effects.fetch_ipns={run:'directory',ipns:proposalIpns};
effects.ed25519_verify={run:'signature'};
changer(source,lib,host)('compiler.edgeHost',output=>{
 const check=output.checks.at(-1);
 assert.equal(check.error,'INVALID_RELEASE_SELECTION');
 assert.deepEqual(check.unless.$all.slice(1),[guard(previous)]);
 check.unless.$all[1]=guard(digest());
});
const parts=lib.drivers.edgeHost;
function replace(before,after,count=1){
 const chunks=parts[3].split(before);
 assert.equal(chunks.length,count+1,before);
 parts[3]=chunks.join(after);
}
// Never dispatch fetch_ipns to the network-capable host. Both engines see
// the running publisher's directory, never a directory from the candidate.
const local=`if(a.run==='directory'&&d.ipns===a.ipns&&d.path===PRIVATE_DIRECTORY.path)return directoryEffect(c);
if(a.run==='signature'&&d.op==='ed25519_verify'&&(d.text==null||typeof d.text==='string'&&!d.text.startsWith(edgeEffectPolicy.delegatedPrefix)))return execEffect(d,null);`;
const hostCall="if(a.run==='host')return execEffect(d,null);";
replace(hostCall,local.replaceAll('\n','')+hostCall);
replace('{tape,known,','{publisherDirectory:f.publisherDirectory,tape,known,',4);
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
// The old compiler accepts only the old policy. Assemble the new compiler
// against that input first. Never install the intermediate distribution.
assets.set(sourcePath,{body:pack({...source,runtime:{...source.runtime,edgeDispatch:original}})});
const prior=await boot(host,wasmBytes,assets);
const first=await prior({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!first.isError,first.structuredContent.code);
assets.set(sourcePath,{body:pack(source)});
const call=await boot(host,Buffer.from(first.structuredContent.bundle.wasmBase64,'base64'),assets);
const result=await call({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,result.structuredContent.code);
assert.equal(result.structuredContent.releaseReady,false);
const child=result.structuredContent.bundle;
assert.notEqual(child.wasmBase64,image.wasmBase64);
parse(child.assets[edge].bodyText,{ecmaVersion:'latest',sourceType:'module'});
const bytes=pack(child);
assert.ok(bytes.length<8388608);
assert.equal(sha(bytes),'d5bd759330a81aade018c8e9fc83ed068838cc0bb89690ab40e0c18742180c01');
console.log(digest(),child.manifest.sha256,child.manifest.sourceBlake3);
writeFileSync('build/common-replay.json',bytes);
console.log(sha(bytes),bytes.length);
