// Update the two browser direct Bearer uor1. signers (controller[4] buildBearer
// and runtime.accountControl.flows.signQuery) to bind aud to location.origin+'/mcp'.
// Built strictly as a separate successor from common-mcp.json (897b1e4c...).
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const pack=x=>Buffer.from(JSON.stringify(x));

const checkpoint=process.argv.includes('--checkpoint');
const raw=readFileSync(checkpoint?'build/checkpoint-mcp.json':'build/common-mcp.json');
assert.equal(sha(raw),checkpoint?'d31e8ed86d439b8e29e2ce4fe11b0f8207dc9f78332444bc9f915210af57e2ba':'897b1e4c177601c81b9d38c9b7f1f49302139c01afbc117a44263599e259e15f');

const image=JSON.parse(raw);
const library='/artifacts/prism-runtime-library.json';
const edge='/artifacts/edge-translator-shim.js';
const host=await loadHost(image.assets[edge].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(image.assets[p].bodyText));

function replacePiece(index,from,to){
 assert.equal(lib.drivers.controller[index].split(from).length,2,'Expected unique match in controller['+index+']: '+from);
 lib.drivers.controller[index]=lib.drivers.controller[index].replace(from,()=>to);
}

// 1. Manager direct signer (controller[4] buildBearer()).
replacePiece(
 4,
 '{publicKeyRaw:c,iat:Math.floor(Date.now()/ 1000)}',
 "{publicKeyRaw:c,aud:location.origin+'/mcp',iat:Math.floor(Date.now()/ 1000)}"
);

// 2. Account flow value evaluator (controller[24] accountVal -> 'origin').
replacePiece(
 24,
 "case'nowSec':return Math.floor(Date.now()/1000);",
 "case'origin':return location.origin;case'nowSec':return Math.floor(Date.now()/1000);"
);

// 3. Prepare the updated accountControl.flows.signQuery and compute its new
// compiler.controller pin (2-stage bootstrap: old compiler builds new guard
// while old accountControl is still in place; new compiler accepts new flow).
const oldPin='19a937027f5c23d2b0e2bfaee06353792bf75bf4867774bdd446617bf29c1d23';
const nextAccountControl=structuredClone(source.runtime.accountControl);
const signQuery=nextAccountControl.flows.signQuery;
assert.deepEqual(
 signQuery[0].let.text,
 ['cat',"'uor1.",['b64uJson',{publicKeyRaw:'key',iat:['nowSec']}]]
);
signQuery[0].let.text=[
 'cat',"'uor1.",
 ['b64uJson',{publicKeyRaw:'key',aud:['cat',['origin'],"'/mcp"],iat:['nowSec']}]
];
const newPin=host.blake3Hex(Buffer.from(canonical({...nextAccountControl,photoPixels:160,initialsLength:2})));
assert.notEqual(newPin,oldPin);

// Stage 1: update compiler.controller pin + layout while keeping old accountControl.
const oldControllerPlan=source.runtime.services['compiler.controller'];
const serializedPlan=JSON.stringify(oldControllerPlan);
assert.equal(serializedPlan.split(oldPin).length,2,'Expected unique accountControl pin in compiler.controller');
source.runtime.services['compiler.controller']=JSON.parse(serializedPlan.replace(oldPin,newPin));
const fn=lib.kernel.functions.find(f=>f.service==='compiler.controller');
assert.ok(fn&&fn.layouts);
assert.deepEqual(fn.layouts,[host.blake3Hex(Buffer.from(canonical(oldControllerPlan)))]);
fn.layouts=[host.blake3Hex(Buffer.from(canonical(source.runtime.services['compiler.controller'])))];

source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});

const stage1=await boot(host,wasmBytes,assets);
const stage1Res=await stage1({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!stage1Res.isError,stage1Res.structuredContent.code);
const compilerWasm=Buffer.from(stage1Res.structuredContent.bundle.wasmBase64,'base64');

// Stage 2: swap in updated accountControl and compile with stage-1 compiler.
source.runtime.accountControl=nextAccountControl;
assets.set(sourcePath,{body:pack(source)});
const stage2=await boot(host,compilerWasm,assets);
const result=await stage2({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,result.structuredContent.code);
assert.equal(result.structuredContent.releaseReady,false);
const child=result.structuredContent.bundle;
const bytes=pack(child);
assert.ok(bytes.length<8388608,'Bundle exceeds 8 MiB limit: '+bytes.length);

const app=child.assets['/manager-app.js'].bodyText;
parse(app,{ecmaVersion:'latest',sourceType:'module'});
assert.ok(app.includes("{publicKeyRaw:c,aud:location.origin+'/mcp',iat:Math.floor(Date.now()/ 1000)}"));
assert.ok(app.includes("case'origin':return location.origin;"));
assert.ok(app.includes('{"publicKeyRaw":"key","aud":["cat",["origin"],"\'/mcp"],"iat":["nowSec"]}'));

// Deterministic self-rebuild on both Native and Portable engines.
const childHost=await loadHost(child.assets[edge].bodyText);
const decoded=await childHost.decodeKernelBundle(child,null,child.manifest.sha256,0,new Set(),'fixture');
for(const portable of [false,true]){
 const rebuild=await boot(childHost,decoded.wasmBytes,decoded.assets,{portable});
 const again=await rebuild({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!again.isError,again.structuredContent.code);
 assert.equal(sha(pack(again.structuredContent.bundle)),sha(bytes),'Non-deterministic rebuild on '+(portable?'portable':'native'));
}

assert.equal(sha(bytes),checkpoint?'07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416':'4030e4338042b4f491269e5609ce2d07e8652c9bf9672d4a0892c3f55c86d3ec');
writeFileSync(checkpoint?'build/checkpoint-mcp-browser.json':'build/common-mcp-browser.json',bytes);
console.log(sha(bytes),bytes.length,child.manifest.sha256,child.manifest.sourceBlake3);
