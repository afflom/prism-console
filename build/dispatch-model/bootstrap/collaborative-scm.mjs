import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';

export function installCollaborativeScm(source,lib){
const predicate=source.runtime.services['release.supersede'].output.select.$latest.where.$all;
assert.equal(predicate.length,2);
const read=(row,path)=>({$get:[{$input:row},...path]});
for(const path of [['proposerUri'],['operations',0,'op'],['operations',0,'prism'],['operations',0,'payload','id']]){
  predicate.push({$equal:[read('proposal',path),read('other',path)]});
}
source.models['/artifacts/console-ui-model.json'].configuration.scmReview={pageSize:12,quorum:1};
const parts=lib.drivers.controller;
function replace(before,after){
  assert.equal(parts[4].split(before).length,2,before);
  parts[4]=parts[4].replace(before,()=>after);
}
replace('function visibleProposals(){',readFileSync('src/collaborative-scm.js','utf8')+'\nfunction visibleProposals(){');
replace('return rows.sort((a,b)=>{','filteredCount=rows.length;return proposalPage(rows.sort((a,b)=>{');
replace('}).slice(0,12);','}),JSON.stringify([filter,order,query]),config.scmReview.pageSize);');
replace('export async function loadPlatformData(){','export async function loadPlatformData(){\nconst request=++queueRequest;');
replace('state.lastWorkspace=d.workspace || null;', 'if(request!==queueRequest)return d;\nstate.lastWorkspace=d.workspace || null;');
replace('}));\n}\nrefreshScmDrafts().catch', '}));\nqueueControls(listEl);\n}\nrefreshScmDrafts().catch');
const start=parts[4].indexOf('const seriesKey=');
assert.ok(start>0);
replace(parts[4].slice(start,parts[4].indexOf('const needsRebase=',start)),`const psCount=patchNumber(p,state.lastProposals);
const decision=reviewDecision(p,config.scmReview.quorum);
const uniqSigners=decision.count;
`);
replace("uniqSigners + '/1'", "uniqSigners + '/' + config.scmReview.quorum");
replace('card.append(h,meta,sum);',`card.append(h,meta,sum);
const detail=document.createElement('details'),label=document.createElement('summary'),changes=document.createElement('pre');
label.textContent='Review patchset '+psCount;
changes.textContent=JSON.stringify({author:p.proposerUri,parent:p.expectedRevision,revision:p.candidateRevision,
  release:p.releaseKappa,operations:p.operations,blocked:decision.blocked,promoted:decision.promoted},null,2);
detail.append(label,changes);card.append(detail);`);
replace('sBtn.disabled=!actionableProposal(p);',`sBtn.disabled=!actionableProposal(p)||decision.blocked||
  (p.status==='approved_ready_to_promote'&&!decision.promotable);`);
replace("requireMatch(cand&&actionableProposal(cand)&&",`const ruling=cand&&reviewDecision(cand,config.scmReview.quorum);
requireMatch(ruling&&!ruling.blocked&&(cand.status!=='approved_ready_to_promote'||ruling.promotable),'Approval blocked.');
requireMatch(cand&&actionableProposal(cand)&&`);
replace('const stagedArtifacts=[];\nconst needsBundleRebuild=',`if(!draft.bundleRebuild&&draft.expectedRevision&&draft.expectedRevision!==liveRev){
  const {releaseProposals}=await gql('{ releaseProposals }');
  reviewRebase(draft,liveRev,releaseProposals);
}
const stagedArtifacts=[];
const needsBundleRebuild=`);
replace('const prSig=await signPaeB64(prPrep.paeBase64);',`const latestQueue=await gql('{ workspace { revision } releaseProposals }');
const fresh=latestQueue.releaseProposals?.filter(row=>row.candidateUuid===proposalUuid);
requireMatch(latestQueue.workspace?.revision===cand.expectedRevision&&fresh?.length===1&&
  fresh[0].releaseKappa===cand.releaseKappa&&sameRecord(fresh[0].operations,cand.operations)&&
  reviewDecision(fresh[0],config.scmReview.quorum).promotable&&
  !state.sessionLocked&&state.custody?.publicKeyRaw===pubRaw,'Quorum or review changed. Approval is not promotion.');
const prSig=await signPaeB64(prPrep.paeBase64);`);
}

if(import.meta.main){
const raw=readFileSync('build/handoff-files-seed.json');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(raw),'41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
const pack=x=>Buffer.from(JSON.stringify(x));
installCollaborativeScm(source,lib);
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const run=await boot(host,wasmBytes,assets);
const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,result.structuredContent.code);
const bundle=pack(result.structuredContent.bundle);
assert.ok(bundle.length<8388608);
writeFileSync('build/collaborative-scm.json',bundle);
console.log(sha(bundle),bundle.length);
}
