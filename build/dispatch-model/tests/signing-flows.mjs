import {checkEditorAdapters} from './editor-adapters.mjs';
import {isDeepStrictEqual} from 'node:util';
// The build with the order of work of account keys, signing, the review queue
// and drafts in the model, against the build before it.
//   node tests/signing-flows.mjs
// tests/signing-journey.mjs --flows compares the behavior.
// tests/workspace-editor.mjs --signing-flows runs the editor on the same code.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {reviewedSigningSites,reviewedJointEditorSites} from '../verifier/signing-sites.mjs';
import {primitiveReviewSnapshot,reviewedStageAdapters} from '../verifier/host-sites.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {removed,signingFunctions} from '../bootstrap/signing-flows.mjs';
import {compiled as priorGuard,readerSigningImage,readerMediaImage} from '../verifier/signing-journey.mjs';
import {compiled as signingGuard,signingFlowsImage} from '../verifier/signing-flows.mjs';
import {sourcePath} from './runtime.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),page='/manager-app.js',edge='/artifacts/edge-translator-shim.js',library='/artifacts/prism-runtime-library.json';
const load=(name,digest)=>{const raw=readFileSync('build/'+name+'.json');assert.equal(sha(raw),digest);return JSON.parse(raw)};
const joint=process.argv[2]==='--reader-signing';
assert.equal(process.argv.length,joint?3:2);
const image=joint?load('reader-signing',readerSigningImage):load('signing-flows',signingFlowsImage);
const parent=joint?load('reader-media',readerMediaImage):load('combined-flows','c1194cc961fc2da37f45bb2ce19875d2b5b0bb2572e096b202ebd74bf2d1a613');
if(joint){
 // Compare the full source to the independent inputs. The library hash
 // belongs to the joint controller, which is checked statement by statement.
 const source=b=>JSON.parse(b.assets[sourcePath].bodyText);
 const expected=source(parent),actual=source(image);
 expected.runtime.signingJourney=source(load('signing-flows',signingFlowsImage)).runtime.signingJourney;
 const checks=expected.runtime.services['compiler.controller'].output.checks;
 const matches=checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.filter(c=>c.$equal?.[1]===priorGuard);
 assert.equal(matches.length,1);
 matches[0].$equal[1]=signingGuard;
 assert.notEqual(expected.library,actual.library);
 expected.library=actual.library;
 assert.ok(isDeepStrictEqual(actual,expected),'Unexpected changes outside the signing model and compiler guard');
}
const statement=/^[A-Z]\w+Statement\d+$/,read={ecmaVersion:'latest',sourceType:'module'};
const body=b=>new Map(parse(b.assets[page].bodyText,read).body.map(n=>{const d=n.declaration??n;return [d.id?.name??d.declarations?.[0].id.name??n.type+n.start,b.assets[page].bodyText.slice(n.start,n.end)]}));
// Only the listed functions and the rules differ in the console.
assert.ok(image.assets[edge].bodyText===parent.assets[edge].bodyText);
const before=body(parent),after=body(image),made=signingFunctions(),names=map=>[...map.keys()].filter(name=>!statement.test(name));
const loose=map=>[...map].filter(([name])=>statement.test(name)).map(([,text])=>text);
assert.deepEqual(loose(after),loose(before));
assert.deepEqual(names(before).filter(name=>!after.has(name)).sort(),[...removed].sort());
assert.deepEqual(names(after).filter(name=>before.get(name)!==after.get(name)).sort(),['signing',...made.keys()].sort());
for(const [name,text] of made)assert.equal(after.get(name).replace(/^export /,''),text,name);
// Each step of a flow names a flow or an act, never both, and each value names
// a known operator. Every write is to a field that the model lists.
const {workspaceEditor:editor,signingJourney:rules}=JSON.parse(image.assets[sourcePath].bodyText).runtime;
if(joint)await checkEditorAdapters(after,JSON.parse(image.assets[sourcePath].bodyText));
const cases=name=>new Set([...after.get(name).matchAll(/case"?'?(\w+)'?"?:/g)].map(([,key])=>key)),acts=cases('deskAct'),operators=cases('deskValue');
for(const [,name] of after.get('deskValue').matchAll(/if\(\w+===["'](\w+)["']\)/g))operators.add(name);
const used=new Set(),values=x=>{
 if(Array.isArray(x)){assert.ok(operators.has(x[0]),'Unknown value '+x[0]);used.add(x[0]);if(x[0]!=='these')x.slice(1).forEach(values)}
 else if(x&&typeof x==='object')Object.values(x).forEach(values);
};
for(const plan of [editor,rules]){
 const flows=new Set(Object.keys(plan.flows)),writes=new Set();
 // The editor has a flow named handoff and signing has an act with that name. A
 // plan looks for its own flow first, so each name has one meaning in a plan.
 assert.deepEqual([...flows].filter(name=>acts.has(name)),plan===editor?['handoff']:[]);
 for(const row of Object.values(plan.flows).flat()){
  const [act,...given]=row.do?[row.do].flat():[];
  if(act){assert.ok(flows.has(act)||acts.has(act),'Unknown act '+act);used.add(act);given.forEach(values)}
  for(const name of [row.after,row.caught,row.failed,...row.of??[]].filter(Boolean))assert.ok(flows.has(name),name);
  for(const path of [...Object.keys(row.let??{}),...row.as?[row.as]:[]])if(path.includes('.'))writes.add(path);
  for(const x of [row.each,row.at,row.return,...Object.values(row.let??{})])if(x!==undefined)values(x);
  if(Array.isArray(row.check))row.check.slice(1).forEach(values);
 }
 assert.deepEqual([...writes].sort(),[...plan.writes].sort());
}
for(const plan of [rules.values])JSON.stringify(plan,(k,v)=>{if(Array.isArray(v)&&operators.has(v[0]))used.add(v[0]);return v});
const idle=[...acts,...operators].filter(name=>!used.has(name));
assert.deepEqual(idle,[],'Unused act or operator');
// Preserve earlier reviews only on unchanged bodies. Account separately for
// every newly reviewed site and reject location and digest changes.
const review=runtimeReview(image),prior=runtimeReview(parent);
const reviews=r=>r.callbacks.modules.flatMap(m=>m.rows.flatMap(row=>row.callbacks.filter(c=>c.reviewed).map(c=>[m.path,row.entry,c.name,c.sha256,c.reviewed.category,c.reviewed.owner].join(' '))));
const gone=new Set([...made.keys(),...removed]),now=reviews(review),old=reviews(prior);
const retained=old.filter(line=>!gone.has(line.split(' ').at(-1)));
const sites=joint?[...reviewedSigningSites,...reviewedJointEditorSites]:reviewedSigningSites;
const added=sites.flatMap(([entry,owner,name,h,category,count])=>
 Array(count).fill([page,entry,name,h,category,owner].join(' ')));
assert.equal(added.length,joint?68:36);
assert.deepEqual(now.sort(),[...retained,...added].sort());
const rows=review.callbacks.modules.find(m=>m.path===page).rows;
const base=structuredClone(rows),tree=parse(image.assets[page].bodyText,{...read,locations:true});
for(const r of base)for(const c of r.callbacks)delete c.reviewed;
const check=primitiveReviewSnapshot(image),pristine=structuredClone(base);
check(page,pristine,tree);
assert.deepEqual(pristine,rows);
let siteRefusals=0,stageRefusals=0;
const stageSites=joint?reviewedStageAdapters.flatMap(([entry,name,h,category,owners])=>
 owners.map(owner=>[entry,owner,name,h,category,1])):[];
assert.equal(stageSites.length,joint?23:0);
for(const [entry,owner,name,h,category,count] of [...sites,...stageSites]){
 const i=rows.findIndex(r=>r.entry===entry);
 const indices=rows[i].callbacks.flatMap((c,j)=>c.reviewed?.owner===owner&&c.name===name&&c.sha256===h?[j]:[]);
 assert.equal(indices.length,count);
 for(const j of indices)for(const change of [{line:0},{sha256:'0'.repeat(64)}]){
   const altered=structuredClone(base);
   Object.assign(altered[i].callbacks[j],change);
   if(entry==='renderBrowserSurface'){
    assert.equal(rows[i].callbacks[j].reviewed.category,category);
    assert.throws(()=>check(page,altered,tree),change.sha256?/Unreviewed host helper/:/Moved host helper/);
    stageRefusals++;
   }else{
    assert.throws(()=>check(page,altered,tree),/Changed or moved signing site/);
    siteRefusals++;
   }
 }
}
assert.equal(stageRefusals,stageSites.length*2);
assert.equal(siteRefusals,added.length*2);
if(joint){
 const open=rows.find(r=>r.entry==='rebuildWorkspace').callbacks.filter(c=>!c.reviewed);
 assert.deepEqual(open.map(c=>c.name),['compileLiveBundlesInPrism','selectService','selectInputs','composition',
  'selectContract','selectModel','deskValue','(anonymous)','(anonymous)','deskAct','(anonymous)','(anonymous)']);
}
for(const name of ['deskValue','deskAct','refreshPersonalNamespacePrisms']){
 const c=rows.flatMap(r=>r.callbacks).find(c=>c.name===name);
 assert.ok(c&&!c.reviewed,name);
}
// A changed function is refused, also when library and console agree.
const text=image.assets[page].bodyText;let refused=0;
for(const name of made.keys()){
 const n=parse(text,read).body.map(n=>n.declaration??n).find(n=>n.id?.name===name),head=text.slice(n.start,n.body.start+1),lib=JSON.parse(image.assets[library].bodyText),i=lib.drivers.controller.findIndex(p=>typeof p==='string'&&p.includes(head));
 assert.ok(i>=0,name);lib.drivers.controller[i]=lib.drivers.controller[i].replace(head,()=>head+'void 7;');
 assert.throws(()=>runtimeReview({...image,assets:{...image.assets,[page]:{...image.assets[page],bodyText:text.replace(head,()=>head+'void 7;')},[library]:{...image.assets[library],bodyText:JSON.stringify(lib)}}}),undefined,name);refused++;
}
console.log(JSON.stringify({gone:removed.length,changed:made.size,flows:Object.keys(rules.flows).length,acts:acts.size,operators:operators.size,reviewsKept:retained.length,added:added.length,siteRefusals,stageRefusals,reviewsBefore:old.length,alteredFunctionsRefused:refused,openBefore:prior.decisions.counts.modelTargetCallbacks,openNow:review.decisions.counts.modelTargetCallbacks}));
