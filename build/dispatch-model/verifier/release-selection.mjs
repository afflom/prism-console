// Check that the edge reads its release rules from the source model, and that
// only reviewed code applies them.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),input=$input=>({$input});
const source=bundle=>JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
// The rules as reviewed, with the one editable number at its default.
const rules='ef76c6b1cb9965ea028374d65139b5e2bc2fd012d38e8f51fdab231ff0672e9a';
export const field={$json:{$get:[input('runtime'),'releaseSelection']}};
// The delegation ledger name was the first statement of its group. It is in
// the model now, so the group starts at its first function. Its name stays.
export function opening(bundle,entry){
 return entry==='DELEGATION_LEDGER_SUFFIX'&&source(bundle).runtime.releaseSelection?'versionAllows':entry;
}
export function releaseModelPart(runtime){
 const model=runtime.releaseSelection;
 if(!model)return '';
 const {refreshSeconds}=model;
 assert.ok(Number.isSafeInteger(refreshSeconds)&&refreshSeconds>=60&&refreshSeconds<=300,'Release refresh out of range');
 assert.equal(sha(canonical({...model,refreshSeconds:300})),rules,'Unreviewed release rules');
 const output=runtime.services['compiler.edgeHost'].output;
 assert.deepEqual(output.value.at(-1).$join.slice(-3),[';const releaseModel=',field,{$at:[input('pieces'),3]}],'The rules do not come from the source model');
 assert.equal(output.checks.filter(c=>c.error==='INVALID_RELEASE_SELECTION').length,1);
 return ';const releaseModel='+JSON.stringify(model);
}
// Exact bodies of the callbacks in both groups, in order. They stay counted
// as application code until someone other than the author reviews them.
export const helpers={
 rekorPostJson:[
  ['rekorPostJson','bbec4be19850b7e45d860e2553677ef599d701df37803e894553787fcc3b1489'],
  ['rekorFetchSortedEntries','38d882e742441f2da30b0b9f18cef6bf11d4508df11187fdde3d6230200babd4'],
  ['(anonymous)','02e1c14ec608067fc8129e5d1ef87f230389b45ec019eafd4f0e6747c8f7e228'],
  ['(anonymous)','1d15a0d9ab115febe6f870b59312bf742011dbfd8d54bc12b065dbfae4e1600e'],
  ['verifyRekorEnvelope','73e240a8295b327edaf94ae89b3f623cbc3367de22b9f7f706d0bffb6122b372'],
  ['decodeKernelBundle','a668176c37df0215e0bb1ee2e5f335d322273d19f8588223e9c5e3c75fbfc861'],
  ['verifyAndDecodeKernelEntry','80e54501d0f4968dd24890ab3077afa9280487ce720af8bcfb6e331fbd2c2a48']
 ],
 DELEGATION_LEDGER_SUFFIX:[
  ['versionAllows','48a6dd3597075312bae255e7ee1a715f18e419fdc87de2d670b34c585d19bacf'],
  ['(anonymous)','17d29d6b18f43f0670a65ee4255f9e7dc808e1e3811d67e89617bc17068d7486'],
  ['(anonymous)','71812f9cb092dc928dc7d3d8c9bcecdf82d70a46a8925333853627390931cc4f'],
  ['(anonymous)','ba3f406babafc56f217431ee09c0ed1f15a47b2626d2671957a49a9609a6ea05'],
  ['firstVerified','84e67ed641ba27f6731cc5f19ab6238bb4b36ff2c1410864e1a82795db015ce7'],
  ['resolveDelegatedOperatorKeys','d23bc6e9fc16b3b95b6e0fd39277da56c72c6b6bd338a276507f980fc4bb442f'],
  ['(anonymous)','9ec642392ba8eb2535a72cbbc3586009ba092b47d5c3ef9aeb7890c581594296'],
  ['resolveEdgeKernel','296cafd5fcf5bd136b514129f84f34a51845c57e92c4ad4080e274211d1f28d6'],
  ['readCertificates','1f6d2c1bf85a089afb33a26c32e714899f86f4f6935c5ea0eb8a1ff34891ed77'],
  ['(anonymous)','4a8e359a7b42ae577cb4d535bd0d29b773dfc622ec883ad6a2038a6961648b7c'],
  ['(anonymous)','4b1f4bfc5bcfb04db319f685c43e648bfd41fe5a4d2e80638d9d6509ea232b29'],
  ['tagged','070e826ca718c80690595834f2eaf3cf4cc58f8308e8f80d7e3a975155d31a8e'],
  ['release','2f39fe4c1572cd671b21f1e32e95113f939b138e3f28a673ff278ab0cff9792f'],
  ['(anonymous)','bf4b96bc99f51178fbc06ec3c2161e48e15d241ae4185d6a6d39013a3e4cdde9'],
  ['head','51cff3736825d02f7e823af80ee03148f58e81dfaf1f892f12aa3cf2a530d29a'],
  ['(anonymous)','0f312784c2adf3d8e915f212aaf75da471866f24a759ad8ac28a321076a68905'],
  ['(anonymous)','b776d03301f4a302fe2e44c1300a0854d07b1a66833b53dd4a70648ffc224848'],
  ['release','73d30472b7dded9e86bd1f9a7d5c411564afb92ab4d060313dc565173be32564'],
  ['site','360b0194e2265a4ff2f7e3255af64525086517d2083d834ec692db90c168fbcf'],
  ['resolveChunkedAsset','37c3ff7e43395929e9b15ddd7ec0ebaa77a31a1891b7b24933c34ea43e00573e'],
  ['(anonymous)','f46b10ca697b55db7b250d9b9d946f44c80577562b9d126d07791f45f0bf9848']
 ]
};
export function matchReleaseHelpers(rows,tree){
 // Nothing but these functions stands between the two group boundaries.
 const at=name=>tree.body.findIndex(n=>n.id?.name===name),part=tree.body.slice(at('rekorPostJson'),at('createHostEnv'));
 assert.ok(part.length&&part.every(n=>n.type==='FunctionDeclaration'),'Release rules outside the source model');
 const found=Object.fromEntries(['rekorPostJson','DELEGATION_LEDGER_SUFFIX'].map(entry=>{
   const row=rows.find(r=>r.entry===entry);assert.deepEqual([row.mixed,row.model],[0,0]);
   return [entry,row.callbacks.map(c=>[c.name,c.sha256])];
 }));
 assert.deepEqual(found,helpers,'Changed release helper');
}
