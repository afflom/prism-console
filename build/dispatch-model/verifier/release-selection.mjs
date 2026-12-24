// Check that the edge reads its release rules from the source model, and that
// only reviewed code applies them.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import * as trust from './release-trust.mjs';
import {requestReview,dispatchPart,priorCheck,matchDispatchHelpers} from './edge-dispatch.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),input=$input=>({$input});
const source=bundle=>JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
// The rules as reviewed, with the one editable number at its default.
const rules='ef76c6b1cb9965ea028374d65139b5e2bc2fd012d38e8f51fdab231ff0672e9a';
export const field={$json:{$get:[input('runtime'),'releaseSelection']}};
// The delegation ledger name was the first statement of its group. It is in
// the model now, so the group starts at its first function. Its name stays.
export function opening(bundle,entry){
 // The projected inputs and source adapters precede browserSamples.
 // Keep those callbacks with the probes, outside account observations.
 if(entry==='browserSamples'&&source(bundle).runtime.browserProbes)return 'probes';
 return entry==='DELEGATION_LEDGER_SUFFIX'&&source(bundle).runtime.releaseSelection?'versionAllows':entry;
}
// An effect route can select only the protected host actions reviewed here.
// Check both the projected policy and the guest guard before comparing the
// rest of the combined release/clock/effect check to its earlier digest.
export function checkedRoutes(policy){
 if(!Object.hasOwn(policy,'routes'))return {};
 const routes=[
   {operations:['fetch_cid','fetch_ipns'],field:'path',match:'path',operand:['directory','path'],action:'directory'},
   {operations:['ed25519_verify'],field:'text',match:'prefix',operand:['policy','delegatedPrefix'],action:'verifyGrant'}
 ];
 assert.deepEqual(policy.routes,routes,'Changed effect routes');
 return {routes};
}
function releaseCheck(runtime,check){
 if(!runtime.edgeEffectPolicy||!Object.hasOwn(runtime.edgeEffectPolicy,'routes'))return check;
 const {routes}=checkedRoutes(runtime.edgeEffectPolicy);
 const copy=structuredClone(check);
 const expected=copy.unless.$all.at(-1).$all.at(-1).$equal[1].$canonical;
 assert.deepEqual(expected.routes,routes,'Changed effect route guard');
 delete expected.routes;
 return copy;
}
export function releaseModelPart(runtime){
 assert.ok(!Object.hasOwn(runtime,'edgeDispatch')||Object.hasOwn(runtime,'edgeCalls')&&runtime.releaseSelection,'Dispatch rules without the edge call model');
 const model=runtime.releaseSelection;
 if(!model)return '';
 const {refreshSeconds}=model;
 assert.ok(Number.isSafeInteger(refreshSeconds)&&refreshSeconds>=60&&refreshSeconds<=300,'Release refresh out of range');
 const revised=trust.active(runtime);
 assert.equal(sha(canonical({...model,refreshSeconds:300})),revised?revised.rules:rules,'Unreviewed release rules');
 if(revised)assert.ok(runtime.edgeCalls&&runtime.edgeEffectPolicy,'Release trust rules without the edge call and effect models');
 const output=runtime.services['compiler.edgeHost'].output;
 const tail=[';const releaseModel=',field];
 let extra='';
 if(Object.hasOwn(runtime,'edgeCalls')){
   const check=output.checks.find(c=>c.error==='INVALID_RELEASE_SELECTION');
   const clock=sha(canonical(releaseCheck(runtime,priorCheck(runtime,check))));
   const effects=Object.hasOwn(runtime,'edgeEffectPolicy');
   if(effects){
     assert.equal(clock,revised?revised.check:'52caff1957b91d9491e81d0137fd6b86957579c418e455a2c27e286ea6aa9392','Changed combined release and effect check');
     tail.unshift(';const edgeEffectPolicy=',{$json:{$get:[input('runtime'),'edgeEffectPolicy']}});
   }
   const editable=effects||clock==='ee07679d5cefed4fd3d5d96693cf20b35307d930ef212a412c24b0c285578eb6';
   if(!editable)assert.equal(clock,'9c8dfa90f8d6458c0f898a03c59adc6aeed5de015f05dec41bc601de8d6beb1f');
   const {streamKeepaliveMs}=runtime.edgeCalls;
   assert.ok(Number.isSafeInteger(streamKeepaliveMs)&&streamKeepaliveMs>=15000&&streamKeepaliveMs<=(editable?30000:15000));
   assert.deepEqual(runtime.edgeCalls,{type:'prism.edge.calls.v1',exports:{
     claims:'identity_claims',session:'oauth_session',permits:'oauth_permits',finalize:'draft_entry'
   },streamKeepaliveMs},'Unreviewed edge call plan');
   tail.push(';const edgeCalls=',{$json:{$get:[input('runtime'),'edgeCalls']}});
   extra=';const edgeCalls='+JSON.stringify(runtime.edgeCalls);
   const dispatch=dispatchPart(runtime);
   if(dispatch){tail.push(...dispatch.tail);extra+=dispatch.text}
 }
 tail.push({$at:[input('pieces'),3]});
 assert.deepEqual(output.value.at(-1).$join.slice(-tail.length),tail,'The rules do not come from the source model');
 assert.equal(output.checks.filter(c=>c.error==='INVALID_RELEASE_SELECTION').length,1);
 return ';const releaseModel='+JSON.stringify(model)+extra;
}
// Exact bodies of the callbacks in both groups, in order. They stay counted
// as application code until someone other than the author reviews them.
export const helpers={
 rekorPostJson:[
  ['rekorPostJson','855994d66ddcff9b227a736d6c6c03fe9ed6624510f83e17e6f19bb8a0f03335'],
  ['rekorFetchSortedEntries','eb734721f1913fe521374782449d8240531378b4d026e3fd6aa3ae7d2711d094'],
  ['(anonymous)','bc04c01ce3b0e332eab4fbdc5403a3478da79364859687ad19782555b8b2357e'],
  ['(anonymous)','1d15a0d9ab115febe6f870b59312bf742011dbfd8d54bc12b065dbfae4e1600e'],
  ['verifyRekorEnvelope','c427e69897a5238503e2a93f47c4789d669ec7e6b1791b4ef798e30b46166e07'],
  ['decodeKernelBundle','939f347a35d27168216b343a11a31c990a94319ad32132d1bf358f4bb53c4874'],
  ['verifyAndDecodeKernelEntry','2b53b5f390e4ebe38e23a960e176ec0f07b7a81bd2536bd966a04c76a89d0d79']
 ],
 DELEGATION_LEDGER_SUFFIX:[
  ['versionAllows','c557113afe7ddbf48e59711ce9e3448201af50b68009effcb332d32092d5cb96'],
  ['(anonymous)','86cd7aa079b4b2a9752d371c6d79fc5aed9bd36fa875be3e06e8c0225bdcabf1'],
  ['(anonymous)','71812f9cb092dc928dc7d3d8c9bcecdf82d70a46a8925333853627390931cc4f'],
  ['(anonymous)','80915be982ca7bef990f05fdd75f5b604d860f0cbad8d2760baa8886f1ea5463'],
  ['firstVerified','ff0533753c3e9513a7bf96d21c4ea36c599aab8c4ee9396da77bb6b61e0303f3'],
  ['resolveDelegatedOperatorKeys','7bd909022410b8749a12d24cd21c1eb68590cdecf3c30e4df652cf0029424b35'],
  ['(anonymous)','a2fc0a9eacd6d064b87d035033ea7e3eb11526e4097af5ddc0d68cfbf18b1454'],
  ['resolveEdgeKernel','70ddaddcb6b6640349805348d74794ee959375d403d5541032a018423a41e285'],
  ['v','c26d4ccfa5aae0a56b81bf3cb3c12c2c81dc7e79a93b4825aba1db162a347a9e'],
  ['(anonymous)','4a8e359a7b42ae577cb4d535bd0d29b773dfc622ec883ad6a2038a6961648b7c'],
  ['(anonymous)','fbf965692b0cc29d8f47e4a3c75ec0e20842f88bb83513ee84a7e8878bbf1061'],
  ['o','4cf345e76f05cb1ac439b96f142d96b862b015a8e11df5a3e169f988f4deeffd'],
  ['K','1e1b159427604dc992da3db1f31fe7da046625c81b73ec4a3f38bd8bc7902623'],
  ['(anonymous)','9a8add6894434858979a914e2e9b2901367cface5cbfaa8a11eb1b0dfdfbc719'],
  ['head','3df98f13727d7c13745c684cede4460425e0af9ca42badbb3a23c75832449197'],
  ['(anonymous)','bf814461577380d099708193265579c1cc7edeaf94ffbcfbb9227ef7b672a742'],
  ['(anonymous)','ea4caac823a683dda00294a535a972f697b1edf318aff6c9e08d7bbce9c88d5d'],
  ['release','fe1a8886501541703370f7d1206fe77f0b4b82188401bf03f0b2aa46b174b385'],
  ['site','81d75f0ad48e2a0c225fe6c743920a172e886c2b1065d55567664bfd5f5e42fa'],
  ['resolveChunkedAsset','3eaf83bb75c18064ee5a9d935a353221e8baa12be753e1b29e22517485206bd4'],
  ['(anonymous)','cc0de2bc330b4b8110900419f01163ed297bd4ca3731d119443615ea24cf6877']
 ]
};
export function matchReleaseHelpers(rows,tree,runtime){
 // Nothing but these functions stands between the two group boundaries.
 const at=name=>tree.body.findIndex(n=>n.id?.name===name),part=tree.body.slice(at('rekorPostJson'),at('createHostEnv'));
 assert.ok(part.length&&part.every(n=>n.type==='FunctionDeclaration'),'Release rules outside the source model');
 const found=Object.fromEntries(['rekorPostJson','DELEGATION_LEDGER_SUFFIX'].map(entry=>{
   const row=rows.find(r=>r.entry===entry);assert.deepEqual([row.mixed,row.model],[0,0]);
   return [entry,row.callbacks.map(c=>[c.name,c.sha256])];
 }));
 assert.deepEqual(found,trust.active(runtime)?.helpers??helpers,'Changed release helper');
}

// Verify the actual consumer as well as the declaration. A rebound library
// must not substitute a literal export or timer. This grants no classification.
export function verifyEdgeConsumer(runtime,rows,tree,text){
 const routed='548bcce6dc702fc880283fa93637d3f2302f0f236d19894f62ceb5cac865f3d3';
 const effects=rows.filter(row=>row.entry==='execEffect').flatMap(row=>row.callbacks);
 if(Object.hasOwn(runtime.edgeEffectPolicy??{},'routes')||effects.some(c=>c.sha256===routed)){
   assert.ok(runtime.edgeEffectPolicy?.routes&&runtime.edgeCalls&&runtime.releaseSelection,'Missing effect route model');
   releaseModelPart(runtime);
   assert.deepEqual(effects.map(c=>[c.name,c.sha256]),[['execEffect',routed]],'Changed effect route consumer');
 }
 if(!Object.hasOwn(runtime,'edgeCalls'))return;
 assert.ok(runtime.releaseSelection,'Missing edge call projection');
 matchDispatchHelpers(runtime,tree,text);
 const consumers=rows.filter(row=>row.entry==='runKernelRequest')
   .flatMap(row=>row.callbacks).filter(cb=>cb.name==='runKernelRequest');
 assert.equal(consumers.length,1);
 if(['338ddef6486cbb2629cbe66c7e0e7db3a7b4b6b7b3a0a0d392f6da8dd8d86fce',...runtime.edgeDispatch?.review?.request?[requestReview.helpers.runKernelRequest]:runtime.edgeDispatch?['5f14aef721ef9051552dd29ff0a98f55b4ca4fbcb5ae457f28541eeb4a241ef1']:[]].includes(consumers[0].sha256)){
   const limits=tree.body.filter(node=>node.declarations?.some(d=>['MAX_EFFECT_STEPS','MAX_REQUEST_STEPS'].includes(d.id.name)));
   assert.equal(limits.length,1);
   assert.equal(text.slice(limits[0].start,limits[0].end),'const MAX_EFFECT_STEPS=32,MAX_REQUEST_STEPS=48;','Changed request budget');
   return;
 }
 assert.equal(consumers[0].sha256,'549a898a4403c0abe3f31aad7d85fb52e163c2bcb4fc342a6bbe2223e5638b58','Changed edge call consumer');
}
