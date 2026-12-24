// Compare with the earlier independently reviewed browser and edge sites.
// Run after the served, factored, issuer and identity builds. Do not infer an
// approval for a new image from matching helper text alone.
import assert from 'node:assert/strict';
import {successor,successorImages} from './successor-images.mjs';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parse} from 'acorn';
import {edgeCallbackInventory} from '../verifier/edge-decisions.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {reviewPrimitiveSites} from '../verifier/host-sites.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const read=path=>JSON.parse(readFileSync(path));
const previous=read('../../docs/evidence/clock-sites.json');
const edge='/artifacts/edge-translator-shim.js';
const access=[
 ['ISSUER','oidcJson','819bb0c5b84bc12cb0a86643bdd9f509c07cfe133a2fa1dfc451cd1d7d3ed0c9'],
 ['ISSUER','issuerSign','074334ab48c74356821aa07b1a63587c7ce41b17d80b262febd9070af1239aad'],
 ['INTEROP','projectionBytes','e01b0c9d8f1fc634bb0afba1739af1a9c370c2db8287e8bb1bd02e624e13170e']
].map(([entry,name,sha256])=>({entry,owner:name,name,sha256}));
// The successor controller changes two enclosing declarations.
// verifyServedSuccessor also pins their complete definitions.
const changedOwners=new Map([
 ['checkedGraphOperations','f0476c5d29a116642f4168e8737f8d9d6b0972574f7a6372ed699204114d62e8'],
 ['releaseReview','3480f8c67c5f901395417fc8a6b259bb2914850caf1685bb4816914ac1c6e4d1']
]);
const routed=successor||process.argv[2]==='--routed';
const peer=routed||process.argv[2]==='--peer-address';
assert.equal(process.argv.length,peer?3:2);
for(const name of successor?[successor]:routed?['routed-headers','routed-text']:peer?['peer-address']:['served-directory','factored-directory','issuer-controls','identity-browser']){
 const identity=peer||name==='identity-browser';
 const ownersForImage=new Map(changedOwners);
 if(identity)ownersForImage.set('runCrossOsUserInteropCheck',peer?
   '1a5f91dc68ce30db801e31a593e13a96627bc51858425df7bcaef00608e04da7':
   'ce7b74246d56c2335c238aa76a626cb5afa22c68a38063da6cd959ecac1044f4');
 const bundle=read('build/'+name+'.json');
 if(successor)assert.equal(sha(JSON.stringify(bundle)),successorImages[successor]);
 if(peer&&!routed)assert.equal(sha(JSON.stringify(bundle)),'760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65');
 const {callbacks,decisions}=runtimeReview(bundle);
 let reviewed=0;
 for(const {path,rows} of callbacks.modules){
   if(identity&&path==='/manager-app.js'){
     const group=rows.find(r=>r.entry==='runCrossOsUserInteropCheck');
     for(const fn of ['runCrossOsUserInteropCheck','identityReceipt']){
       const hits=group.callbacks.filter(c=>c.name===fn);
       assert.equal(hits.length,1);
       assert.equal(hits[0].reviewed,undefined);
     }
   }
   if(peer){
     const application=path===edge?['peerAddress','projectionActor','projectionRequest']:
       ['peerAddress','progressMatches','renderAccountProgress','accountProgressReceipt','isValidHandleLocal','checkHandleLive'];
     for(const fn of application){
       const hits=rows.flatMap(r=>r.callbacks).filter(c=>c.name===fn);
       assert.equal(hits.length,1,fn);
       assert.equal(hits[0].reviewed,undefined,fn);
     }
   }
   const baseline=previous.modules.find(m=>m.path===path);
   const sites=path===edge?[...baseline.sites,...access]:baseline.sites;
   assert.equal(sites.length,path===edge?16:22);
   const text=bundle.assets[path].bodyText;
   const tree=parse(text,{ecmaVersion:'latest',sourceType:'module',locations:true});
   const starts=[0];
   for(const match of text.matchAll(/\n/g))starts.push(match.index+1);
   const inventories=path===edge?[rows,edgeCallbackInventory(bundle).rows]:[rows];
   for(const inventory of inventories){
     const bare=structuredClone(inventory),seen=new Set();
     for(const site of sites){
       const owners=tree.body.filter(n=>(n.id?.name??n.declarations?.[0]?.id.name)===site.owner);
       assert.equal(owners.length,1,site.owner);
       const [owner]=owners;
       if(site.enclosing)assert.equal(sha(text.slice(owner.start,owner.end)),ownersForImage.get(site.owner)??site.enclosing);
       const group=bare.find(row=>row.entry===site.entry);
       const hits=group.callbacks.filter(c=>c.name===site.name&&c.sha256===site.sha256&&c.reviewed?.owner===site.owner);
       assert.equal(hits.length,1,site.owner+' '+site.name);
       const [hit]=hits,start=starts[hit.line-1]+hit.column;
       assert.ok(!seen.has(start)&&start>=owner.start&&start<owner.end);
       seen.add(start);
       assert.equal(sha(Buffer.from(text.slice(start,owner.end)).subarray(0,hit.bytes)),site.sha256);
       assert.equal(hit.kind,'library');
       delete hit.reviewed;
     }
     if(routed&&path==='/manager-app.js'){
       const extra=bare.find(r=>r.entry==='requireMatch').callbacks.filter(c=>c.reviewed);
       assert.equal(extra.length,successor?44:39);
       for(const c of extra){
         assert.equal(c.reviewed.category,'generic-interpreter');
         seen.add(starts[c.line-1]+c.column);
         delete c.reviewed;
       }
       reviewed+=extra.length;
     }
     const again=structuredClone(bare);
     reviewPrimitiveSites(bundle,path,again,tree);
     assert.deepEqual(again,inventory);
     const substitute={...bundle,reviewTest:1},fallback=structuredClone(bare);
     reviewPrimitiveSites(substitute,path,fallback,tree);
     assert.deepEqual(fallback,bare);
     // An intact hash cannot validate a site outside its enclosing function.
     for(const row of bare)for(const cb of row.callbacks){
       if(!seen.has(starts[cb.line-1]+cb.column))continue;
       const altered=structuredClone(bare);
       altered.find(r=>r.entry===row.entry).callbacks[row.callbacks.indexOf(cb)].line=0;
       assert.throws(()=>reviewPrimitiveSites(bundle,path,altered,tree),assert.AssertionError);
     }
   }
   reviewed+=sites.length;
 }
 assert.equal(reviewed,successor?82:routed?77:38);
 const {modelTargetCallbacks,genericCallbacks}=decisions.counts;
 assert.equal(modelTargetCallbacks,(successor?701:peer?703:identity?701:699)-reviewed);
 assert.equal(genericCallbacks,(successor?174:166)+reviewed);
 assert.equal(modelTargetCallbacks+genericCallbacks,callbacks.totals.libraryAndMixed);
 console.log(name,{reviewed,modelTargetCallbacks,genericCallbacks});
}
