// The build with the workspace editor's order of work in the model, against
// e78f20a3. node tests/editor-flows.mjs
// tests/workspace-editor.mjs --editor-flows compares the behavior.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {removed,replacements} from '../bootstrap/editor-flows.mjs';
import {sourcePath} from './runtime.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),page='/manager-app.js',edge='/artifacts/edge-translator-shim.js',library='/artifacts/prism-runtime-library.json';
const load=(name,digest)=>{const raw=readFileSync('build/'+name+'.json');assert.equal(sha(raw),digest);return JSON.parse(raw)};
const image=load('editor-flows','e74f6a43b5b8954b63e5af6eb864df5ebc02ffbd7b242de21b82ea29eb54c451'),parent=load('issuer-transport','e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536');
const body=b=>new Map(parse(b.assets[page].bodyText,{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>{const d=n.declaration??n;return [d.id?.name??d.declarations?.[0].id.name??n.type+n.start,b.assets[page].bodyText.slice(n.start,n.end)]}));
// The worker is the same. In the console only the listed functions and the
// rules differ, and the removed functions have no caller left.
assert.deepEqual(Object.keys(image.assets),Object.keys(parent.assets));
assert.ok(image.assets[edge].bodyText===parent.assets[edge].bodyText);
const differs=Object.keys(image.assets).filter(path=>JSON.stringify(image.assets[path])!==JSON.stringify(parent.assets[path]));
assert.ok([page,library,sourcePath].every(path=>differs.includes(path)));
const named=map=>new Map([...map].filter(([name])=>!/^[A-Z]\w+Statement\d+$/.test(name))),loose=map=>[...map].filter(([name])=>/^[A-Z]\w+Statement\d+$/.test(name)).map(([,text])=>text);
const before=body(parent),after=body(image),made=replacements();
assert.deepEqual(loose(after),loose(before));
assert.deepEqual([...named(before).keys()].filter(name=>!after.has(name)).sort(),[...removed].sort());
assert.deepEqual([...named(after)].filter(([name,text])=>before.get(name)!==text).map(([name])=>name).sort(),['desk',...made.keys()].sort());
for(const [name,text] of made)assert.equal(after.get(name),text,name);
for(const name of removed)assert.ok(!new RegExp('\\b'+name+'\\(').test(image.assets[page].bodyText),name);
// Every review stays, except that of the function that is gone. The new
// functions have none.
const reviews=b=>runtimeReview(b).callbacks.modules.flatMap(m=>m.rows.flatMap(row=>row.callbacks.filter(c=>c.reviewed).map(c=>[m.path,row.entry,c.name,c.sha256,c.reviewed.category,c.reviewed.owner].join(' '))));
const now=reviews(image),old=reviews(parent);
assert.ok(!now.some(line=>made.has(line.split(' ').at(-1))));
assert.deepEqual(now.sort(),old.filter(line=>line.split(' ').at(-1)!=='deskCall').sort());
console.log(differs.length,'assets differ,',removed.length,'functions gone,',made.size,'new or changed,',now.length,'reviews kept, 0 of the new ones reviewed');
