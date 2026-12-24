// Compare the combined measurement with all three independent inputs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {browserOrderImage,combinedBrowserImage} from '../verifier/signing-journey.mjs';
import {keptData,oldData} from '../verifier/unused-data.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
function load(name,pin){
 const bytes=readFileSync('build/'+name+'.json');
 assert.equal(sha(bytes),pin);
 const bundle=JSON.parse(bytes),asset=p=>bundle.assets[p].bodyText;
 return {bundle,worker:asset('/artifacts/edge-translator-shim.js'),
  lib:JSON.parse(asset('/artifacts/prism-runtime-library.json')),
  source:JSON.parse(asset('/artifacts/prism-workspace-source.json'))};
}
const base=load('browser-order',browserOrderImage);
const edge=load('edge-dispatch','0236dabf2bb9051482a4ba283433bbc1d90ddc1be7de3113205075f20d11d4f1');
const editor=load('editor-flows','e74f6a43b5b8954b63e5af6eb864df5ebc02ffbd7b242de21b82ea29eb54c451');
const next=load('combined-browser',combinedBrowserImage);
console.log(next.bundle.manifest.sourceBlake3,next.bundle.manifest.sha256);
assert.equal(sha(next.worker),sha(edge.worker));
assert.deepEqual(next.lib.drivers.edgeHost,edge.lib.drivers.edgeHost);
assert.deepEqual(next.lib.kernel.data,keptData(oldData(base.lib.kernel.data)));
const expected=structuredClone(base.source.runtime);
expected.edgeDispatch=edge.source.runtime.edgeDispatch;
expected.workspaceEditor=editor.source.runtime.workspaceEditor;
expected.services['compiler.edgeHost']=edge.source.runtime.services['compiler.edgeHost'];
const guard=r=>r.services['compiler.controller'].output.checks.find(x=>x.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-3).$equal;
assert.notEqual(guard(expected)[1],guard(editor.source.runtime)[1]);
guard(expected)[1]=guard(editor.source.runtime)[1];
const equal=(a,b)=>assert.equal(sha(JSON.stringify(a)),sha(JSON.stringify(b)));
equal(next.source.runtime,expected);
import {flowText} from '../bootstrap/editor-flows.mjs';
equal(next.lib.drivers.controller,flowText(base.lib.drivers.controller));
// Preserve path, row, function, bytes and category, including multiplicity.
function sites({bundle}){
 const {callbacks,decisions}=runtimeReview(bundle),counts=new Map();
 for(const m of callbacks.modules)for(const row of m.rows)for(const c of row.callbacks)if(c.reviewed){
  const key=JSON.stringify([m.path,row.entry,c.name,c.sha256,c.reviewed]);
  counts.set(key,(counts.get(key)??0)+1);
 }
 return {counts,open:decisions.counts.modelTargetCallbacks};
}
const inputs=[base,editor,edge].map(x=>sites(x).counts);
const {counts,open}=sites(next);
for(const [key,n] of counts)assert.ok(inputs.some(m=>m.get(key)>=n),key);
assert.equal([...counts.values()].reduce((a,b)=>a+b),557);
assert.equal(open,328);
console.log('557 sites matched independent inputs, 328 model-target callbacks remain open');
