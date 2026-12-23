// Count the open callbacks before and after the edge release rules moved to
// the source model, and refuse every way to hide a rule again.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {edgeInventory} from '../verifier/edge-decisions.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const read=name=>{const raw=fs.readFileSync('build/'+name+'.json');return {sha256:sha(raw),bytes:raw.length,bundle:JSON.parse(raw)}};
const entries=['rekorPostJson','DELEGATION_LEDGER_SUFFIX'];
const count=({sha256,bytes,bundle})=>{
 const review=runtimeReview(bundle),rows=review.callbacks.modules.flatMap(m=>m.rows).filter(r=>r.classification.category==='model-target');
 assert.ok(edgeInventory(bundle));
 return {sha256,bytes,openGroups:rows.length,openCallbacks:rows.reduce((n,r)=>n+r.callbacks.length,0),
  groups:Object.fromEntries(entries.map(entry=>{const row=rows.find(r=>r.entry===entry);return [entry,{callbacks:row.callbacks.length,bytes:row.callbacks.reduce((n,c)=>n+c.bytes,0)}]}))};
};
// The integrated #8 build compresses these files' names, so its helpers are
// checked here too.
const image=read('release-selection'),before=count(read('handoff-review')),after=count(image);
assert.equal(after.openGroups,before.openGroups);
const source='/artifacts/prism-workspace-source.json',library='/artifacts/prism-runtime-library.json',edge='/artifacts/edge-translator-shim.js';
const edit=(path,change)=>b=>{const doc=JSON.parse(b.assets[path].bodyText);change(doc);b.assets[path]={...b.assets[path],bodyText:JSON.stringify(doc)}};
const text=(from,to)=>b=>{const t=b.assets[edge].bodyText;assert.equal(t.split(from).length,2,from);b.assets[edge]={...b.assets[edge],bodyText:t.replace(from,()=>to)}};
const both=(...steps)=>b=>steps.forEach(step=>step(b));
const code=(from,to)=>both(edit(library,lib=>{const p=lib.drivers.edgeHost,at=p.findIndex(x=>x.split(from).length===2);assert.ok(at>=0,from);p[at]=p[at].replace(from,()=>to)}),text(from,to));
const model=JSON.parse(image.bundle.assets[source].bodyText).runtime.releaseSelection,inline=JSON.stringify(model);
const rules=change=>{const other=structuredClone(model);change(other);return both(edit(source,s=>{s.runtime.releaseSelection=other}),text(inline,JSON.stringify(other)))};
const service=change=>edit(source,s=>change(s.runtime.services['compiler.edgeHost'].output));
const cases={
 'a changed adapter':code('if(version&&!(latest&&keys[group].size))continue;',''),
 'a changed adapter in the served file only':text('if(version&&!(latest&&keys[group].size))continue;',''),
 'a signer named in code':code('const maintainer=new Set(',"const maintainer=new Set(ipnsName==='x'?['key']:"),
 'a changed signature check':code('if(!c.has(b))return null;',''),
 'a changed digest check':code('if(c&&man.sha256!==c)return null;',''),
 'a second set of rules in code':code('function versionAllows(','const otherRules={};function versionAllows('),
 'a removed version rule':rules(m=>{delete m.signers[1].version}),
 'an added certificate issuer':rules(m=>{m.certificates.issuers.push('https://issuer.example')}),
 'a refresh above the bound':rules(m=>{m.refreshSeconds=301}),
 'served rules that differ from the model':text(inline,inline.replace('"refreshSeconds":300','"refreshSeconds":60')),
 'code without a model':edit(source,s=>{delete s.runtime.releaseSelection}),
 'rules projected from somewhere else':service(o=>{o.value.at(-1).$join.at(-2).$json.$get[1]='edgeDisplay'}),
 'a compiler that does not check the rules':service(o=>{o.checks=o.checks.filter(c=>c.error!=='INVALID_RELEASE_SELECTION')})
};
const refused={};
for(const [name,change] of Object.entries(cases)){
 const copy={...image.bundle,assets:{...image.bundle.assets}};change(copy);
 assert.throws(()=>runtimeReview(copy),error=>{refused[name]=error.message.split('\n')[0];return true},name);
}
const edited=count(read('release-selection-native'));assert.deepEqual(edited.groups,after.groups);
const combined=fs.existsSync('build/release-selection-combined.json')?count(read('release-selection-combined')):null;
if(combined)assert.deepEqual(combined.groups,after.groups);
const report={type:'prism.release-selection.inventory.v1',before,after,edited,combined,refused};
if(process.argv.includes('--update'))fs.writeFileSync('../../docs/evidence/release-selection-inventory.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,1));
