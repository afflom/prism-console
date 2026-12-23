// The build that joins the stage, namespace, agent, readback and setup changes.
//   node tests/cutover-setup.mjs
// Each statement of its console is, byte for byte, the statement of one of the
// builds that were tested on their own, and its rules are theirs. Needs
// reader-signing, cutover, stage-transition and setup-flows in build/.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {cutoverImage,cutoverSetupImage,readerSigningImage,stageTransitionImage} from '../verifier/signing-journey.mjs';
import {setupFlowsImage} from '../verifier/setup-flows.mjs';
import {sourcePath} from './runtime.mjs';
const page='/manager-app.js',edge='/artifacts/edge-translator-shim.js',names=n=>(n.declaration??n).id?.name??(n.declaration??n).declarations?.[0].id.name;
const load=(name,digest)=>{
 const raw=readFileSync('build/'+name+'.json'),bundle=JSON.parse(raw);
 assert.equal(createHash('sha256').update(raw).digest('hex'),digest,name);
 const text=bundle.assets[page].bodyText,body=parse(text,{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>[names(n)??'',text.slice(n.start,n.end)]);
 return {bundle,body,source:JSON.parse(bundle.assets[sourcePath].bodyText)};
};
const base=load('reader-signing',readerSigningImage),four=load('cutover',cutoverImage),stage=load('stage-transition',stageTransitionImage),setup=load('setup-flows',setupFlowsImage),joined=load('cutover-setup',cutoverSetupImage);
// Apply what each of the three builds changed to the reader-signing console.
const change=(from,to)=>{
 const old=new Map(from.body.filter(([n])=>n)),now=new Map(to.body.filter(([n])=>n));
 return {set:new Map([...now].filter(([n,text])=>old.get(n)!==text)),gone:[...old.keys()].filter(n=>!now.has(n))};
};
const changes={four:change(base,four),stage:change(base,stage),setup:change(base,setup)};
// The stage of the four is the one without the missing-transition fix. Nothing
// else is changed by two of them.
const twice=[...changes.setup.set.keys()].filter(n=>changes.four.set.has(n)||changes.stage.set.has(n));
assert.deepEqual(twice,[]);
assert.deepEqual([...changes.stage.set.keys()].filter(n=>!changes.four.set.has(n)),[]);
const expected=new Map(four.body.filter(([n])=>n));
for(const {set,gone} of [changes.stage,changes.setup]){for(const [n,text] of set)expected.set(n,text);for(const n of gone)expected.delete(n)}
const got=new Map(joined.body.filter(([n])=>n));
assert.deepEqual([...got.keys()].sort(),[...expected.keys()].sort());
for(const [n,text] of got)assert.ok(text===expected.get(n),'Another version of '+n);
const loose=image=>image.body.filter(([n])=>!n).map(([,text])=>text);
assert.deepEqual(loose(joined),loose(four));
assert.ok(joined.bundle.assets[edge].bodyText===base.bundle.assets[edge].bodyText);
// The rules are the four's, with the other stage plan and the setup rules.
const want=structuredClone(four.source),guards=s=>s.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
want.runtime.browsing=stage.source.runtime.browsing;want.runtime.accountSetup=setup.source.runtime.accountSetup;
const [a,b,c,d]=[base,stage,setup,four].map(image=>guards(image.source)),w=guards(want);
for(const [i,guard] of w.entries()){
 const from=isDeepStrictEqual(a[i],c[i])?isDeepStrictEqual(a[i],b[i])?d:b:c;
 assert.ok(from!==c||isDeepStrictEqual(a[i],d[i]));w[i]=from[i];
}
assert.notEqual(want.library,joined.source.library);want.library=joined.source.library;
assert.ok(isDeepStrictEqual(want,joined.source),'Unexpected source change');
// Approvals: those of the four and of the corrected stage, less those that the
// setup rules reopened.
const review=image=>{
 const r=runtimeReview(image.bundle),lines=r.callbacks.modules.flatMap(m=>m.rows.flatMap(row=>row.callbacks.filter(c=>c.reviewed).map(c=>[m.path,row.entry,c.name,c.sha256,c.reviewed.category,c.reviewed.owner].join(' '))));
 return {lines,open:r.decisions.counts.modelTargetCallbacks};
};
const r=Object.fromEntries(Object.entries({base,four,stage,setup,joined}).map(([k,image])=>[k,review(image)]));
const minus=(all,some)=>{const left=[...some];return all.filter(x=>{const i=left.indexOf(x);if(i<0)return true;left.splice(i,1);return false})};
const corrected=minus(r.stage.lines,r.base.lines);
assert.equal(corrected.length,5);
assert.deepEqual(minus(r.joined.lines,r.four.lines).sort(),corrected.sort());
assert.deepEqual(minus(r.four.lines,r.joined.lines).sort(),minus(r.base.lines,r.setup.lines).sort());
assert.equal(r.joined.open,r.four.open+r.setup.open-r.base.open-corrected.length);
console.log(JSON.stringify({statements:joined.body.length,changedByFour:changes.four.set.size,changedBySetup:changes.setup.set.size,approvals:r.joined.lines.length,openFour:r.four.open,open:r.joined.open}));
