import {viewGuard} from './account-views.mjs';
// Check that the account, assistant and profile decisions of the console come
// from the source model, and that only the listed code applies them.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),input=$input=>({$input});
export const marker='@prism:accountControl@',op='setProfilePhotoSize',limits=[96,320];
const model={$get:[input('ui'),'accountControl']},size={$get:[input('ui'),'accountControl','photoPixels']};
export const field={$json:model},projection={$get:[input('root'),'runtime','accountControl']};
export const branch=rest=>({$branch:[{$equal:[input('piece'),marker]},field,rest]});
export const fixed=digest=>({$all:[{$equal:[size,{$integer:size}]},{$atLeast:[size,limits[0]]},{$atLeast:[limits[1],size]},{$equal:[{$blake3:{$canonical:{$with:[model,{photoPixels:160}]}}},digest]}]});
// The rules as written, with the one editable number at its default.
export const rules='23bd7813a2173540fc2b31c5e66c244b949dc25946f6f84b39254d3eb9e2770e',compiled='b66961999becce8bd72a7d8cf462bd52da64d8b3660b42d7baf43a1a879adfe5';
// Exact bodies of the callbacks in this group. They stay counted until someone
// other than the author reviews them.
export const helpers=[
 ['accountIs','e9134e3929d14f8b4def1cb3c673ccb8ae10ea6e4db53a4ea9c35ab24f3968e4'],
 ['accountStep','9bd6d5a6390c7ba49811cb2d53259dfd87b57faca2747efa1d72668421fbddb4'],
 ['accountText','fb7e2d89b44fbf3f797710d2c03c07e1edb67e9277ca896f275610d67fae592b'],
 ['accountView','15ec8ab7e4a888780f1b8c00c852e85ff41f61f29031216ef26dc792a0fa6de8'],
 ['(anonymous)','b9f0969dd36b9e428763e46b1e06c58a82b9d89d6fd203a7575a6a64c7b600b3'],
 ['(anonymous)','fe2fc3d505fc94fe266c49d6669668b7975252264030b0adf623e9b502e924d2'],
 ['accountList','1f1fc69d1c7d884a25dd2c8c46d78b561a8dbfaf634bfef895eab9a8afec8047'],
 ['(anonymous)','e8cde6a230bdea306c3733ff76a520624b80d57e4d64519826d9c887bf69f35d'],
 ['accountRole','c0c1f10ac959e0280a619171c8fcf660ffdfb07b914eb0634a2a0f0de6a8dfff'],
 ['accountLocked','2b1119087ca2bfd55f48847c8c03b233ec8b70831efa1154a0ad5fbe2d8d4004'],
 ['linkedRows','55d053830a0873371ad9d2b3c00ea1cf927cb7400ea23b8f4791ba00f33aaa18'],
 ['(anonymous)','93f9b400eedf6b0cf51028490ea712c67a303bfe2663036eb4a7bcc03da5dbef'],
 ['delegatedQuery','168761248ac921b3decc8fbbc1cc3b8716c42fb80d6549daf52a910c3ad7cd8f'],
 ['readOwnAccount','d03a3c04b0b0878dbb8e4a88ba003b0367507b4879210f3766c8139b429e30a3'],
 ['markContact','66cf2317edb0a92dc92f154210534bc0f77715101c281d26be45a24d9a6e92ac'],
 ['(anonymous)','f6fcb8701ddffe096999c352bd7c37ed457a9ed26afe92a98c6247f433ebc9b9'],
 ['markLinked','677ca0736859e35796cf445146f663ee9299d0ff0ec42a4cf36039224cb036e0'],
 ['(anonymous)','999e3162894b3e68d979ad3a1880a67ac02cf273bd1b8304b6f33504b65f8d9e'],
 ['unlinkOidcIdentity','f15f70e90238f19c265952304218cbc3ca7e89739db5d819b90ff8020e200cec'],
 ['(anonymous)','cae3e2c4d5a1c9ec98eecc130b9fd2f5dc801c659f7d96e67757c5f011929337'],
 ['k','1e2cd7d5947a8795badb1ba32cae50a0f00870116f23ccdf81ed1f9c67abb6d7'],
 ['subject','197a6ce18f04931f0b72d4dff1eb092e4dfd6196dbbcdd9d32b8c99f13e5a5f4'],
 ['proof','9cd11e63b96b3145290185d9c699c355202f434bab4a77b135b3caf60ae14443'],
 ['(anonymous)','090369568fdc821fdcc585018532a9996a5d2a6570b2e60fecf20761fdf4d526'],
 ['(anonymous)','afddf95608ad764532f0cef1c4756f075ceb8a678ad558407f839a05a8fd2652'],
 ['(anonymous)','96cf36da59e42678be8acae54aba096e46a2357a18f74bf42ad82b6fcdefdaae'],
 ['testTemporaryAssistant','297756cf4297abd71dbcff1baa2fd759c8eabbbf895561e1186ece759748f29a'],
 ['i','b59690f7ef5cb93e915c33c7b82c8fa8d612d2516b3e47914bd0896514f808c0'],
 ['n','81e5a7d9b3a269fea9a0f040debaa7c8427574c4ed08fc1e2546bdd8e1357d2f'],
 ['(anonymous)','c1f6470081ee4b6167a2aebf0143d83f9a7db5fdc73c31c24cda5eea16428c79'],
 ['j','85f0fdb7b64bbcd1df889ec34174f96ea926deb9251260183656f06f56e9ce3d'],
 ['(anonymous)','f3788401622df4c007a55c20247c5fdc87a8025f5b10e1d53011bc62d33ae200'],
 ['(anonymous)','435d024a2d62ef9b870ec5ff4b5dd5f2fbfea4109fe50056a7cd792ac8fbef7a'],
 ['(anonymous)','bebaece573a024848a2d45c367b57ae05086db3f90fe8a646ad440835ce994db'],
 ['observeDelegation','51c7d6cfce332ed819c9016c50ac673754da92271f317eb9af3b443f7a33e186'],
 ['(anonymous)','e221f145ab872f191080cb349a5265714f2c782e5397fb902dff4c19a37a8595'],
 ['(anonymous)','eb477de9dd90fc7e2bbd24b9ed3e3d8620f301c3dfd7aca31c2efe0deccf7a7b'],
 ['registerAssistantToAccount','cbc45b54fed99843d031a68046b538dfcdfc019f4f4228578a6e36e72937ebc9'],
 ['(anonymous)','02758965d033a976a668e85b559a032cb586498777a05bff24a2f960626597f0'],
 ['generateAndRegisterAgent','64965a5c6c59a7fc7a809237458d2e5658c3dd8dcf8b334e319a3f3527980558'],
 ['setOnboardingStep','950e1e3ffdb45a6e9c9ffce32a97fe59c9c472ef70a6f6cb2413292f50ae484d'],
 ['(anonymous)','72f189288df71a47e57948f08f9c9900c954faca805d047380c69f3f9836c807'],
 ['restoreAudience','159968d29502c82dfe455f0f9c6fc1558a3c582a17ea46c5647f3d1e61c18fd1'],
 ['renderOnboardingWizard','f0c7062351ac1024a1d9b3a687593eb7f0bf0ce28a542e1587d28035a86bdf25'],
 ['(anonymous)','9ddf00ffbf7230b011aba5ca01104aff9774284573d5e81874bfb0c0f8f42fc0'],
 ['renderProfileFields','a9648a1b28df2441d7dca5a2876e3d48759b23184811224da686f88c0d45592d'],
 ['(anonymous)','a5b199928500c81a57d840dc56f22a4b413a13f0b0f625546f04551c32e9e67b'],
 ['(anonymous)','748f88339ca5b2638ea30bad0d1251de50357af048a9e7c4457623df7e26fd0c'],
 ['handleAvatarFile','effd6884021c6082ba9493128bec4f3ea2b6afb44a21fa8d701c0cfcb778a459'],
 ['onload','70b747e51ac2c5427d190624407af3d5e6e5e78dddcf1b750d344ba4671cfd72'],
 ['onload','f2c9c41a0d54337d71ee4f3c836470ab7cb3c84cda684e88b38d3fb961736d5e'],
 ['renderAccountView','b4beb944f5e4de8dff9b8fe2329b39934cd0dc0eae334e7a288ddcfac1cebd49'],
 ['(anonymous)','25bedc9a85b346f444a26b0aa4095a98d4f96fbb01333389d28085061da0baf7'],
 ['(anonymous)','d5dd4974aa7d7253011fe739663f527f28c8252f3880dbfa4c3440c25b2300a0'],
 ['(anonymous)','390813efaaea5a24076340d8891b093a72561f5c44ffcf3a1b90bbcec81e81ba'],
 ['(anonymous)','469427fcc3e33e82b134725d3e37fc30bbcd095281191d05b6ee4c6d51fe221b'],
 ['(anonymous)','94f8f01872dad2d0cb27533ce2bc1e9960d9384181a18b843103e0b751be277d'],
 ['(anonymous)','e01683d37c7bfacbfd3c2ebe7895078b6673455603d42f82d1482f082ae9569a'],
 ['loadConnectedAgents','e01d871c764208a4bc3ab6a104303821745eb5155918166af056196ac9c9608a']
];
// A v2 controller has to use all three updated callbacks with the
// corresponding model and compiler guard. Older images keep the v1 pins.
const registration={
 rules:'8074e7e3a1e197bfed111269c0859263d4e90ae2222ef7eeaeec94189ce12cbf',
 compiled:'1db3703bab2267d7088fff548674d5aa6550e0613c48347ce55593c7172b7f8f',
 helpers:helpers.slice()
};
registration.helpers.splice(helpers.findIndex(([name])=>name==='registerAssistantToAccount'),3,
 ['registerAssistantToAccount','e0aa3d18e06afa0d8e69b710c7a290d71168edcc24f09b54c91b4391f5629700'],
 ['(anonymous)','ad57f4e94ef87a40ce9a24c8d6332197fb6a681eddd1d72a06c61a8f6d22ba61'],
 ['generateAndRegisterAgent','56a8865e56dc0c623ab4f3895495477bf42871531d4d4ae56bfc402af20bbf02']);
// v3 keeps the account and registration checks. Only the display
// functions and their nested callbacks may differ from the v2 inventory.
const views={
 rules:'0076dcdcfd4913fccdbfba965680b512d98defdc2b1570c8693cd1e1e2e96f4b',
 compiled:'19689b5f150c99594709a8bf84eca1628a02d35fcd89936cc69dae83a9321fc4',
 helpers:registration.helpers.slice()
};
views.helpers[40]=['setOnboardingStep','4a0280909d644b85ad989853f2fc80b3fb4941d5198150036f8e2300039af90b'];
views.helpers[43]=['renderOnboardingWizard','356ee1c481bb31d8c9775332d67172dd09420a504689fec15b3f05ca19035e14'];
views.helpers[45]=['renderProfileFields','14425548d744d34056f87895ff86280ccb25bdceb60ac70c50c0c042089878ad'];
views.helpers[46]=['(anonymous)','e338bdcacc2be442b512e4c80a75ca1eb50e870a609375639d0d0fd2fa84cff9'];
views.helpers[47]=['(anonymous)','abbf86e5a14ac928eaf85dcd4308f9c99457e0936945382c49391342a648a21a'];
views.helpers[48]=['handleAvatarFile','f1792e812a548e3100cf21d7927dcb942b3ea393a95784cb523c63d03785a1de'];
views.helpers[49]=['onload','a2d7b510dc1f050bd811e30697496e2188093494ee805e82e3ee78c16893f84a'];
views.helpers[50]=['onload','3f71e4d042a477db05db18fac125e64047c22aa90ab0d77fe07082eaaec86b85'];
views.helpers[51]=['renderAccountView','1192943dc4620ec926316a9e8ebab9f4a1ce04d5b4f6eb2e72c50d488d7e1d7e'];
views.helpers[52]=['(anonymous)','f8ca6f5a1ff35ec8c25b47dacefb4456a364ad733ee1f7524886a2ac3896e812'];
views.helpers[53]=['(anonymous)','d41c121bd5b98b4fe94134b5fc2939ae3344766122176f11f35f4e636a561aa5'];
views.helpers[54]=['(anonymous)','08e8fa9c8790a7a555ad9fc24f5e5dec7cab8698153f8f6f8c139e0bcfac47f0'];
views.helpers[55]=['(anonymous)','661f47186253c12b2add4543599e6d4ff6c2f3464662e98da3ba639af742a234'];
views.helpers[56]=['(anonymous)','54c6a24a0db9b9772d636ebcda4fa92ee12416d3621a3d8e3500d2531ddbc837'];
// v4 changes only the delegated query owner. The endpoint, credential
// policy and reply checks remain fixed at compile and review time.
const transport={
 rules:'9b5b4a33b70d2b6c683f9bde9ed4808177f22051dacfe954fe85caaec80b8d53',
 compiled:'aec7e51abf36924130e41b29748e2ba8b1e3a6bd7d567d1663034941f2ce5f3d',
 helpers:views.helpers.map(pair=>pair[0]==='delegatedQuery'?
   ['delegatedQuery','0fb09079259d253b97d0968e5fff85992e0eea2e50c575479f295130c268457b']:pair)
};
// v5 moves the 9 workflow functions in delegationResults into
// runtime.accountControl.flows. See account-control-review.mjs for the
// separately checked interpreters and entrypoints.
const flows={
 rules:'c487322cc101ef543b12f434bc85afe73da797d3d5e70a2d3b36630041ea9b82',
 compiled:'7d26e06a02f994f34575f6a444132679117962c5845d2cb76d158003ed9212d6',
 helpers:[
  ...transport.helpers.slice(0,13),
  ['accountPut','a27dfa772110e650f87c420a7a09fdada6eb849aa0ba25a1cddc513f2789439a'],
  ['accountVal','7950eaeb2f833340a53f1b2a07ee431394706d601ad847ac9ca006f187209067'],
  ['accountAct','43dc1cce1bf26b879f5d2aac1bdbd47c54f9d55339893aa7197e453a65d13a6c'],
  ['accountSync','4e54f008c931016b882fa3183df5c290858a6e8432fa0eb945197fd3b4ba5006'],
  ['accountRun','92ff0dc75515706f21d2f0d8be30d71de15bf934d9206963ce46b90cb1bd2b24'],
  ['readOwnAccount','a29c00f2ba49aae964eacbd40d97d954c799e851f0a57a3a3477bb4bc81f32d8'],
  ['markContact','3e0931a0c186f33c15137dfc7aa9b971a54d3e13e45b996e26b54e9e8a22a462'],
  ['markLinked','aca625f6becb77898f95bf1a6cb4db492f7a3437c955479e279ea0014f58fb44'],
  ['unlinkOidcIdentity','ade750f972ffb667f61635f2a9729e555c4316657464bdf02a367f63fdc83380'],
  ['testTemporaryAssistant','140f3c5dff9dd9fbb217afc06043985faf158789c11860a778dd2999cf16c31e'],
  ['observeDelegation','944df545e891593d13c50a5a4bda4347e89e26b327648f0529c566970c55c626'],
  ['registerAssistantToAccount','0c57ffcda75e667b9e6cc809aaca34885e21b68c5fa2a50df4483dfd6ce4409d'],
  ['generateAndRegisterAgent','9251fdf3cb33c1447d4d01cd81c48c4ab72e8db2fe774f08131d90eaebccd2ec'],
  ...transport.helpers.slice(40,58),
  ['loadConnectedAgents','8f91a245e474aba2c89dc0180561fd9d0d17e72ea39089839add1cd1806b6e17']
 ]
};
// v6 moves all remaining domain rules out of accountVal into declarative
// expressions, enforces explicit flowWrites allowlists in accountPut, makes
// takeField's trim/clear effects explicit, and binds the audience listener to
// audienceEvent. All 45 callbacks stay counted until independently reviewed.
const flowsPolicy={
 rules:'6b32c2af4f8289e0dbd97edfff9fdec6a1ab485dfa45bceec7c0d3c1fd413d45',
 compiled:'1581069b2bffc3a607d463eaf5c236a4b605f69ed3e541e3dedc8f377da9bdf4',
 helpers:flows.helpers.map(pair=>({
  accountPut:['accountPut','33b72783ac69d12529111d58a534f422488568d6e8db8211574c733ce3b07ab6'],
  accountVal:['accountVal','8e2f67924129fdb4856fe89096487b0ccbee76e22653ae0b4772bac4ca209d46'],
  accountAct:['accountAct','0b6fd9466ed71e16e995813a6198b36975d794baf64724ca83fdb368a545e3f2'],
  accountSync:['accountSync','77fa2439b0fe2045afce5bf30eb0feb1e52f0199807444381af2a8016f092687'],
  accountRun:['accountRun','b4e19c1d5523f562607628040c7f428f2769d8853426e02d7578a1c967e24d87']
 })[pair[0]]??(pair[1]==='72f189288df71a47e57948f08f9c9900c954faca805d047380c69f3f9836c807'
  ?['(anonymous)','3defd08a8368b3b6cf4de5fd4ac320e54c1f4f05162e363a773330ed34d8d2ab']:pair))
};
// v7 updates only flows.agents in the model to capture requesting identity and
// discard stale replies/errors before state writes, reusing v6's exact runner.
const flowsSession={
 rules:'9233ea00b7c26d19ec3e7067f1596b5bc7f13f3d565d313c3ffc5e28a49f6077',
 compiled:'19a937027f5c23d2b0e2bfaee06353792bf75bf4867774bdd446617bf29c1d23',
 helpers:flowsPolicy.helpers
};
function version(model){
 if(model.type==='prism.account.control.v7')return flowsSession;
 if(model.type==='prism.account.control.v6')return flowsPolicy;
 if(model.type==='prism.account.control.v5')return flows;
 if(model.type==='prism.account.control.v4')return transport;
 if(model.type==='prism.account.control.v3')return views;
 if(model.type==='prism.account.control.v2')return registration;
 assert.equal(model.type,'prism.account.control.v1','Unknown account control version');
 return {rules,compiled,helpers};
}
export function accountControlPart(source,drivers){
 const {accountControl}=source.runtime,at=drivers.controller.indexOf(marker);
 if(!accountControl&&at<0)return [];
 assert.equal(drivers.controller.filter(p=>p===marker).length,1,'Missing or repeated account projection');
 const {photoPixels}=accountControl,pins=version(accountControl);
 assert.ok(Number.isSafeInteger(photoPixels)&&photoPixels>=limits[0]&&photoPixels<=limits[1],'Profile photo size out of range');
 const defaults={...accountControl,photoPixels:160};
 if(pins===views||pins===transport||pins===flows||pins===flowsPolicy||pins===flowsSession){
   const n=accountControl.initialsLength;
   assert.ok(Number.isSafeInteger(n)&&n>=1&&n<=4,'Profile initials out of range');
   defaults.initialsLength=2;
 }
 assert.equal(sha(canonical(defaults)),pins.rules,'Unreviewed account rules');
 const found=[];
 (function visit(x){
  if(!x||typeof x!=='object')return;
  if(Object.hasOwn(x,'accountControl'))found.push(x.accountControl);
  Object.values(x).forEach(visit);
 })(source.runtime.services['compiler.assetDocuments']);
 assert.deepEqual(found,[projection],'The account rules do not come from the source model');
 const checks=source.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
 assert.deepEqual(checks.at(-2),(pins===views||pins===transport||pins===flows||pins===flowsPolicy||pins===flowsSession?viewGuard:fixed)(pins.compiled),'The compiler does not check the account rules');
 assert.ok(drivers.controller[at-1].endsWith('const accounts=')&&drivers.controller[at+1].startsWith(';const pendingAudience='));
 return [JSON.stringify(accountControl)];
}
export function matchAccountHelpers(row,tree,model){
 // Besides functions, the group holds the projected rules and the page state.
 const names=tree.body.map(n=>(n.declaration??n).id?.name??(n.declaration??n).declarations?.map(d=>d.id.name).join()),from=names.indexOf('delegationResults'),to=names.indexOf('measureContrast'),part=tree.body.slice(from,to);
 assert.ok(from>0&&to>from);
 assert.deepEqual(part.flatMap((n,i)=>(n.declaration??n).type==='FunctionDeclaration'?[]:[names[from+i]??n.type]),['delegationResults','checkingAssistant','accounts','pendingAudience','ExpressionStatement'],'Account rules outside the source model');
 assert.deepEqual([row.mixed,row.model],[0,0]);
 assert.deepEqual(row.callbacks.map(c=>[c.name,c.sha256]),version(model).helpers,'Changed account helper');
}
