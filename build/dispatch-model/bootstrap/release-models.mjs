import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {installAdmissionParity} from './admission-parity.mjs';
import {installCollaborativeScm} from './collaborative-scm.mjs';
import {releaseReview} from '../src/release-review.mjs';

const raw=readFileSync('build/handoff-files-seed.json');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(raw),'41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
const pack=x=>Buffer.from(JSON.stringify(x));
const model=name=>JSON.parse(readFileSync('models/'+name+'.json'));

installAdmissionParity(source,lib,host);
installCollaborativeScm(source,lib);
// Extend the compiler's projection of the installed statement producers. The
// interpreter reads the same descriptor for graphical and agent proposals.
source.graph.authoring.releasePolicy=model('release-review');
let projections=0;
function attach(x){
 if(!x||typeof x!=='object')return;
 if(x.statementChecks?.candidate){
   x.statementChecks.policy={$get:[{$input:'graph'},'authoring','releasePolicy']};
   projections++;
 }else for(const child of Object.values(x))attach(child);
}
const projection=source.runtime.services['compiler.assetDocuments'];
const slot=lib.kernel.functions[799];
const layout=()=>host.blake3Hex(Buffer.from(canonical(projection)));
assert.equal(slot.service,'compiler.assetDocuments');
assert.deepEqual(slot.layouts,[layout()]);
attach(projection.output);
slot.layouts=[layout()];
assert.equal(projections,1);

const controller=lib.drivers.controller;
function replace(before,after){
 const parts=controller.filter(s=>typeof s==='string'&&s.includes(before));
 assert.equal(parts.length,1,before);
 assert.equal(parts[0].split(before).length,2,before);
 controller[controller.indexOf(parts[0])]=parts[0].replace(before,()=>after);
}
const driver=controller.find(x=>typeof x==='string'&&x.includes('async function graphPredicate('));
const start=driver.indexOf('async function graphPredicate('),stop=driver.indexOf('function assemblyReadback(',start);
assert.ok(stop>start);
replace(driver.slice(start,stop),releaseReview.toString()+`
function proposalReview(){
return releaseReview(reviewProtocol,testnetReview,{canonical:canonJsonStr,
sha:text=>uorSha256Hex(UOR_TE.encode(text)),digest:text=>releaseDigest(UOR_TE.encode(text)),
base64:b64e,bytes:text=>UOR_TE.encode(text)});
}
async function proposalHead(){
return (await gql('{workspace{revision version}}',{}, {requireAuth:true})).workspace;
}
async function requireCurrentReview(cand,key){
const head=await proposalHead();
requireMatch(head.revision===cand.expectedRevision&&head.version===reviewProtocol.candidate.baseVersion&&
reviewProtocol.policy.approval.every(field=>typeof cand[field]==='string'&&cand[field].length)&&
sameRecord(cand,reviewedProposal(cand.candidateUuid))&&state.custody?.publicKeyRaw===key&&
state.custody?.keyPair?.privateKey&&!state.sessionLocked,'Proposal, parent or signer changed.');
}
`);

// The Studio submit step must re-read the editable source and unlocked key
// after the last async operation, before control enters the custody adapter.
replace('await graphPredicate(statement,reviewed,checked.version);',
 "await proposalReview().compare(statement,{route:'studio',kind:'graph',vars:reviewed,version:checked.version});");
replace('prepared.set(step.as,{kind:step.kind,statement,key,checked});',
 'prepared.set(step.as,{kind:step.kind,statement,key,checked,reviewed});');
replace('const signatureBase64=await signPaeB64(paeBase64);',`const studio={route:'studio',kind:'graph',vars:p.reviewed,version:p.checked?.version,signer:p.key};
              const signatureBase64=p.kind==='delta'?await proposalReview().authorize(p.statement,studio,proposalHead,()=>{
                requireMatch(signedIn()&&!state.sessionLocked&&state.custody?.keyPair?.privateKey&&
                  sameRecord(p.checked.input,get('operations')),'Review the graph again.');
                return {...studio,signer:publicKey()};
              },signPaeB64):await signPaeB64(paeBase64);`);

// Capture the draft before discovery, compilation or staging can yield.
replace('async function signAndSubmitDraft(draft){',`async function signAndSubmitDraft(draft){
const selectedDraft=structuredClone(draft);`);
replace("requireMatch(liveVer&&liveRev,'The current revision is unavailable.');",
 "requireMatch(liveVer&&liveRev&&selectedDraft.expectedRevision&&(!draft.bundleRebuild||selectedDraft.expectedRevision===liveRev),'Refresh the draft parent.');");
replace("stagedArtifacts.push({kind:'chunk',artifactUuid:u,", `stagedArtifacts.push({kind:'chunk',artifactUuid:u,
predicateSha256:await uorSha256Hex(UOR_TE.encode(canonJsonStr(part))),`);
replace("kind:'kernel-head',artifactUuid:khOut.artifactUuid,", `kind:'kernel-head',artifactUuid:khOut.artifactUuid,
predicateSha256:await uorSha256Hex(UOR_TE.encode(canonJsonStr(head))),`);
replace('const signingOwner=privateIdentity();',`const signingOwner=privateIdentity();
const requireDraft=()=>{
requireMatch(signingOwner&&privateIdentity()===signingOwner&&state.custody?.keyPair?.privateKey&&
state.custody.publicKeyRaw===pubRaw&&sameRecord(selectedDraft,draft),'Draft or account changed.');
};`);
replace('const chSig=await signPaeB64(ch.dssePaeBase64);','requireDraft();\nconst chSig=await signPaeB64(ch.dssePaeBase64);');
replace('const khSig=await signPaeB64(khPrep.paeBase64);','requireDraft();\nconst khSig=await signPaeB64(khPrep.paeBase64);');
const scm=controller.find(x=>typeof x==='string'&&x.includes('const statement=await graphPredicate(pg,'));
const a=scm.indexOf('const statement=await graphPredicate(pg,'),z=scm.indexOf('const sig=await signPaeB64(pg.paeBase64);',a);
assert.ok(a>=0&&z>a);
replace(scm.slice(a,z)+'const sig=await signPaeB64(pg.paeBase64);',`const intent={route:'scm',kind:needsBundleRebuild?'kernel':'graph',vars:reviewed,
version:liveVer,signer:signingOwner,receipt:release?.receipt};
let statement;
const sig=await proposalReview().authorize(pg,intent,proposalHead,()=>{
requireDraft();
return {...intent,vars,signer:privateIdentity()};
},(pae,verified)=>{statement=verified;return signPaeB64(pae)});`);

// Verify selection before requesting countersignatures, then repeat the
// live parent and custody checks immediately before each decision.
replace('const statusEl=el(\'scm-sign-status\');',`const selected=structuredClone(reviewedProposal(proposalUuid));
const statusEl=el('scm-sign-status');`);
replace("if(!pd)throw Error('Unable to load releaseSigningPayloads.');",`if(!pd)throw Error('Unable to load releaseSigningPayloads.');
requireMatch(selected?.candidateUuid===proposalUuid&&sameRecord(selected,reviewedProposal(proposalUuid))&&
sameRecord(pd.stagedArtifacts||[],selected.stagedArtifacts||[]),'Proposal artifacts changed.');`);
replace('const prep=cp?.prepareArtifactCountersignStatement;', 'const prep=Object.freeze({...cp?.prepareArtifactCountersignStatement});');
replace('const sigB64=await signPaeB64(prep.paeBase64);',`await proposalReview().countersign(prep,selected,sa);
await requireCurrentReview(selected,pubRaw);
const sigB64=await signPaeB64(prep.paeBase64);`);
for(const key of ['ap','pr']){
 const sign='const '+key+'Sig=await signPaeB64('+key+'Prep.paeBase64);';
 replace(sign,'await requireCurrentReview(selected,pubRaw);\n'+sign);
}
// The library and emitted controller both count against the workspace
// limit. Omit indentation in the interaction adapter, preserving newlines.
// Reject fragments where indentation could belong to a multiline literal.
for(const index of [8,10,12,14,16,17]){
 const fragment=controller[index];
 assert.ok(!fragment.includes(String.fromCharCode(96))&&!/\\[\r\n]/.test(fragment));
 controller[index]=fragment.replace(/\n +/g,'\n');
}
const extended=process.argv.includes('--extended-integration');
const integrated=extended||process.argv.includes('--runtime-integration');
if(extended){
 const {apply,browserEdits,routeEdits}=await import('./cross-os-identity.mjs');
 for(const [parts,marker,edits] of [[lib.drivers.edgeHost,'async function projectionRequest',routeEdits],
   [controller,'async function runCrossOsUserInteropCheck',browserEdits]]){
   const matches=parts.filter(p=>typeof p==='string'&&p.includes(marker));
   assert.equal(matches.length,1);
   parts[parts.indexOf(matches[0])]=apply(matches[0],edits);
 }
}
if(integrated){
 const {compactEdge}=await import('./compact-edge.mjs');
 lib.drivers.edgeHost=compactEdge(lib.drivers.edgeHost);
 // The pager is created after initial binding. Give both navigation actions
 // the same traceability as the existing sign button in the SCM panel.
 const pager="button.type='button';button.textContent=label;";
 replace(pager,pager+"\nbindButtonData(button,'PageProposals->SelectedPage','Queue->Queue','uor://uor.foundation/prisms/scm','uor://uor/patterns/validated/artifact-closure-verification','releaseProposals','J-10-install-scm-stakeholder-app','maintainer');");
}
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const run=await boot(host,wasmBytes,assets);
const edits=[...model('witness-catalog-authority'),...model('handoff-release-files')];
const result=await run({action:'rebuild_workspace',context:{view:'bundle',expectedSource:'blake3:'+host.blake3Hex(pack(source)),edits}});
assert.ok(!result.isError,result.structuredContent.code);
assert.deepEqual(result.structuredContent.checkpoint.operations,edits);
const bundle=pack(result.structuredContent.bundle);
assert.ok(bundle.length<8388608,'Compiler image size '+bundle.length);

console.log(sha(bundle),bundle.length);
// The parent emits the changed compiler. That compiler emits its own
// statement projection on the next build, with no further model edits.
const first=result.structuredContent.bundle;
const decoded=await host.decodeKernelBundle(first,null,first.manifest.sha256,0,new Set(),'fixture');
const compile=await boot(host,decoded.wasmBytes,decoded.assets);
const second=await compile({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!second.isError,second.structuredContent.code);
const successor=second.structuredContent.bundle;
assert.equal(successor.manifest.sha256,first.manifest.sha256);
const script=successor.assets['/manager-app.js'].bodyText;
const descriptor=JSON.parse(script.match(/^const reviewProtocol=(.*);$/m)[1]);
assert.deepEqual(descriptor.policy,source.graph.authoring.releasePolicy);
assert.ok(pack(successor).length<8388608,'Review image size '+pack(successor).length);
if(integrated){
 const {installBrowserDecisions}=await import('./browser-decisions.mjs');
 const {equivalent}=await import('./compact-edge.mjs');
 const edge='/artifacts/edge-translator-shim.js';
 const child=await installBrowserDecisions(successor,await loadHost(successor.assets[edge].bodyText));
 if(extended){
   const {apply,routeEdits}=await import('./cross-os-identity.mjs');
   equivalent(apply(base.assets[edge].bodyText,routeEdits),child.assets[edge].bodyText);
   await (await import('./extended-runtime.mjs')).extend(child);
 }else{
   equivalent(base.assets[edge].bodyText,child.assets[edge].bodyText);
   const {measureEvidenceCapacity}=await import('../verifier/evidence-capacity.mjs');
   console.log('Integrated',sha(pack(child)),measureEvidenceCapacity(child));
   writeFileSync('build/runtime-integration.json',pack(child));
 }
}else writeFileSync('build/release-models.json',pack(successor));
console.log(sha(pack(successor)),pack(successor).length);
