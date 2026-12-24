// The build with the workspace editor's choices, locks and places in the model,
// against e74f6a43, which has only its order of work there.
//   node tests/editor-policy.mjs
// tests/workspace-editor.mjs --editor-policy compares the behavior.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {policyFunctions,removed} from '../bootstrap/editor-policy.mjs';
import {sourcePath} from './runtime.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),page='/manager-app.js',edge='/artifacts/edge-translator-shim.js';
const load=(name,digest)=>{const raw=readFileSync('build/'+name+'.json');assert.equal(sha(raw),digest);return JSON.parse(raw)};
const image=load('editor-policy','a930909e2d1f5788843c1a937ffa62e47a8dea45720d527adbdc8fc5e105f246'),parent=load('editor-flows','e74f6a43b5b8954b63e5af6eb864df5ebc02ffbd7b242de21b82ea29eb54c451');
const statement=/^[A-Z]\w+Statement\d+$/,read={ecmaVersion:'latest',sourceType:'module'};
const body=b=>new Map(parse(b.assets[page].bodyText,read).body.map(n=>{const d=n.declaration??n;return [d.id?.name??d.declarations?.[0].id.name??n.type+n.start,b.assets[page].bodyText.slice(n.start,n.end)]}));
// Only the listed functions and the rules differ in the console.
assert.ok(image.assets[edge].bodyText===parent.assets[edge].bodyText);
const before=body(parent),after=body(image),made=policyFunctions(),names=map=>[...map.keys()].filter(name=>!statement.test(name));
const loose=map=>[...map].filter(([name])=>statement.test(name)).map(([,text])=>text);
assert.deepEqual(loose(after),loose(before));
assert.deepEqual(names(before).filter(name=>!after.has(name)).sort(),[...removed].sort());
assert.deepEqual(names(after).filter(name=>before.get(name)!==after.get(name)).sort(),['desk',...made.keys()].sort());
for(const [name,text] of made)assert.equal(after.get(name),text,name);
// Each step of a flow names a flow or an act, never both, and each value names
// a known operator. Every write is to a field that the model lists.
const rules=JSON.parse(image.assets[sourcePath].bodyText).runtime.workspaceEditor;
const cases=name=>new Set([...after.get(name).matchAll(/case"?'?(\w+)'?"?:/g)].map(([,key])=>key)),acts=cases('deskAct'),operators=cases('deskValue').add('these'),flows=new Set(Object.keys(rules.flows));
assert.ok(acts.size>20&&operators.size>30);
assert.deepEqual([...flows].filter(name=>acts.has(name)),[]);
const used=new Set(),writes=new Set(),values=x=>{
 if(Array.isArray(x)){assert.ok(operators.has(x[0]),'Unknown value '+x[0]);used.add(x[0]);if(x[0]!=='these')x.slice(1).forEach(values)}
 else if(x&&typeof x==='object')Object.values(x).forEach(values);
};
for(const row of Object.values(rules.flows).flat()){
 const [act,...given]=row.do?[row.do].flat():[];
 if(act){assert.ok(flows.has(act)||acts.has(act),'Unknown act '+act);used.add(act);given.forEach(values)}
 for(const name of [row.after,row.caught,...row.of??[]].filter(Boolean))assert.ok(flows.has(name),name);
 for(const path of [...Object.keys(row.let??{}),...row.as?[row.as]:[]])if(path.includes('.'))writes.add(path);
 if(row.each)values(row.each);Object.values(row.let??{}).forEach(values);if(Object.hasOwn(row,'return'))values(row.return);
}
assert.deepEqual([...writes].sort(),rules.writes);
assert.deepEqual([...acts,...operators].filter(name=>!used.has(name)),[],'Unused act or operator');
// The code refuses any other write.
const put=new Function('desk',after.get('deskPut')+'return deskPut')(rules),facts={editor:{},desk:rules,digests:{},authoring:{}};
for(const path of ['editor','desk','authoring','all','__proto__','desk.method','authoring.actions','editor.fields','editor.review.plan','editor.__proto__','digests.other'])assert.throws(()=>put(facts,path,{}),/Editor flow writes/,path);
put(facts,'name',1);put(facts,'editor.review',2);assert.deepEqual([facts.name,facts.editor],[1,{review:2}]);
// Reviews stay only where the function is unchanged.
const reviews=b=>runtimeReview(b).callbacks.modules.flatMap(m=>m.rows.flatMap(row=>row.callbacks.filter(c=>c.reviewed).map(c=>[m.path,row.entry,c.name,c.sha256,c.reviewed.category,c.reviewed.owner].join(' '))));
const now=reviews(image),old=reviews(parent);
assert.ok(!now.some(line=>made.has(line.split(' ').at(-1))));
assert.deepEqual(now.sort(),old.filter(line=>!made.has(line.split(' ').at(-1))).sort());
console.log(removed.length,'functions gone,',made.size,'changed,',flows.size,'flows,',acts.size,'acts and',operators.size,'operators, all known and used.',now.length,'reviews kept of',old.length);
