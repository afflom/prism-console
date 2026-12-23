import {proposalDecisions,decisionGuard} from './proposal-decisions.mjs';
import {operationReview,operationGuard} from './operation-review.mjs';
import {graphPolicy,graphGuard} from './graph-version.mjs';
import {pinnedAssets} from './handoff-review.mjs';
import {digest} from './lowering.mjs';
import {testnetProgram} from './protocol.mjs';
import {sealedProgram,releaseAssetLayout} from './sealed.mjs';
// Offline review inputs. None of these values grant publisher admission.
import assert from 'node:assert/strict';
export const statementSeed='4b5243e61be38b97ac311f7f4e3ffbc0941acd50032a5c430a7d46df93097e5d';
export const statementPins={
 editOne:'d1333a205764111fc56fd79f130777a8fcb1497667da34c248358fd80b3bfe5a',
 controller:'cf35fc6ba5459d5dbb7271ae286478720bc4a66e7723f54899fc37bac080e09b',
 assetDocuments:'419c015ed9b6f66e3e16ccedae6c2a315b2e2e85960c723052b745fc0c7f7fbe'
};
// Reconstruct the browser wire format from the reviewed signing contract.
// Never use the emitted field map to decide which values are signed.
export function reviewProgram(source){
 const parts=source.runtime.services['compiler.controller']?.output?.value?.$map?.select?.$branch?.[1]?.$join;
 if(!parts?.includes('const reviewProtocol='))return '';
 return 'const reviewProtocol='+JSON.stringify(reviewConfig(source))+';\n'+(parts.includes('const partitionPlan=')?partitionProgram(source):'')+
  (parts.includes('const formSelection=')?sealedProgram(source):'')+
  (parts.includes('const testnetReview=')?testnetProgram(source):'');
}
export function reviewConfig(source){
 assert.equal(source.graph.handoff.target,'uor://uor/containers');
 const ref=from=>({from});
 const common={candidateUuid:ref('candidateUuid'),releaseKappa:ref('releaseKappa')};
 const targetVersion=ref('targetVersion');
 const protocol={
  namespace:'uor://uor/containers',suffix:'#pure-kappa-ledger-v1',envelope:'https://in-toto.io/Statement/v1',
  actions:{
   approval:{path:'/approval/',predicateType:'https://uor.foundation/predicates/release-approval/v1',
     fields:{type:'uor.release.approval.v1',...common,candidateRevision:ref('candidateRevision'),targetVersion,decision:'approved'}},
   promotion:{path:'/promotion/',predicateType:'https://uor.foundation/predicates/channel-promotion/v1',
     fields:{type:'uor.channel.promotion.v1',channel:'stable',...common,targetVersion,predecessorRevision:ref('expectedRevision'),targetRevision:ref('candidateRevision')}}
  }
 };
 function includesCandidate(node){
   return !!node&&typeof node==='object'&&(node.statementChecks?.candidate!==undefined||Object.values(node).some(includesCandidate));
 }
 if(includesCandidate(source.runtime.services['compiler.assetDocuments'].output)){
   const version=/^v?(\d+)\.(\d+)\.\d+$/.exec(source.version);
   assert.ok(version);
   protocol.candidate={type:'uor.graph.delta-candidate.v1',
     fields:['type','namespace','expectedRevision','targetVersion','summary','operations','stagedArtifacts'],
     path:'/release/',predicateType:'https://uor.foundation/predicates/release-candidate/v1',
     baseVersion:source.version,defaultVersion:version[1]+'.'+(Number(version[2])+1)+'.0'};
 }
 if(digest(pinnedAssets(source))===releaseAssetLayout){
   if(Object.hasOwn(source.graph.authoring.releasePolicy,'version')){
    const operations=Object.hasOwn(source.graph.authoring.releasePolicy,'review');
    const decisions=operations&&Object.hasOwn(source.graph.authoring.releasePolicy,'decision');
    assert.equal(digest(source.graph.authoring.releasePolicy),decisions?proposalDecisions.policy:operations?operationReview.policy:graphPolicy,'Unreviewed version policy');
    const checks=source.runtime.services['compiler.controller'].output.checks;
    assert.deepEqual(checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all[4],decisions?decisionGuard:operations?operationGuard:graphGuard,'Changed version guard');
   }else assert.equal(digest(source.graph.authoring.releasePolicy),'fea78d0247dab994881bdf5b6ce293662aa09fb8727ba3a3a44980fd906ac170');
   protocol.policy=source.graph.authoring.releasePolicy;
 }
 return protocol;
}
export const cutSeed='161dc83acc66a3af387eaa64f3e43286197f3bc4598de7a53ad5d8bbef52b4ae';
export const cutPins={
 editOne:'06aa8b73ffcb48bd34cc999ec94dff738bfcf0d0967204f55de6b0263c3ece74',
 controller:'9c7d943770b628cc397f78ab61ec3a02a3160c4e21d1b6ce88eee59996a50518',
 assetDocuments:'102b60563c4ea46bf1617cfbe40c029b02cb3b4c0d97f8d12133682601057894'
};
const markers=['<section id="prism-viewport-','<nav id="prism-favorites-dock"'];
function partitionProgram(source){
 const rules={text:[{op:'utf8'}],files:[{path:'/index.html',steps:[
   {op:'utf8'},{op:'delimited',open:60,close:62},{op:'prefer',prefixes:markers}
 ]}]};
 if(source.graph.authoring.partitions.files.some(f=>f.path==='/manager-app.js')){
   rules.files.push({path:'/manager-app.js',steps:[{op:'utf8'},
    {op:'token',prefix:'uor://',alphabet:'abcdefghijklmnopqrstuvwxyz0123456789._-'}]});
 }
 assert.deepEqual(source.graph.authoring.partitions,rules);
 const media=source.models['/catalog/uor-foundation.json'].items.flatMap(item=>
   (item.embeds??[]).filter(e=>e.recording).map(e=>e.recording.path));
 assert.deepEqual(media,['/media/layers.mp3']);
 assert.deepEqual(source.runtime.services['emission.stage'].output.$branch[0].$all[3],
  {$atLeast:[38000,{$input:'width'}]});
 return 'const partitionPlan='+JSON.stringify({limit:38000,binary:media,rules})+';\n';
}
// Compare every offset independently using decoded text and byte counts.
// Decode up to the last complete code point by streaming through a fresh decoder.
export function partitionLengths(path,raw,limit=38000,binary=false,protectNames=false){
 assert.ok(raw.length&&Number.isSafeInteger(limit)&&limit>0);
 const spans=protectNames&&path==='/manager-app.js'?
   Array.from(raw.toString('latin1').matchAll(/uor:\/\/[a-z0-9._-]*/ig),m=>[m.index,m.index+m[0].length]):[];
 const sizes=[];
 for(let offset=0;offset<raw.length;){
   const bytes=raw.subarray(offset,offset+limit);
   let length=bytes.length;
   if(!binary){
     const decoder=new TextDecoder('utf8',{fatal:true,ignoreBOM:true});
     const text=decoder.decode(bytes,{stream:offset+length<raw.length});
     length=Buffer.byteLength(text);
     const crossing=spans.find(([a,b])=>a<offset+length&&offset+length<b);
     if(crossing)length=crossing[0]-offset;
     if(path==='/index.html'&&offset+length<raw.length){
       const end=text.lastIndexOf('<')>text.lastIndexOf('>')?text.lastIndexOf('<'):text.length;
       const eligible=Buffer.byteLength(text.slice(0,end));
       const window=raw.subarray(offset,offset+eligible+Math.max(...markers.map(m=>m.length))).toString('latin1');
       const boundary=Math.max(...markers.map(m=>window.lastIndexOf(m,eligible)));
       length=boundary>0?boundary:eligible;
     }
   }
   assert.ok(length>0&&length<=limit,'indivisible release part');
   sizes.push(length);offset+=length;
 }
 return sizes;
}
