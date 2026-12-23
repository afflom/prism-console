// Independent replay of the earlier handoff inventory against each complete
// projection. Run together with tests/authority-helpers.mjs --routed.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const prior=JSON.parse(readFileSync('../../docs/evidence/release-sites.json'));
const owners=prior.groups.find(g=>g.group==='requireMatch').functions.filter(f=>f.name!=='checkedGraphOperations');
assert.equal(owners.length,17);
const inventory=owners.map(f=>[f.name,f.sites.map(c=>[c.name,c.sha256])]);
assert.equal(sha(JSON.stringify(inventory)),'4bdce00b49a8eb39ace909facbb7bc9ac24081aae82b0a6591b6cac77bd7f9e2');
const path='/manager-app.js',library='/artifacts/prism-runtime-library.json';
const images={
 'routed-headers':'6af1e036a836ba6cbad1ec6377bcf47fd4da8a948703dba3fd55fe464e152be9',
 'routed-text':'dad17f6fd7b7310f7b06d372998f246dc63bc9b552a41cc4a459b5c1dd2c818f'
};
function exercise(code,settings){
 const {handoffModel,partitionPlan,testnetReview}=settings;
 assert.equal(Object.keys(handoffModel.steps).length,42);
 const {stageParts,joinBytes,sameBytes,isReceipt,coversStandards}=runInNewContext(
   code.join('\n')+'\n;({stageParts,joinBytes,sameBytes,isReceipt,coversStandards})',
   {handoffModel,partitionPlan,Uint8Array});
 const raw=Buffer.from('😀'.repeat(24999)+'😁');
 const split=limit=>stageParts('/example.txt',raw,limit);
 for(const limit of [38500,38501]){
   const parts=split(limit);
   assert.deepEqual(Array.from(parts,p=>p.length),[38500,38500,23000]);
   for(const p of parts)new TextDecoder('utf-8',{fatal:true}).decode(p);
   assert.ok(sameBytes(joinBytes(parts),raw));
   assert.ok(!sameBytes(joinBytes(parts.reverse()),raw));
 }
 assert.throws(()=>split(0),/Invalid release part size/);
 assert.throws(()=>split(1),/Oversized indivisible/);
 assert.throws(()=>stageParts('/example.txt',new Uint8Array(),1),/Empty release asset/);
 const id='a'.repeat(handoffModel.receipt[0]);
 assert.ok(isReceipt(id));
 handoffModel.receipt[0]++;
 assert.ok(!isReceipt(id));
 const contract=testnetReview.contract.verification;
 const catalog=['one','two'].map(id=>({id,validatorIntegrity:'digest',authority:'test'}));
 const rows=catalog.map(({id:standardId,validatorIntegrity,authority})=>({
   standardId,validatorIntegrity,authority,conformance:'full',passedChecks:1,negativeChecks:1,failedChecks:0
 }));
 assert.ok(coversStandards(catalog,rows,contract));
 for(const bad of [[],[rows[0]],[rows[0],rows[0]],...[{failedChecks:1},{passedChecks:0},
   {negativeChecks:0},{negativeChecks:contract.maximumCount+1}].map(change=>[rows[0],{...rows[1],...change}])]){
   assert.ok(!coversStandards(catalog,bad,contract));
 }
}
for(const [name,pin] of Object.entries(images)){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(sha(raw),pin);
 const bundle=JSON.parse(raw),text=bundle.assets[path].bodyText;
 const tree=parse(text,{ecmaVersion:'latest',sourceType:'module'});
 const {callbacks,decisions}=runtimeReview(bundle);
 const row=callbacks.modules.find(m=>m.path===path).rows.find(r=>r.entry==='requireMatch');
 assert.equal(row.callbacks.length,60);
 const starts=[0];
 for(const match of text.matchAll(/\n/g))starts.push(match.index+1);
 const code=[],settings={};
 for(const node of tree.body)for(const d of node.declarations??[]){
   if(['partitionPlan','handoffModel','testnetReview'].includes(d.id.name))
     settings[d.id.name]=JSON.parse(text.slice(d.init.start,d.init.end));
 }
 let checked=0;
 for(const f of owners){
   const node=tree.body.find(n=>n.type==='FunctionDeclaration'&&n.id.name===f.name);
   const body=text.slice(node.start,node.end);
   assert.equal(sha(body),f.sha256,f.name);
   code.push(body);
   const hits=row.callbacks.filter(c=>c.reviewed?.owner===f.name);
   assert.deepEqual(hits.map(c=>{
     const start=starts[c.line-1]+c.column;
     assert.equal(sha(Buffer.from(text.slice(start,node.end)).subarray(0,c.bytes)),c.sha256);
     return {name:c.name,sha256:c.sha256,offset:start-node.start};
   }),f.sites);
   checked+=hits.length;
   // Change both copies, so a consistency check alone cannot catch it.
   const head=text.slice(node.start,node.body.start+1);
   const change=s=>{
     assert.equal(s.split(head).length,2);
     return s.replace(head,()=>head+'void 7;');
   };
   const lib=JSON.parse(bundle.assets[library].bodyText),driver=lib.drivers.controller;
   const at=driver.findIndex(p=>typeof p==='string'&&p.includes(head));
   assert.ok(at>=0);
   driver[at]=change(driver[at]);
   const altered={...bundle,assets:{...bundle.assets,
     [path]:{...bundle.assets[path],bodyText:change(text)},
     [library]:{...bundle.assets[library],bodyText:JSON.stringify(lib)}}};
   assert.throws(()=>runtimeReview(altered),/Changed handoff helper/,f.name);
 }
 assert.equal(checked,44);
 assert.equal(row.callbacks.filter(c=>c.reviewed?.category==='generic-interpreter').length,39);
 assert.equal(decisions.modelTargets.find(r=>r.entry==='requireMatch').library,15);
 exercise(code,settings);
 const html=bundle.assets['/index.html'];
 const changed={...bundle,assets:{...bundle.assets,'/index.html':{...html,bodyText:html.bodyText+' '}}};
 const fallback=runtimeReview(changed).decisions;
 assert.equal(fallback.modelTargets.find(r=>r.entry==='requireMatch').library,60);
 assert.equal(fallback.counts.modelTargetCallbacks,703);
 console.log(name,checked,'sites,',owners.length,'substitutions refused, 15 application sites remain in requireMatch');
}
