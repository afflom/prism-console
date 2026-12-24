// Called by #27's disconnected browser controls. Keep the synthetic machine
// counterpart and all positive journey reports in memory, never as evidence.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {journeyDigests,checkJourneyShape,requireJourneys} from '../verifier/release-journeys.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
const pack=x=>Buffer.from(JSON.stringify(x));
export async function replaySuccessor(raw,run,independent){
 assert.equal(sha(raw),'f200541f6506ee6ee498f0af9d3e78f1ddbe520646674adc326b71ac68a1a63e');
 const {verifyFormDistribution}=await import(resolve(independent,'verifier/form-release.mjs'));
 // #30 aba40809, the exact four reviewed edits.
 const edits=[{op:'definePage',value:'Handoff'},{op:'setPageTitle',control:'Handoff',value:'Übergabe 引き渡し 🚀'},
   {op:'setPageText',control:'Handoff',value:'Δ rebuilt'},
   {op:'setTransition',prism:'prism-compiler',from:'Idle',event:'summon',value:'OfflineReady'}];
 const expectedSource=JSON.parse(raw).manifest.sourceBlake3;
 const reply=await run({action:'rebuild_workspace',context:{view:'bundle',edits,expectedSource}});
 assert.ok(!reply.isError,reply.structuredContent.code);
 const child=reply.structuredContent.bundle,bytes=pack(child);
 assert.equal(sha(bytes),'3179d9e5e9357e319f7c51b53fd92595f802a92bcc425a1ec23fc733a2b21a15');
 const replay=verifyFormDistribution(raw,undefined,edits,{bundle:sha(bytes),kernel:child.manifest.sha256});
 assert.equal(replay.bundle,sha(bytes));
 assert.equal(replay.functions,830);
 assert.equal(replay.assets,42);
 return bytes;
}

export function checkPair(raw,successor,ledger,original,reviewed,rejected,records){
 assert.equal(records,397);
 assert.equal(rejected.length,5);
 const image=JSON.parse(raw),installed=sha(raw);
 const graph=JSON.parse(image.assets['/artifacts/prism-workspace-source.json'].bodyText).graph;
 const shared=JSON.parse(image.assets['/artifacts/console-ui-model.json'].bodyText).userJourneys.find(r=>r.id==='MJ-38');
 const journeys=[...graph.machineContracts,shared].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0).map(({id,steps})=>{
   const outcomeSha256=sha('synthetic-only:'+id);
   const engine={requests:1,outcomeSha256};
   return {id,steps,source:id==='MJ-38'?'userJourneys':'workspaceGraph.machineContracts',
     enginesAgree:true,outcomeSha256,native:engine,portable:engine};
 });
 const fixture={candidate:{sha256:installed,kernelSha256:image.manifest.sha256},scope:'publisher-testnet',
   environment:{ledger},inventory:{expected:journeys.map(r=>r.id)},journeys};
 const pair=(b,m=fixture)=>({browser:pack(b),machine:pack(m)});
 function test(reports,bound=journeyDigests(reports)){
   return checkJourneyShape(image,installed,reports,bound,ledger);
 }
 const reports=pair(reviewed);
 test(reports);
 assert.throws(()=>requireJourneys(image,installed,reports,journeyDigests(reports),ledger),/Missing independent publisher machine replay/);
 const signed=journeyDigests(reports);
 assert.throws(()=>test(pair(original),signed),/Journey review changed/);
 assert.throws(()=>test(pair({...reviewed,bundleSha256:sha(successor)})),assert.AssertionError);
 assert.throws(()=>test(pair(reviewed,{...fixture,candidate:{...fixture.candidate,sha256:sha(successor)}})),assert.AssertionError);
 for(const b of rejected)assert.throws(()=>test(pair(b)),/Incomplete journey J-29/);
 console.log({scope:'In-memory pair control only',installed,rebuilt:sha(successor),records,
   browser:reviewed.observed.length,machineShapes:journeys.length,refused:rejected.length+3});
}
