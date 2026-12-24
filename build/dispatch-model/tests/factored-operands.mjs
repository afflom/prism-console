// Invert the sharing in the emitted plan and compare the entire model,
// covering immediate operands, unknown tag handling and nested returns.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {canonical} from '../verifier/canonical.mjs';
import {loadHost,sourcePath} from './runtime.mjs';
import {factorOperands} from '../bootstrap/factor-operands.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const library='/artifacts/prism-runtime-library.json',service='compiler.intrinsicCatalog';
const raw=readFileSync('build/served-directory.json'),out=readFileSync('build/factored-directory.json');
assert.equal(sha(raw),'dc66c91278a8b73747bb2e99b3f5dbe67f195b7d403fe447ed343c9619cfb1e2');
assert.equal(sha(out),'d49cef419ad9de26dd403e7655065b448498704b1fb7c3a50cb5f251b5dd4c89');
const base=JSON.parse(raw),child=JSON.parse(out);
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const read=b=>[sourcePath,library].map(path=>JSON.parse(b.assets[path].bodyText));
const [original,before]=read(base),[model,after]=read(child);
const catalog=m=>m.runtime.services[service];
const body=m=>catalog(m).actions.actions.expandPlan.body;
const layout=m=>host.blake3Hex(Buffer.from(canonical(catalog(m))));
const slot=l=>l.kernel.functions.find(f=>f.service===service);
assert.deepEqual(slot(after).layouts,[layout(model)]);
slot(after).layouts=slot(before).layouts;
assert.deepEqual(after,before);
const plan=body(model);
const guards=plan.splice(11,2);
const cases=plan.slice(11,16).flatMap(block=>block.slice(1));
assert.equal(cases.length,130);
const expanded=new Set();
for(const [op,[and,[lo,k,min],[hi,v,max]],prefix] of guards){
 assert.deepEqual([op,and,lo,hi,k,v],['guard','intersection','atEnd','within',['read','kind'],['read','kind']]);
 for(const row of cases){
   const id=row[1][2];
   if(id<min||id>max)continue;
   assert.ok(!expanded.has(id));
   expanded.add(id);
   row[2].splice(1,0,prefix);
 }
}
assert.equal(expanded.size,51);
model.library=original.library;
assert.deepEqual(model,original);
for(const path of ['/manager-app.js','/artifacts/edge-translator-shim.js']){
 assert.equal(sha(child.assets[path].bodyText),sha(base.assets[path].bodyText));
}
for(const mutate of [
 b=>b[11][14][2][1][2][2]=1,
 b=>b[14][1][2][1][3][1].pop(),
 b=>b[15][2][1][2]=129,
 b=>b[11][2].push(['unit'])
]){
 const [source,lib]=read(base);
 mutate(body(source));
 slot(lib).layouts=[layout(source)];
 assert.throws(()=>factorOperands(source,lib,host),assert.AssertionError);
}
console.log('Recovered original model and library from 130 cases. Rejected four changed traversals or guards.');
