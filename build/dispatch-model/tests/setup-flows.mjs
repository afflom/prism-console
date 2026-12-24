// The build with the order of work of account setup, enrolment, linked sign-ins
// and the identity check in the model, against the build before it.
//   node tests/setup-flows.mjs
// The behavior is compared by tests/account-setup.mjs --flows and by
// tests/identity-exchange-review.mjs --parent. Signing and the editor run on the
// same interpreter: tests/signing-journey.mjs and tests/workspace-editor.mjs
// with --setup-flows.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {reviewedSetupFlows} from '../verifier/host-sites.mjs';
import {readerSigningImage} from '../verifier/signing-journey.mjs';
import {compiled as priorGuard} from '../verifier/account-setup.mjs';
import {compiled as guard,setupFlowsImage} from '../verifier/setup-flows.mjs';
import {removed,setupFunctions,setupRules} from '../bootstrap/setup-flows.mjs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),page='/manager-app.js',edge='/artifacts/edge-translator-shim.js',library='/artifacts/prism-runtime-library.json';
const load=(name,digest)=>{const raw=readFileSync('build/'+name+'.json');assert.equal(sha(raw),digest);return JSON.parse(raw)};
const image=load('setup-flows',setupFlowsImage),parent=load('reader-signing',readerSigningImage),source=b=>JSON.parse(b.assets[sourcePath].bodyText);
// The source differs in the rules, in the digest that the compiler checks, and
// in the digest of the library.
{
 const want=source(parent),got=source(image);
 want.runtime.accountSetup=setupRules(want.runtime.accountSetup);
 const checks=want.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.filter(c=>c.$equal?.[1]===priorGuard);
 assert.equal(checks.length,1);checks[0].$equal[1]=guard;
 const differ=[];(function visit(a,b,path){
  if(a===b)return;
  if(a&&b&&typeof a==='object'&&typeof b==='object'){for(const k of new Set([...Object.keys(a),...Object.keys(b)]))visit(a[k],b[k],[...path,k]);return}
  differ.push(path.join('.'));
 })(want,got,[]);
 assert.ok(differ.every(path=>path.includes('prism-runtime-library')||path==='library'||/sha256|blake3|kappa/i.test(path)),differ.join());
 console.log('source differs besides the rules and their guard:',differ);
}
// Only the listed functions and the rules differ in the console.
assert.ok(image.assets[edge].bodyText===parent.assets[edge].bodyText);
const statement=/^[A-Z]\w+Statement\d+$/,read={ecmaVersion:'latest',sourceType:'module'};
const body=b=>new Map(parse(b.assets[page].bodyText,read).body.map(n=>{const d=n.declaration??n;return [d.id?.name??d.declarations?.[0].id.name??n.type+n.start,b.assets[page].bodyText.slice(n.start,n.end)]}));
const before=body(parent),after=body(image),made=setupFunctions(),names=map=>[...map.keys()].filter(name=>!statement.test(name)),loose=map=>[...map].filter(([name])=>statement.test(name)).map(([,text])=>text);
assert.deepEqual(loose(after),loose(before));
assert.deepEqual(names(before).filter(name=>!after.has(name)).sort(),[...removed].sort());
assert.deepEqual(names(after).filter(name=>before.get(name)!==after.get(name)).sort(),['setup',...made.keys()].sort());
for(const [name,text] of made)assert.equal(after.get(name).replace(/^export /,''),text,name);
// Each name in the three plans is a known flow, act or value, and none is idle.
const {workspaceEditor:editor,signingJourney:signing,accountSetup:setup}=source(image).runtime;
const cases=(...from)=>new Set(from.flatMap(name=>[...after.get(name).matchAll(/case"?'?(\w+)'?"?:/g)].map(([,key])=>key))),acts=cases('deskAct','setupAct'),operators=cases('deskValue','setupValue');
for(const [,name] of after.get('deskValue').matchAll(/if\(\w+===["'](\w+)["']\)/g))operators.add(name);
assert.equal(acts.size,cases('deskAct').size+cases('setupAct').size);
const used=new Set(),values=x=>{
 if(Array.isArray(x)){assert.ok(operators.has(x[0]),'Unknown value '+x[0]);used.add(x[0]);if(x[0]!=='these')x.slice(1).forEach(values)}
 else if(x&&typeof x==='object')Object.values(x).forEach(values);
};
for(const plan of [editor,signing,setup]){
 const flows=new Set(Object.keys(plan.flows)),writes=new Set();
 // The editor has flows named ask and handoff. A plan looks for its own flow
 // first, so each name has one meaning in a plan.
 assert.deepEqual([...flows].filter(name=>acts.has(name)).sort(),plan===editor?['ask','handoff']:[]);
 for(const row of Object.values(plan.flows).flat()){
  const [act,...given]=row.do?[row.do].flat():[];
  if(act){assert.ok(flows.has(act)||acts.has(act),'Unknown act '+act);used.add(act);given.forEach(values)}
  for(const name of [row.after,row.caught,row.failed,...row.of??[]].filter(Boolean))assert.ok(flows.has(name),name);
  for(const path of [...Object.keys(row.let??{}),...row.as?[row.as]:[]])if(path.includes('.'))writes.add(path);
  for(const x of [row.each,row.at,row.return,...Object.values(row.let??{})])if(x!==undefined)values(x);
  if(Array.isArray(row.check))row.check.slice(1).forEach(values);
 }
 for(const value of Object.values(plan.values??{})){values(value);JSON.stringify(value,(k,v)=>{if(/^state\.\w+$/.test(k))writes.add(k);return v})}
 assert.deepEqual([...writes].sort(),[...plan.writes].sort());
}
assert.deepEqual([...acts,...operators].filter(name=>!used.has(name)),[],'Unused act or operator');
// Reviews stay where the callback and its function's name are unchanged.
const all=b=>runtimeReview(b).callbacks.modules.flatMap(m=>m.rows.map(row=>[m.path,row])),reviews=b=>all(b).flatMap(([path,row])=>row.callbacks.filter(c=>c.reviewed).map(c=>[path,row.entry,c.name,c.sha256,c.reviewed.category,c.reviewed.owner].join(' ')));
const open=b=>runtimeReview(b).decisions.counts.modelTargetCallbacks,now=reviews(image),old=reviews(parent),lost=old.filter(line=>!now.includes(line));
const added=reviewedSetupFlows.flatMap(([entry,name,h,category,owners])=>owners.map(owner=>[page,entry,name,h,category,owner].join(' ')));
assert.equal(added.length,18);
assert.deepEqual(now.filter(line=>!old.includes(line)).sort(),added.sort());
assert.deepEqual([...new Set(lost.map(line=>line.split(' ').at(-1)))].sort(),['deskRun','identityReceipt','runCrossOsUserInteropCheck']);
// A changed function is refused, also when library and console agree.
const text=image.assets[page].bodyText;let refused=0;
for(const name of made.keys()){
 const n=parse(text,read).body.map(n=>n.declaration??n).find(n=>n.id?.name===name),head=text.slice(n.start,n.body.start+1),lib=JSON.parse(image.assets[library].bodyText),i=lib.drivers.controller.findIndex(p=>typeof p==='string'&&p.includes(head));
 assert.ok(i>=0,name);lib.drivers.controller[i]=lib.drivers.controller[i].replace(head,()=>head+'void 7;');
 assert.throws(()=>runtimeReview({...image,assets:{...image.assets,[page]:{...image.assets[page],bodyText:text.replace(head,()=>head+'void 7;')},[library]:{...image.assets[library],bodyText:JSON.stringify(lib)}}}),undefined,name);refused++;
}
// The compiler refuses other rules, on both engines.
const host=await loadHost(image.assets[edge].bodyText),{assets,wasmBytes}=await host.decodeKernelBundle(image,null,image.manifest.sha256,0,new Set(),'fixture'),codes=[];
for(const portable of [false,true])for(const change of [
 m=>m.steps.active.pop(),m=>{m.rules.own=['present answer.found']},m=>{m.flows.update=m.flows.update.filter(row=>[row.check].flat()[0]!=='receipt')},m=>{m.keys.uses=['sign']},m=>m.writes.push('state.sessionId'),m=>{m.role='owner'}
].slice(0,portable?2:6)){
 const other=source(image);change(other.runtime.accountSetup);
 const r=await (await boot(host,wasmBytes,new Map(assets).set(sourcePath,{body:Buffer.from(JSON.stringify(other))}),portable))({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.equal(r.structuredContent.code,'BAD_CONTROLLER_PROJECTION');codes.push(r.structuredContent.code);
}
console.log(JSON.stringify({gone:removed.length,changed:made.size,flows:Object.keys(setup.flows).length,acts:acts.size,operators:operators.size,reviewsKept:now.length,reviewsBefore:old.length,alteredFunctionsRefused:refused,otherRulesRefused:codes.length,openBefore:open(parent),openNow:open(image)}));
