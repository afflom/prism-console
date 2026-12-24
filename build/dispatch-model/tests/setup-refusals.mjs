// Altered functions and altered rules must be refused, on the image itself and
// by the compiler. node tests/setup-refusals.mjs [--combined-paths|--browsing|--browser-probes|--issuer-pages|--issuer-transport|--browsing-order|--journey-readback] [--compiler] [part/of]
// The compiler takes about 35 seconds for each altered rule set on one engine.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {helpers as setupHelpers} from '../verifier/account-setup.mjs';
import {helpers as browsingHelpers,orderDigests} from '../verifier/browsing.mjs';
import {helpers as probeHelpers} from '../verifier/browser-probes.mjs';
import {helpers as issuerHelpers,reviewedIssuerFunctions} from '../verifier/issuer-pages.mjs';
import {helpers as readbackHelpers} from '../verifier/journey-readback.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const joined=process.argv.includes('--issuer-transport'),issuer=joined||process.argv.includes('--issuer-pages'),probes=process.argv.includes('--browser-probes'),readback=process.argv.includes('--journey-readback'),ordered=process.argv.includes('--browsing-order'),browsing=readback||probes||ordered||process.argv.includes('--browsing'),combined=process.argv.includes('--combined-paths');
// Three of the names hold a single value.
const helpers=readback?readbackHelpers.filter(([name])=>!['accountPage','stageObservation','handoffActions'].includes(name)):probes?probeHelpers:ordered?[...Object.entries(orderDigests),...browsingHelpers.filter(([name])=>!orderDigests[name])]:browsing?browsingHelpers:setupHelpers,clone=structuredClone;
const raw=readFileSync(readback?'build/journey-readback.json':joined?'build/issuer-transport.json':issuer?'build/issuer-pages.json':probes?'build/browser-probes.json':ordered?'build/browsing-order.json':browsing?'build/browsing.json':combined?'build/combined-paths.json':'build/account-setup.json');
if(combined)assert.equal(createHash('sha256').update(raw).digest('hex'),'352aa7f31b7ddfb61dbd8fbfa22680b70b646aa9e228a2c2a1080f0e8bf225c8');
const image=JSON.parse(raw);
const shard=process.argv.slice(2).filter(arg=>!arg.startsWith('--'));
assert.ok(shard.length<=1);
const [part,of]=(shard[0]??'0/1').split('/').map(Number);
assert.ok(Number.isSafeInteger(part)&&Number.isSafeInteger(of)&&part>=0&&part<of&&of<=5);
if(!process.argv.includes('--compiler')){
 runtimeReview(image);
 const own=issuer?{'/artifacts/edge-translator-shim.js':[...issuerHelpers,...reviewedIssuerFunctions].map(([name])=>name)}:browsing?{'/manager-app.js':helpers.map(([name])=>name)}:{'/manager-app.js':[...helpers.map(([name])=>name),'runCrossOsUserInteropCheck','identityReceipt','identityFacts','spelled','elsewhere','peerAddress'],
  '/artifacts/edge-translator-shim.js':['exchangeFacts','spelled','elsewhere','projectionActor','projectionRequest','projectionBytes','peerAddress','directoryValue']};
 const library='/artifacts/prism-runtime-library.json',parsed=JSON.parse(image.assets[library].bodyText);
 function rewrite(path,around,insert){
  const lib=clone(parsed),parts=lib.drivers[path==='/manager-app.js'?'controller':'edgeHost'],hits=parts.flatMap((p,i)=>typeof p==='string'&&p.includes(around)?[i]:[]);
  assert.equal(hits.length,1,around);parts[hits[0]]=parts[hits[0]].replace(around,()=>around.slice(0,20)+insert+around.slice(20));return JSON.stringify(lib);
 }
 let refused=0;const reasons={};
 for(const [path,names] of Object.entries(own)){
  const text=image.assets[path].bodyText,tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
  for(const [i,name] of names.entries()){
   if(i%of!==part)continue;
   const node=tree.body.find(n=>n.id?.name===name||n.declarations?.[0].id.name===name),at=(node.body??node.declarations[0].init).start+1,insert=node.body?'0;':'extra:0,';
   // The same change on the page and in the library, so that only the pin can notice.
   const around=text.slice(at-20,at+30);
   const changed={...image,assets:{...image.assets,[path]:{...image.assets[path],bodyText:text.slice(0,at)+insert+text.slice(at)},[library]:{...image.assets[library],bodyText:rewrite(path,around,insert)}}};
   try{runtimeReview(changed);assert.fail('Accepted a changed '+name)}catch(e){const why=e.message.split('\n')[0];assert.match(why,/^Changed/,name+': '+why);reasons[why.replace(/ \w+$/,'')]=(reasons[why.replace(/ \w+$/,'')]??0)+1;refused++}
  }
 }
 // A rule that is changed in the source and on the page together.
 const text=image.assets[sourcePath].bodyText;
 for(const [section,from,to] of part?[]:readback?[['journeyReadback','"is reply.enrolled true"','"present reply"'],['journeyReadback','"cacheMs":3000','"cacheMs":2000']]:issuer?[['issuer','"loopback":["localhost"','"loopback":["example.test"'],['issuer','"minBits":2048','"minBits":1024'],['issuer',"default-src 'none'; connect-src 'self'; frame","default-src 'none'; connect-src *; frame"]]:probes?[['browserProbes','"is allPassed true"','"present total"'],['browserProbes','"id":"defect-probe"','"id":"other-probe"']]:ordered?[['browsing','"is reply.verified true"','"present reply"'],['browsing','"emission","body","model","receipt"','"body","model"'],['browsing','"starts","https://"','"starts","ftp://"']]:browsing?[['browsing','"is reply.verified true"','"present reply"'],['browsing','"list":12','"list":13']]:[['accountSetup','"is unissued false"','"is unissued true"'],['interop','"requestBytes":96','"requestBytes":97'],['interop','"same k hash",','']]){
  assert.equal(text.split(from).length,2,from);
  const target=issuer?'/artifacts/edge-translator-shim.js':'/manager-app.js',page=image.assets[target].bodyText;assert.equal(page.split(from).length,2,from);
  const both=clone(image);both.assets[sourcePath].bodyText=text.replace(from,to);both.assets[target].bodyText=page.replace(from,to);
  assert.throws(()=>runtimeReview(both),/Unreviewed|Changed|Wrong/,section);refused++;
 }
 console.log(refused,'altered functions and rules refused',reasons);
}else{
 const host=await loadHost(image.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture');
 let tried=0;
 for(const [i,[code,edit]] of (readback?[['BAD_CONTROLLER_PROJECTION',r=>r.journeyReadback.rules.receipt.pop()],['BAD_CONTROLLER_PROJECTION',r=>r.journeyReadback.requests.post.credentials='include']]:issuer?[['INVALID_ISSUER_POLICY',r=>r.issuer.algorithms.RS256.minBits=1024],['INVALID_ISSUER_POLICY',r=>r.issuer.grants.maxBody++],['INVALID_ISSUER_POLICY',r=>r.issuer.pages.consent.policy='default-src *']]:probes?[['BAD_CONTROLLER_PROJECTION',r=>r.browserProbes.requests.read.credentials='include']]:ordered?[['BAD_CONTROLLER_PROJECTION',r=>r.browsing.flows.check.splice(5,1)],['BAD_CONTROLLER_PROJECTION',r=>r.browsing.sources.push(['starts','javascript:'])]]:browsing?[['BAD_CONTROLLER_PROJECTION',r=>r.browsing.steps.receipt.pop()]]:[
  ['BAD_CONTROLLER_PROJECTION',r=>r.accountSetup.steps.receipt.pop()],['BAD_CONTROLLER_PROJECTION',r=>r.accountSetup.role='owner'],
  ['INVALID_INTEROP_POLICY',r=>r.interop.decisions.statement.pop()],['INVALID_INTEROP_POLICY',r=>r.interop.exchange.keyBytes=16],['INVALID_INTEROP_POLICY',r=>r.interop.audience='https://example.invalid']
 ]).entries()){
  if(i%of!==part)continue;tried++;
  const source=JSON.parse(image.assets[sourcePath].bodyText);edit(source.runtime);
  const changed=new Map(assets);changed.set(sourcePath,{body:Buffer.from(JSON.stringify(source))});
  for(const portable of [false,true]){
   const r=await (await boot(host,wasmBytes,changed,portable))({action:'rebuild_workspace',context:{view:'bundle'}});
   assert.ok(r.isError,code);assert.equal(r.structuredContent.code,code);
  }
 }
 console.log(tried,'altered rule sets refused by the compiler on both engines');
}
