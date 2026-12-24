// Feed actual anonymous MCP replies and deliberately changed copies to
// the reader emitted by Prism. No network or provider credentials.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import './fixtures.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const ui='/artifacts/console-ui-model.json',browser='/manager-app.js',snapshot='/mcp-snapshot.json';
const read=(file,pin)=>{
 const bytes=readFileSync('build/'+file+'.json');
 assert.equal(sha(bytes),pin);
 const bundle=JSON.parse(bytes),text=bundle.assets[browser].bodyText;
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const code=['canonJsonStr','browserSamples','evaluateBrowserProbe'].map(name=>{
   const n=tree.body.find(x=>x.id?.name===name);
   return text.slice(n.start,n.end);
 }).join('\n');
 const make=new Function('fetch','state',code+'\nreturn {browserSamples,evaluateBrowserProbe}');
 const model=JSON.parse(bundle.assets[ui].bodyText);
 const probe=model.userJourneys.find(j=>j.id.startsWith('J-28-'));
 return {bundle,model,probe,make};
};
const integrated=process.argv[2]==='--issuer-browser-checks';
assert.equal(process.argv.length,integrated?3:2);
const old=integrated?read('issuer-registration','d119b88375a4621b1b078d1a2154fb44acb9e9c80c495f823471eed1d3c90f56'):read('assistant-registration','fa54bf64519aa05e8b8da02f3f96afeeff6dd18fb6952ad5df5052d95fe7c0dc');
const current=integrated?read('issuer-browser-checks','5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757'):read('browser-checks','e57a85288b203d10ac9c9925b7ec60c2684595d33040efce5846fafdefc47009');
const {bundle,model,make}=current;
const library='/artifacts/prism-runtime-library.json';
const doc=(image,path)=>JSON.parse(image.bundle.assets[path].bodyText);
const priorSource=doc(old,sourcePath),nextSource=doc(current,sourcePath);
priorSource.models[ui].browserMeasurements=model.browserMeasurements;
priorSource.library=nextSource.library;
assert.ok(JSON.stringify(nextSource)===JSON.stringify(priorSource),'Unexpected source change');
// Compare the whole library outside the one reader. Check the reader
// separately against its digest and exercise it below.
function outside(image){
 const lib=doc(image,library),parts=lib.drivers.controller;
 const at=parts.findIndex(x=>typeof x==='string'&&x.includes('function browserSamples('));
 const start=parts[at].indexOf('function browserSamples('),end=parts[at].indexOf('function evaluateBrowserProbe(');
 assert.ok(start>=0&&end>start);
 parts[at]=parts[at].slice(0,start)+parts[at].slice(end);
 return JSON.stringify(lib);
}
assert.ok(outside(current)===outside(old),'Unexpected library change');
assert.ok(bundle.wasmBase64===old.bundle.wasmBase64);
assert.ok(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText===old.bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
assert.deepEqual(model.userJourneys,old.model.userJourneys);
assert.deepEqual(model.browserMeasurements,{...old.model.browserMeasurements,
 versions:JSON.parse(readFileSync('models/summary-measurement.json'))});
const expected=JSON.parse(bundle.assets[snapshot].bodyText).prismSummaries;
assert.ok(expected.length>0);
async function execute(image,body,rows=expected,status=200){
 const calls=[];
 const fetch=async(path,init)=>{
   calls.push(path);
   assert.equal(init.credentials,'omit');
   if(path===snapshot){
     assert.equal(init.cache,'no-store');
     return Response.json({prismSummaries:rows});
   }
   assert.equal(path,'/mcp');
   const req=JSON.parse(init.body);
   assert.deepEqual(req.params,{name:'execute_graphql',arguments:{query:'query { prismSummaries }'}});
   return new Response(body,{status});
 };
 const {browserSamples,evaluateBrowserProbe}=image.make(fetch);
 const values=await browserSamples(image.model,{}).versions();
 assert.deepEqual(calls,image===old?['/mcp']:['/mcp',snapshot]);
 const result=evaluateBrowserProbe(image.probe,values,id=>id==='acct-oidc-link-btn');
 assert.equal(result.pass,values.clean);
 assert.deepEqual(result.evidence.rejected,result.pass?[]:['clean']);
 return result.pass;
}
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
for(const portable of [false,true]){
 const send=await boot(host,wasmBytes,assets,portable);
 const result=await send({query:'query { prismSummaries }'},'execute_graphql');
 const rows=result.structuredContent.data.prismSummaries;
 assert.equal(canonical(rows),canonical(expected));
 const envelope={jsonrpc:'2.0',id:103,result},body=JSON.stringify(envelope);
 assert.equal(await execute(current,body),true);
 const stale=structuredClone(envelope);
 stale.result.structuredContent.data.prismSummaries[0].version='1.34.0';
 const legacy=JSON.stringify(stale),changed=stale.result.structuredContent.data.prismSummaries;
 assert.equal(await execute(old,legacy),true,'original false pass');
 const bad=[
   [legacy,changed],[legacy.replaceAll('1.34.0','1.34.\\u0030'),changed],
   [body,expected.slice(1)],[body,[],200],[body,null],[body,expected,503],
   [JSON.stringify({...envelope,error:{code:-32603}})],
   [JSON.stringify({result:{...result,isError:true}})],
   [JSON.stringify({result:{structuredContent:{data:{prismSummaries:rows},errors:[{}]}}})],
   [JSON.stringify({result:{structuredContent:{data:{prismSummaries:[]}}}}),[]],
   [JSON.stringify({result:{structuredContent:{data:{prismSummaries:{}}}}}),{}],
   ['{"result":{}}'],['{}']
 ];
 for(const [i,params] of bad.entries())assert.equal(await execute(current,...params),false,'summary case '+i);
 await assert.rejects(execute(current,'{'),SyntaxError);
 console.log(portable?'portable':'native',rows.length,'summaries,',bad.length,'negative replies and malformed JSON');
}
// Exercise the evaluator without granting the model any additional ports.
async function project(expression,values){
 const reader=make(()=>assert.fail('unexpected I/O'),{installedPrisms:values});
 return (await reader.browserSamples({browserMeasurements:{probe:['installed',{answer:expression}]}},{}).probe()).answer;
}
for(let n=2;n<=10;n++){
 const keys=Array.from({length:n},(_,i)=>String(i));
 for(let bad=-1;bad<n;bad++){
   const values=keys.map((_,i)=>i!==bad);
   assert.equal(await project(['and',...keys],values),bad===-1);
 }
}
for(const expr of [['and'],['and','value'],['bool','value','extra'],['same','value'],['eq','value',1,2]])
 await assert.rejects(project(expr,{}),/operands/);
assert.equal(await project(['same','missing','alsoMissing'],{}),false);
assert.equal(await project(['same','expected','observed'],{expected:0,observed:0}),true);

// Alter the library and served script in concert, preserving callback count.
for(const image of [old,current]){
 const report=runtimeReview(image.bundle);
 assert.equal(report.decisions.modelTargets.find(r=>r.entry==='browserSamples').library,56);
}
const withText=(asset,bodyText)=>({...bundle.assets[asset],bodyText});
for(const name of ['browserSamples','evaluateBrowserProbe','intentFaults','applyIntentFaults','runInPrismTestnet']){
 const lib=JSON.parse(bundle.assets[library].bodyText),parts=lib.drivers.controller;
 const head='function '+name+'(',change=text=>text.replace(head,head+'extra,');
 const at=parts.findIndex(s=>typeof s==='string'&&s.includes(head));
 assert.ok(at>=0);
 parts[at]=change(parts[at]);
 const bad={...bundle,assets:{...bundle.assets,[browser]:withText(browser,change(bundle.assets[browser].bodyText)),[library]:withText(library,JSON.stringify(lib))}};
 assert.throws(()=>runtimeReview(bad),new RegExp('Changed Testnet helper '+name),name);
}
const source=JSON.parse(bundle.assets[sourcePath].bodyText);
const altered=structuredClone(model);
altered.browserMeasurements.versions[1].clean.pop();
source.models[ui].browserMeasurements=altered.browserMeasurements;
const replaced={...bundle,assets:{...bundle.assets,[ui]:withText(ui,JSON.stringify(altered)),[sourcePath]:withText(sourcePath,JSON.stringify(source))}};
assert.throws(()=>runtimeReview(replaced),/Unreviewed browser measurements/);
console.log('Rejected five paired function changes and an altered projection');
