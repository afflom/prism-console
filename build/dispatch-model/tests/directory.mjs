import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {loadHost,fixtureDirectory,sourcePath,boot} from './runtime.mjs';
import './fixtures.mjs';
const raw=fs.readFileSync('build/bundle.json');
const bundle=JSON.parse(raw);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {DNS_CACHE,KERNEL_CACHE};');
const kernel=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'test');
const portable=process.argv.includes('--portable');
kernel.compiled=portable?{parsed:host.parseWasmPortable(kernel.wasmBytes)}:await host.compileKernel(kernel.wasmBytes);
const subject='uor://review-fixture';
const {privateKey,publicKey}=crypto.generateKeyPairSync('ed25519');
const key=publicKey.export({format:'jwk'}).x;
const cert={subject,publicKey:{raw:key},role:'maintainer',attestedClaims:[{issuer:'https://accounts.google.com',subject:'fixture@example.invalid'}]};
const valid=fixtureDirectory(cert);
function bearer(sub=subject){
 const message='uor1.'+Buffer.from(JSON.stringify({sub,publicKeyRaw:key,iat:Math.floor(Date.now()/1000),role:'maintainer'})).toString('base64url');
 return 'Bearer '+message+'.'+crypto.sign(null,Buffer.from(message),privateKey).toString('base64url');
}
const request=async(publisherDirectory,authorization,tool)=>{
 const url=new URL('https://prism.uor.foundation/'+(tool?'mcp':'graphql'));
 const req=new Request(url,{method:'POST',headers:{'content-type':'application/json',...(authorization?{authorization}:{})},
   body:JSON.stringify(tool?{jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'prism_compile',arguments:{action:'rebuild_workspace',context:tool}}}:{query:'{ whoAmI }'})});
 const response=await host.runKernelRequest({...kernel,publisherDirectory},null,req,url);
 return [response.status,await response.json()];
};
const cases={missing:undefined,malformed:'{',publisher:{...valid,publisher:'uor://elsewhere'},issuer:fixtureDirectory({...cert,issuer:'uor://unknown'}),
 duplicate:fixtureDirectory(cert,cert),unknown:fixtureDirectory(),revoked:fixtureDirectory({...cert,revoked:true}),
 contributor:fixtureDirectory({...cert,role:'contributor'}),maintainer:JSON.stringify(valid),mismatch:valid};
const results={};
const poison={body:Buffer.from(JSON.stringify(valid)),contentType:'application/json'};
kernel.assets.set('/proposals.json',poison);
for(const [name,publisher] of Object.entries(cases)){
 const [status,r]=await request(publisher,name==='mismatch'?bearer('uor://wrong'):bearer());
 const id=r.data?.whoAmI;
 if(id?.authenticated)assert.equal(id.uri,subject);
 results[name]=[status,id?.authenticated??null,id?.isMaintainer??null,id?.role??null];
}
const unavailable=[503,null,null,null],denied=[200,false,false,'anonymous'];
const privileged=[200,true,true,'maintainer'];
assert.deepEqual(results,{missing:unavailable,malformed:unavailable,publisher:unavailable,issuer:unavailable,duplicate:unavailable,unknown:denied,revoked:denied,contributor:[200,true,false,'contributor'],maintainer:privileged,mismatch:privileged});
const routes=[],rebuilds=[];
for(const [role,publisher,token] of [['anonymous',valid,undefined],['contributor',cases.contributor,bearer()],['maintainer',valid,bearer()]]){
 const url=new URL('https://prism.uor.foundation/proposals.json');
 const response=await host.runKernelRequest({...kernel,publisherDirectory:publisher},null,new Request(url,{headers:token?{authorization:token}:{}}),url);
 const body=await response.text();
 assert.ok(!body.includes(key)&&!body.includes('fixture@example.invalid'));
 assert.equal(response.headers.get('cache-control'),'no-store');
 assert.equal(response.status,401);
 routes.push([role,response.status]);
}
for(const [publisher,token] of [[undefined,undefined],[valid,undefined],[valid,bearer()]]){
 const [status,response]=await request(publisher,token,{view:'bundle'});
 const rebuilt=JSON.stringify(response.result?.structuredContent?.bundle);
 assert.equal(status,200);
 assert.ok(rebuilt===raw.toString());
 assert.ok(!rebuilt.includes(key)&&!rebuilt.includes('fixture@example.invalid'));
 rebuilds.push(crypto.createHash('sha256').update(rebuilt).digest('hex'));
}
const rejected=[];
for(const mutate of [
 w=>w.models['/proposals.json']=valid,
 w=>w.models['/mcp-manifest.json'].nested=valid,
 w=>w.runtime.directory.publisher='uor://unrecognized'
]){
 const model=JSON.parse(bundle.assets[sourcePath].bodyText);
 mutate(model);
 const assets=new Map(kernel.assets);
 assets.set(sourcePath,{...assets.get(sourcePath),body:Buffer.from(JSON.stringify(model))});
 const call=await boot(host,kernel.wasmBytes,assets,portable);
 const r=await call({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(r.isError);
 rejected.push(r.structuredContent.code);
}
assert.deepEqual(rejected,['PRIVATE_DIRECTORY_IN_BUILD','PRIVATE_DIRECTORY_IN_BUILD','INVALID_DIRECTORY_POLICY']);
// Exercise the exported worker entry point with only name resolution and
// the verified kernel supplied through their existing cache interfaces.
host.DNS_CACHE.set('prism.uor.foundation',{at:Date.now(),ipns:'fixture'});
host.KERNEL_CACHE.set('fixture',{at:Date.now(),val:{...kernel,manifest:bundle.manifest}});
const edgeBindings=[];
for(const binding of [valid,undefined,cases.contributor,cases.revoked]){
 const req=new Request('https://prism.uor.foundation/graphql',{method:'POST',
   headers:{authorization:bearer(),'content-type':'application/json','PRISM_DIRECTORY':JSON.stringify(valid)},
   body:JSON.stringify({query:'{ whoAmI }'})});
 const response=await host.default.fetch(req,{PRISM_DIRECTORY:binding});
 const data=await response.json();
 edgeBindings.push([response.status,data.data?.whoAmI?.role??null]);
}
assert.deepEqual(edgeBindings,[[200,'maintainer'],[503,null],[200,'contributor'],[200,'anonymous']]);
const report={edgeBindings,bundleSha256:crypto.createHash('sha256').update(raw).digest('hex'),scope:'isolated',results,routes,rebuilds,rejected};
fs.writeFileSync('build/directory-report.json',JSON.stringify(report,null,2)+'\n');
console.log('Private directory roles, revocation, poisoned static asset, anonymous and signed rebuilds verified');
