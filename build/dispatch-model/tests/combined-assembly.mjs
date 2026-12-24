// Assemble the combined image from the reviewed Studio rules, without its
// kernel, its compiler or any receipt. Name one part to run it alone:
//  --combined-browser  check the 72effce9 parent and its refusals
//  --shared-browser   select 51a56416 instead of e78f20a3
//  --parent    the selected parent, all 42 assets
//  --origin    the same at bridge.test, then with the isolated ledger adapter
//  --draft-1, --draft-2   the two operator edits on that installation
//  --refusals  altered rules, rows and names
//  --base FILE compare every rule with the reviewed image 0305ecf7
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import records from '../models/compiler-release-lineage.json' with {type:'json'};
import {replaceWidth,checkpointWidth} from './chunk-policy-authoring.mjs';
import {assembleOriginKernel,verifyInstalledOrigin,verifyFormDistribution,verifyOriginDistribution} from '../verifier/form-release.mjs';
import {readOriginModel} from '../verifier/modeled-origin.mjs';
import {reviewedRule,restoreNames,combinedImage as issuerImage,sharedImage,ownedImage,checkCompactServices} from '../verifier/compact-image.mjs';
import {browserParent,browserRules,baseRules,changedRules as issuerRules,sharedRules,restoreCombined as restoreImage} from '../verifier/combined-image.mjs';
import {callsPresence,presence,restore} from '../verifier/combined-names.mjs';
import {digest} from '../verifier/lowering.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const asset=(b,n)=>JSON.parse(b.assets['/artifacts/prism-'+n+'.json'].bodyText);
const shared=process.argv[2]==='--shared-browser';
const browser=process.argv[2]==='--combined-browser';
const combinedImage=browser?browserParent:shared?sharedImage:issuerImage;
const changedRules=browser?browserRules:shared?sharedRules:issuerRules;
const restoreCombined=(rules,rows,before)=>restoreImage(rules,rows,before,combinedImage);
const args=process.argv.slice(shared||browser?3:2);
const checks=['--parent','--refusals'];
if(browser)assert.ok(args.every(x=>checks.includes(x)||x==='--draft-2'),'Only the combined parent and four-edit draft have been reviewed');
const on=name=>args.length?args.includes(name):!browser||checks.includes(name);
const known=['--parent','--origin','--draft-1','--draft-2','--refusals','--base'],basePath=args[args.indexOf('--base')+1];
assert.ok(args.every(x=>known.includes(x)||args.includes('--base')&&x===basePath),'Unknown part');
const seed=readFileSync(browser?'build/combined-browser.json':shared?'build/shared-browser.json':'build/issuer-transport.json');
assert.equal(sha(seed),combinedImage);
const image=JSON.parse(seed),source=()=>asset(image,'workspace-source'),library=()=>asset(image,'runtime-library');
const kernel=browser?'fbef8f3377b504e197f3dbee73d3f04a6fd1c7a0bbe1f046249055c64f2e486d':shared?'e7c27c75e1f4072b16b7e6d7c374a4f1ada317fc775014a0fba5ccd7c3b21c52':'b5f190b95c8b1cef5cd5e5dc2752b52354743301725d5596f022105d62f9bf9f';
const pin='4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90',changes=['modeled-replay','separate-issuer'];
const modelBytes=readFileSync('tests/replay-bound-origin.json'),model=readOriginModel(modelBytes,pin,changes);
const first=[records[0],replaceWidth(source().runtime.services['compiler.chunks'])];
const drafts=[first,[...first,records[1],checkpointWidth(first)]];

if(on('--parent')){
 const report=verifyFormDistribution(seed,undefined,[],{bundle:combinedImage,kernel});
 assert.deepEqual([report.functions,report.assets,report.kernel],[832,42,kernel]);
 console.log('parent',report.bundle,report.kernel,report.assets);
}
// The bound installation has its own SQLite adapter, which is reviewed apart.
const installed=(operations,kernel,bundle)=>{
 const image=readFileSync(browser?'build/publisher-combined-browser-bound.json':shared?'build/publisher-shared-browser-bound.json':'build/publisher-issuer-transport-bound.json');
 const review=(input,subject)=>verifyInstalledOrigin(input,seed,modelBytes,pin,operations,subject,changes);
 const subject={kernel,bundle};
 assert.throws(()=>review(Buffer.concat([image,Buffer.from(' ')]),subject),browser?/No reviewed browser installation/:/Unknown isolated installation/);
 if(browser){
  for(const edits of [[],drafts[0],operations.slice().reverse(),operations.slice(1),operations.concat(operations[0])]){
   assert.throws(()=>verifyInstalledOrigin(image,seed,modelBytes,pin,edits,subject,changes),/Unreviewed browser successor edits/);
   assert.throws(()=>assembleOriginKernel(seed,modelBytes,pin,edits,kernel,changes),/no reviewed base/);
  }
 }
 if(!operations.length)assert.throws(()=>review(image,{kernel,bundle:combinedImage}),/Installation subject differs/);
 const result=review(image,subject);
 assert.equal(result.functions,832+operations.length/2);
 assert.equal(result.assets,42);
 assert.equal(result.bundle,bundle);
 assert.equal(result.kernel,kernel);
 assert.equal(result.recordBindings?.length??0,operations.length/2);
 assert.ok(Number.isSafeInteger(result.transitions));
 return result.bundle;
};
const originKernel=shared?'1ef6c15af64e5a86a74bc95e4dfcb9fd03995c0bb5ceac708cefc0974ae58be8':'e3cd597559ef0e2f8b2c1e73f192c30022eb59907916103d3006e80cd9aaac8d';
if(on('--origin')){
 const bundle=shared?'54f8874a15f21cccdc577811a4ed6652f7938b863472f9e38972ce47e17b1841':'c6a19fc96ca360e2a5276d0a53de9aef9d479cd5e11dca6ddbfcecd1fa734485';
 const report=verifyOriginDistribution(seed,modelBytes,pin,[],{bundle,kernel:originKernel},changes);
 assert.deepEqual([report.base,report.origin,report.assets],[combinedImage,'https://bridge.test',42]);
 console.log('origin',report.bundle,report.kernel,report.assets);
 console.log('installed',installed([],originKernel,shared?'b2414887ea4a2577dd863eb065844b8b6afe5712bb3cfa847da7731fc9a0ebc6':'d5e40d055a6745ce37864b92fa5153b54459ef51deb4f9492848ce4cac774fde'));
}
const expected=browser?[null,[
 'a3b44d5fe05c6786e39264c1f42dc4fd493db9555f81edabf30b41ce65287796',
 'df1b9a928986f343cba6f84d9603a4bdeb7a474c830158a5971143cd4a53b487'
]]:shared?[
 ['92cccfae4845b24f438f86fe469b30cfcfa7ee38e82bf4d22d069ab05f1817ec','6070bec64a3cd97d6197a5ec6201e62b6147bdd7fbe6d2cab6c23b6c565d6af7'],
 ['d2897e12659837b5b7f33a5eb195992b363ef8d2ab4484457ac9712de0593f5c','afcd3f268a6c8c694d352bca1cc234305b9f4484b35d67903c8082235a34132b']
]:[['cc54887ac8cd50427d2672dcfbaaa4124f515045cdded65dce09dff5c564481e','0aab6c70c13bd4883a07ba0777d3b84022bb50b5a5ba372477212f989d062f7c'],
 ['2cd71fc2bdd476e618cc42748c92b33c3f20bb4c1a01d1206c9fc3f79fd39539','e2e594fb723790ed0d6bcaea5b911f4af01d52bad86952b78910ec9f0d6bd830']];
for(const [i,operations] of drafts.entries())if(on('--draft-'+(i+1)))console.log('draft',i+1,installed(operations,...expected[i]),expected[i][0]);

if(on('--refusals')){
 let count=0;
 const refuse=(message,change)=>{
  const src=source(),lib=library();change(src.runtime.services,lib.kernel.functions,src,lib);
  assert.throws(()=>{checkCompactServices(lib.kernel.functions,combinedImage);restoreNames(src,lib.kernel,combinedImage)},message);count++;
 };
 const alone=(message,change)=>{
  const src=source(),rows=library().kernel.functions;change(src.runtime.services,rows);
  assert.throws(()=>restoreCombined(src.runtime.services,rows),message);count++;
 };
 const row=(rows,service)=>rows.find(x=>x.service===service);
 // A rule with a wrong digest, and the same change with a matching digest.
 const names=['admission.evaluate','compiler.rangePlan','ingress.exchange','ledger.head','oauth.authorize',...Object.keys(changedRules)];
 for(const service of names){
  const change=rules=>{const rule=rules[service];rule.output={$branch:[true,rule.output,null]}};
  alone(/Changed rule|Rules differ/,change);
  alone(/Changed rule|Rules differ|local name|path shape/,(rules,rows)=>{change(rules);const r=row(rows,service);if(r.layouts)r.layouts[0]=digest(rules[service])});
 }
 // One small change in each rule that the table reads back. Its reviewed
 // spelling has to differ too, so the digest of all rules cannot match.
 const table=JSON.parse(readFileSync('verifier/combined-names.json')),rules=source().runtime.services;
 for(const [service,entry] of Object.entries(table)){
  const read=()=>digest(restore(rules[service],entry,Object.hasOwn(changedRules,service)).reviewed),before=read(),rule=rules[service];
  let done=false;
  const walk=x=>{
   if(done||!x||typeof x!=='object')return;
   for(const key of Object.keys(x)){
    if(done)return;
    const text=typeof x[key]==='string'&&(Array.isArray(x)?key!=='0':!['$input','as'].includes(key)&&!key.startsWith('$'));
    if(text||typeof x[key]==='number'){x[key]=text?x[key]+'~':x[key]+1;done=true;return}
    walk(x[key]);
   }
  };
  walk(rule.output);if(!done)rule.output={$first:[rule.output]};
  let after;try{after=read()}catch(error){assert.match(error.message,/local name|path shape/)}
  assert.notEqual(after,before,service);count++;
 }
 refuse(/reviewed image/,(rules,rows)=>{rows.splice(700,2,rows[701],rows[700])});
 refuse(/reviewed image|Unexpected final service/,(rules,rows)=>{rows.pop()});
 refuse(/Unexpected final service/,(rules,rows)=>{rows.push(rows.splice(830,1)[0])});
 alone(/Changed text test/,(rules,rows)=>{rules[presence].output={$equal:[{$type:{$input:'value'}},'text']}});
 alone(/Changed text test/,(rules,rows)=>{row(rows,presence).kinds='s'});
 const caller=Object.keys(source().runtime.services).find(k=>callsPresence(source().runtime.services[k]));
 alone(assert.AssertionError,(rules,rows)=>{row(rows,caller).dependencies.pop()});
 const other=library().kernel.functions.find(r=>r.service&&r.dependencies&&!r.dependencies.includes(presence)&&r.service!==presence).service;
 alone(/Undeclared text test/,(rules,rows)=>{row(rows,other).dependencies.push(presence)});
 // An added name that calls a service. The rest of the rule reads the same.
 assert.throws(()=>restore({output:{$let:[['a',{$project:['uri.owner',{$input:'x'}]}],{$input:'a'}]}},{added:[0]}),/An added name calls/);count++;
 // An edit may not touch a rule that has to be read back.
 {const before=source().runtime.services,src=source(),rows=library().kernel.functions,service='ledger.head';
  src.runtime.services[service].output=null;row(rows,service).layouts=[digest(src.runtime.services[service])];
  assert.throws(()=>restoreCombined(src.runtime.services,rows,before),/Unsupported edit/);count++;}
 console.log('refused',count);
 // Another kernel, bundle or history is refused at the end.
 const wrong='0'.repeat(64);
 if(browser){
   for(const service of ['compiler.controller','compiler.edgeHost']){
     const port={service,layouts:[browserRules[service][2]]};
     assert.ok(reviewedRule(port,browserParent));
     assert.ok(!reviewedRule(port,sharedImage)&&!reviewedRule(port,issuerImage));
     assert.ok(!reviewedRule({...port,service:'ledger.head'},browserParent));
   }
   assert.throws(()=>verifyFormDistribution(seed,undefined,[],{bundle:combinedImage,kernel:wrong}),/kernel hash mismatch/);
   assert.throws(()=>verifyFormDistribution(seed,undefined,first,{bundle:combinedImage,kernel}),/Unexpected browser parent edit/);
   assert.throws(()=>verifyInstalledOrigin(seed,seed,modelBytes,pin,[],{bundle:combinedImage,kernel},changes),/No reviewed browser installation/);
   assert.throws(()=>assembleOriginKernel(seed,modelBytes,pin,[],kernel,changes),/no reviewed base/);
 }else assert.throws(()=>assembleOriginKernel(seed,modelBytes,pin,[],kernel,changes),/kernel hash mismatch/);
 assert.throws(()=>verifyFormDistribution(seed,undefined,[],{bundle:wrong,kernel}),/Independent distribution differs/);
 assert.throws(()=>verifyOriginDistribution(Buffer.concat([seed,Buffer.from(' ')]),modelBytes,pin,[],{bundle:wrong,kernel},changes),/no reviewed base/);
}
if(args.includes('--base')){
 const bytes=readFileSync(basePath);assert.equal(sha(bytes),ownedImage);
 const base=JSON.parse(bytes),rows=asset(base,'runtime-library').kernel.functions.filter(r=>r.service),rules=asset(base,'workspace-source').runtime.services;
 assert.equal(digest(rows.map(r=>[r.service,digest(rules[r.service])])),baseRules);
 for(const [service,[prior]] of Object.entries(changedRules))assert.equal(digest(rules[service]),prior);
 const now=source().runtime.services,lib=library(),parent=asset(base,'runtime-library').kernel;
 const {callers}=restoreCombined(now,lib.kernel.functions);
 let same=0,respelled=0;
 const old=source().runtime.services;
 for(const service of Object.keys(rules))if(!Object.hasOwn(changedRules,service)){
  assert.equal(digest(now[service]),digest(rules[service]),service);
  if(digest(old[service])===digest(rules[service]))same++;else respelled++;
 }
 // Apart from the rules, the two kernels differ only in the shared text test.
 const strip=list=>list.filter(r=>r.service!==presence).map(({layouts,...r})=>r);
 assert.deepEqual(strip(lib.kernel.functions),strip(parent.functions));
 const {functions:a,...x}=lib.kernel,{functions:b,...y}=parent;assert.deepEqual(x,y);
 console.log('base',{same,respelled,changed:Object.keys(changedRules).length,added:1,callers:callers.length});
}
