// Separate isolated Testnet image. Never substitute this translator for stable.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {images} from '../verifier/publisher-images.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),pack=x=>Buffer.from(JSON.stringify(x));
const owned=process.argv.includes('--studio-owned');
const studio=process.argv.indexOf(owned?'--studio-owned':'--studio');
const raw=readFileSync(studio>0?process.argv[studio+1]:'build/publisher-combined-view.json');
assert.equal(sha(raw),owned?'784e60c946690b87c1471dc952fac5c7b7dfcde9632807ef63bc297c94b4a6d2':studio>0?'f26824e38bf3c93f53a46a09d0e4d5bba84c75a46aed207e62400cfe3c129fa7':images.view[1]);
const image=JSON.parse(raw),library='/artifacts/prism-runtime-library.json',edge='/artifacts/edge-translator-shim.js';
const host=await loadHost(image.assets[edge].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(image.assets[p].bodyText));
let code=lib.drivers.edgeHost[3];
function replace(before,after){
 assert.equal(code.split(before).length,2,before);
 code=code.replace(before,()=>after);
}
// Both operations take the kernel as their first argument. Bind by
// the declared parameter even when local names have been compacted.
const tree=parse(image.assets[edge].bodyText,{ecmaVersion:'latest',sourceType:'module'});
function kernelFor(name){
 const matches=tree.body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name===name);
 assert.equal(matches.length,1);
 const parameter=matches[0].params[0];
 assert.equal(parameter.type,'Identifier');
 return parameter.name;
}
const effect='async function execEffect(';
// Cache reads, writes and response invalidations share the same ledger
// boundary. Leave kernel and immutable chunk resolution caches untouched.
for(const method of ['get','set','delete']){
 const original='DATA_CACHE.'+method+'(eff.key';
 replace(original,'workspaceCache(kernelOrAssets).'+method+'(eff.key');
}
for(const original of ['clear()','delete(k)','delete(eff.invalidateCacheKey)']){
 replace('DATA_CACHE.'+original,'workspaceCache('+kernelFor('runKernelRequest')+').'+original);
}
assert.ok(!code.includes('DATA_CACHE.'));
replace(effect,readFileSync('src/testnet-ledger.js','utf8')+effect);
replace('const r=await fetchWithTimeout(eff.url,init,15000);',`const destination=new URL(eff.url);
const r=destination.hostname==='rekor.sigstore.dev'?await workspaceLedger(kernelOrAssets,eff.url,init):await fetchWithTimeout(eff.url,{...init,redirect:'error'},15000);`);
replace('const value=await execEffect(eff,null);','const value=await execEffect(eff,null,'+kernelFor('compareIsolated')+');');
const entry='return await runKernelRequest({...kernel,publisherDirectory:';
replace(entry,`const isolated={workspaceLedger:env?.PRISM_WORKSPACE_LEDGER,ledgerId:env?.PRISM_LEDGER_ID};
try{
 const probe=await workspaceLedger(isolated,'https://ledger.invalid/identity',{});
 if(!probe.ok||(await probe.json()).ledgerSha256!==isolated.ledgerId)throw Error();
}catch{return Response.json({error:'WORKSPACE_LEDGER_UNAVAILABLE'},{status:503})}
const response=await runKernelRequest({...kernel,...isolated,publisherDirectory:`);
replace('},cidForKernel,request,url);}catch(err)',`},cidForKernel,request,url);
const headers=new Headers(response.headers);headers.set('x-prism-ledger',isolated.ledgerId);
return new Response(response.body,{status:response.status,statusText:response.statusText,headers});}catch(err)`);
// The public bootstrap form posts directly to the public log. A cold
// isolated installation must recover through the operator's signed resolver.
replace('const man=kernel?.manifest;const isDynamic=',"if(!kernel)return Response.json({error:'TESTNET_NOT_INSTALLED'},{status:503});const man=kernel.manifest;const isDynamic=");
lib.drivers.edgeHost[3]=code;
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const call=await boot(host,wasmBytes,assets);
const r=await call({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!r.isError,r.structuredContent.code);
assert.equal(r.structuredContent.releaseReady,false);
const child=r.structuredContent.bundle;
assert.equal(child.wasmBase64,image.wasmBase64);
parse(child.assets[edge].bodyText,{ecmaVersion:'latest',sourceType:'module'});
const bytes=pack(child);
assert.ok(bytes.length<8388608);
if(studio<0)assert.equal(sha(bytes),images.testnet[1]);
if(owned)assert.equal(sha(bytes),'6fc8df340d263315602d705caa52de1ba2618f455c1f6cd355df10cd88ad0bbe');
writeFileSync(owned?'build/publisher-studio-owned.json':studio>0?'build/publisher-studio.json':'build/publisher-testnet.json',bytes);
console.log(sha(bytes),bytes.length);
