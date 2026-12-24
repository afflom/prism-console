import {sharedEditorImages} from './proposal-decisions.mjs';
import {readbackContextImage} from './journey-readback.mjs';
import {decisionImage} from './proposal-decisions.mjs';
import {operationImage,grantUiImage} from './operation-review.mjs';
import {graphVersionImage,grantVersionImage} from './graph-version.mjs';
import {reviewedAs} from './unused-data.mjs';
import {namespacePage,pageHelpers,compiled as flowsCompiled,helpers as flowHelpers,rules as flowsRules} from './signing-flows.mjs';
import {choicePageHelpers,proposalEditorImage,editorChoicesImage,signing as choices} from './editor-choices.mjs';
import {selfTestImages,signing as tested,testPageHelpers} from './self-test.mjs';
import {committedCreation,flowCreation} from './handle-browser.mjs';
import {successorHelpers} from './served-successor.mjs';
// Check that the console reads its signing rules from the source model, and
// that only reviewed code applies them.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
export const marker='@prism:signingJourney@';
const sha=x=>createHash('sha256').update(x).digest('hex'),input=$input=>({$input});
export const field={$json:{$get:[input('ui'),'signingJourney']}};
export const projection={$get:[input('root'),'runtime','signingJourney']};
export const limits=[1,6];
// The rules as reviewed, with the one editable number at its default.
export const rules='44fb808a248d742ca0e2e193c67b68d52e662952226ffbbf003fe2fd9803cf1e',compiled='cc4d6b46651b7a30c8b26c17d8d51ee221703c82313ea3698144c5ba3088e04a';
export const branch={$branch:[{$equal:[input('piece'),marker]},field,input('piece')]};
export function signingJourneyPart(source,drivers){
 const model=source.runtime.signingJourney,count=drivers.controller.filter(p=>p===marker).length;
 if(!model&&!count)return [];
 assert.equal(count,1,'Missing or repeated signing projection');
 const {attempts}=model;
 assert.ok(Number.isSafeInteger(attempts)&&attempts>=limits[0]&&attempts<=limits[1],'Write attempts out of range');
 assert.equal(sha(canonical({...model,attempts:6})),Object.hasOwn(model.personal??{},'noKey')?tested.rules:model.callbacks?choices.rules:model.personal?namespacePage.rules:model.flows?flowsRules:rules,'Unreviewed signing rules');
 const found=[];
 (function visit(x){
   if(!x||typeof x!=='object')return;
   if(Object.hasOwn(x,'signingJourney'))found.push(x.signingJourney);
   Object.values(x).forEach(visit);
 })(source.runtime.services['compiler.assetDocuments']);
 assert.deepEqual(found,[projection],'The rules do not come from the source model');
 const check=source.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all.at(-1).$equal;
 assert.deepEqual(check?.[0],{$blake3:{$canonical:{$with:[field.$json,{attempts:6}]}}},'The compiler does not check the rules');
 assert.equal(check[1],Object.hasOwn(model.personal??{},'noKey')?tested.compiled:model.callbacks?choices.compiled:model.personal?namespacePage.compiled:model.flows?flowsCompiled:compiled,'The compiler checks other rules');
 const at=drivers.controller.indexOf(marker);
 assert.ok(drivers.controller[at-1].endsWith('const signing=')&&drivers.controller[at+1].startsWith(';function journeyIs('));
 return [JSON.stringify(model)];
}
// Exact bodies of the callbacks between the account key and the platform view.
// They stay counted until someone other than the author reviews them.
export const helpers=[
 ['journeyIs','f57c86b9370a74f184d43dec2f0fc9b59599b9e63e42ae74d547cf8842dd30e2'],
 ['(anonymous)','53214496d8ec86bf335c03eddd1a6154a2975299f1c9bd3c1d534362092e427c'],
 ['journeyStep','0c4c1b5fbb6e69e78b0d46853b74fbd6d23d80600b33cc6800094bf2085cf116'],
 ['journeyText','e2322f678390df01f33b378eaa6c1747ca26851416314df4a96318f2291af2dd'],
 ['(anonymous)','64d3317ccda7505a08d5dd0d8e75a025c3091fc55899598a439d91fe02b946ea'],
 ['(anonymous)','48d74e04888c93748e9b1df534a5868c1e522f335c50ba7b796322bf730ec7d3'],
 ['journeyView','14550e5ac1100a678eaf7ca33451e3336bf5058448759f1fcafcec3313cd17c0'],
 ['(anonymous)','5a3c168a0d7df5ade7bdfe62ee69b554903086997061edd6fcd710416bab7ea2'],
 ['(anonymous)','dd520963dce3477370360aea73f4a4dd5b3f1f3e6224f428fc2b338e263b94a6'],
 ['(anonymous)','0c51e04a9193009b91523292557cf141cb5ed70731d3705e10beb9c0adcd020c'],
 ['journeyStatus','f1c3e53c8810012c2a7296e2e5614c83c6eb21e1a80cf80cf49f61a3bcb0f93a'],
 ['(anonymous)','c4281ba930ff572780ac43080e377a4159850286db591fc2308933dfcd0c4224'],
 ['journeyAsk','21b915e4c44dede47106ba6dc58035664522057c70387b2b2df822e516507748'],
 ['journeyWrite','5ce000ef2a80ef007bb027c5b9f33c73cb594d042730314012c2a8f04a3668b6'],
 ['a','499714000bcb08a3f9dca107cfa42601652a572623c100db07d93836b5af6fe2'],
 ['signedEnvelope','0bdae1b322615258379d87e4b03add2d0e3c0c9ac874e2baeb06c694751ba8a5'],
 ['draftOptions','0ce62d83358c2664168d4a5cb0c80061516fc9185046598b9fb38d0ead3d0f91'],
 ['journeyOwner','90bc5d805a88d762d883c1f14c6c3f07cdb1a97dafa54701130cd1d94fa7f09f'],
 ['waitForCausalWrite','34db31dd48d485722e27168c42d51160a143dbe73ff6667aac04bf77640cc387'],
 ['(anonymous)','f9b1697ac83af5e2a85b228aff0362e40485369326bb4d01c65d5d647265aacf'],
 ['(anonymous)','02da9d2bb0f520b0dd65a8ef99d818b6284bff5fdd0413e49a59f207aa28dfe9'],
 ['countersignParts','60d8729b0a02d34365da029458eb2516e17d547bfdcf497ca805c7e0a57ab8c6'],
 ['i','e230c2dd22c3da2dced3b75bacac82fc6553c336ab3a089e82c9a20d9c7eeb5b'],
 ['(anonymous)','62e1fa74ad3ef72e7790c72c399785c7055dbf1e5e6d3837c18d59476f507128'],
 ['(anonymous)','3f5b520f10612fc11cdca300827c295c8f901e490ecfa92a2cfd7f25ffa2d477'],
 ['(anonymous)','97ab13447d8a10351cc3f00a16e9e9c5c88b0db5fd2ef321bba9675c0b0e8d5e'],
 ['(anonymous)','e734d2f265d6421f3c871417335bedea33de5eee35a8f0bbc289798a6dadf4f4'],
 ['signAndPromoteProposal','1137b6fa9b6ce7fb299e0b2e58708a92536f111c93b62e2a47a5ceeac94a7a83'],
 ['o','e7949e5925ef8d7d3bc7e439cb8cc2f1c51639434dab10d94588203f5ac84e8b'],
 ['(anonymous)','1cdb3ad631b441d4994c560259df33ea70f844993f4efd3c041955c328983a3c'],
 ['j','27a018b08f989955b04f0abe2cb91c2b46e08b4f4691c8083dc66b07c0891a78'],
 ['(anonymous)','2f2a0ae168f4796498d94865029131b97b0175926729de4650c83ca3db356c98'],
 ['(anonymous)','7cbce95c989fdda7202a4e8cfc3b8431ee6b42a5a3925009c10a377b34c4a1ff'],
 ['changeKey','2b1d0eab5ec182a6a15d0403c4e38f48bc90fd7d31bf9b16fbacd18d89c933a5'],
 ['patchSeries','eb30106faaf5e6fe1b90fd9e51cffa33c586d0e106bd7c4e57553abe0ff0f37f'],
 ['patchNumber','bc0ba22828dfc0808cbd6d83729f56d161a000cea4af5b56328929a443b866aa'],
 ['(anonymous)','ca5d9f3e1239971ba63b1004e4b33c024b73f052b4284de86f9ac086b2bc0b38'],
 ['reviewDecision','d7454739c383cf1fc98cf90b31a7af97f0952fa0546aef82d9525cb8daba682b'],
 ['(anonymous)','9f1188323d0cbbbc373af2445c90dbb95681d1dde5f8139dfe0d77a0fcce9520'],
 ['(anonymous)','ad825aad2ee85555a1fb1915e7a786f1b628363b93df1f13c08e1756fd91951d'],
 ['changedTargets','d0a0034245481c2ccff52a7cf38e03160906d7110af2a5ca21f5950b4a289c72'],
 ['(anonymous)','757f0d42264629abae371585e36e1bba8fe08c2029365268602e9656ca592b50'],
 ['reviewRebase','3b0442d5a8c66db6be5b99c41f95b3912ad045567330920757bf2fd7366cbd2b'],
 ['proposalPage','90c0afa22d2d16a65625fb563915c7c7a26a00ae4edc58a19e088e5a790ff6a7'],
 ['queueControls','fe1beb94761ca34c1bd2a41556fce59ddd74be40c9540878e587f6a12dda4f30'],
 ['(anonymous)','9e00c7c4faa36975d750ae3d618240c6ad80ea5d1c40a6e2a89ae98b4c4b0536'],
 ['visibleProposals','111b74cc05e3993363c08787456c4e150cbb08cfaa1a2f9e1c634aaf1aea50f3'],
 ['k','8752c99cf3c0108c65cbe72b8ee339a16f90bd97fa82d23eec195e003b9947e2'],
 ['(anonymous)','ea7dc9425593d43acaae51260c8ee86a2511492e8212619280da147845c70ff3'],
 ['h','33d3d1abb3609070e53337ecd74c72aabe022ba14298de786f78767409ccad51'],
 ['log','fcc618cc9cb302fdfd76f32f9848c7574c279962ca1b0f9d023a343b3755a0f8'],
 ['version','f6ad447abccdb867b226bd06f48ea0fe298863dfcc5c57af2afdc278aa42a416'],
 ['(anonymous)','f16a7c9fe202a92a9a34a9483660eeecfc4be7a62726b6e8c81c2bbca1d0b222'],
 ['reviewedProposal','c5980228c12d1d837f08bbd1b291fce2a4df72397ee7feb4c4c7c7254413278d'],
 ['(anonymous)','f7e9a8b77017999240f9a57b272b3169b19bff3be47e8264935c9e889201e497'],
 ['signReviewedRow','1cd96174e601245f590a799e8ffdc937b5a34d970238f98041cf7e5c6bfa2974'],
 ['deriveDraftKey','fd32d60536c76b94b61233693fc3d7a515ad1e6f03559b740a615d13becd4c20'],
 ['cmpSemver','69897417b4a1aa3305f4d5bbf41604879930986a1062a17d5cfea8fc643b916d'],
 ['(anonymous)','d747b0525b00d19fa5a05cc89dfd3ac6e395affb66f8a502f214bbdb3aac166b'],
 ['(anonymous)','d747b0525b00d19fa5a05cc89dfd3ac6e395affb66f8a502f214bbdb3aac166b'],
 ['dismissScmDraft','9bbf0a1005e7d8c949790d3e2c2d2362a0f3f9cb76d11d9cc897e5aeb6cb51b8'],
 ['(anonymous)','9717c1301c84862d2db159e5e204ad5520dc342de5ae8595036d79b29bf0f50c'],
 ['setScmNamespaceScope','11da9b52b8af9ef318c6656a49c88c6dfd811ea702944cf5b59f5dd2a42b0913'],
 ['refreshPersonalNamespacePrisms','54e81d2fd205c9cd3bf3dadeaf8b4bf51dd6c8ac47cbfc6b7ee689671aeb6800'],
 ['(anonymous)','5e045bec8b3f4553bda79744a5d1ca1493a761eb874f2f187f5e6347adb15fb4'],
 ['(anonymous)','9717c1301c84862d2db159e5e204ad5520dc342de5ae8595036d79b29bf0f50c'],
 ['(anonymous)','761aa4656563fa20ad4938a0cf7ca53063701433de53ccf53ecd6204167ae025'],
 ['signAndPublishPersonalDraft','49acc83bd790a78a419214bde3a50232b77c9b85f7bb4a461ccedb7b6822877b'],
 ['(anonymous)','9717c1301c84862d2db159e5e204ad5520dc342de5ae8595036d79b29bf0f50c'],
 ['(anonymous)','5e9418ed6360700a18bf6bda5c219e8fb0c7119599761f7d55bddcf855b05861'],
 ['(anonymous)','cb72731470e7b93ae39c66f099734c796b3e64189d7f423bafc54c728e6ac961'],
 ['stageAsset','c3b51ab1d5ec24f3802e491210d15c074686f45c38f2c5796273b3e17ab577ce'],
 ['stageRelease','66ec03e2d991810e16493be6e518fbcccb329b5d9f64267b57e299ef98bd10d9'],
 ['(anonymous)','3fd4b8d6e0479f665b6e6587a3e9f43c31dab818e26e62293775f014ee902ac2'],
 ['(anonymous)','980b70b54dcb9b050b15bed90847be04ddfe00dc8c420b517077cd9f932dd50c'],
 ['signAndSubmitDraft','601719a48f4b6865bfd1a3d70f5e41185bfd5490bb9337b0a013330aabfacae3'],
 ['w','16965b146fb0e0c40144fa3b93fe835efc911c493f34a387dfc08c1914d25f2a'],
 ['(anonymous)','072cf869da314fef5b41b064d47fea55e104d70f42606c8f7301d86b83194dd5'],
 ['(anonymous)','d0ebf94d1daa8f60b1b4041b3cf60774ef347f872468b6f2056a2ec107a992a5'],
 ['(anonymous)','9f60a2fd8b064a0c2a24159b0e41deec3cd30308bec341238822f6299a6cc7f2'],
 ['(anonymous)','25d6c33b8eb880f6687ddaa80c0a3d202fd2b637583691187c067e08eefaaad4'],
 ['refreshScmDrafts','96d469badd296ad8d95ae67be1f05ab66b38d624a2e99963cfdcdf606bcbf149'],
 ['(anonymous)','9717c1301c84862d2db159e5e204ad5520dc342de5ae8595036d79b29bf0f50c'],
 ['(anonymous)','833b3f54e6632e37b2210505db262df208831d9edd83de0de60e4025b05e3336'],
 ['(anonymous)','13811bea18a63e6dd9274686a46182256e76b354e3c0cad667bf93bd49909f00'],
 ['(anonymous)','4767264dd2e97d98ac8b046b5faae1945fbce78e17c2c9b287f6b752490d20db'],
 ['(anonymous)','a473b71a76d4b27c5ee618ed555de0cd383eab1ed0c13a9c3244ac6a3943cf6d'],
 ['(anonymous)','85ca5683121e9952c2eb67bb63f9ad4e6681bfcde99b55822314a41851349643'],
 ['(anonymous)','d8ed9dcb0e37902806ee9dedf100a534d45c2b57b99b8bb722f25d5c11becd8a']
];
// The function before them makes and stores a new account key. It is not projected.
// The same code, before and after the pass that shortens names.
export const custodyKey=[committedCreation,flowCreation,'1a3dff77c2d942f58bda3ab781cb137f262f4ccc4697736cd8010d315c7420aa','cdde57fc52f9b987c13de92f7f1331edac4e88b7000bc8db570326ddfdaca6f6'];
export const namespaceRefresh='b0a69a79f0fc5998a3f37c23cb4cc299162c8c8ccca989fff1f8cc0a1c58c1fb';
export const stageImage='a5a8da0ef350708561adf847dd2cca285088e5ce4d1181b9a34de08fd208a364';
export const streamRouteImage='0a2cbf79017140c20287be59ebb82cb0d0b8bc676b2371898aa8ae7e2a38c193';
export const grantPolicyImage='05dc63908db6b320234c700c4ea0a74e06cb1955ba9e86293ccb5fcf3ef0b807';
export const sharedEnrollmentImage='5c182ab6df20fced8ddd62f04465e51454f5798965cc4d06e30cca49e8d843b2';
export const issuerUiImage='14b40ff41bcf5a710d8d19b878345eea071f8dde8af1b96bff3c4699cbd0b8df';
export const streamIssuanceImage='b3ab72e8efc4c62b0678d777d4611393bd34ec3fc6c6a049056a37a66d0bcbde';
export const issuerFormsImage='5809fabde3394de4f1eaa6a8eddb9ace357ea14573a9497c2834bc5e96ceb3ae';
export const issuerExchangeImage='d3a4315b31726bc7f25004c184e579f9e9c7186ce929acf8788074e04c3b95ff';
export const interactionPolicyImage='f302d30c5b57c7e26a0fdd4cd8dcf51b94156be5404cd4bbecba22593b366007';
export const streamRetryImage='941a2dc8b11a5e8cff0b975c8e8874f9543a62f184182e033ad31aaaf1809f5b';
export const streamSessionImage='1282595277ada29f54bfd3445895acff6c21f3088704b56f3f9d55f8b81a3e0c';
export const privateRowsImage='05fb6138d196370426eb2225c036dabb8056d358d9755d7570eb6cdf276b309b';
export const combinedEnrollmentImage='54f2c2b8855bf6203fab0281664bbe036e4db7411da5fc532ac6cda45ca9ce2a';
export const enrollmentImage='3eb80adff31555b29a5df2cbc29ee27355c1891fbd7d9abbf301c17a65ac7de1';
export const cutoverImage='9cd89c0fa91e79fbd56410ab898f821f41a5f06990d05970af5d7426e5b62b5e';
export const namespacePageImage='d2edc57747c3f2b7280328d5770925656a53f405f0f661f9fcb56e8fb3d72b88';
export const requestReviewImage='28cbccd01713e03d0d40f3faa9c7dfd4da6c4802beffba21ecaeca9f7e61dfc5';
export const projectionReviewImage='efe670991b4f842ad424cc2d640cb3107317eb9471ecf06b652f6d4b3418f97c';
export const workerReviewImage='de539338004304a4a37bbef9949dc629beb62756700512d79d4795f924ca2fe6';
export const drawerPolicyImage='1be8a6bfeea5cac456e2edca5863bd49a5645881af068ce592e9cc433d731b06';
export const stageTransitionImage='2f992d5b608a1777fd0e3adc7128f470c92aebb4399c93e5e6d2119dc39e009d';
export const stagePlanImage='1979e06385122dc48b65ecbc303bd885a62d5e229861ed898ee7084a73bdfbbc';
export const readerSigningImage='d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0';
export const readerMediaImage='b689766bc5afce53cf401b25bdbdc158b5b20f34cce0951e8fb6af95ead2593b';
export const readerOwnerImage='9b0920a0a5de29159a560c85a4247cc49bd34400378dcd3c893252b8941ca44d';
export const readerActionsImage='a67fd8eb79edd707a5d00e9c6923396a3f3c39d6c5e463cc2fc06661bf5232c9';
export const readerResetImage='ae4a084b4742f75bac480a939b57bee43378178a3391f521d3f2d2d9ccb5c241';
export const readerSessionImage='1638ad93aa9a87d2f4b65af26700d7ee5d173b4d4cb074dceca9cde7bd57cf51';
export const combinedPortsImage='7204f2e76392625660c3acf584fcddff9ba4ed59626ad6a1a1f6498873efeb87';
export const combinedFlowsImage='c1194cc961fc2da37f45bb2ce19875d2b5b0bb2572e096b202ebd74bf2d1a613';
export const combinedEditorImage='6ac03e7025e4f0f271ccf3030e9ea71063a2ef21c1a4fde2ffc933766b90b1d1';
export const combinedBrowserImage='72effce982c6679dcc97b97321f451327c073c52766d44b4f97013200ae30800';
export const readbackFlowsImage='eccf7716b625c1ed25f756062a3cd2d6d73d5839d64a42b5e56a7d1c38b6be05';
export const readbackDefaultImage='b3f77dee27cbacaef22be599d2b576e5a5fe840de575bddb13066a1f8a0459f4';
export const stagePortsImage='d8ab0d0c58d304323e776ccc25df30ceafc71a0b0f1963ce3c673e92487a10f7';
export const readerFlowImage='0efd278a219739c627e9e4095631d499219d7fbd642db495c652868cea64e11d';
export const sessionPinsImage='385361435b30b3d09daee9a49b2e72dd9997c4bc5cf26c33da9155746c5bbde1';
export const combinedSessionImage='e0206a82b7f809977fc1f3cf8639db1452c6610932b61fb9f645386d618ab5ed';
export const displaySessionImage='1550aa33a687512589f4c3e5cf1600846d42d695957a93b08a03d13e09935754';
export const browserOrderImage='8360bb8d0003a6077bcfe30b6b2901c479fe3194561f430f45f1e06cec25f4cc';
export const orderedRefreshImage='abf14aef22e6eaf77db281fe3ffb5e394ec03ab35bd0d7197e20baa97e140832';
export const orderedRefreshDigest='2b838bbbe7b50e5bec550d9509e46a3e400b2763b070bad13af0291cdeeb4daf';
export const refreshDigest='a4f277ad5652f8a372dd7c814969d625fed9fac07a271787f9b987b0fdb53860';
export function matchSigningHelpers(row,tree,served=false,variant,image,flows=false){
 const names=tree.body.map(n=>(n.declaration??n).id?.name??(n.declaration??n).declarations?.map(d=>d.id.name).join());
 const part=tree.body.slice(names.indexOf('ensureLocalCustodyKey')+1,names.indexOf('loadPlatformData')),kept=names.slice(names.indexOf('ensureLocalCustodyKey')+1,names.indexOf('loadPlatformData'));
 // Besides functions, the group holds the projected rules and the page state.
 assert.deepEqual(kept.filter((_,i)=>(part[i].declaration??part[i]).type!=='FunctionDeclaration'),['signing','queueOffset,queueFilter,queueRequest','filteredCount','renderedProposals','scmNamespaceScope'],'Signing rules outside the source model');
 assert.deepEqual([row.mixed,row.model],[0,0]);
 const own=row.callbacks.findIndex(c=>c.name==='journeyIs');
 assert.ok(own===1&&row.callbacks[0].name==='ensureLocalCustodyKey'&&custodyKey.includes(row.callbacks[0].sha256),'Changed custody key creation');
 image=reviewedAs(image);
 if(flows){assert.deepEqual(row.callbacks.slice(own).map(c=>[c.name,c.sha256]),selfTestImages.includes(image)?testPageHelpers:(sharedEditorImages.includes(image)||image===proposalEditorImage||image===editorChoicesImage)?choicePageHelpers:(image===namespacePageImage||image===cutoverImage||image===enrollmentImage||image===grantUiImage||image===readbackContextImage||image===decisionImage||image===operationImage||image===grantVersionImage||image===graphVersionImage||image===privateRowsImage||image===combinedEnrollmentImage||image===streamSessionImage||image===grantPolicyImage||image===sharedEnrollmentImage||image===streamIssuanceImage||image===issuerUiImage||image===issuerFormsImage||image===issuerExchangeImage||image===interactionPolicyImage||image===streamRetryImage)?pageHelpers:flowHelpers,'Changed signing helper');return}
 const refresh=[orderedRefreshImage,browserOrderImage,displaySessionImage,stagePortsImage,readerFlowImage,sessionPinsImage,combinedSessionImage,streamRouteImage,namespacePageImage,readerSigningImage,readerMediaImage,readerOwnerImage,readerActionsImage,readerResetImage,readerSessionImage,combinedPortsImage,combinedFlowsImage,combinedEditorImage,combinedBrowserImage,readbackFlowsImage,readbackDefaultImage].includes(image)?orderedRefreshDigest:
   [namespaceRefresh,stageImage].includes(image)?refreshDigest:null;
 const expected=refresh?helpers.map(pair=>pair[0]==='refreshPersonalNamespacePrisms'?[pair[0],refresh]:pair):helpers;
 assert.deepEqual(row.callbacks.slice(own).map(c=>[c.name,c.sha256]),served?successorHelpers(expected,false,false,variant):expected,'Changed signing helper');
}
