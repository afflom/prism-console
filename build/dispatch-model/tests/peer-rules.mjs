import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {identityPart,verifyIdentityBrowser} from '../verifier/identity-browser.mjs';
import {verifyAuthorityHosts} from '../verifier/authority-hosts.mjs';
import {parse} from 'acorn';
const raw=readFileSync('build/peer-rules.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),'d238fe2fc521f3d003344a9834a91948c270e78a5a37d0f1a997200ce74fcffb');
const image=JSON.parse(raw),source=JSON.parse(image.assets[sourcePath].bodyText);
const {drivers}=JSON.parse(image.assets['/artifacts/prism-runtime-library.json'].bodyText);
const edge=image.assets['/artifacts/edge-translator-shim.js'].bodyText;
const parseModule=s=>parse(s,{ecmaVersion:'latest',sourceType:'module'});
const tree=parseModule(edge);
const host=await loadHost(edge);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const changes={holderQuery:'{ other }',accountQuery:'{ other }',resourceQuery:'{ other }',
 profileView:'other',contractType:'other',peerPattern:'other',activeState:'other'};
for(const [key,value] of Object.entries(changes)){
 const altered={...source,runtime:{...source.runtime,interop:{...source.runtime.interop,[key]:value}}};
 assert.throws(()=>identityPart(altered,drivers),/Unreviewed identity policy/);
 const bodyText=JSON.stringify(altered);
 const next={...image,assets:{...image.assets,[sourcePath]:{...image.assets[sourcePath],bodyText}}};
 assert.throws(()=>verifyAuthorityHosts(next,tree,edge),/Wrong peer projection/);
}
for(const [name,part] of [['projectionActor','INTEROP.profileView'],['projectionRequest','INTEROP.activeState']]){
 const next=edge.replace(part,"'other'");
 assert.throws(()=>verifyAuthorityHosts(image,parseModule(next),next),new RegExp('Changed authority host '+name));
}
const browser=image.assets['/manager-app.js'].bodyText;
for(const [name,part] of [['runCrossOsUserInteropCheck','identityPolicy.profileView'],['identityReceipt','identityPolicy.activeState']]){
 const next=browser.replace(part,"'other'");
 assert.throws(()=>verifyIdentityBrowser(parseModule(next),next,source.runtime.interop),new RegExp('Changed identity consumer '+name));
}
const changed=JSON.parse(image.assets[sourcePath].bodyText);
changed.runtime.services['compiler.edgeHost'].output.checks.find(c=>c.error==='INVALID_INTEROP_POLICY').unless=true;
const bad={...image,assets:{...image.assets,[sourcePath]:{...image.assets[sourcePath],bodyText:JSON.stringify(changed)}}};
assert.throws(()=>verifyAuthorityHosts(bad,tree,edge),/Changed peer compiler guard/);
console.log('Refused seven substitutions in both policies, four consumer changes and a changed guard');
for(const portable of [false,true]){
 for(const [key,value] of Object.entries(changes)){
   const altered={...source,runtime:{...source.runtime,interop:{...source.runtime.interop,[key]:value}}};
   const modified=new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(altered))});
   const send=await boot(host,wasmBytes,modified,portable);
   const reply=await send({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(reply.structuredContent.code,'INVALID_INTEROP_POLICY',key);
   console.log(portable?'portable':'native','refused',key);
 }
}
