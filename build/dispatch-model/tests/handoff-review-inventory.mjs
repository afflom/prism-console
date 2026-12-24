// Count the callbacks that still decide something before and after the release
// review moved to the source model, and refuse every way to hide a rule again.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {marker} from '../verifier/handoff-review.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=name=>{const raw=fs.readFileSync('build/'+name+'.json');return {sha256:sha(raw),bytes:raw.length,bundle:JSON.parse(raw)}};
const count=({sha256,bytes,bundle})=>{
 const review=runtimeReview(bundle),rows=review.callbacks.modules.flatMap(m=>m.rows).filter(r=>r.classification.category==='model-target');
 const group=rows.find(r=>r.entry==='requireMatch');
 return {sha256,bytes,openGroups:rows.length,genericCallbacks:review.decisions.counts.genericCallbacks,openCallbacks:rows.reduce((n,r)=>n+r.callbacks.length,0),releaseReview:{callbacks:group.callbacks.length,bytes:group.callbacks.reduce((n,c)=>n+(c.bytes??0),0)}};
};
const image=read('handoff-review'),before=count(read('draft-signing')),after=count(image);
assert.equal(after.openGroups,before.openGroups);
console.log(before,after);
const source='/artifacts/prism-workspace-source.json',library='/artifacts/prism-runtime-library.json',app='/manager-app.js';
const edit=(path,change)=>b=>{const doc=JSON.parse(b.assets[path].bodyText);change(doc);b.assets[path]={...b.assets[path],bodyText:JSON.stringify(doc)}};
const model=JSON.parse(image.bundle.assets[source].bodyText).runtime.handoffReview,inline=JSON.stringify(model);
const text=(from,to)=>b=>{const t=b.assets[app].bodyText;assert.equal(t.split(from).length,2,from);b.assets[app]={...b.assets[app],bodyText:t.replace(from,()=>to)}};
const both=(...steps)=>b=>steps.forEach(step=>step(b));
const piece=(from,to)=>edit(library,lib=>{const parts=lib.drivers.controller,at=parts.findIndex(p=>typeof p==='string'&&p.split(from).length===2);assert.ok(at>=0,from);parts[at]=parts[at].replace(from,()=>to)});
const code=(from,to)=>both(piece(from,to),text(from,to));
const altered=structuredClone(model);altered.steps.plan=altered.steps.plan.replace('|same header.draftId draftId','');assert.notDeepEqual(altered,model);
const cases={
 'a changed adapter':code('return sameRecord(value,other());','return true;'),
 'a changed adapter in the served page only':text('return sameRecord(value,other());','return true;'),
 'a rule added in code':code("requireMatch(rules.length&&","if(name==='owner')return;requireMatch(rules.length&&"),
 'a different message in code':code("'Invalid private field.'","'Invalid field.'"),
 'the rules pasted in place of the marker':edit(library,lib=>{const p=lib.drivers.controller;p[p.indexOf(marker)]=inline}),
 'a second marker':edit(library,lib=>{lib.drivers.controller.push(marker)}),
 'the marker without a model':edit(source,s=>{delete s.runtime.handoffReview}),
 'a removed rule':both(edit(source,s=>{s.runtime.handoffReview=altered}),text(inline,JSON.stringify(altered))),
 'a limit above the bound':both(edit(source,s=>{s.runtime.handoffReview.limits.partBytes=38501}),text(inline,inline.replace('"partBytes":38500','"partBytes":38501'))),
 'served rules that differ from the model':text(inline,inline.replace('"partBytes":38500','"partBytes":30000')),
 'rules projected from somewhere else':edit(source,s=>{const t=JSON.stringify(s.runtime.services['compiler.assetDocuments']);s.runtime.services['compiler.assetDocuments']=JSON.parse(t.replace('"runtime","handoffReview"','"graph","handoff"'))}),
 'a changed reader for the relation tables':text('a!=null&&a===read(facts,q)','true'),
 'a changed row in a relation table':text('["receipt","bundleBlake3","plan","bundleBlake3"]','["receipt","bundleBlake3","receipt","bundleBlake3"]'),
 'a controller that does not project the rules':edit(source,s=>{const t=JSON.stringify(s.runtime.services['compiler.controller']);s.runtime.services['compiler.controller']=JSON.parse(t.replace('"handoffReview"','"interactions"'))})
};
const refused={};
for(const [name,change] of Object.entries(cases)){
 const copy={...image.bundle,assets:{...image.bundle.assets}};change(copy);
 assert.throws(()=>runtimeReview(copy),error=>{refused[name]=error.message.split('\n')[0];return true},name);
}
// The one supported edit keeps the review.
const edited=fs.existsSync('build/handoff-review-native.json')?count(read('handoff-review-native')):null;
if(edited)assert.deepEqual(edited.releaseReview,after.releaseReview);
const report={type:'prism.handoff-review.inventory.v1',before,after,edited,refused};
if(process.argv.includes('--update'))fs.writeFileSync('../../docs/evidence/handoff-review-inventory.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,1));
