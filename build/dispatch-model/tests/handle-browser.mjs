// Compare the emitted browser functions in Chromium against both guest
// implementations. No key or external account is required.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {chromium} from 'playwright';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {handlePart,marker,verifyHandleBrowser} from '../verifier/handle-browser.mjs';
import {fixtureDirectory,loadHost,sourcePath} from './runtime.mjs';
const raw=readFileSync('build/handle-browser.json');
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(sha(raw),'fcbc698585dca99b1952f0257a6666efd80722f675c971a809c5585b90d3cac6');
const image=JSON.parse(raw),script=image.assets['/manager-app.js'].bodyText;
const source=JSON.parse(image.assets[sourcePath].bodyText);
const {drivers}=JSON.parse(image.assets['/artifacts/prism-runtime-library.json'].bodyText);
assert.equal(runtimeReview(image).bundleSha256,sha(raw));
const [policy]=handlePart(source,drivers);
for(const replacement of [[],[marker,marker],[policy]]){
 const controller=drivers.controller.flatMap(p=>p===marker?replacement:[p]);
 assert.throws(()=>handlePart(source,{...drivers,controller}),/Missing or repeated handle projection/);
}
for(const mutate of [
 s=>s['compiler.controller'].output.bindings.find(([name])=>name==='handleRules')[1].max=32,
 s=>s['account.handle'].output.$branch[0].$not.$all[1].$atLeast[1]=1,
 s=>s['syntax.handleCharacters'].output.classes.allowed+='_'
]){
 const changed=structuredClone(source);
 mutate(changed.runtime.services);
 assert.throws(()=>handlePart(changed,drivers),/Changed handle/);
}
for(const [name,from,to] of [
 ['normalizeHandleLocal',".startsWith('@')",".startsWith('#')"],
 ['isValidHandleLocal','p.reserved.includes(handle)','false'],
 ['checkHandleLive','a.handle===v.handle','true'],
 ['enrollNewUserAccount','!j?.valid||!j?.available','false']
]){
 const owner=parse(script,{ecmaVersion:'latest',sourceType:'module'}).body.find(n=>n.id?.name===name);
 const body=script.slice(owner.start,owner.end);
 assert.ok(body.includes(from),name);
 const altered=script.slice(0,owner.start)+body.replace(from,to)+script.slice(owner.end);
 assert.throws(()=>verifyHandleBrowser(parse(altered,{ecmaVersion:'latest',sourceType:'module'}),altered),new RegExp('Changed handle consumer '+name));
}
const wanted=['normalizeHandleLocal','handlePolicy','isValidHandleLocal','checkHandleLive','enrollNewUserAccount'];
const nodes=parse(script,{ecmaVersion:'latest',sourceType:'module'}).body.filter(n=>wanted.includes(n.id?.name??n.declarations?.[0]?.id?.name));
assert.equal(nodes.length,wanted.length);
const code=nodes.map(n=>script.slice(n.start,n.end)).join('\n');
const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
const kernel=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'test');
kernel.publisherDirectory=fixtureDirectory();
const {runtime}=source;
const cases=['','a','ab','abc','abc123',' aBc ','@ALEX','UOR://ALICE/profile','abc/def',
 '123','3abc','a--b','a--','abc--!','ab#--x','a_1','a.b','äbc','aπ','a🙂','a'.repeat(32),'a'.repeat(33)];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const page=await browser.newPage();
 await page.addScriptTag({content:`
 let calls=0,custody=0,reply;
 function txt(){}
 async function gql(q,vars){
   calls++;
   if(q!=='query($h:String!){checkHandleAvailability(handle:$h)}'||vars.h!==expected)throw Error('Wrong query');
   return {checkHandleAvailability:reply};
 }
 const state={};
 async function loadExistingCustody(){custody++;throw Error('custody reached')}
 let expected;
 ${code}`});
 const reserved=await page.evaluate(()=>handlePolicy.reserved);
 assert.equal(reserved.length,20);
 cases.push(...reserved);
 const url=new URL('/graphql',runtime.interop.audience);
 for(const portable of [false,true]){
   kernel.compiled=portable?{parsed:host.parseWasmPortable(kernel.wasmBytes)}:await host.compileKernel(kernel.wasmBytes);
   for(const h of cases){
     const request=new Request(url,{method:'POST',headers:{'content-type':'application/json'},
       body:JSON.stringify({query:'query($h:String!){checkHandleAvailability(handle:$h)}',variables:{h}})});
     const response=await host.runKernelRequest(kernel,null,request,url);
     const {data:{checkHandleAvailability:answer}}=await response.json();
     const result=await page.evaluate(async ({h,answer})=>{
       expected=answer.handle;reply=answer;calls=0;
       const local=isValidHandleLocal(h),live=await checkHandleLive(h);
       return {local,live,calls};
     },{h,answer});
     assert.deepEqual(result.local,{handle:answer.handle,ok:answer.valid,reason:answer.valid?'':answer.reason},h);
     assert.equal(result.calls,Number(answer.valid),h);
     assert.equal(result.live.available,answer.available);
   }
   console.log(portable?'portable':'native',cases.length,'handle cases matched');
 }
 const results=await page.evaluate(async()=>{
   const good={handle:'alice',canonicalUri:'uor://alice',valid:true,available:true};
   expected='alice';
   const attempts=[];
   for(const change of [null,{valid:false},{available:1},{handle:'eve'},{canonicalUri:'uor://eve'},{available:false},{}]){
     reply=change&&{...good,...change};custody=0;
     try{await enrollNewUserAccount('alice')}catch{}
     attempts.push(custody);
   }
   return attempts;
 });
 assert.deepEqual(results,[0,0,0,0,0,0,1]);
 console.log('Only a matching availability response reached custody');
}finally{await browser.close()}
