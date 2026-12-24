// One-time installation against the contributor seed: the identity projection
// route and the browser check report one of three verdicts. A projection that
// could not be obtained is "incomplete", not "failed" and never "verified". An
// authority that answers with a wrong, expired, revoked or absent statement
// gives "failed".
// Run from build/dispatch-model.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';

// The same edits keep src/interop.js, the readable copy of the route, in step.
export const routeEdits=[
 ["const reply=(status,data={error:'PROJECTION_UNVERIFIED'})=>",
  "const incomplete=missing=>({error:'PROJECTION_INCOMPLETE',verdict:'incomplete',missing});\n const reply=(status,data={error:'PROJECTION_UNVERIFIED',verdict:'failed'})=>"],
 ["if(!source||source.publisher!==INTEROP.publisher)return reply(503);",
  "if(!source||source.publisher!==INTEROP.publisher)return reply(503,incomplete('binding'));"],
 ["peer.split('/')[2]===INTEROP.local.split('/')[2])return reply(503);",
  "peer.split('/')[2]===INTEROP.local.split('/')[2])return reply(503,incomplete('peer'));"],
 ["if(new Set(anchors).size!==roles.length||!anchors.every(key=>projectionBytes(key,32)))return reply(503);",
  "if(new Set(anchors).size!==roles.length||!anchors.every(key=>projectionBytes(key,32)))return reply(503,incomplete('anchors'));"],
 ["const record=await source[role].resolve({subject:actor.subject,nonce,challenge,step,audience:INTEROP.audience});",
  "let record;\n     try{record=await source[role].resolve({subject:actor.subject,nonce,challenge,step,audience:INTEROP.audience})}\n     catch{return reply(503,incomplete(role))}"],
 ["return reply(200,{nonce,challenge,peer,principal,revision,statements,verifiedAt});",
  "return reply(200,{verdict:'verified',nonce,challenge,peer,principal,revision,statements,verifiedAt});"]
];
export const browserEdits=[
 ["let signedPeer=null;\n",
  "let signedPeer=null,verdict=who.authenticated&&subj&&peerReady&&!(acctMatch&&profMatch)?'failed':'incomplete';\n"],
 ["if(result.ok){\nconst receipt=await result.json();",
  "const receipt=await result.json();\nverdict=receipt.verdict==='incomplete'?'incomplete':'failed';\nif(result.ok&&receipt.verdict==='verified'){"],
 ["receipt.peer===receipt.statements[2].payload[3]&&receipt.peer!==peer.uri)signedPeer=receipt.peer;",
  "receipt.peer===receipt.statements[2].payload[3]&&receipt.peer!==peer.uri){signedPeer=receipt.peer;verdict='verified';}"],
 ["const samePrincipal=Boolean(signedPeer);","const samePrincipal=verdict==='verified'&&Boolean(signedPeer);"],
 ["localUserContractResolved:peerReady,","verdict,localUserContractResolved:peerReady,"]
];
export function apply(text,edits){
 for(const [before,after] of edits){
  assert.equal(text.split(before).length,2,before);
  text=text.replace(before,()=>after);
 }
 return text;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
if(process.argv.includes('--mirror')){
 writeFileSync('src/interop.js',apply(readFileSync('src/interop.js','utf8'),routeEdits));
 process.exit(0);
}
const raw=readFileSync('build/handoff-files-seed.json');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(raw),'41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
const pack=value=>Buffer.from(JSON.stringify(value));

const edge=lib.drivers.edgeHost,controller=lib.drivers.controller;
const part=(parts,marker)=>{
 const hits=parts.map((text,index)=>typeof text==='string'&&text.includes(marker)?index:-1).filter(index=>index>=0);
 assert.equal(hits.length,1,marker);
 return hits[0];
};
const routeAt=part(edge,'async function projectionRequest'),checkAt=part(controller,'async function runCrossOsUserInteropCheck');
edge[routeAt]=apply(edge[routeAt],routeEdits);
controller[checkAt]=apply(controller[checkAt],browserEdits);

source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const run=await boot(host,wasmBytes,assets);
const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,JSON.stringify(result.structuredContent).slice(0,400));
const bundle=pack(result.structuredContent.bundle);
assert.ok(bundle.length<8388608);
writeFileSync('build/cross-os-identity.json',bundle);
console.log('build/cross-os-identity.json',bundle.length,sha(bundle));
}
