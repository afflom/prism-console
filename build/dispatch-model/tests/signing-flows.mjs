// The build with the order of work of account keys, signing, the review queue
// and drafts in the model, against the build before it.
//   node tests/signing-flows.mjs
// tests/signing-journey.mjs --flows compares the behavior.
// tests/workspace-editor.mjs --signing-flows runs the editor on the same code.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {removed,signingFunctions} from '../bootstrap/signing-flows.mjs';
import {signingFlowsImage} from '../verifier/signing-flows.mjs';
import {sourcePath} from './runtime.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),page='/manager-app.js',edge='/artifacts/edge-translator-shim.js',library='/artifacts/prism-runtime-library.json';
const load=(name,digest)=>{const raw=readFileSync('build/'+name+'.json');assert.equal(sha(raw),digest);return JSON.parse(raw)};
const image=load('signing-flows',signingFlowsImage),parent=load('combined-flows','c1194cc961fc2da37f45bb2ce19875d2b5b0bb2572e096b202ebd74bf2d1a613');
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
// Reviews stay only where the function is unchanged. The functions that moved
// into the flows keep none.
const reviews=b=>runtimeReview(b).callbacks.modules.flatMap(m=>m.rows.flatMap(row=>row.callbacks.filter(c=>c.reviewed).map(c=>[m.path,row.entry,c.name,c.sha256,c.reviewed.category,c.reviewed.owner].join(' '))));
const open=b=>runtimeReview(b).callbacks.modules.flatMap(m=>m.rows).filter(r=>r.classification.category==='model-target').flatMap(r=>r.callbacks).filter(c=>c.kind==='library'&&!c.reviewed).length;
const gone=new Set([...made.keys(),...removed]),now=reviews(image),old=reviews(parent);
assert.ok(!now.some(line=>gone.has(line.split(' ').at(-1))));
assert.deepEqual(now.sort(),old.filter(line=>!gone.has(line.split(' ').at(-1))).sort());
// A changed function is refused, also when library and console agree.
const text=image.assets[page].bodyText;let refused=0;
for(const name of made.keys()){
 const n=parse(text,read).body.map(n=>n.declaration??n).find(n=>n.id?.name===name),head=text.slice(n.start,n.body.start+1),lib=JSON.parse(image.assets[library].bodyText),i=lib.drivers.controller.findIndex(p=>typeof p==='string'&&p.includes(head));
 assert.ok(i>=0,name);lib.drivers.controller[i]=lib.drivers.controller[i].replace(head,()=>head+'void 7;');
 assert.throws(()=>runtimeReview({...image,assets:{...image.assets,[page]:{...image.assets[page],bodyText:text.replace(head,()=>head+'void 7;')},[library]:{...image.assets[library],bodyText:JSON.stringify(lib)}}}),undefined,name);refused++;
}
console.log(JSON.stringify({gone:removed.length,changed:made.size,flows:Object.keys(rules.flows).length,acts:acts.size,operators:operators.size,reviewsKept:now.length,reviewsBefore:old.length,alteredFunctionsRefused:refused,openBefore:open(parent),openNow:open(image)}));
