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
export const flowRules='f85ff6a88b3b0da3a10b2c91eaff530a7a01c614dcd6e1439c8f9d01c4b490dd',flowCompiled='ddaee1cde9e79c47b82be30578bbce4a9bf091d896225edaad20afd0e1b00629';
export const flowHelpers=[
 ['accountPage','ce9ad834d4b7f5785730f86980a06558bfed5d894abbde6e76f1a4092d7cd0d0'],['recordAccountAction','178772271444c42c1c2c59eb3e4ce6eb1eee97c62d6c2572052692e435ebf160'],
 ['readbackRule','9739a64311b2d2c3755a9acd5a27e4f0e18c6cc4bcd20395b04d951977fd9ea1'],['readbackShape','d3728ff354eb0bf2b80c4a65b0507e74f4ed2148641d00aff41ba393540a321f'],
 ['readbackIs','d8c990dc1620939b06fe0be9eb8d93069370d63e5901916d7cd3298b63ca73c0'],['readbackRow','b9faa9d6775f101957be77863f2469763755ad761344c5df894ae5cd95379299'],
 ['readbackStep','d97fc52701fa6915411921eec502bad279bd34cbf5e6c258c9e6584bdc8691fa'],['readbackText','3093de90b21c725caa4210dc6afea49e29dc029162e136710d02f9273108e573'],
 ['readbackPick','49b0c2bc90be5c368042a769cb868e954e9d0796dd713724a8de023013c45cac'],['readbackSlot','80f7f5a85f4b1acc32579f55fa0c3b781240cbc8f42425289b0c928ca4c3e59b'],
 ['readbackAsk','178952b8b5db942643c6ca3266225a1521d2655e0dd61fb93536e8049502ca9e'],['readbackInit','bc6ab6951e24fbc6e2637b8364c7a748dd7b7e02dbd73ed3da9e9da6c9d13175'],
 ['readbackSend','4c9ec8773c9b25cb97a71374626ef92a41573ee429b301865f1f286ae89c03b9'],['readbackCall','820c371188961c57d84c37273101ce03848edb1ee933ff3ea3483eb35b5876c3'],
 ['stageObservation','c53efdce2f19a0036106029776481d348091406dd8ef4dc26af636f3dbd20063'],['handoffActions','b54d1f9067917c04618f1f7e6b8f3bc28aeb4a8dedecf0961fb7f275cb280746'],
 ['readbackPut','d314dc9a899f07b853169a2dce021b0c9083289be61fff6edc3fc09503d4148f'],['readbackVal','6350b8508c94a805396d3912b1882b12f24555c6f416c03caea705242b4e4777'],
 ['readbackAct','3e4b38c3c760e5d5b9889b05ded3465af4e4489475e7b7b79a21ac68386aa385'],['readbackSync','3782dff94b0761b3c793536af175de0be6b1aad90d1a1a3a126416c9bc8b341a'],
 ['readbackRun','f5f3b82a53d480660bcc081485440ace4b9603dda11058a002ff19e4dc50fa89'],['observeAccount','2940139d0141fbd01dd26bdda4760a3c4477413549524413af5108fae9169d9c'],
 ['checkPersonalStatement','4680c9257ade7073b841a57a39ecd77a7616c73a5b7a7ef275d26ef63aac4405'],['recordPersonalCommit','c581785763d9a84074195101256b73e2c7dd5fe68943034206b409256dd005f4'],
 ['stageAction','e99e4621a4de3b05bc853326a4381189852c6e184540cb68818891b4a7dbc9ff'],['observePersonal','6ec37c4378c1b7e291437bc5ad331229e9ab4a6f95ab6df6e20a6103247b81ad'],
 ['proposalHead','597e0553e04fe91ea2fe433c866da2f92e9405ad4bcaca44d8e36bdb885e8c01'],['checkedParent','11a547c633fc3cfa322332094c36395c5cf0c95c36303182b2dc8b2550c491ff'],
 ['requireCurrentReview','81044d3c65956e2d25551ab777341c363265b9ab70936be3f257c63dd456bc2a'],['assemblyReadback','6dba81dd93a66ab51d299c309a1875c5f3a0b7af2ab75c77e828bf0b4277f5ad'],
 ['inspectHandoff','c5ea6de1df9457405f2e6fccb96553842b04daa75c9f397b11a87814d7d8cf51'],['finishGraphHandoff','886afde9919680b42caaaa74726993f3c9f847bfe520fd82e082f57ed0b6aa24'],
 ['observeHandoff','7feff26c5fcfe4ec8d3e9f3aec60cae119b73da24507a76f12430486a1705d80'],['observeJourney','ca8e69cdad314d9dbe13e67ff7aba7d09482d736fe5730fe0b63e5c9012194e8'],
 ['observeContinuity','cae12461c76904b81e269ef2b070d7cf93ed7a4e6b5ad99bec865fea5c47288c'],['summarizeJourneys','f16d085c4ac6dfd4d162797bb6fadcc255fce8c76aae51e9c8714c6528e9afee'],
 ['observeReview','e521fc455a6d156c8362ee1d44b04fe853336411dc484ffc9e8e93067ab07ea8']
];
export const defaultRules='da7b19832f96b5780c96ed28280ca129d56e39e4b0477f81269f46b1a0177513',defaultCompiled='fafc29ad3ee8a9ecb31f73ae98f2fe7dbebbd7f46356763c7bfc6aef0e42c91f';
export const defaultHelpers=flowHelpers.map(([name,h])=>name==='readbackAct'?[name,'16aecb41867d886eb8c00972d19abe4721cc737b1855b4d22fac6cb3de4bf8fa']:[name,h]);
export const readbackContext={
 "rules": "34b73fababf0368485d14726e2b97202d8b59fa48a4c96cbd04f7bb741bcd554",
 "compiled": "d4d2d310f223b6ae5af7987b7d77a8736a7d40674fa307c06364d05d77b6968f",
 "consumer": "ec690a3a4634e92495ea3ad5e29e7b2fa110eafb25b87c4369c7a70c9067e210"
};
export const contextHelpers=defaultHelpers.map(([name,h])=>name==='readbackIs'?[name,readbackContext.consumer]:[name,h]);
const version=m=>Object.hasOwn(m,'context')?{...readbackContext,helpers:contextHelpers}:Object.hasOwn(m,'defaultKind')?{rules:defaultRules,compiled:defaultCompiled,helpers:defaultHelpers}:Object.hasOwn(m,'flows')?{rules:flowRules,compiled:flowCompiled,helpers:flowHelpers}:{rules,compiled,helpers};
export function readbackPart(source,drivers){
 const {journeyReadback}=source.runtime,at=drivers.controller.indexOf(marker);
 if(!journeyReadback&&at<0)return [];
 assert.equal(drivers.controller.filter(p=>p===marker).length,1,'Missing or repeated readback projection');
 const pins=version(journeyReadback);
 assert.equal(sha(canonical(journeyReadback)),pins.rules,'Unreviewed readback rules');
 const found=[];
 (function visit(x){
  if(!x||typeof x!=='object')return;
  if(Object.hasOwn(x,'journeyReadback'))found.push(x.journeyReadback);
  Object.values(x).forEach(visit);
 })(source.runtime.services['compiler.assetDocuments']);
 assert.deepEqual(found,[projection],'The readback rules do not come from the source model');
 const checks=source.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
 // The rules of the self-test, when present, are checked just before these.
 assert.deepEqual(checks[source.runtime.browserProbes?3:2],fixed(pins.compiled),'The compiler does not check the readback rules');
 assert.ok(drivers.controller[at-1].endsWith('const readback=')&&drivers.controller[at+1].startsWith(';const accountPage='));
 return [JSON.stringify(journeyReadback)];
}
export function matchReadbackHelpers(tree,text,readbackModel){
 const expected=readbackModel?version(readbackModel).helpers:helpers;
 const start=tree.body.findIndex(n=>n.declarations?.[0].id.name==='accountPage');
 assert.ok(start>0);
 const found=tree.body.slice(start,start+expected.length).map(n=>[n.id?.name??n.declarations[0].id.name,sha(text.slice(n.start,n.end))]);
 assert.deepEqual(found,expected,'Changed readback helper');
 assert.deepEqual(tree.body[start-1].declarations.map(d=>d.id.name),['readback']);
 assert.equal(tree.body.filter(n=>n.type==='FunctionDeclaration'&&expected.some(([name])=>name===n.id.name)).length,expected.filter(([name])=>!['accountPage','stageObservation','handoffActions'].includes(name)).length,'Repeated readback helper');
}
export const readbackContextImage='c8535b01f2cd66a19d7ca8762219238758cde8f7c8f02d699fbe8bc0140bed35';
