// Bind the existing issuer and peer models per publisher instance. Rebuild
// from the changed driver library through the candidate's own compiler.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),pack=x=>Buffer.from(JSON.stringify(x));
const raw=readFileSync('build/declared-runtime.json');
assert.equal(sha(raw),'b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909');
const image=JSON.parse(raw),library='/artifacts/prism-runtime-library.json',edge='/artifacts/edge-translator-shim.js';
const host=await loadHost(image.assets[edge].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(image.assets[p].bodyText));
// The trusted host supplies discovery next to the verified directory,
// separately from the signed grant. Keep the model default for stable.
const policy=source.runtime.services['oidc.issueClaims'].output.$let[0];
assert.deepEqual(policy,['policy',{$model:'identityIssuer'}]);
policy[1]={$with:[policy[1],{discovery:{$optional:{$get:[{$input:'directory'},'installationDiscovery']}}}]};
const driver=lib.drivers.edgeHost;
replace(3,'f[edgeCalls.exports.claims](a.alloc(d),a.alloc(A))',
 'f[edgeCalls.exports.claims](a.alloc(d),a.alloc({...A,installationDiscovery:ISSUER.discovery}))');
function replace(i,from,to){
 assert.equal(driver[i].split(from).length,2,from);
 driver[i]=driver[i].replace(from,()=>to);
}
const script=image.assets[edge].bodyText;
const tree=parse(script,{ecmaVersion:'latest',sourceType:'module'});
const entry=tree.body.find(n=>n.id?.name==='runKernelRequest');
const url=entry.params[3].name;
const signature=script.slice(entry.start,entry.body.start+1);
const names=tree.body.filter(n=>n.start>=script.indexOf('const PRIVATE_DIRECTORY='))
 .flatMap(n=>n.declarations?.map(d=>d.id.name)??(n.id?[n.id.name]:[]));
assert.ok(names.includes('serveEntry')&&names.includes('releaseModel'));
const fields='{'+names.join(',')+'}';
replace(0,'const PRIVATE_DIRECTORY=',`function publisherHost(installation,DATA_CACHE=new Map()){
const PRIVATE_DIRECTORY=`);
replace(3,';function exchangeFacts(',`;${readFileSync('src/installation-origin.js','utf8')}
function exchangeFacts(`);
replace(3,signature,signature+`if(installation&&${url}.origin!==installation.origin)return new Response(null,{status:403});`);
replace(3,'const r = await fetchWithTimeout(eff.url, init, edgeEffectPolicy.fetch.timeoutMs);',
 `const r=installation&&new URL(eff.url).origin==='https://rekor.sigstore.dev'
 ?await workspaceLedger(installation,eff.url,init)
 :await fetchWithTimeout(eff.url,installation?{...init,redirect:'error'}:init,edgeEffectPolicy.fetch.timeoutMs);`);
const ledger=readFileSync('src/testnet-ledger.js','utf8').split('function workspaceCache(')[0];
const end='export default{fetch:serveEntry};';
replace(3,end,`return ${fields};}
${ledger}
const ${fields}=publisherHost(null,DATA_CACHE);
export {publisherHost};
${end}`);
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const call=await boot(host,wasmBytes,assets);
const result=await call({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,result.structuredContent.code);
assert.equal(result.structuredContent.releaseReady,false);
const child=result.structuredContent.bundle;
assert.notEqual(child.wasmBase64,image.wasmBase64);
parse(child.assets[edge].bodyText,{ecmaVersion:'latest',sourceType:'module'});
const bytes=pack(child);
assert.ok(bytes.length<8388608);
assert.equal(sha(bytes),'f8d4d399fcce4eac50bd287684a39cf401312b4326b91472d85e2d0cc7ad97f6');
writeFileSync('build/common-host.json',bytes);
console.log(sha(bytes),bytes.length);
