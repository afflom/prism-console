// Produce only the first signed source part checked by registerAttestations.
// This does not exercise the full Graph Delta or release staging journey.
import {readFileSync,writeFileSync} from 'node:fs';
import {generateKeyPairSync,createHash,sign} from 'node:crypto';
import assert from 'node:assert/strict';
import {partitionLengths} from '../verifier/browser-release.mjs';
import {loadHost,fixtureDirectory,sourcePath} from './runtime.mjs';
import {probeLedger,capturedPosts} from './fixtures.mjs';
const bytes=readFileSync('build/bundle.json'),bundle=JSON.parse(bytes);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'test');
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const operatorPublicKey=publicKey.export({format:'jwk'}).x,subject='uor://stage-reviewer';
const kernel={...decoded,...probeLedger(),compiled:await host.compileKernel(decoded.wasmBytes),
 publisherDirectory:fixtureDirectory({subject,publicKey:{raw:operatorPublicKey},role:'maintainer'})};
const claim='uor1.'+Buffer.from(JSON.stringify({sub:subject,publicKeyRaw:operatorPublicKey,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const authorization='Bearer '+claim+'.'+sign(null,Buffer.from(claim),privateKey).toString('base64url');
const source=Buffer.from(bundle.assets[sourcePath].bodyText);
async function call(name,args){
 const url=new URL('/mcp',JSON.parse(source).runtime.issuer.discovery.issuer);
 const reply=await host.runKernelRequest(kernel,null,new Request(url,{method:'POST',headers:{authorization,'content-type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}),url);
 const {result,error}=await reply.json();
 assert.equal(reply.status,200,error?.message);
 assert.ok(!error&&!result.isError&&!result.structuredContent.errors);
 return result.structuredContent;
}
const sizes=partitionLengths(sourcePath,source,38000,false);
const encoded=await call('prism_encode_uorc_stage',{path:sourcePath,contentType:'application/json',contentBase64:source.subarray(0,sizes[0]).toString('base64'),
 chunkIndex:0,chunkCount:sizes.length});
assert.equal(encoded.chunks.length,1);
const [{dssePaeBase64,payloadBase64}]=encoded.chunks;
const signatureBase64=sign(null,Buffer.from(dssePaeBase64,'base64'),privateKey).toString('base64');
await call('execute_graphql',{query:'mutation($d:JSON!){stageReleaseArtifact(dsseEnvelope:$d)}',
 variables:{d:{payloadType:'application/vnd.in-toto+json',payloadBase64,signatureBase64,publicKeyRaw:operatorPublicKey}}});
assert.equal(capturedPosts.length,1);
const envelope=capturedPosts[0].spec.content.envelope;
writeFileSync('build/stage-envelope.json',JSON.stringify({bundleSha256:createHash('sha256').update(bytes).digest('hex'),operatorPublicKey,envelope}));
console.log('Signed source part observed');
