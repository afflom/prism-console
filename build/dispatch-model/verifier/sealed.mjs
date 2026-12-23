import {pinnedAssets,tableText} from './handoff-review.mjs';
export const releaseAssetLayout='9b8a67475492114f258693a8cf40c6bd4cd02281d0f01093ec797403b4ad39fa';
import {recordingLayouts} from './recording-input.mjs';
import {digest} from './lowering.mjs';
import {checkFormOperators} from './compose.mjs';
import {checkedFormContract,formContractPins,proposalAssetLayout} from './form-contract.mjs';
// Independent policy for the offline installation. These declarations are
// deliberately separate from the bootstrap and untrusted draft records.
import assert from 'node:assert/strict';
export const sealedSeed='38afb2237c9180d388d22642cb6a154b19bcfe4a672283ead087cf60d205cec5';
export const sealedPins={
 editOne:'63b98fbc7d52ef9e8afc163699cf02cc34c6ac127c58e860ee138bef9f2aad75',
 controller:'bd1bd8643098d0898aefe4245d685582219a56149ac83135cfa61ee37a6720c7',
 assetDocuments:'81416dbca02999452a46187830a4847a416bc6247534a4d40110915d9b319313'
};
const options={defaultScope:'receipt',sharedScope:'shared',single:['ceiling'],applicable:['text','integer','ceiling'],hints:{
 ceiling:'Name this limit using 1 to 32 letters. Choose one field. Apply the saved contract to set its maximum.',
 record:'Name the record using 1 to 32 letters. Choose up to four fields to verify on each upload.',
 match:'Name the rule using 1 to 32 letters. Choose exactly two fields with the same label before the dot. The values must match.',
 manifest:'Name this rule using 1 to 32 letters. Choose up to four checks. Every private file must pass them.'
}};
const forms={interface:'interface',projections:['derive','require'],required:'require',nameLimit:30,fieldLimit:4,options};
const required={targetLayer:'system',durable:true,sealed:true};
const flags={...required,kind:'prism.workspace.handoff.v1',bundleRebuild:true,visibility:'private'};
const columns='draftId visibility operations summary targetVersion kind bundleRebuild releaseKappa candidateRevision expectedRevision'.split(' ');
const collections=['artifactManifest','stagedDraftArtifacts','synthesizedArtifacts'];
const relations={
 parent:['workspace.revision graph.parentRevision','draft.expectedRevision graph.parentRevision'],
 rebuilt:['receipt.bundleBlake3 plan.bundleBlake3','receipt.parentRevision workspace.revision',
   'receipt.sourceBlake3 draft.candidateRevision','kernel.sha256 binding.kernelSha256'],
 subject:['receipt.reviewSubjectBlake3 binding.reviewSubjectBlake3','receipt.reviewSubject plan.reviewSubject'],
 asset:['file.contentType asset.contentType','file.blake3 output.digest']
};
export function sealedProgram(source){
 const {authoring,handoff}=source.graph;
 const rows=Object.entries(relations);
 const equal=Object.fromEntries(rows.map(([key,list])=>[key,list.map(pair=>pair.split(/[. ]/))]));
 assert.deepEqual(authoring.replay,{required,empty:['synthesizedArtifacts'],collections,equal});
 const declared=authoring.formSelection;
 const shared=[releaseAssetLayout,formContractPins.assetDocuments,proposalAssetLayout,recordingLayouts['compiler.assetDocuments']].includes(digest(pinnedAssets(source)));
 const selection=shared?checkedFormContract(declared,forms):forms;
 if(shared)checkFormOperators(source);
 else assert.deepEqual(declared,options);
 assert.equal(handoff.type,flags.kind);
 assert.equal(handoff.visibility,flags.visibility);
 const services=source.runtime.services;
 const args=services['compiler.record.DraftArguments'].output.arguments;
 assert.deepEqual(args,{action:{$input:'action'},draftId:{$input:'id'},visibility:'private'});
 const finish=services['compiler.handoff'].output.bindings.find(([name])=>name==='finish')[1];
 const extension=finish.$let.at(-1).$with[1].arguments.$with[1];
 assert.equal(extension.kind,flags.kind);
 assert.equal(extension.bundleRebuild,true);
 assert.deepEqual(Object.keys(extension),columns.slice(2).concat('artifactManifest'));
 if(source.runtime.handoffReview)return 'const formSelection='+JSON.stringify(selection)+';\n'+
   tableText('checks',{required:flags,header:columns,equal,empty:['synthesizedArtifacts'],collections});
 const read=id=>{
   const [record,field]=id.split('.');
   return 'r["'+record+'"]?.["'+field+'"]';
 };
 const compare=(a,b)=>'&&'+a+'!=null&&sameRecord('+a+','+b+')';
 const field=k=>'d?.["'+k+'"]';
 const overlay=field('synthesizedArtifacts');
 return [
  'const formSelection='+JSON.stringify(selection)+';',
  'const releaseChecks={',
  'needsBuild:d=>Boolean(d?.bundleRebuild||d?.kind==='+JSON.stringify(flags.kind)+collections.map(field).map(v=>
    '||('+v+'!=null&&(!Array.isArray('+v+')||'+v+'.length))').join('')+'),',
  'eligible:d=>true'+Object.entries(flags).map(([k,v])=>'&&'+field(k)+'==='+JSON.stringify(v)).join('')+
    '&&('+overlay+'===undefined||(Array.isArray('+overlay+')&&'+overlay+'.length===0)),',
  'header:(d,h)=>true'+columns.map(k=>compare(field(k),'h?.["'+k+'"]')).join('')+',',
  ...rows.map(([name,list])=>JSON.stringify(name)+':r=>true'+list.map(pair=>compare(...pair.split(' ').map(read))).join('')+','),
  '};',''
 ].join('\n');
}
