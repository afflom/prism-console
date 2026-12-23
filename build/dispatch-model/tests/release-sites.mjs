// List every remaining callback of three release groups in #8, with its place,
// its enclosing function and the constants that function still holds. The list
// records the outcome of the independent review on both measured images.
//   node tests/release-sites.mjs [--trust|--signing] [--update]
// --trust lists the two edge groups with the latest rules, on the image that
// has only them and on the one that also has the account rules.
// --signing lists the signing, queue and publishing functions of the console on
// the corrected peer image, with and without the shared text test.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),trust=process.argv.includes('--trust'),signing=process.argv.includes('--signing'),handoff=!trust&&!signing;
const evidence='../../docs/evidence/'+(signing?'signing':trust?'release-trust':'release')+'-sites.json';
const groups=signing?['ensureLocalCustodyKey']:['rekorPostJson','DELEGATION_LEDGER_SUFFIX',...trust?[]:['requireMatch']];
const images=signing?{'peer-address':'760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65','peer-text':'2fa6b5253f8d9c39a81b751850ebd2ab356a723bf357660ca2e9ea5703d92f2b'}:trust?{'release-eligibility':'f844b1efbc220799567ba940bd39c5a02fbc678a49ee5b0bfd553c89c1a33625','account-eligibility':'9a4b15791f557a8fa68af4313e2b52fead33cf7688baa824c21ec66a68127e9b'}:{'measured-owner':'1b420669d0d602fe533d1515da5f2928326242d7d111b4acdd91254b98e9f7ef','measured-wide':'823780b8452775f748c4dd0cf7500484220cd2263b4860e4b4cc11025443c895'};
const functions=text=>parse(text,{ecmaVersion:'latest',sourceType:'module'}).body.map(n=>n.declaration??n).filter(n=>n.type==='FunctionDeclaration');
// Zero, one, booleans, null and empty text are left out. They count or reset.
function constants(node){
 const found=[];
 (function visit(x){
  if(!x||typeof x!=='object')return;
  if(Array.isArray(x))return x.forEach(visit);
  if(x.type==='Literal'&&![0,1,'',null,true,false].includes(x.value))found.push(x.raw);
  if(x.type==='TemplateElement'&&x.value.raw)found.push(x.value.raw);
  for(const key in x)if(key!=='type')visit(x[key]);
 })(node);
 return found;
}
function list(bundle){
 const review=runtimeReview(bundle),out=[];
 for(const {path,rows} of review.callbacks.modules){
  const text=bundle.assets[path].bodyText,lines=text.split('\n'),owners=functions(text);
  for(const row of rows.filter(r=>groups.includes(r.entry))){
   const byOwner=new Map();
   for(const c of row.callbacks){
    const start=lines.slice(0,c.line-1).reduce((n,l)=>n+l.length+1,0)+c.column,body=Buffer.from(text.slice(start)).subarray(0,c.bytes).toString();
    assert.equal(sha(body),c.sha256);assert.equal(c.reviewed,undefined,'Already reviewed');
    const inside=owners.filter(n=>n.start<=start&&start+body.length<=n.end);assert.equal(inside.length,1,c.name);
    const [owner]=inside;if(!byOwner.has(owner))byOwner.set(owner,[]);
    byOwner.get(owner).push({name:c.name,sha256:c.sha256,offset:start-owner.start});
   }
   out.push({module:path,group:row.entry,category:row.classification.category,sites:row.callbacks.length,
    functions:[...byOwner].map(([n,sites])=>({name:n.id.name,bytes:Buffer.byteLength(text.slice(n.start,n.end)),sha256:sha(text.slice(n.start,n.end)),constants:constants(n),sites}))});
  }
 }
 assert.deepEqual(out.map(x=>x.group).sort(),[...groups].sort());
 for(const row of out)assert.equal(row.category,row.group==='requireMatch'?'generic-interpreter':'model-target',row.group);
 if(signing)return out;
 const interpreted=review.decisions.generic.find(row=>row.entry==='requireMatch');
 // That review covers the two measured images and no other.
 assert.equal(interpreted?.library,trust?undefined:53);
 assert.equal(review.decisions.modelTargets.some(row=>row.entry==='requireMatch'),trust);
 assert.equal(review.decisions.counts.genericCallbacks+review.decisions.counts.modelTargetCallbacks,review.callbacks.totals.libraryAndMixed);
 return out;
}
const lists=[],bundles=[];
for(const [name,want] of Object.entries(images)){const raw=fs.readFileSync('build/'+name+'.json');assert.equal(sha(raw),want);bundles.push(JSON.parse(raw));lists.push(list(bundles.at(-1)))}
// Both images hold the same functions, so one review can cover them.
assert.deepEqual(lists[0],lists[1]);
// Say which functions are still the ones listed for the first two images.
if(trust){const known=new Set(JSON.parse(fs.readFileSync('../../docs/evidence/release-sites.json')).groups.flatMap(g=>g.functions).map(f=>f.sha256));for(const f of lists[0].flatMap(g=>g.functions))f.sameAsBefore=known.has(f.sha256)}
// An unrelated byte change preserves all 53 functions but loses the review.
if(handoff)for(const bundle of bundles){
 const path='/index.html',html=bundle.assets[path];
 const other={...bundle,assets:{...bundle.assets,[path]:{...html,bodyText:html.bodyText+' '}}};
 const {decisions}=runtimeReview(other);
 assert.equal(decisions.modelTargets.find(row=>row.entry==='requireMatch')?.library,53);
 assert.equal(decisions.generic.some(row=>row.entry==='requireMatch'),false);
}
// Change each function in the library and in the served file, so that both still
// agree. The pinned digests must refuse it.
const refused={},[bundle]=bundles,libraryPath='/artifacts/prism-runtime-library.json';
for(const {module,functions:all} of lists[0])for(const {name} of all){
 const text=bundle.assets[module].bodyText,node=functions(text).find(n=>n.id.name===name),head=text.slice(node.start,node.body.start+1),swap=t=>{assert.equal(t.split(head).length,2,name);return t.replace(head,()=>head+'void 7;')};
 const lib=JSON.parse(bundle.assets[libraryPath].bodyText),driver=lib.drivers[module==='/manager-app.js'?'controller':'edgeHost'],at=driver.findIndex(x=>typeof x==='string'&&x.includes(head));
 assert.ok(at>=0,name);driver[at]=swap(driver[at]);
 const altered={...bundle,assets:{...bundle.assets,[module]:{...bundle.assets[module],bodyText:swap(text)},[libraryPath]:{...bundle.assets[libraryPath],bodyText:JSON.stringify(lib)}}};
 assert.throws(()=>runtimeReview(altered),error=>{refused[name]=error.message.split('\n')[0];return true},name);
}
const report={type:'prism.release-sites.v1',approved:false,reviewedGroups:handoff?['requireMatch']:[],images:Object.values(images),groups:lists[0],changedFunctionsRefused:refused};
if(process.argv.includes('--update'))fs.writeFileSync(evidence,JSON.stringify(report,null,1)+'\n');
else assert.deepEqual(report,JSON.parse(fs.readFileSync(evidence)));
for(const g of report.groups)console.log(g.group,g.sites,'callbacks in',g.functions.length,'functions');
console.log(Object.keys(refused).length,'changed functions refused:',[...new Set(Object.values(refused))].join('; '));
