// Verify independent bindings of the 3 ensureLocalCustodyKey sites and
// 5 renderBootstrapAnchorHtml-group (serveEntry) sites on shared-enrollment
// (5c182ab6) and issuer-ui (14b40ff4), keeping ()=>null and
// renderBootstrapAnchorHtml open. See PR #8 issuecomment-8012560055.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {issuerUiImage,sharedEnrollmentImage} from '../verifier/signing-journey.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {primitiveReviewSnapshot} from '../verifier/host-sites.mjs';
import {reviewedEntrySites,reviewedRefreshSites} from '../verifier/entry-refresh-sites.mjs';

const targets=[
 ['shared-enrollment','build/shared-enrollment.json',sharedEnrollmentImage],
 ['issuer-ui','build/issuer-ui.json',issuerUiImage]
];
const checks=[
 ['/manager-app.js',reviewedRefreshSites,['ensureLocalCustodyKey','(anonymous)','9717c1301c84862d2db159e5e204ad5520dc342de5ae8595036d79b29bf0f50c']],
 ['/artifacts/edge-translator-shim.js',reviewedEntrySites,['renderBootstrapAnchorHtml','renderBootstrapAnchorHtml','4376ebaa209086a12d83d53583781710b2fe5632aff34eb3cbe48f8220b51931']]
];
assert.equal(reviewedRefreshSites.length,3);
assert.equal(reviewedEntrySites.length,5);
let totalRefused=0;
for(const [label,file,pin] of targets){
 const raw=readFileSync(file);
 assert.equal(createHash('sha256').update(raw).digest('hex'),pin,label);
 const image=JSON.parse(raw),review=runtimeReview(image);
 const snap=primitiveReviewSnapshot(image);
 for(const [modPath,sites,[heldEntry,heldName,heldHash]] of checks){
  const tree=parse(image.assets[modPath].bodyText,{ecmaVersion:'latest',sourceType:'module',locations:true});
  const rows=review.callbacks.modules.find(m=>m.path===modPath).rows;
  const bare=structuredClone(rows);
  for(const r of bare)for(const c of r.callbacks)delete c.reviewed;
  const pristine=structuredClone(bare);
  snap(modPath,pristine,tree);
  const heldRow=rows.find(r=>r.entry===heldEntry);
  assert.deepEqual(pristine.find(r=>r.entry===heldEntry),heldRow,label+' '+modPath+' '+heldEntry);
  const heldHit=heldRow.callbacks.filter(c=>c.name===heldName&&c.sha256===heldHash);
  assert.equal(heldHit.length,1,label+' held '+heldName);
  assert.ok(!heldHit[0].reviewed,label+' must keep open: '+heldName);
  for(const [entry,name,h,category,owners] of sites){
   const idx=rows.findIndex(r=>r.entry===entry);
   const hits=rows[idx].callbacks.flatMap((c,j)=>
    c.name===name&&c.sha256===h&&c.reviewed?.owner===owners[0]&&c.reviewed?.category===category?[j]:[]);
   assert.equal(hits.length,1,label+' '+entry+' '+name);
   assert.deepEqual(pristine[idx].callbacks[hits[0]],rows[idx].callbacks[hits[0]],label+' snap '+entry+' '+name);
   for(const change of [{line:0},{sha256:'0'.repeat(64)}]){
    const altered=structuredClone(bare);
    Object.assign(altered[idx].callbacks[hits[0]],change);
    assert.throws(()=>snap(modPath,altered,tree),change.sha256?/Unreviewed host helper/:/Moved host helper/);
    totalRefused++;
   }
  }
 }
 console.log(label,pin.slice(0,8),review.decisions.counts.genericCallbacks,'reviewed,',review.decisions.counts.modelTargetCallbacks,'open');
}
assert.equal(totalRefused,32);
console.log('8 refresh/entry sites verified on both images (2 policy sites open). Refused',totalRefused,'site changes.');
