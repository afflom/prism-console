import {usesDisplaySession,displaySessionDrawer} from './driver-instructions.mjs';
// Check that the home screen, explorer and browser read their decisions from the
// source model, and that only the listed code applies them.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),input=$input=>({$input});
export const marker='@prism:browsing@';
const model={$get:[input('ui'),'browsing']};
export const field={$json:model},projection={$get:[input('root'),'runtime','browsing']};
export const branch=rest=>({$branch:[{$equal:[input('piece'),marker]},field,rest]});
export const fixed=digest=>({$equal:[{$blake3:{$canonical:model}},digest]});
// The rules as written, and their digest in the compiler.
export const rules='d4b7d3d0759b0af738d846c169cccd7c32a1d791957bb471dddbfdf24ec49b17',compiled='2b8e5be967137464471d5bb3d3d0062e94fc36962ac2d659b57fb3ddb859f312';
// The same rules after bootstrap/media-labels.mjs. A digest that only came with
// an item is not called verified.
export const labelled={rules:'598e5b428ee2ee02ac143eafa859bd4ef6ccb86f4502c0c39206f64a74be9d5e',compiled:'143aaff21a53131313bbd59002646b149df86757a8ae92272f0277852a079a83'};
// The ordered browser with the drawer collection projection.
export const collection={rules:'f2eb6886b072f04acc4b5328cc40ade7ec640935fb2aeb4d00722e23e55827f9',compiled:'33a3546848a62de554994649e1ce75e018c1deca9d2d9f7f1270f3c95e38506a'};
export const stageCommit={"rules":"6b378dc282e1629d1bb341a91eeabe76884944259cea7bc9c6110ff205178d1b","compiled":"34f055bec8e4585daa400959fc53b8fd49dd827c6260fcb48d859d8e109b57f3"};
export const drawerPolicy={"compiled":"0f843b3b1d2b43c4d05d48e38fdde40ca904985cd3bf6800f3910f49117a0909","rules":"a58711a17cf0e648e4bf4832011ecdb83345fd28aa81630387b4bc9c92e7e649","helpers":{"openPersonalAppStage":"d6226d0a0f54c141329843049d9e462d299087a81c5eefe367cb78afa9867dda","stepPersonalAppEvent":"9abf36f6aee2af9c854827b0a81e37dff23c4c6019e521ad2a71febffaf41536","drawerRequest":"83def2052084b8054eb5a47e658998538e1ed3b1152a204c0782e85c65ff47cf","openDrawer":"93c6f40f0174b378a0c0fa6a1799909fb04e605f9f88d2e308274b3879d102d5","browseKey":"3c7a3d4f697b76dc20d9b175d689e17481af34caccfb41cc884716ce8c906735","mergePersonalPrisms":"3f248646ec8ef030f3e9a3f1e460f81499e5b19a2e5d75c689d7453a1e6655e8","syncPersonalPrismsIntoDrawer":"e7fa316fece18378e4b0ed31de3e36ce4fa85306bb8ed2e530b5e73348066e4c"}};
export const streamSession={rules:'72ee0c9f933a221f0f71f68cb002a6f698161500da7d270aca15ff89a1e6f713',compiled:'ce0e57516de10739f076b9d6508e2c4fe9dabbe013a2f84ff1f2ab232e523ac4',
 helpers:{...drawerPolicy.helpers,drawerRequest:'8c0c7a783c5bb83aa5d243b6317ee613e192cc79f119f6cf2bd3ddee0fba6ae4',
 subscribeSource:'df6867ec68b060ef7f547d704fb95ff120cccd411dc7535895d67a7ac1d4755a'}};
export const streamRetry={rules:'d6f7c85869533213164b17fa517d238e5495be0b1f8420ce8119174d2c754253',compiled:'e9e5c0a91ef5f97df833654fbe2ed98f6ad3b0789eb70561593fb99d3ec73897',
 transport:'39b95238fb0476368bcdf794e5f4807b2cfaeba3adfabb7acc14844836272700',
 helpers:{...streamSession.helpers,drawerRequest:'5a15b03a9bf4c4c1eb10b43d28686951456b9d830744de7919510197b88b00a2',
 subscribeSource:'28ff550ffc7bf63b2d9a42379e687017ab076f06bd1db82278ff740d0a423b62'}};
export const streamIssuance={rules:'804fcefe9ed3c3620c723beaa51a055730ddf94a325876333e71b9e3bfcb9240',compiled:'5455bd1f52e0a0b9888636960f0d3953caaad27967f2f8ba6b064b2b64fbda44',transport:streamRetry.transport,
 helpers:{...streamRetry.helpers,subscribeSource:'967f94847ae7f5aaf242e128ada654fff50c98c352d5a86a0c480d83fc331e02'}};
export const stageTransition={"compiled":"730904aae716e43df35d03c485c2be24eeb8854941f4d56e977aa7a174bdbf0a","rules":"6593bf6e49a83c82f92b4dc997ea45634fec1344c7355cb6806c0364cf16dbae","helpers":{"openPersonalAppStage":"d6226d0a0f54c141329843049d9e462d299087a81c5eefe367cb78afa9867dda","stepPersonalAppEvent":"9abf36f6aee2af9c854827b0a81e37dff23c4c6019e521ad2a71febffaf41536"}};
export const stagePlan={"compiled":"f48a730760df5f7a4f95a385e47eb7644d1e49d64b64359318799527803f3674","rules":"ad2ead05b4e860db511c5a4b63105ad47e88b8dd56aac355ecb167d2c16fd3aa","helpers":{"openPersonalAppStage":"d6226d0a0f54c141329843049d9e462d299087a81c5eefe367cb78afa9867dda","stepPersonalAppEvent":"f5f5e470616528fa328018a8ec3a220e27dcaaf93665affc4576dd7a5e58eed4"}};
export const readerActions={"rules":"45bd105563c9acbef3bc6adbe55271c15af60ea61badc5f04101be0b85a57f57","compiled":"744ba496a063ccb39f913891950ff0116972b69f5ffcc0e4d9c651b167e4f887","display":"752f16f3a1259c2a3d869a1960667bcc3ce047f43753d64eec7aa5de456c6c5f"};
export const stagePorts={"compiled": "34f1e6ada02b619f6296e5d742cfecd96c42e9d879d38623cf7fb13acc65e4a3", "rules": "ad989ddf67a7a279e8938e682236e7b3af783a5ccf6996d4105ff1105f96b522"};
export const portDigests={"openPersonalAppStage": "1d5053399d2b10ca4adb50a0a6a185f27718461d152f6cdf3ffc0a4d06f92695", "stepPersonalAppEvent": "2ec491a684c8b584a9cd7cb24604cd99d3fa8411b82c95bde2f3b58faa2bba48"};
export const stageDigests={"openPersonalAppStage":"bd8bc68281d8de91f4c5553bd385b38b963c9b23aa1b167e176efc7a1fe1ee50","stepPersonalAppEvent":"ddaf29fb37801e522866db7a32814377b96c17f6379b4f6efde62b541762e33a"};
export const streamCollection={
 "rules": "ca708aeb84ddb3ffbbdbdf327ae3e995709816095026a3aedee9c0164aa25024",
 "compiled": "269be6090a7fdbd40b4b3cbb78d911e86b40f4b5c1e0e6877f0ba7cc7c0727c6"
};
export const streamDigests={
 "extractStreamEntities": "8b08e8253c7a08ced8cb53c1ea2fb76d63fd01d82e91f0c173016cc229f68f7f",
 "subscribeSource": "33ea660480eec5c5448cf9b9f6cf47a2485a1b75b1e27696e96eab607f49cab1"
};
export const readerFlow={"rules": "53b9d803d5d65c49d376418e20011ad7dae285df59c43fc62d077f68995eb623", "compiled": "09808f22ee3c5749c12d2a47d8d917a1041deb461bd784de200c82a132f1fb08"};
export const readerDigests={"renderBrowserSurface": "6700c9aebe95be20fc433f0d9d59a40f0e743da2923fbb3bee03d4e11bfa09a9", "openBrowserUri": "306c1b232cfad50bf2c57d79ab3b04ec5c5473b74e680727b5c4d581efa90fd9", "resolveOmniboxUri": "51990d5c62bebd9d2763de1bc67f62b1f8874ab8e9a4b474d59f798acfbd154d"};
export const streamRoute={rules:'9975e16e340cb240a55198145f7bb17f8eabf92c586471d8a195085fc5a6c9d4',compiled:'3757ff0c061d97583f7d9cb758057f9d5b777e388e4741ac0a2ff17044a705a4'};
export const routeDigest='2e71dcadf5feeead57ed3638175343d457506559e4637ccd01df4e54c2838821';
export const browserOrder={"rules":"f9cb80ffe001bfce79b2ec33ca739513b13fafcbc7d491f75175961f702f967e","compiled":"deb1b004f45e06e49ec1be33dacf14253ae3a4df09ec66a21a687e2ea44a52e1"};
export const drawerOrder={"rules": "f66d8e0d1310a8b6a75f214a97eb02c56e81ceb9dc0a9102265e66f500472f52", "compiled": "611e61e2e72b88663ab0584bdf4c09117c9a5f7d75fe1c6a15fdbce518786ab3"};
export const ownerDigests={"drawerRequest":"ed0712a6f619595fcd3ac14a0bed8bca3824ce24a82d3ace899460e6d058cf8b","renderBrowserSurface":"2560c578c4f8507f181068146f6cd1e2656a9bf3f66afdd599e8db122f692ace","openBrowserUri":"1aa5145b6f2ce2f368aa3d268fb852191dac4208c2cae16d4a9545d585d91977","openPersonalAppStage":"ae526e72c3505ff73598a90f9631d28821857a3a3ab3d49c7081c3a1340f48ba","stepPersonalAppEvent":"1979ad1ccd623b4214e39bd1dc363bc1f27d5fe54015fb87b5d77cf2d74178d8"};
export const resetDigests={"drawerRequest":"d2f69ffa671b0133f439b4363e3379addafd5a20c88820cc509dfe63842ee33e","openBrowserUri":"5252d2fe236daa541448afd87ea6ccec265b7474d124e3dea3d3a5a1d6bae539","openPersonalAppStage":"32e9c59a6889565792c369645908fb6556f4776aa8386e875bd096a5d122e0b2","stepPersonalAppEvent":"997261596a70fb4b26674f79d6c58a8c823b176fbf39017877038643a075bf9f"};
export const sessionDigests={"drawerRequest":"008c5d6a788b1382f016002dbcdcecdc8152a479c727865a258341ad41f6d5e6","openBrowserUri":"3d642b4ef4803dd17ff90067a6f5f5158e188e3128ac668711afd13325c755fd","openPersonalAppStage":"32e9c59a6889565792c369645908fb6556f4776aa8386e875bd096a5d122e0b2","stepPersonalAppEvent":"997261596a70fb4b26674f79d6c58a8c823b176fbf39017877038643a075bf9f"};
export const ownerDrawer='b57a88a3462c3603ac11cece52eae952c8c3ba1e515479e6bab033ae6f223543';
export const pinDigests={savePersonalPins:'c7515367611fde46eb019a5035f54f4fab03dfebe32134e9b1d5b1844f63eb26',drawerRequest:'625fe382b54dd257280585c87bef93adbbc533b0523d31615eee79091fae94d9'};
export const drawerOrderDigests={
 "savePersonalPins": "a58c2e6205ac3425b6b6663b30cb5f64eebf5d8ff5a54f95e94b580af2b4092e",
 "drawerRequest": "8cf09f2323b2a312f2d0744c147a1491f58346b32b514b65ceb5fe6856b40a70",
 "mergePersonalPrisms": "539cf136b0527f016406015b0386928c456e5d13ce6640a7628e5e574d25e787",
 "syncPersonalPrismsIntoDrawer": "58a44e3d1b33b791ca6be8b811db807dd74d0958bd52208b0a60f930cf9cf725"
};
export const collectionDigests={
 savePersonalPins:'a58c2e6205ac3425b6b6663b30cb5f64eebf5d8ff5a54f95e94b580af2b4092e',
 drawerRequest:'7203a3946a74a24b7d2f2983095a4a4e32fd0ad9b94b29536d30965b5747dbf6',
 mergePersonalPrisms:'ca29cb377d11814411dfab12376cf21c930ba44959fc26bbfefe9d74d027fc7b',
 syncPersonalPrismsIntoDrawer:'c9f54850162ad90ab09fc6dad18ce86132e5a428f979cbf4a41cf6a1a0e23866'
};
// The rules after bootstrap/browsing-order.mjs, and the functions it writes.
export const ordered={rules:'10a2735ebd7a0579912f0403174cab13113e685219bd95c6ba6575153d4ed60e',compiled:'ae261ad2c4a6588605197638a4fc5dbb0b1090014952ce299178715d6a71dce9'};
export const orderHelpers=['browseFlow','browseRecord','browseSource','browseMake','savePersonalPins','mergePersonalPrisms','syncPersonalPrismsIntoDrawer','normalizeTypedItem','extractStreamEntities','subscribeSource','renderValNode','renderBrowserSurface','openBrowserUri','openPersonalAppStage','stepPersonalAppEvent'];
export const labels=[
 ['item.kappa','blake3:verified-stream-entry','Unavailable'],
 ['texts.mediaPill.then','Verified · {item.kappa:14}','Reported digest · {item.kappa:14}'],
 ['texts.resolvedPill.then','Verified · {doc.kappa:14}','Reported digest · {doc.kappa:14}']
];
// Exact bodies of the functions that read the rules. They stay counted until
// someone other than the author reviews them.
export const helpers=[
 ['renderHome','7567411650d9487e9e3c0efa9c86e55b0521dbd5561d145edfbd182d927b1c1c'],
 ['renderDockPinned','1702b90480b211753f130fb154c876f4da02618748089eeda9d204a7812f82e9'],
 ['savePersonalPins','097d1690fdb957135158dc29477297a40ef9cc0b83ef5dcac2be2e863cc1fa48'],
 ['mergePersonalPrisms','2b4efd7642fe4b0eae156246300f20b60160e6560666ed5f545cfbc99d7f5d77'],
 ['syncPersonalPrismsIntoDrawer','1ff44317513473f72e56b14d57a87db6c442f798b85a16cd315c861640cdd922'],
 ['mkDrawerCard','4ee2ada79783e4723a187c91477f86e496657c316fe4e7383c911e0b9dfb739c'],
 ['renderDrawer','acef9304405157903fa6b1ffd33c70f4f84c2297c4df5ea1a0d6426692b44d03'],
 ['openDrawer','6fe7c617d21dbc74f37fd5ee30f0fa1e6f6eb01809054884b3fa03bea99b74da'],
 ['closeDrawer','1446420d2b34463938be10c1faf8e1aaa2724b0e7e8486ff4f633552b3794ca8'],
 ['browseText','35204c480bd8631267a655e8daf1a294ecd2851711530466ebb57f9218e2a291'],
 ['browseIs','230029fb5fce7f34afeabbdcc683420b0363d5cc8098385def54d8bef84c4dfd'],
 ['browseStep','84c8b7397ab5a322da5393b9d1170979c6d2678821aad714df4675dbc533ba4b'],
 ['browseFirst','4a51b54f9abd8f784d0c8b68881388f55551bd84410dc9708141a8dcaf58bd1b'],
 ['browseNode','a8e7b36a17e77f248cfa8ab1d788ad7f59e41684d7c7255ad828cfd87c9f8846'],
 ['browseView','9eff06e02d778c02e8bfa68671e41ff32f33e7953e040b9747ab0172debad494'],
 ['browseStore','1a28b400bc98f2a201944bd26313c394b2213fe9aa120046ee39193cacc7b969'],
 ['browseSigner','82229a46a9a3285ed7e2fcb0b602f2417f0746e73ce53e481d56312962e2d1c6'],
 ['browseKey','6e0a95fd145e9c68b7c62e0f60d30dbfa11ea8f5a2d8e5d7123df2cdad9ca293'],
 ['normalizeTypedItem','d0b1538ee6a3d368f7161fd24b91f2b62f4ce0b7810a5ec677812fe20edd16ab'],
 ['extractStreamEntities','b07c34ceb0f304057e7e5bd0e03ca4de4e86890d33bdc4302d0c7aca2bf9506a'],
 ['subscribeSource','2395ee558122f8a7f120ada4993ffa8bf865d2e958aac43f868254b17931969b'],
 ['renderMediaStage','1148c82b19d9dddae781f4f76ebdd67d9093cdd088dd2618fdd5771dd9c4a5d9'],
 ['syncMediaSession','076b37da7d7d08724febc04034c239b58a59da90bce56ef9e5b16afcabf84fb5'],
 ['renderExplorer','29129a0435acd27b5cb29923b42470b5397aa1b621befc78809b76e5f998fa3f'],
 ['extractUorUris','ac3ab0a4729ce0e46638d072148d689b4a59d347b3120365253b30e2fdaa32d5'],
 ['mkUorBtn','34362726e6bdaceff9666f3f2f6bd52fab44da57312b4dc0cf965cf1799cab42'],
 ['renderValNode','edd247e0541113dd89f25cab2776b5bda4b81960ed50ef5b23d6845749ea9aa5'],
 ['browseVisit','bca773c8d1535851ff7086d02d309a8c0c062a5a178f4651f951ed96d00fc5ab'],
 ['browseLinks','05302d1faed29958715346f33e91ca7221942ac46c19e3c6c6a5324144a37b16'],
 ['browseCards','1f933636d51731ccad23cf25be764606aa74f1175f125d5bd33422e5bfc46985'],
 ['browseSpecs','5b696d0281bd105c7f7cedc22e018eb869fd68e3b7f2ee24e2b3bc2272f93e19'],
 ['renderBrowserSurface','bdfdcaecfd8f933f0cc43783091495c11a7476fa28c1030730da466ddcb89911'],
 ['openBrowserUri','dc8d6d35abf6982a0322bac4f973cd16a1b30058f2d5c8ff0ddc14558b2e47cf'],
 ['resolveOmniboxUri','23af924f9fe7a5dff8dd1268231e78dafe596c9f774ae05146dd61b8c2ed42e2'],
 ['openPersonalAppStage','ef92e8d2429e4de30c9835432ef4a460aae187b50688b8d899f9415296ceb359'],
 ['browseState','03cf188d530b027a3bbe656bc1c943ed105d81ae6d91113a67c2abdf69b7ff17'],
 ['stepPersonalAppEvent','108fb5a901783bd72f6231621a38a57c44ea7069ea47d3721a1d360838ada46c']
];
export function browsingPart(source,drivers){
 const {browsing}=source.runtime,at=drivers.controller.indexOf(marker);
 if(!browsing&&at<0)return [];
 assert.equal(drivers.controller.filter(p=>p===marker).length,1,'Missing or repeated browsing projection');
 const reviewed=[{rules,compiled},labelled,ordered,collection,streamCollection,stageCommit,drawerOrder,browserOrder,streamRoute,readerFlow,stagePorts,readerActions,stagePlan,stageTransition,drawerPolicy,streamSession,streamRetry,streamIssuance].find(row=>row.rules===sha(canonical(browsing)));
 assert.ok(reviewed,'Unreviewed browsing rules');
 const found=[];
 (function visit(x){
  if(!x||typeof x!=='object')return;
  if(Object.hasOwn(x,'browsing'))found.push(x.browsing);
  Object.values(x).forEach(visit);
 })(source.runtime.services['compiler.assetDocuments']);
 assert.deepEqual(found,[projection],'The browsing rules do not come from the source model');
 const checks=source.runtime.services['compiler.controller'].output.checks.find(c=>c.error==='BAD_CONTROLLER_PROJECTION').unless.$all;
 assert.deepEqual(checks.at(-4),fixed(reviewed.compiled),'The compiler does not check the browsing rules');
 assert.ok(drivers.controller[at-1].endsWith('const browse=')&&drivers.controller[at+1].startsWith(';const streamTypes='));
 return [JSON.stringify(browsing)];
}
// The functions of the ordered rules. The other helpers above keep their bodies.
export const orderDigests={
 browseFlow:'b0f2312d6ca6af0054b1cb3ddddab044b243b83bf1e70c984b7ed968941ce2d2',
 browseRecord:'f4ec5194f65606533f45f1555177b3aec4a6c6fb595426873a316022dde8abbf',
 browseSource:'5e1ada28ea7e15f096ffa94d45f6af4b2fe4a2390472331a962269ee0813d3f7',
 browseMake:'ecff0e8cd5641d427c694bfb5ddf3e6e2f9aee8e1a5710e13e6d40a895f6c6d5',
 savePersonalPins:'afac90f73d9d4c6c3d90ceff52edb438692f4ccf8d73ef0ae0cc5697461303ad',
 mergePersonalPrisms:'2264e98ca27913d95a5a40f56d530fef421b1c88460b995dca9e1dfbe72549ea',
 syncPersonalPrismsIntoDrawer:'d40ffbe9121f5f5afdf59fff17b1bc563c38aba6abb705fb435450ba20daf2b9',
 normalizeTypedItem:'248b5ab14d3fbea58f27da3b33346b89dd8ca1d38bee70422f623cce2b54ea53',
 extractStreamEntities:'91a9c84f6e852afa28994e9b0bea46e582ff77156ce911394b09f95fe4dcb7a3',
 subscribeSource:'519d62dc5429fc76f1ea5392684e35124bff2069b89b7b09b598ab5130c79dfd',
 renderValNode:'8a5a13751d2887ae86637b2ed70ce3d65ee7153785a584bd65acd0fd8a35e0de',
 renderBrowserSurface:'be30fc4889429c09d69977d13da80d24f5dc5d1fe7faa2ac549e2a0f1de420da',
 openBrowserUri:'a1b17c7001919d50519d7a02774c98800da97907b7d9526d63fe3c7b48c9b545',
 openPersonalAppStage:'637d181863b8e16795aeb1cc927015c8b37385f66c48713ec698eef5787fef5b',
 stepPersonalAppEvent:'531f1ed0178ce5cbae8ba78cfd846e22bb311df864d74876781430657440af38'
};
// Keep each request guard tied to its reviewed browsing model. No
// similarity check or normalization is applied to the function body.
const guardedNavigation=new Map([
 [labelled.rules,'758cf52ec05540b5496a3e2cfed6a8054d30cf2a1713629f4f89c5aed864851f'],
 [ordered.rules,'903cf4eb27f3f5584d84f73875f09b92d730cd9edd6fcc1cb10caa52da96d358']
]);
export const mediaDigests={...ownerDigests,...{"renderMediaStage":"453756a33f75223d23340e32740504323733c965c6b6262a16c2cd2413e234f9","openBrowserUri":"afc5d13debc7dbb8b05c9e827ae17567a8e77cbe913792d1fb5896558f242a96"}};
export function matchBrowsingHelpers(tree,text,browsing,driver){
 const session=usesDisplaySession(driver);
 const reader=!!browsing?.reader?.navigation;
 const profile=Object.hasOwn(browsing?.stream?.identity??{},'allowIssuanceAfterPublicStart')?streamIssuance:browsing?.stream?.identity?streamRetry:browsing?.stream?.routes?.some(route=>route.failure)?streamSession:browsing?.collection?.policy?drawerPolicy:browsing?.stage?.commit?.advance?.transition?stageTransition:browsing?.stage?.plan?stagePlan:browsing?.reader?.actions?readerActions:browsing?.stage?.ports?stagePorts:readerFlow;
 const planned=profile===streamIssuance||profile===streamRetry||profile===streamSession||profile===drawerPolicy||profile===stagePlan||profile===stageTransition;
 if(reader)assert.ok(session,'Missing session driver');
 if(session)assert.equal(sha(canonical(browsing)),reader?profile.rules:browserOrder.rules,'Unexpected session display model');
 const navigation=tree.body.filter(n=>n.type==='FunctionDeclaration'&&n.id.name==='openBrowserUri');
 assert.equal(navigation.length,1,'Changed browsing helper openBrowserUri');
 const [{start,end}]=navigation;
 const digest=sha(text.slice(start,end));
 const owner=profile===readerActions&&digest===ownerDigests.openBrowserUri;
 const media=(profile===readerActions||planned)&&digest===mediaDigests.openBrowserUri;
 const sessionPins=media?mediaDigests:owner?ownerDigests:digest===resetDigests.openBrowserUri?resetDigests:sessionDigests;
 const scoped=(profile===stagePorts||profile===readerActions||planned)&&digest===sessionPins.openBrowserUri;
 const guarded=browsing&&guardedNavigation.get(sha(canonical(browsing)))===digest;
 if(browsing?.flows){
  const names=[...orderHelpers.slice(0,4),...helpers.map(([name])=>name)],known=new Map([...helpers,...Object.entries(orderDigests)]);
  if(browsing.collection){
   const streams=Object.hasOwn(browsing.stream,'groups');
   const orderedDrawer=Object.hasOwn(browsing.collection,'order');
   const staged=Object.hasOwn(browsing.stage,'commit');
   if(staged)for(const [name,hash] of Object.entries(profile!==readerFlow?portDigests:stageDigests))known.set(name,hash);
   const routed=Object.hasOwn(browsing.stream,'routes');
   const expected=reader?profile:routed?streamRoute:orderedDrawer?(staged?browserOrder:drawerOrder):staged?stageCommit:streams?streamCollection:collection;
   assert.equal(sha(canonical(browsing)),expected.rules,'Unreviewed drawer collection');
   if(streams)for(const [name,hash] of Object.entries(streamDigests))known.set(name,hash);
   if(routed)known.set('subscribeSource',routeDigest);
   if(reader)for(const [name,hash] of Object.entries(readerDigests))known.set(name,hash);
   if(profile===readerActions||planned){
    assert.equal(digest,media||owner?sessionPins.openBrowserUri:resetDigests.openBrowserUri,'Missing navigation guard');
    known.set('renderBrowserSurface',readerActions.display);
   }
   assert.equal(digest,scoped?sessionPins.openBrowserUri:reader?readerDigests.openBrowserUri:guardedNavigation.get(ordered.rules),'Missing navigation guard');
   known.set('openBrowserUri',digest);
   names.push('drawerRequest');
   for(const [name,hash] of Object.entries(orderedDrawer?drawerOrderDigests:collectionDigests))known.set(name,hash);
   if(session)known.set('drawerRequest',displaySessionDrawer);
  }
  const found=new Map();
  for(const n of tree.body){
   const name=n.id?.name??n.declarations?.[0].id.name;
   if(!names.includes(name))continue;
   assert.ok(!found.has(name),'Duplicate browsing helper '+name);
   found.set(name,sha(text.slice(n.start,n.end)));
  }
  assert.equal(found.size,names.length);assert.deepEqual(Object.keys(orderDigests),orderHelpers);
  if(guarded)known.set('openBrowserUri',digest);
  if(reader){
   known.set('drawerRequest',ownerDrawer);
   if(scoped)for(const [name,hash] of Object.entries(sessionPins))known.set(name,hash);
   if(planned)for(const [name,hash] of Object.entries(profile.helpers))known.set(name,hash);
   known.set('savePersonalPins',pinDigests.savePersonalPins);
  }else if(session&&found.get('drawerRequest')===pinDigests.drawerRequest){
   for(const [name,hash] of Object.entries(pinDigests))known.set(name,hash);
  }
  for(const name of names)assert.equal(found.get(name),known.get(name),'Changed browsing helper '+name);
  return;
 }
 const found=tree.body.filter(n=>n.type==='FunctionDeclaration'&&helpers.some(([name])=>name===n.id.name)).map(n=>[n.id.name,sha(text.slice(n.start,n.end))]);
 const expected=guarded?helpers.map(row=>row[0]==='openBrowserUri'?[row[0],digest]:row):helpers;
 assert.deepEqual(found,expected,'Changed browsing helper');
}
