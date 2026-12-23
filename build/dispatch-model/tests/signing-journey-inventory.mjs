// Count the open callbacks before and after the signing rules moved to the
// source model, and refuse every way to hide a rule again.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),entry='ensureLocalCustodyKey';
const read=name=>{const raw=fs.readFileSync('build/'+name+'.json');return {sha256:sha(raw),bytes:raw.length,bundle:JSON.parse(raw)}};
const count=({sha256,bytes,bundle})=>{
 const review=runtimeReview(bundle),rows=review.callbacks.modules.flatMap(m=>m.rows).filter(r=>r.classification.category==='model-target'),row=rows.find(r=>r.entry===entry);
 return {sha256,bytes,openGroups:rows.length,openCallbacks:rows.reduce((n,r)=>n+r.callbacks.length,0),group:{callbacks:row.callbacks.length,bytes:row.callbacks.reduce((n,c)=>n+c.bytes,0)}};
};
const image=read('signing-journey'),before=count(read('release-selection')),after=count(image);
assert.equal(after.openGroups,before.openGroups);
const source='/artifacts/prism-workspace-source.json',library='/artifacts/prism-runtime-library.json',app='/manager-app.js';
const edit=(path,change)=>b=>{const doc=JSON.parse(b.assets[path].bodyText);change(doc);b.assets[path]={...b.assets[path],bodyText:JSON.stringify(doc)}};
const text=(from,to)=>b=>{const t=b.assets[app].bodyText;assert.equal(t.split(from).length,2,from);b.assets[app]={...b.assets[app],bodyText:t.replace(from,()=>to)}};
const both=(...steps)=>b=>steps.forEach(step=>step(b));
const code=(from,to)=>both(edit(library,lib=>{const p=lib.drivers.controller,at=p.findIndex(x=>typeof x==='string'&&x.split(from).length===2);assert.ok(at>=0,from);p[at]=p[at].replace(from,()=>to)}),text(from,to));
const model=JSON.parse(image.bundle.assets[source].bodyText).runtime.signingJourney,inline=JSON.stringify(model);
const rules=change=>{const other=structuredClone(model);change(other);return both(edit(source,s=>{s.runtime.signingJourney=other}),text(inline,JSON.stringify(other)))};
const service=(name,from,to)=>edit(source,s=>{const t=JSON.stringify(s.runtime.services[name]);assert.ok(t.includes(from),from);s.runtime.services[name]=JSON.parse(t.replace(from,()=>to))});
const served=image.bundle.assets[app].bodyText,step=served.match(/journeyStep\('quorum',/)[0];
const cases={
 'a skipped quorum check':code(step,"void('quorum',"),
 'a skipped check in the served file only':text(step,"void('quorum',"),
 'a request written in code':code("journeyAsk('queue',","gql('{ workspace { revision } releaseProposals }',"),
 'a retry reason in code':code('async function waitForCausalWrite(','function retryAlways(){return true}async function waitForCausalWrite('),
 'a second set of rules in code':code('let filteredCount=0;','let filteredCount=0;const otherRules={};'),
 'a removed approval rule':rules(m=>{m.steps.quorum=m.steps.quorum.replace('|is ruling.promotable true','')}),
 'an extra filter that hides proposals':rules(m=>{m.queue.filters.eligible.push('present none')}),
 'a request that changed':rules(m=>{m.requests.deploy[0]+=' '}),
 'tries above the bound':rules(m=>{m.retry.attempts=7}),
 'served rules that differ from the model':text(inline,inline.replace('"attempts":6','"attempts":5')),
 'code without a model':edit(source,s=>{delete s.runtime.signingJourney}),
 'rules projected from somewhere else':service('compiler.assetDocuments','"runtime","signingJourney"','"runtime","edgeDisplay"'),
 'a controller that reads other rules':service('compiler.controller','{"$json":{"$get":[{"$input":"ui"},"signingJourney"]}}','{"$json":{"$get":[{"$input":"ui"},"interactions"]}}'),
 'a compiler that does not check the rules':edit(source,s=>{s.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.pop()})
};
const refused={};
for(const [name,change] of Object.entries(cases)){
 const copy={...image.bundle,assets:{...image.bundle.assets}};change(copy);
 assert.throws(()=>runtimeReview(copy),error=>{refused[name]=error.message.split('\n')[0];return true},name);
}
const edited=count(read('signing-journey-native'));assert.deepEqual(edited.group,after.group);
const combined=fs.existsSync('build/signing-journey-combined.json')?count(read('signing-journey-combined')):null;
const report={type:'prism.signing-journey.inventory.v1',before,after,edited,combined,refused};
if(process.argv.includes('--update'))fs.writeFileSync('../../docs/evidence/signing-journey-inventory.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,1));
