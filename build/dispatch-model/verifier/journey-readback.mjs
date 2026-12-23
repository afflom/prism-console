// Check that the journey readbacks take their requests, conditions, notes and
// texts from the source model, and that only the listed code applies them.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),input=$input=>({$input});
export const marker='@prism:journeyReadback@';
const model={$get:[input('ui'),'journeyReadback']};
export const field={$json:model},projection={$get:[input('root'),'runtime','journeyReadback']};
export const branch=rest=>({$branch:[{$equal:[input('piece'),marker]},field,rest]});
export const fixed=digest=>({$equal:[{$blake3:{$canonical:model}},digest]});
// The rules as written, and their digest in the compiler.
export const rules='193a1ebcff56437d4c0ba4dd00cf8133fe67634bfcc02d3a80e858190c381bea',compiled='1bcbba72df87d09d03369fd787c419ade87cbafd40c73ea430e1f7bf858ad2d2';
// The functions this step replaces. checkedParent, proposalHead and
// requireCurrentReview come from the live graph review.
export const replaced=['accountPage','recordAccountAction','observeAccount','personalSlot','stageObservation','checkPersonalStatement','recordPersonalCommit',
 'stageAction','observePersonal','handoffActions','proposalHead','requireCurrentReview','assemblyReadback','checkSubmitted','inspectHandoff','finishGraphHandoff',
 'checkedParent','observeHandoff','observeJourney','summarizeJourneys','observeReview'];
// Exact bodies of the functions that read the rules. They stay counted until
// someone other than the author reviews them.
export const helpers=[
 ['accountPage','ce9ad834d4b7f5785730f86980a06558bfed5d894abbde6e76f1a4092d7cd0d0'],['recordAccountAction','b069cdb8b66d8f911af856f7a4b22a37c88045a6263e9092f0620165c74e77af'],
 ['readbackRule','9739a64311b2d2c3755a9acd5a27e4f0e18c6cc4bcd20395b04d951977fd9ea1'],['readbackShape','d3728ff354eb0bf2b80c4a65b0507e74f4ed2148641d00aff41ba393540a321f'],
 ['readbackIs','d8c990dc1620939b06fe0be9eb8d93069370d63e5901916d7cd3298b63ca73c0'],['readbackRow','b9faa9d6775f101957be77863f2469763755ad761344c5df894ae5cd95379299'],
 ['readbackStep','d97fc52701fa6915411921eec502bad279bd34cbf5e6c258c9e6584bdc8691fa'],['readbackText','3093de90b21c725caa4210dc6afea49e29dc029162e136710d02f9273108e573'],
 ['readbackPick','49b0c2bc90be5c368042a769cb868e954e9d0796dd713724a8de023013c45cac'],['readbackSlot','80f7f5a85f4b1acc32579f55fa0c3b781240cbc8f42425289b0c928ca4c3e59b'],
 ['readbackAsk','178952b8b5db942643c6ca3266225a1521d2655e0dd61fb93536e8049502ca9e'],['readbackInit','bc6ab6951e24fbc6e2637b8364c7a748dd7b7e02dbd73ed3da9e9da6c9d13175'],
 ['readbackSend','4c9ec8773c9b25cb97a71374626ef92a41573ee429b301865f1f286ae89c03b9'],['readbackCall','820c371188961c57d84c37273101ce03848edb1ee933ff3ea3483eb35b5876c3'],
 ['readbackReport','9b4b2a84919ccbc118a6ca77b8fd97a2efe1d87c6fe1c6d35a37691567c0a3c9'],['observeAccount','6b6b22a825c3999ba9f60b0eee6ed9ecdc65fade03de3b56bae166e3cf5fa7b2'],
 ['stageObservation','c53efdce2f19a0036106029776481d348091406dd8ef4dc26af636f3dbd20063'],['checkPersonalStatement','872a9ad357b602ee8882e9ac61e871b38ce37c79d213563bf84126b02e9c5952'],
 ['recordPersonalCommit','4db3df5cd8fac2fad8d6fa91ee11d6e028a1186fce3be3978384e6ae69510b95'],['stageAction','eb2230f098f61362274b17bd77ecfd4158d6132d74e4e04d98de1baaebbbe1ed'],
 ['observePersonal','03903ff438560712eb6239535020db6daa5932b628b29c7c27745f130bcba17a'],['handoffActions','b54d1f9067917c04618f1f7e6b8f3bc28aeb4a8dedecf0961fb7f275cb280746'],
 ['proposalHead','af30ffc740d7242c5e3c399128ee9366466323b741fc08a3627c9c717291ec3a'],['checkedParent','decdec1e208c0fd2ed57625717a80e184e317d9f6598d62042ba4b235f5a516b'],
 ['requireCurrentReview','cd63cd86ae7f40b08ed4f20fec5abafcaaf9d4d391eb1a415353078fd4a85d03'],['assemblyReadback','9254b5e7367ccf1b1bf4990b3fa8ec9ef81b577002ccb701c9beb870ba8f864b'],
 ['inspectHandoff','27a2b9202fe871b74dfb275dffa04517d72242db32f57f6c6cd5b6ea89ab916c'],['finishGraphHandoff','e21302fe1341294f60d8be306a327d9a506cf84ba1595635070841c1f435f08e'],
 ['observeHandoff','fe6149f93560b0cd1928bd53e159c0e07d24079a741b98d0e86378888c02019f'],['observeJourney','33840a902cee433ad54989ed0f6ff9959dfdd190bfd6adfcc84f668c41296628'],
 ['observeContinuity','374338aa6ff2824a7a9f7a84451ba357ba4acd4cee3a235ab976d6700b60c971'],['summarizeJourneys','f788eab6f4db256f0cd8f425948d977ad36306725f84e739d47f56829c0c015e'],
 ['observeReview','e28ceb8ba183ab33de7c7de1968d61df0fa96daeaadaa11ae15f52cc9c4e4db1']
];
export function readbackPart(source,drivers){
 const {journeyReadback}=source.runtime,at=drivers.controller.indexOf(marker);
 if(!journeyReadback&&at<0)return [];
 assert.equal(drivers.controller.filter(p=>p===marker).length,1,'Missing or repeated readback projection');
 assert.equal(sha(canonical(journeyReadback)),rules,'Unreviewed readback rules');
 const found=[];
 (function visit(x){
  if(!x||typeof x!=='object')return;
  if(Object.hasOwn(x,'journeyReadback'))found.push(x.journeyReadback);
  Object.values(x).forEach(visit);
 })(source.runtime.services['compiler.assetDocuments']);
 assert.deepEqual(found,[projection],'The readback rules do not come from the source model');
 const checks=source.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
 // The rules of the self-test, when present, are checked just before these.
 assert.deepEqual(checks[source.runtime.browserProbes?3:2],fixed(compiled),'The compiler does not check the readback rules');
 assert.ok(drivers.controller[at-1].endsWith('const readback=')&&drivers.controller[at+1].startsWith(';const accountPage='));
 return [JSON.stringify(journeyReadback)];
}
export function matchReadbackHelpers(tree,text){
 const start=tree.body.findIndex(n=>n.declarations?.[0].id.name==='accountPage');
 assert.ok(start>0);
 const found=tree.body.slice(start,start+helpers.length).map(n=>[n.id?.name??n.declarations[0].id.name,sha(text.slice(n.start,n.end))]);
 assert.deepEqual(found,helpers,'Changed readback helper');
 assert.deepEqual(tree.body[start-1].declarations.map(d=>d.id.name),['readback']);
 assert.equal(tree.body.filter(n=>n.type==='FunctionDeclaration'&&helpers.some(([name])=>name===n.id.name)).length,helpers.filter(([name])=>!['accountPage','stageObservation','handoffActions'].includes(name)).length,'Repeated readback helper');
}
