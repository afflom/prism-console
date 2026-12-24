// The signed grant and identity cases run separately in grants.mjs.
// These probes isolate the grantee filter and the compiler policy boundary.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const raw=readFileSync('build/directory-eligible.json');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(raw),'72430a8389e5e9df410c7aca56f64d8602649221f47c29a9a3e00ecc923b5cca');
const bundle=JSON.parse(raw),edge='/artifacts/edge-translator-shim.js';
const load=b=>loadHost(b.assets[edge].bodyText+'\nexport {acceptsGrantee,readDirectory};');
const host=await load(bundle);
const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const source=JSON.parse(bundle.assets[sourcePath].bodyText),policy=source.runtime.directory;
const {grants}=policy;
const claims={typ:grants.type,iss:'uor://reader',sub:'*',streamUri:'uor://reader/streams/a',resources:['uor://reader/prisms/a']};
const token=value=>({text:'uor_cap1.'+Buffer.from(JSON.stringify(value)).toString('base64url')});
assert.equal(await host.acceptsGrantee(token(claims)),true);
const invalid=[{},null,{text:'bad'},{text:'cap._w'},{text:'cap.ew'},token(null),token({})];
for(const change of [{sub:''},{sub:1},{typ:'other'},{iss:null},{iss:'reader'},{streamUri:'uor://reader/streams/'},
 {streamUri:'uor://reader/agents/a'},{streamUri:'uor://reader2/streams/a'},{resources:[]},{resources:'x'},
 {resources:[null]},{resources:['uor://reader2/prisms/a']},{resources:[...claims.resources,'uor://reader/agents/helper/inbox']}]){
 invalid.push(token({...claims,...change}));
}
for(const effect of invalid)assert.equal(await host.acceptsGrantee(effect),false);
console.log('Refused',invalid.length,'malformed or out-of-scope grants');
assert.equal(runtimeReview(bundle).bundleSha256,sha(raw));
const changes=[
 {keyBytes:31},{subjectPattern:'.*'},{legacyClaimsEnabled:2},{legacyClaimsEnabled:true},
 {grants:{wildcard:'all'}},{grants:{anySubject:'reader'}},{grants:{streamPrefix:'/'}},
 {grants:{excludedSegment:'/none/'}},{grants:{namespaceBoundary:''}},
 {grants:{identityUrl:'https://other.example/graphql'}},{grants:{identityQuery:'{ other }'}},
 {unknown:1}
];
const native=[];
for(const portable of [false,true]){
 for(const change of changes){
   const altered={...source,runtime:{...source.runtime,directory:{...policy,...change,grants:{...grants,...change.grants}}}};
   const modified=new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(altered))});
   const send=await boot(host,wasmBytes,modified,portable);
   const reply=await send({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.equal(reply.structuredContent.code,'INVALID_DIRECTORY_POLICY',JSON.stringify(change));
 }
 console.log(portable?'portable':'native',changes.length,'compiler refusals');
 const send=await boot(host,wasmBytes,assets,portable);
 const disable=[{op:'setStreamWildcard',value:0},{op:'setLegacyClaims',value:0}];
 for(const [i,edits] of [[disable[0]],[disable[1]],disable].entries()){
   const {isError,structuredContent:r}=await send({action:'rebuild_workspace',context:{view:'bundle',edits,expectedSource:bundle.manifest.sourceBlake3}});
   assert.ok(!isError,r.code);
   assert.deepEqual(r.checkpoint.operations,edits);
   const bytes=Buffer.from(JSON.stringify(r.bundle));
   if(!portable)native.push(sha(bytes));
   else assert.equal(sha(bytes),native[i]);
   const model=JSON.parse(r.bundle.assets[sourcePath].bodyText).runtime.directory;
   assert.deepEqual(model,{...policy,legacyClaimsEnabled:i===0?1:0,grants:{...grants,wildcard:i===1?'stream':'disabled'}});
   assert.equal(await (await load(r.bundle)).acceptsGrantee(token(claims)),i===1);
   console.log(portable?'portable':'native',i,sha(bytes));
 }
}
