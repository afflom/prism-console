import {combinedModel} from './combined-model.mjs';
import {combinedBrowser,issuerTransport,sharedBrowser} from '../verifier/combined-origin.mjs';
import {effectLedgers} from '../verifier/effect-ledgers.mjs';
// Separate isolated Testnet image. Never substitute this translator for stable.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {images} from '../verifier/publisher-images.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),pack=x=>Buffer.from(JSON.stringify(x));
const builds=[
 ['--combined-browser-bound','combined-browser-bound',combinedBrowser.originOnly,combinedBrowser.projected],
 ['--shared-browser-bound','shared-browser-bound',sharedBrowser.originOnly,sharedBrowser.projected],
 ['--issuer-transport-bound','issuer-transport-bound',issuerTransport.originOnly,issuerTransport.projected],
 ['--combined-bound','combined-bound','33a3b0cb2dd06de5bbd065b3ab9537677de5bf30cf04a8321d1f36679b92baea','ed96eadf29fda6776b4f3e8120fc7b262c7b009cfc6a0bafc7c37d240b9a34f3'],
 ...effectLedgers,
 ['--studio-ownership','studio-ownership','341c2a63c7ca847c9bff7b45439cd1f22f5fa7d89586e8397c0f2fd85dfc01c7','0305ecf7e058ede36374239da387b76aaec7fafdb14e84d2d23d4a40509f1d7d'],
 ['--edge-calls','edge-calls','378ec355e89e3c733bc616e11cfff44bc0ecbb9e707fb81eee28e28298673408','281b14b7f36527ae53a9737c75474b9814e4ae62bd5d2b107a8ac44ee6fb2972'],
 ['--studio','studio','f26824e38bf3c93f53a46a09d0e4d5bba84c75a46aed207e62400cfe3c129fa7','433e8309da1c320265002606b6fb496717f14c7e93772fe8032abb9d8a9e4706'],
 ['--studio-owned','studio-owned','784e60c946690b87c1471dc952fac5c7b7dfcde9632807ef63bc297c94b4a6d2','6fc8df340d263315602d705caa52de1ba2618f455c1f6cd355df10cd88ad0bbe'],
 ['--studio-review','studio-review','4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc','574b3a3e86670c20c8a132b7dc3a34cd826d56224df8d4ae915dddb9759d8660']
];
const options=process.argv.slice(2),custom=options.includes('--model');
if(custom){
 assert.equal(options.length,7);
 assert.equal(options[0],'--combined-browser-bound');
 assert.equal(options[2],'--model');
}
const model=custom?combinedModel(options[3],options[4]):null;
const choices=builds.filter(([flag])=>process.argv.includes(flag));
assert.ok(choices.length<=1);
const [flag,label,input,output]=choices[0]??[null,'testnet',images.view[1],images.testnet[1]];
const raw=readFileSync(flag?process.argv[process.argv.indexOf(flag)+1]:'build/publisher-combined-view.json');
assert.equal(sha(raw),custom?options[5]:input);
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
const dispatched=flag==='--combined-browser-bound';
const effect='async function execEffect(';
// Cache reads, writes and response invalidations share the same ledger
// boundary. Leave kernel and immutable chunk resolution caches untouched.
for(const method of ['get','set','delete']){
 const original='DATA_CACHE.'+method+'(eff.key';
 replace(original,'workspaceCache(kernelOrAssets).'+method+'(eff.key');
}
if(dispatched){
 // kernelAnswer receives the request as its second argument, not the kernel.
 replace('kernelAnswer(b,g)','kernelAnswer(b,g,e)');
 replace('function kernelAnswer(a,g)','function kernelAnswer(a,g,workspace)');
 for(const original of ['clear()','delete(j)','delete(a.invalidateCacheKey)']){
  replace('DATA_CACHE.'+original,'workspaceCache(workspace).'+original);
 }
}else{
 for(const original of ['clear()','delete(k)','delete(eff.invalidateCacheKey)']){
  replace('DATA_CACHE.'+original,'workspaceCache('+kernelFor('runKernelRequest')+').'+original);
 }
}
assert.ok(!code.includes('DATA_CACHE.'));
replace(effect,readFileSync('src/testnet-ledger.js','utf8')+effect);
// The inline policy controls external HTTP timeouts on newer images.
// Keep the existing retry loop and send Rekor only to the bound ledger.
const timeout='edgeEffectPolicy.fetch.timeoutMs';
const policyFetch='const r = await fetchWithTimeout(eff.url, init, '+timeout+');';
const legacyFetch='const r=await fetchWithTimeout(eff.url,init,15000);';
const policy=code.includes(policyFetch);
assert.notEqual(policy,code.includes(legacyFetch),'Expected a single HTTP effect implementation');
replace(policy?policyFetch:legacyFetch,`const destination=new URL(eff.url);
const r=destination.hostname==='rekor.sigstore.dev'?await workspaceLedger(kernelOrAssets,eff.url,init):await fetchWithTimeout(eff.url,{...init,redirect:'error'},${policy?timeout:'15000'});`);
if(dispatched){
 // Carry the installation into both the recorded and replayed reads.
 assert.equal(code.split('{tape,known,').length,5);
 code=code.replaceAll('{tape,known,','{workspace:f,tape,known,');
 assert.equal(code.split('execEffect(d,null)').length,3);
 code=code.replaceAll('execEffect(d,null)','execEffect(d,null,c.workspace)');
}else{
 replace('const value=await execEffect(eff,null);','const value=await execEffect(eff,null,'+kernelFor('compareIsolated')+');');
}
const [kernel,env,args,err]=dispatched?['c','r','F,n,f','v']:['kernel','env','cidForKernel,request,url','err'];
const entry='return await runKernelRequest({...'+kernel+',publisherDirectory:';
replace(entry,`const isolated={workspaceLedger:${env}?.PRISM_WORKSPACE_LEDGER,ledgerId:${env}?.PRISM_LEDGER_ID};
try{
 const probe=await workspaceLedger(isolated,'https://ledger.invalid/identity',{});
 if(!probe.ok||(await probe.json()).ledgerSha256!==isolated.ledgerId)throw Error();
}catch{return Response.json({error:'WORKSPACE_LEDGER_UNAVAILABLE'},{status:503})}
const response=await runKernelRequest({...${kernel},...isolated,publisherDirectory:`);
replace(`},${args});}catch(${err})`,`},${args});
const headers=new Headers(response.headers);headers.set('x-prism-ledger',isolated.ledgerId);
return new Response(response.body,{status:response.status,statusText:response.statusText,headers});}catch(${err})`);
// A cold isolated installation must never serve the public bootstrap form.
if(dispatched){
 const marker='const w={method:m,reads:readMethod(m),kernel:!!c,';
 replace(marker,"if(!c)return Response.json({error:'TESTNET_NOT_INSTALLED'},{status:503});"+marker);
}else{
 replace('const man=kernel?.manifest;const isDynamic=',"if(!kernel)return Response.json({error:'TESTNET_NOT_INSTALLED'},{status:503});const man=kernel.manifest;const isDynamic=");
}
lib.drivers.edgeHost[3]=code;
if(dispatched||flag==='--shared-browser-bound'||flag==='--combined-bound'||flag==='--issuer-transport-bound'){
 // Keep J-23's exact comparison, changing the origin-dependent operand
 // to the reviewed client identifier before rebuilding the UI.
 const ui=source.models['/artifacts/console-ui-model.json'];
 const checks=ui.userJourneys.find(j=>j.id==='J-23-mcp-oauth-cimd-compliance').probe.checks;
 assert.deepEqual(checks[0],['clientId','equals','https://prism.uor.foundation/oauth/client-metadata.json']);
 const client=source.models['/artifacts/oauth-protocol-model.json'].selfClientMetadata;
 if(custom){
  assert.deepEqual(client,model.client);
  assert.equal(source.runtime.interop.audience,model.peerAudience);
  assert.equal(source.runtime.issuer.discovery.issuer,model.origin);
  assert.equal(source.runtime.issuer.discovery.jwks_uri,model.origin+model.openid.jwksPath);
 }else assert.equal(client.client_id,'https://bridge.test/oauth/client-metadata.json');
 checks[0][2]=client.client_id;
}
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
if(custom)writeFileSync(options[6],bytes,{flag:'wx',mode:0o600});
else{
 assert.equal(sha(bytes),output);
 writeFileSync('build/publisher-'+label+'.json',bytes);
}
console.log(sha(bytes),bytes.length);
