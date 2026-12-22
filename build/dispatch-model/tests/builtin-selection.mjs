// Author the selection rule with Prism's ordinary private workspace tools and
// recover it in a fresh session before comparing the actual served behavior.
import assert from 'node:assert/strict';
import {generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,fixtureDirectory,loadHost} from './runtime.mjs';
import './fixtures.mjs';
import {reviewWorkspaceObservation} from '../verifier/workspace-observation.mjs';

const raw=readFileSync('build/driver-instructions-seed.json');
const edits=JSON.parse(readFileSync('models/builtin-selection.json'));
const base=JSON.parse(raw),host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const pair=generateKeyPairSync('ed25519'),publicKeyRaw=pair.publicKey.export({format:'jwk'}).x,sub='uor://afflom';
const claim='uor1.'+Buffer.from(JSON.stringify({sub,publicKeyRaw,iat:Math.floor(Date.now()/1000)})).toString('base64url');
const authorization='Bearer '+claim+'.'+sign(null,Buffer.from(claim),pair.privateKey).toString('base64url');
const draftKey=randomBytes(32).toString('base64url'),directory=fixtureDirectory({subject:sub,role:'maintainer',publicKey:{raw:publicKeyRaw}});
const ok=r=>{assert.ok(!r.isError,r.structuredContent.code??r.structuredContent.error);return r.structuredContent};
async function session(bundle,portable=false){
 const parsed=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 const call=await boot(host,parsed.wasmBytes,parsed.assets,portable,directory),expectedSource=bundle.manifest.sourceBlake3;
 return {call,workspace:async(view,context={})=>ok(await call({action:'rebuild_workspace',context:{view,expectedSource,...context}})),
   draft:async args=>ok(await call({expectedSource,draftKey,...args},'prism_workspace_draft','tools/call',{authorization}))};
}
async function restoreAndBuild(parent,operations){
 const author=await session(parent);
 const preview=await author.workspace('edit',{edits:operations});
 assert.deepEqual(preview.checkpoint.operations,operations);
 const saved=await author.draft({action:'save_revision',edits:operations,expectedCheckpoint:preview.checkpointBlake3});
 assert.equal(saved.sealed,true);
 const fresh=await session(parent);
 const restored=await fresh.draft({action:'open_revision',reference:saved.reference});
 assert.equal(restored.checkpointBlake3,preview.checkpointBlake3);
 const built=await fresh.workspace('bundle',{checkpoint:restored.checkpoint,checkpointBlake3:restored.checkpointBlake3});
 assert.equal(built.releaseReady,false);
 return built;
}
const root=await session(base);
const built=await restoreAndBuild(base,edits);
const child=JSON.stringify(built.bundle);
const review=reviewWorkspaceObservation(raw,readFileSync('build/factor-seed.json'),edits,child);
const uri='uor://prism/prisms/testnet',unknown='uor://prism/prisms/retired-testnet',partial='uor://prism/prisms/test';
const prior={};
for(const target of [unknown,partial])prior[target]=ok(await root.call({action:'compile_wasm',prismUri:target})).uri;
assert.deepEqual(prior,{[unknown]:'uor://prism/prisms/shell',[partial]:uri});
const outcomes=[];
for(const portable of [false,true]){
 const current=await session(built.bundle,portable);
 let expectedModel;
 for(const [tool,selector,args] of [
   ['prism_compile','prismUri',{action:'compile_wasm'}],['prism_run_app','uri',{}],
   ['prism_render_media','prismUri',{}],['prism_emit_surface','prismUri',{}]
 ]){
   const selected=ok(await current.call({...args,[selector]:uri},tool));
   if(tool==='prism_compile'){
     expectedModel=selected.modelKappa;
     assert.match(expectedModel,/^blake3:[0-9a-f]{64}$/);
   }
   if(['prism_compile','prism_run_app'].includes(tool))assert.equal(selected.uri,uri);
   else assert.equal(selected.rendered,true);
   assert.equal(selected.modelKappa,expectedModel);
   const refused=[];
   for(const target of [unknown,partial]){
     const r=await current.call({...args,[selector]:target},tool);
     assert.equal(r.isError,true);assert.match(r.structuredContent.error,/not found/i);
     refused.push(target);
   }
   outcomes.push({engine:portable?'portable':'native',tool,selected:uri,refused});
 }
 assert.equal(ok(await current.call({action:'compile_wasm'},'prism_compile')).uri,'uor://prism/prisms/compiler');
}
const cold=await (await session(built.bundle)).workspace('bundle');
assert.ok(JSON.stringify(cold.bundle)===child,'Cold rebuild changed the distribution');
writeFileSync('build/builtin-selection-child.json',child,{mode:0o600});
writeFileSync('build/builtin-selection-review.json',JSON.stringify({assembly:review.assembly,base:review.baseSha256,
 source:review.reviewedSource,prior,outcomes,privateCheckpointRecovered:true,coldRebuild:true,
 scope:'Development MCP with an isolated publisher and ledger',releaseReady:false},null,2)+'\n');

const mediaEdits=JSON.parse(readFileSync('models/media-target.json'));
const inherited=await (await session(built.bundle)).workspace('model');
assert.deepEqual(mediaEdits[0].value.$branch[1],inherited.runtime.services['media.render'].output,
 'The guard must preserve the complete renderer supplied by the child workspace');
const next=await restoreAndBuild(built.bundle,mediaEdits);
const finalBytes=JSON.stringify(next.bundle);
const final=reviewWorkspaceObservation(raw,readFileSync('build/factor-seed.json'),[...edits,...mediaEdits],finalBytes);
const previews=[];
for(const portable of [false,true]){
 const client=await session(next.bundle,portable);
 for(const target of [uri,partial,unknown]){
   const request={prismUri:target,requests:[{path:'/media'},{path:'/.well-known/oauth-authorization-server'}]};
   const reply=ok(await client.call(request,'prism_preview_candidate'));
   assert.equal(reply.previewed,target===uri);
   assert.equal(reply.otelTrace.allClosed,target===uri);
   const [media,metadata]=reply.results;
   assert.equal(metadata.status,200);
   assert.equal(media.status,target===uri?200:404);
   if(target!==uri){
     assert.equal(media.refused,true);
     assert.equal(media.code,'PRISM_NOT_FOUND');
     assert.equal(media.bodyText,undefined);
   }
   previews.push({engine:portable?'portable':'native',target,previewed:reply.previewed,mediaStatus:media.status,metadataStatus:metadata.status});
 }
 assert.equal(ok(await client.call({uri},'prism_run_app')).uri,uri);
}
assert.ok(JSON.stringify((await (await session(next.bundle)).workspace('bundle')).bundle)===finalBytes);
writeFileSync('build/media-target-child.json',finalBytes,{mode:0o600});
writeFileSync('build/media-target-review.json',JSON.stringify({bundle:final.reviewedChild,kernel:final.kernel,
 base:final.baseSha256,parent:review.reviewedChild,source:final.reviewedSource,functions:final.assembly.functions,assets:final.assembly.assets,
 privateCheckpointRecovered:true,coldRebuild:true,previews,releaseReady:false},null,2)+'\n');
