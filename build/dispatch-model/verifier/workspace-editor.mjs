// Check that the workspace editor and the compiler controls read their
// decisions from the source model, and that only the listed code applies them.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {rules as policed,compiled as policedDigest,helpers as policyHelpers} from './editor-policy.mjs';
import {editorHelpers as signingHelpers} from './signing-flows.mjs';
import {editorHelpers as setupHelpers} from './setup-flows.mjs';
import {rules as chosen,compiled as chosenDigest,editorHelpers as choiceHelpers} from './editor-choices.mjs';
import {rules as flowed,compiled as flowedDigest,helpers as flowHelpers} from './editor-flows.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),input=$input=>({$input});
export const marker='@prism:workspaceEditor@';
const model={$get:[input('ui'),'workspaceEditor']};
export const field={$json:model},projection={$get:[input('root'),'runtime','workspaceEditor']};
export const branch=rest=>({$branch:[{$equal:[input('piece'),marker]},field,rest]});
export const fixed=digest=>({$equal:[{$blake3:{$canonical:model}},digest]});
// The rules as written, and their digest in the compiler.
export const rules='7d83963b6f71696d8f55acdde4e319a5585ae6f76d1d6dc6ef3638b6e32ebc78',compiled='d72cdd6f9a9fe9db76da4e04549045aa5a381c5f4397a317cbe45c0a3eec2c74';
// Exact bodies of the callbacks in this group. They stay counted until someone
// other than the author reviews them.
export const helpers=[
 ['rebuildWorkspace','4c43f804e09252f2db7188cd5b7853d19a118653c4737987f3c41e2c36697580'],
 ['c','fe9071ae157199929090e625e44f4adf5d27c0dcad2c0bbf349b2d6cc4407fae'],
 ['g','05abfe5b4f08a8a124c314bd61f2d4c9698266123073c1f9331b09a4ea6e0260'],
 ['digest','ecb41736a6969f88ef3ba52a4450d5037d259513bab74b6cd85bc33281cb5eaf'],
 ['f','518bc4085c485c251d01a467564b92baab8d951a62d43b8736148f241cf73f4f'],
 ['compileLiveBundlesInPrism','ba20701cd2f91379a3d4cb19edca6fa9032af8de65aecb07085dbfc4be372e2b'],
 ['showWorkspaceGraph','4c1eee2e92d7d4a4c7f1cf45842df5c5ea612849dd2de9ac41088f7b9b83e8a8'],
 ['(anonymous)','419124c5dba38488fffa90d10a6183ceafe8efb7dca091b710949aa0cb862719'],
 ['(anonymous)','91212c88e3a3b788223c25bd58309fc124303bd3f8c975938a604159595bc41e'],
 ['(anonymous)','98cb5b78a7f4513890fd319a4855c68f10764444c07dc7e32ac86dbfec6c6e12'],
 ['(anonymous)','5a700dd5d2c3a9fbdadf1ee38e155b73aa01c5f1502ff90879cc6693a68f5d8b'],
 ['(anonymous)','9f7ed73828e42c67b6969f7e6c38961a0f87c54ae86f2886f5374498c2e45c37'],
 ['executeMachine','4bfae3ef0c37a69a9d680ea5b19d33a190fdc82cdd0a751974a938633fa7f761'],
 ['(anonymous)','cb837a9544e6c3c9d28de831e716be2e9151e504ff3ba8b3379c55f74cc8d654'],
 ['(anonymous)','861603f19049246928419844c28cd9f757b4755f35ddd5fb01d48712345fc558'],
 ['v','2637181f501a45e973b59dc8e2856cede93898f51b96c8a3d14939a99f60e009'],
 ['get','4424d3dc2059cacfdeb58106d092c56b4210433cf667ad2b7ab60c0098dbca81'],
 ['(anonymous)','ec3e1425d0d8d3d49c92ba60e44b0407b0a317534a915bf3991ff26ca2d049d1'],
 ['(anonymous)','64d15fbee3a212ca30cfbbffccb61d4cac9b638c5c47abf0b2ceb48459cf3b48'],
 ['drawMachine','2d5450df298873f31d357d89a71c801afdd9b7cb1ea55cd881ef27078cf99396'],
 ['(anonymous)','97f903ed5ce663d7b15de543e44160ae66c85fb01fc9f08d5c7b5fc689a87cb0'],
 ['machineField','9fb9a7e748b8f55cfdbc83c64ad91f96e34c47a06346fde79958bad8b0b0a8b4'],
 ['checkTransitions','eeae3c8ac6177bcca1023ab8589805e29ecd282a589aa77893036a73cc41dd68'],
 ['(anonymous)','11c01c5739c23b627908ac5e5ad922e342bfa332ff48ac29a44bccc4a077f964'],
 ['deskStep','365e1bfaaac0ee21d14b1a4e9fefb017775372e38102f669f3bf755fbd2191d8'],
 ['deskText','14b8fda5a8fb7b17f27b16db59bfb8438a07badd58a80709de553ccd18e60a58'],
 ['deskLabel','4a6771c85c147ad14123712bd3992c5a8cf8a59bbb0a544766b0fca8e2e0fdcf'],
 ['deskShow','7bd9b1d5d1fa8f00f9c8a8a689763901e303c43f59eb6eab5985d3e6895f2cf0'],
 ['deskReport','e4a5318480a55f74353a738e6cb4dc5ded80ceaf2e69624e2f199416651ec31f'],
 ['(anonymous)','d517733605ae38fac325a106087b3531f1bfd8dee19dce67f6c5796ed8f89952'],
 ['deskWays','971e01e4cb1064f19bb51ee0601a8220de2fc35edef4dc13ff446924a2c2edc4'],
 ['(anonymous)','145930eef26e6c0f350220ce86a60e405862ae08de386aead04f40ee1d7e2c9e'],
 ['deskLayout','1dccde05f4c6a97b98876277f7be8d8c904998831d38d14b4270cbdeed683799'],
 ['deskCall','514cd2288b2340285e31a97f2f0ad7ebcfa3d2e1728752695c7820a7beaab2b8'],
 ['deskRefusal','a75f4a890ecb320e6c41ac522b7738de7b4fc2a4f7b5d4bffd1e325d781896f8'],
 ['nextLabel','1684d4de76a2c00c3e851ac3fef4599eefaac424b810e1677e14c974fa4cc203'],
 ['targetName','87ab46f7b630b13654e9cfd208159ac7c5d3e8bd215df2969a480db8a85fd269'],
 ['serviceField','f58baef04b112ee6fdddfd8cbca27cdea75de47f823d0b989adafe8add8114f4'],
 ['selectedFields','66f2c2aabb41593e49de07ed13f0934efc3838368ce2b2f4f04e7e0313289935'],
 ['(anonymous)','8abc3dc452077331a87f22e36266074558669487de166815377b5c5c66b26249'],
 ['showContract','f591d71ca6fa3e7897282b8a891740ce7568ccbca5dbad1415b13c3be9a42593'],
 ['(anonymous)','21c9e2453ce6fd8b3a12dce0e83352b04b25b3c511dba366a87aed57dd001520'],
 ['selectService','84ed3a1ef9ebaa437836e5417eced5d78a4adaf1e233a29bfaf16c3e15ea8849'],
 ['read','371a9ec627f88c09ba1a17355a418abc179f71f0a73648cccd8607a69b6139a0'],
 ['selectRecord','0f4a1641c849ceecf30708fcaa2e1020552dd4b085bf849e83a8343c085484a7'],
 ['composition','f9203cecb70f5d4e2270b011dbce0da1adaa29917a52a995db19ae11ff37d766'],
 ['selectInterface','9600851561b435cf26a6fc9ae78dc53f59cf85d5fb19ad6cdaf3a927de03a9f2'],
 ['composition','dc83f53ecfd7c7897f6ab17e44425acfb13ed03fbe3ca71033ba39e44fdb835c'],
 ['(anonymous)','4875dc3d52d6795a910446d7fe7f53708c6f4d33ad3538356cf9f356bb214942'],
 ['selectInputs','0f24f1e645921c29306228a589f0c6e4efb9a60c3c44252908d78c41e29527db'],
 ['composition','0063e4ec38aaecfbc4f6c007e6d38decffdbd291759b36a0ccc4bf5efc50092e'],
 ['(anonymous)','c98b1ac9994a27dd62b7ded635f35815c1dcc264a364677e93f3fd890f02b277'],
 ['selectContract','36be2d92ec2f8790d38679d9d337767f182edc6304fe74aed4178d6c36d5da4d'],
 ['selectModel','f0e5a44484a8fca74d47bee1e0d30228adc18438dd9b33c374f14860b881c563'],
 ['n','6d0c11eef1f79154f2db62b43aad90fa570597750eaab966aa51adb879c0b1a8'],
 ['(anonymous)','ddcf036fc10020d6ff62ba264a5d14f917f28d3072be56d6fbf02b86af4fb3fe'],
 ['(anonymous)','31fa2d3552a35b42678c324806ae28da8fba36caa24acaf2ee884da544b7f107'],
 ['(anonymous)','6eef620346c7496556af79e7a4be880a842b91db01050c28b1cccbd629169756'],
 ['listFields','cc75aba58dd8b223f9ac9ff7cd8162e47d99fe12e9ebcecd1c41f45146206f29'],
 ['(anonymous)','0ccbb4ce839930a8966dbdee19fcdaf4916d3be6c13bd624751ff3964a96af6a'],
 ['workspaceRequest','e2ea45180c5e74d1ade82f0ea1a3ef384c7ac5026434e2f148ff899cd5f056a8'],
 ['draftRequest','16f0de66810a1f164e7ac519bf39527de55c018c3319e1f2f189d7127e253b36'],
 ['savedDraft','874046a7a5c05c7f8ebc95aa7e5e70ed42da6815c9a2862227b7b47ac983c768'],
 ['pinWorkspace','fc11e09cb6f6c9db0da573b3044753b36c20a1ad0d207c3c8b13e4a54fe70881'],
 ['clearReview','0c1ee7361aaa14e2384355261762f272533732027bdacb8a4dab2f9df80b332f'],
 ['restoreMenus','263acf8086b08c3b37a58ffebf7f6589ae6898e06512cdc4fad5ea713a72e50a'],
 ['h','25b70ea23a4667afd32581a77288b1c746537228938880e6a5fa08e6e5bd7bdd'],
 ['n','ecbeff8bb57681d9b9bcb3baff9541698b0417019a67c623f76cc9cadb833d87'],
 ['(anonymous)','ae9cb44eceece32f908e17e277bb685945a7701a71c3f1e03b706ac9c29dba2d'],
 ['(anonymous)','08a27789b97457d64bc03d4575bfeadd21eb688b3e1e0e061ded021fa7f852aa'],
 ['(anonymous)','f5b16b3a28ce83b41b5a448fb80af69dac1d392b5678074b044c2c1dc528db79'],
 ['editWorkspace','b01a506f2e6d35ae9b6f046f0b60a2718d051b3dfb7feb40a199a1846b5ebf65'],
 ['(anonymous)','7edfb0dd8a90ab21f21105a5a62daa0126c78c3129d3cbf592a163eee928b491'],
 ['readRegistry','5d736d3f8e98c09856ab6ba899c1eba93f0caa5c130bc2e256b83c4f66640391'],
 ['editTestnet','58526af90e6d6cd13d5f94df2f917e6d73c052d53fdfb88e86332421ead56cce'],
 ['p','0c3031e6398e7d41f063538089339a1022fb8ad2930428513493c4582b79630a'],
 ['(anonymous)','9e6662b099b862ab8ede49e130e0a8ea614f7166f71ee0c95fee66672beab8d9'],
 ['k','622d58995b6de9fb4caae11cc6f62f62c1b66df4ee3c012a85e39fe4dfe554f5'],
 ['updateCommands','5d1ff662575c8afc9394cb68b9c2d6bd92add5d21cde19709696457a1963b926'],
 ['(anonymous)','4fd31af26f9ba6d93d860b82b5b0590443d6841d50406dc20b5155da180712e3'],
 ['(anonymous)','0ddef9970855e3098a8eba40b5d987898d3c26a2e51ebf770a508c75ff87a753'],
 ['applyCommand','e4f4e7f180d6b135bca9d0f34f0d2414b8da47a9cd11f0e4e618a2c3122a395b'],
 ['p','747c5a0dcd5ec26b7c422ce49f5bbcc2e2d90846631debab19a6f6a30f656e8d'],
 ['(anonymous)','e0e2ec6ea0bdcae5487ebc0d8571eb4fe7cad67b9449053ca1055a6a4d3567c7'],
 ['inspectTestnet','f7abe7313d986c5fa42663a00dc3bfa3cf0187139d40fd68d63a88b9033fe73b'],
 ['prepareHandoff','cd9f07f33ec58eb93ec793afaf9d4f59ff0efaedeeb942b3ef00d64475efc5a7'],
 ['seal','89a36724e9204bf025819a114e5caf6a2a08423035d5c1957f3d70966bd47f10'],
 ['(anonymous)','ee00c5e9a733589fe5831d405110f3f19db1993c883952f536c2476d359da84e'],
 ['saveRevision','890fbe2d0da75d8a29c3d7c99e3210f55db950cd8df3a48fea2caa4bebb55f6b'],
 ['openRevision','93d0735f62ebe07dd02aeaf01d964667133fe7299d95a691e49d033e9ee2d59e'],
 ['digest','fa62f3cd33aa56e46e39e88dd262a09756421cb050cc98f31874277f19570fc9'],
 ['previewRevision','91d070fed46145c613070bb49f356a16d76f8cdb886e1f465885b9e3fb2aac49'],
 ['digest','2a0e14972655645ef5b813ec6d33d18b54909f050879c26a23f289b1b37cf8cd']
];
// Which steps an image has: the first rules, the order of work, the choices
// that came with the second one, or also the forms.
export const editorStep=rules=>Object.hasOwn(rules??{},'later')?3:Object.hasOwn(rules??{},'places')?2:Object.hasOwn(rules??{},'flows')?1:0;
export function workspaceEditorPart(source,drivers){
 const {workspaceEditor}=source.runtime,at=drivers.controller.indexOf(marker);
 if(!workspaceEditor&&at<0)return [];
 assert.equal(drivers.controller.filter(p=>p===marker).length,1,'Missing or repeated editor projection');
 const [reviewed,digest]=[[rules,compiled],[flowed,flowedDigest],[policed,policedDigest],[chosen,chosenDigest]][editorStep(workspaceEditor)];
 assert.equal(sha(canonical(workspaceEditor)),reviewed,'Unreviewed editor rules');
 const found=[];
 (function visit(x){
  if(!x||typeof x!=='object')return;
  if(Object.hasOwn(x,'workspaceEditor'))found.push(x.workspaceEditor);
  Object.values(x).forEach(visit);
 })(source.runtime.services['compiler.assetDocuments']);
 assert.deepEqual(found,[projection],'The editor rules do not come from the source model');
 const checks=source.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
 assert.deepEqual(checks.at(-3),fixed(digest),'The compiler does not check the editor rules');
 assert.ok(drivers.controller[at-1].endsWith('const desk=')&&drivers.controller[at+1].startsWith(';function deskStep('));
 return [JSON.stringify(workspaceEditor)];
}
export function matchEditorHelpers(row,tree,step=0){
 // Besides functions, the group holds the projected rules and the page state.
 const names=tree.body.map(n=>(n.declaration??n).id?.name??(n.declaration??n).declarations?.map(d=>d.id.name).join()),from=names.indexOf('rebuildWorkspace'),to=names.indexOf('requireMatch'),part=tree.body.slice(from,to);
 assert.ok(from>0&&to>from);
 assert.deepEqual(part.flatMap((n,i)=>(n.declaration??n).type==='FunctionDeclaration'?[]:[names[from+i]??n.type]),['editor','desk'],'Editor rules outside the source model');
 assert.deepEqual([row.mixed,row.model],[0,0]);
 assert.deepEqual(row.callbacks.map(c=>[c.name,c.sha256]),[helpers,flowHelpers,policyHelpers,signingHelpers,setupHelpers,choiceHelpers][step],'Changed editor helper');
}
