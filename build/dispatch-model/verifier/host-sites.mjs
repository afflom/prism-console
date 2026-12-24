import {selfTestSetupSites} from './self-test-setup.mjs';
import {selfTestProbeSites} from './self-test-probe-sites.mjs';
import {interactionPolicySites,reviewInteractionCatches} from './interaction-sites.mjs';
import {recoveryConsumer} from './recovery-policy.mjs';
import {recoveryPolicyImages,sharedExchangeImages,sharedInteractionsImage,sharedArtifactSites,sharedEditorImages,sharedFormsImages,decisionSites} from './proposal-decisions.mjs';
import {readbackContextImage,readbackContext} from './journey-readback.mjs';
import {choiceSites,proposalEditorImage,editorChoicesImage,editorHelpers as choiceEditor,removed as choiceGone,rewritten as choiceAnew} from './editor-choices.mjs';
import {selfTestImages,removed as testGone,rewritten as testAnew} from './self-test.mjs';
import {decisionImage} from './proposal-decisions.mjs';
import {grantSites} from './grant-policy.mjs';
import {operationImage,grantUiImage,operationSites} from './operation-review.mjs';
import {sharedBrowserSites,sharedWorkerSites,readbackPortSites,issuanceSites} from './shared-sites.mjs';
import {reviewedRefreshSites,reviewedEntrySites,selfTestRefreshSites} from './entry-refresh-sites.mjs';
import {graphVersionImage,grantVersionImage,versionSites} from './graph-version.mjs';
import {editorHelpers as setupEditor,rewritten as setupAnew,setupFlowsImage,setupFlowPin} from './setup-flows.mjs';
import {reviewedSigningSites,reviewedJointEditorSites} from './signing-sites.mjs';
import {editorHelpers as signingEditor,rewritten as signingAnew,signingFlowsImage} from './signing-flows.mjs';
import {reviewedAs} from './unused-data.mjs';
import {displaySessionImage,stagePortsImage,readerFlowImage,sessionPinsImage,combinedSessionImage,streamRouteImage,cutoverImage,enrollmentImage,privateRowsImage,combinedEnrollmentImage,streamSessionImage,grantPolicyImage,sharedEnrollmentImage,streamIssuanceImage,issuerUiImage,issuerFormsImage,issuerExchangeImage,interactionPolicyImage,streamRetryImage,namespacePageImage,drawerPolicyImage,stageTransitionImage,stagePlanImage,requestReviewImage,projectionReviewImage,workerReviewImage,readerSigningImage,readerMediaImage,readerOwnerImage,readerActionsImage,readerResetImage,readerSessionImage,combinedPortsImage,combinedFlowsImage,combinedEditorImage,combinedBrowserImage,browserOrderImage,orderedRefreshImage,namespaceRefresh,stageImage} from './signing-journey.mjs';
import {compositionSites} from './readback-composition.mjs';
import {helpers as readbackHelpers,flowHelpers as readbackFlowHelpers} from './journey-readback.mjs';
import {orderDigests} from './browsing.mjs';
import {exchangeSites,issuerFormSites,reviewedIssuerFunctions} from './issuer-pages.mjs';
import {reviewedDispatch} from './worker-dispatch.mjs';
import {reviewedEdgeIdentity} from './edge-identity.mjs';
import {reviewedAccountSetup} from './account-setup-review.mjs';
import {accountFlowImage,reviewedAccountFlows,reviewedAccountDisplay,reviewedAccountTransport} from './account-control-review.mjs';
import {reviewedSigningHelpers} from './signing-helpers-review.mjs';
import {reviewedInteractionHelpers} from './interaction-helpers-review.mjs';
import {reviewedProbeHelpers} from './probe-helpers-review.mjs';
import {reviewedStreamCollection,routedStreamCollection} from './stream-collection-review.mjs';
import {helpers as dispatchHelpers} from './edge-dispatch.mjs';
import {reviewedDispatchSites} from './edge-dispatch-sites.mjs';
import {helpers as flowHelpers} from './editor-flows.mjs';
import {helpers as policyHelpers} from './editor-policy.mjs';
import {matchReleaseHelpers} from './release-selection.mjs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
// Independent review in #8 issuecomment-7971404404. Each occurrence is
// restricted to its enclosing top-level function and matched once.
const sites=[
 ['ISSUER','encode','bd612e651ea95e4c907eddcf74a036af0451dd3dadf399a2a6887f53b586363c','generic-crypto',["browserConsent","runConsentDialog"]],
 ['ISSUER','read','c25f39f4b40a9d2e027c23dab951e987972bbd01a772ab853cfef61f6674d076','generic-storage',["browserConsent","runConsentDialog"]],
 ['ISSUER','(anonymous)','a61e3a666fd754639103bde2ee4f83cc390d4ac0f7f287c920ae927a6d2561b8','generic-storage',["browserConsent","runConsentDialog"]],
 ['ISSUER','onsuccess','945be0726c1db678f1302467fc358f5a49c869076ca2d40103fe09ffcaf49957','generic-storage',["browserConsent","runConsentDialog"]],
 ['ISSUER','onerror','723cabe7f7df37cfbed6b0830a116f8e915d9a9615393cdfc2169c623e56f768','generic-storage',["browserConsent","runConsentDialog"]],
 ['ISSUER','bytes','d1b4fe4e8eeb46a9b3710e415ca263c13896a234872d257508dff047a919500e','generic-crypto',["runConsentDialog"]],
 ['ISSUER','sign','ae301c14e07048bd9f2d44bb4a44c35444dd6cc1a93a734c400cc5cdd52cbb7f','generic-crypto',["runConsentDialog"]],
 ['runKernelRequest','esc','9a96eb4b123d695990f5d9aefc0fd1ee4fb0d2fbbfde4ea25919e8f56bb3e12c','generic-display',["renderPublisherView"]],
 ['renderBootstrapAnchorHtml','esc','cc293fa9244218718646088fa82eb2d82afbd13701ff4a67ebafff04fd1d189f','generic-display',["renderBootstrapAnchorHtml"]]
];
// #8 issuecomment-7973638393. Match both complete modules to also bind
// lexical dependencies, including helper aliases and their callers.
// Unknown pairs keep every candidate in the application inventory.
const reviewedPairs=[
 ['690464f9d0e8b0bfcf236d5e88e702342eb87db6741e83b529e83ee97cfc881e',
  'c28a8d798986d7c5bc1fb71902a3069cb36cb236b48504160de2419cb23d7c3d'],
 ['690464f9d0e8b0bfcf236d5e88e702342eb87db6741e83b529e83ee97cfc881e',
  'c59ad5032f0f307695a47fb189efb2665272498a265fd8c35f4b51c3b9c90350'],
 ['e7ae3dbc9be544fb0f49ef9b4261577cf638a2a0624ee377aa3b4045b3b6240e',
  '459b2dbbace07a218999f59cc1a2612d3a6689b371c5815885bd00fa783f53e1']
];
const browserSites=[
 ["rebuildWorkspace","digest","e54d26b47b773029d92f76397a4b56b35a6e6cc332d930db9ae3931c35d8ebe4","generic-crypto",["rebuildWorkspace"]],
 ["rebuildWorkspace","textHash","0f2fcf05279c2739901166ba3efa4146f78bfe9b21aa33f5f04a3428586f524c","generic-crypto",["rebuildWorkspace"]],
 ["rebuildWorkspace","hash","0bbd6f4bd2b0530e44fd39f47f49530f5da50069c5cc7fb35ce228298fc6422d","generic-crypto",["editWorkspace"]],
 ["requireMatch","(anonymous)","e2312a203232c39440f67774a9dd68af1389204ff884d5191b697e7ca3ec3db8","generic-crypto",["checkedReviewStatement"]],
 ["recordAccountAction","hash","9f3dccce08e6638ba65148b5577f26892d3bb689e4902e1c3d39635051bff1ee","generic-crypto",["checkPersonalStatement"]],
 ["recordAccountAction","sha","e2312a203232c39440f67774a9dd68af1389204ff884d5191b697e7ca3ec3db8","generic-crypto",["proposalReview"]],
 ["recordAccountAction","digest","b5562afb8a6589e79ed52a7a8bf8eb26fff7a3da124ea362f9cbb351aaa71f40","generic-crypto",["proposalReview"]],
 ["recordAccountAction","bytes","383f78b5b9b6c1f6bfb803951ce7aec9196f863262828abbd91b8bd61775e056","generic-encoding",["proposalReview"]]
];
const edgeSites=[
 ["serveGraphPreview","hash","fce631d0b80e01ff6485c74874186d8379c52d86840628d83aec3bdc00865035","generic-crypto",["runSavedMachine","compareIsolated"]],
 ["serveGraphPreview","escape","da7b87072466be272a0a52afb7190d38999504c30adf66d8f1a94d977b8c95c8","generic-display",["serveGraphPreview"]]
];
// #8 issuecomment-7973827382. The two compact builds share one
// controller. Scope these JSON helpers to that controller only.
const studioSites=[
 ["loadPlatformData","parseTypedValue","13d9245960fbc16116847723ef2e0d089deee6e9c3483fa6dda208477fa1e584","generic-json",["renderStudioFields"]],
 ["loadPlatformData","kind","8d2bec5ba2b113d0ddc91496845c0124f993992887f4e61a520fa0200c3e67ec","generic-json",["renderStudioFields"]],
 ["loadPlatformData","sameTypes","6a0dfa8af91646f8b15a76beadc1e177fd086eca314c4724829775b9f2c82b8f","generic-json",["renderStudioFields"]],
 ["loadPlatformData","(anonymous)","08179784f92a3fc245399f6f60e8e7dc5fe0b69d8c8374aac09822e628a4e849","generic-json",["renderStudioFields"]],
 ["loadPlatformData","visit","409117285f933432e4b26e23b657f7cf1baac90062331cb292d2d8f980a1e709","generic-json",["renderStudioFields"]]
];
// #8 issuecomment-7973992593 covers only the refreshed parser and
// its four companion sites, independent of the earlier pair approvals.
const guardedSites=studioSites.map(([entry,name,digest,category,owners])=>
 [entry,name,name==='parseTypedValue'?'9b4a9a819884efd7f0a228d0a067e1543afc00958b590c39bec5066373fa6641':digest,category,owners]);
// #8 issuecomment-7977406825. Only byte conversions and stream transport.
// The four export bindings and stream start remain application choices.
const combinedSites=[
 ["requireMatch","joinBytes","5e7c7a625a446bee5f61ec1c498242b5b5433103926468f116254b3ba7480f4c","generic-host",["joinBytes"]],
 ["requireMatch","(anonymous)","e6e6e3bfdf765066af6ae375b2efa24843d1eabfd42e05a16f1404c8fc4f8f95","generic-host",["joinBytes"]],
 ["requireMatch","sameBytes","8d232867179d43e16cb8c99a5b739b625e2b839e9045e54263d7f7368fb815d1","generic-host",["sameBytes"]],
 ["requireMatch","(anonymous)","fab50a2cd158d43a197ab3d509c86f437055b5f1de26dafedeaced3b01cbeee4","generic-host",["sameBytes"]],
 ["requireMatch","digest","fbdbb6a501e967e1434344e6f1d5249b46d5ed1edcdebcef2de6e91ae6d45e29","generic-crypto",["checkedGraphOperations"]],
 ["runCrossOsUserInteropCheck","(anonymous)","1a0bc77dbfaddca7a817fba05df8f703aedf18fd2d5ecf6d6d3d3119446327e2","generic-crypto",["runCrossOsUserInteropCheck"]],
 ["runCrossOsUserInteropCheck","b64uD","9eee0189ed7233d0354377028322b3e41283010a2c56220a6f1c819a6ef9e4c1","generic-host",["b64uD"]],
 ["recordAccountAction","same","aea320ceeea8e2202587a9181b80edf607b41e766ac801cc7324cc38b95a61cf","generic-host",["releaseReview"]],
 ["recordAccountAction","encode","8b0b39f1c0552fddb4272b4ee8dc592800d9e019cbbe8078e26219bca0769f30","generic-host",["releaseReview"]],
 ["ISSUER","issuerDecode","0322452c7f8b5138020b443f020a43f8b90e72cbcf8e5a466c4cbbc7dbf51442","generic-host",["issuerDecode"]],
 ["runKernelRequest","stop","ae2c05128f4eb659e9c4b5e1c2883a6d60a7cd43b502934520b05dbfc6acc206","generic-transport",["runKernelRequest"]],
 ["runKernelRequest","(anonymous)","d68d1f80e5a2f5979a060a2bead4f27f45e47c4ec0980fa980069b31799939f4","generic-transport",["runKernelRequest"]],
 ["runKernelRequest","(anonymous)","e1075168efecd6a390048a65bf4a1b524fced6f2c4ffe4c35f76bcd6dcf3edfb","generic-transport",["runKernelRequest"]],
 ["runKernelRequest","cancel","2fdffda2fc2eec2c2414e47d494c8e3aaedebc52e7de564847c6934b83f2a4bf","generic-transport",["runKernelRequest"]]
];
// #8 issuecomment-7977993601 approves these five consumers and the 30 prior
// sites together only for the exact 378ec355 installation.
const callSites=[
 ["runKernelRequest","claims","0a293a8177de2c1caa7823adee19daff2a7da8fec0b5323c920e4fc4516a1702","generic-host",["runKernelRequest"]],
 ["runKernelRequest","session","a70bbf4f8b1eb87d0d2098043cd57b32150a5904869d925804eb24ec8bdf1f8d","generic-host",["runKernelRequest"]],
 ["runKernelRequest","permits","32fd45cc76ce3851211f2dbe9551682b65f1244a0fc141863f08c6e39d90cd79","generic-host",["runKernelRequest"]],
 ["runKernelRequest","finalize","48e9ac524c043d97dff08b2cba186194d921903c3cad19622125d4c9e131b208","generic-host",["runKernelRequest"]],
 ["runKernelRequest","start","5a4b07ae05a97dff3b94a529ca3ffa9c72a9f34649b1c7ef4c980c03976502cf","generic-transport",["runKernelRequest"]]
];
// Independent review on #8, issuecomment-7988033838. Each key covers one image,
// including its browser and model projections. A changed image falls back
// to the application inventory even when it has the same edge script.
const authorityImages=new Set([
 'dc66c91278a8b73747bb2e99b3f5dbe67f195b7d403fe447ed343c9619cfb1e2',
 'd49cef419ad9de26dd403e7655065b448498704b1fb7c3a50cb5f251b5dd4c89',
 'd2d1f9b2dcb109e0d8d370a6dd80f304e73a004e06262054140fe8c2a0427d08',
 '398d347aa93b5d06d0267db416c1855e2b5f94f21ad8af137a85faf676461449'
]);
// issuerDecode already occurs in combinedSites. Count it only once.
const accessSites=[
 ['ISSUER','oidcJson','819bb0c5b84bc12cb0a86643bdd9f509c07cfe133a2fa1dfc451cd1d7d3ed0c9','generic-host',['oidcJson']],
 ['ISSUER','issuerSign','074334ab48c74356821aa07b1a63587c7ce41b17d80b262febd9070af1239aad','generic-crypto',['issuerSign']],
 ['INTEROP','projectionBytes','e01b0c9d8f1fc634bb0afba1739af1a9c370c2db8287e8bb1bd02e624e13170e','generic-host',['projectionBytes']]
];
// On the composed image, directory-review.mjs exercises each projected
// rule, field and uniqueness selector. The boundary checks both adapters
// independently of the user and release inventories.
const directorySites=[
 ['(anonymous)','3ed4bb22e469c783c9bd6bc3570d417cebf1fbb506c5da76cc627cfcda067c18','generic-host','DirectoryUnavailable'],
 ['directoryValue','39dcbd46b2ed5c79aabda968533349c4ccc36e031ba22521576474631d2bd3c7'],
 ['directoryMatches','0cd18e81baae0418bcd4c2f085ffb3d85ed5d011c69e6238c5c8f0b397a329df'],
 ['directoryFields','3c48a74e2275d5c33a21767f9de973676528f1b8d0d6103d5b0257cbfca89823'],
 ['readDirectory','a326fa23418cf5a1547c0147199811332db393098a5f90112e841bc6acd3a346'],
 ['directoryEffect','af1550b0b3bcf6d6cd90f2c69ba32e21817a051f4d01f24e5c8f98ff68b09cde','generic-host'],
 ['acceptsGrantee','901a5f54ee3165c8f721771c69095586abb231442c7f9184aa11e54983c9e25d']
].map(([name,digest,category='generic-interpreter',owner=name])=>['PRIVATE_DIRECTORY',name,digest,category,[owner]]);
// tests/effect-dispatch-review.mjs replays the route dispatcher on the composed
// image: random effects against conditions of its own, and every policy value.
const effectSites=[
 ['execEffect','execEffect','548bcce6dc702fc880283fa93637d3f2302f0f236d19894f62ceb5cac865f3d3','generic-interpreter',['execEffect']]
];
export const reviewedEffectOwners=effectSites.map(site=>site[4][0]);
export const reviewedDirectoryOwners=directorySites.map(site=>site[4][0]);
// Independent Chromium replay in tests/browsing-readers.mjs. Only the
// readers themselves, including both callbacks inside browseView.
const browsingSites=[
 ['browseText','35204c480bd8631267a655e8daf1a294ecd2851711530466ebb57f9218e2a291','generic-display'],
 ['browseIs','230029fb5fce7f34afeabbdcc683420b0363d5cc8098385def54d8bef84c4dfd','generic-interpreter'],
 ['browseStep','84c8b7397ab5a322da5393b9d1170979c6d2678821aad714df4675dbc533ba4b','generic-interpreter'],
 ['browseFirst','4a51b54f9abd8f784d0c8b68881388f55551bd84410dc9708141a8dcaf58bd1b','generic-interpreter'],
 ['browseNode','a8e7b36a17e77f248cfa8ab1d788ad7f59e41684d7c7255ad828cfd87c9f8846','generic-display'],
 ['browseView','9eff06e02d778c02e8bfa68671e41ff32f33e7953e040b9747ab0172debad494','generic-display'],
 ['(anonymous)','fff6704c12a363c792fab841b528806064d1960b05a8b3e868c27ce6fd0bc323','generic-display','browseView'],
 ['(anonymous)','909a4f2eec8929b456734271ad7a1b07f2067637bbf8d287b2c320e835229d25','generic-display','browseView'],
 ['browseStore','1a28b400bc98f2a201944bd26313c394b2213fe9aa120046ee39193cacc7b969','generic-storage']
].map(([name,hash,kind,owner=name])=>['renderHome',name,hash,kind,[owner]]);
// Only the ordered browser has these five exact host helpers. All policy
// callers, including launch, navigation, subscriptions and pins, stay open.
// The combined browser retains the ordered helpers and the readback changes.
// tests/composed-review.mjs --ordered-readback compares both boundaries.
const streamCollection='2a91b5dac45233af73586435b9cf8dd63fdcfe8ad3d86ad0cdb319d02ff3c903';
const sharedBrowser='51a564162e6e7e2fbcc45ade8f5c5040828289a5e8c057c83ed6016b4be9ecbb';
const drawerCollection='207ce1816ffd020e7525606e9cde2b71f9ef29321e1c957c5b888336d940a69d';
const orderedReadback='c02bcefee12c3dc36fbf6e6d3a67e1fb11be19d2017995dac7f4f64c5bb43f67';
const orderedImages=new Set([displaySessionImage,stagePortsImage,readerFlowImage,sessionPinsImage,combinedSessionImage,streamRouteImage,cutoverImage,enrollmentImage,graphVersionImage,grantVersionImage,operationImage,decisionImage,readbackContextImage,...sharedEditorImages,proposalEditorImage,grantUiImage,privateRowsImage,combinedEnrollmentImage,editorChoicesImage,streamSessionImage,grantPolicyImage,sharedEnrollmentImage,streamIssuanceImage,issuerUiImage,issuerFormsImage,issuerExchangeImage,interactionPolicyImage,streamRetryImage,setupFlowsImage,namespacePageImage,drawerPolicyImage,stageTransitionImage,stagePlanImage,requestReviewImage,projectionReviewImage,workerReviewImage,readerSigningImage,readerMediaImage,readerOwnerImage,readerActionsImage,readerResetImage,readerSessionImage,signingFlowsImage,combinedPortsImage,combinedFlowsImage,combinedEditorImage,combinedBrowserImage,browserOrderImage,orderedRefreshImage,stageImage,namespaceRefresh,streamCollection,sharedBrowser,drawerCollection,orderedReadback,
 'aed2bfaa6a19fe76ddde607168ca7fede0e3284c82e9347e4c436f7073502fa4',
 '0f1db844525f7511227ec4126d2afcd63ac8ea41847ed6488da2811d78318b90'
]);
const streamCollectionImages=new Set([streamCollection,stageImage,browserOrderImage,combinedBrowserImage,displaySessionImage,
 combinedEditorImage,combinedSessionImage,sessionPinsImage]);
const routedStreamImages=new Set([
 streamRouteImage,readerFlowImage,stagePortsImage,combinedFlowsImage,combinedPortsImage,signingFlowsImage,
 readerSessionImage,readerResetImage,readerActionsImage,readerOwnerImage,readerMediaImage,requestReviewImage,projectionReviewImage,workerReviewImage,readerSigningImage,
 namespacePageImage,stagePlanImage,drawerPolicyImage,stageTransitionImage,cutoverImage,enrollmentImage,graphVersionImage,grantVersionImage,operationImage,decisionImage,readbackContextImage,...sharedEditorImages,proposalEditorImage,grantUiImage,privateRowsImage,combinedEnrollmentImage,editorChoicesImage,streamSessionImage,grantPolicyImage,sharedEnrollmentImage,streamIssuanceImage,issuerUiImage,issuerFormsImage,issuerExchangeImage,interactionPolicyImage,streamRetryImage,setupFlowsImage
]);
export const streamCollectionSiteOwners=[...new Set(reviewedStreamCollection.map(site=>site[4][0]))];
const orderedSites=[
 ['browseFlow','generic-interpreter',[
   ['(anonymous)','da23c6a3e4113f5695d5bd55227cf3bfdea8c517549ee548a18a96484e7082e9']]],
 ['browseRecord','generic-interpreter',[
   ['(anonymous)','7532843623555c2ddad7b9a115a8e1a787006d2d9e330886c9b9864fa9335201'],
   ['(anonymous)','217ae09188636a93b19e0a29b1f3e97404bae13060014385dc34a20c92444789'],
   ['(anonymous)','678b4370cf6bc75125f2e0a0a728a6207c46f73cc9fc57e4f36485424902e4c2']]],
 ['browseSource','generic-interpreter',[]],
 ['browseMake','generic-display',[]],
 ['renderValNode','generic-display',[
   ['f','859cddf45554e5841084106265d51d055af5e300db21f6116a128458bf63b113'],
   ['(anonymous)','4651b6a313020b845956121614e8cd419aaf0f55fd6861c49d956d23cfe97f20']]]
].flatMap(([owner,category,nested])=>[[owner,orderDigests[owner]],...nested].map(([name,hash])=>
 [owner==='renderValNode'?'APP_STREAM_TYPES':'renderHome',name,hash,category,[owner]]));
// Independent replay of 2f992d5b in PR #8, issuecomment-8010415856.
export const reviewedTransitionSites=[
 ['openPersonalAppStage','d6226d0a0f54c141329843049d9e462d299087a81c5eefe367cb78afa9867dda','generic-host',['openPersonalAppStage']],
 ['run','2d45c900ffea481b73834b895d8e970651990fd64642e4ef3c403094151bfb76','generic-interpreter',['openPersonalAppStage']],
 ['(anonymous)','70feef62ea553def1073cabac0141906189a859729d6861fbd18e3cc5184ede0','generic-interpreter',['openPersonalAppStage']],
 ['stepPersonalAppEvent','9abf36f6aee2af9c854827b0a81e37dff23c4c6019e521ad2a71febffaf41536','generic-host',['stepPersonalAppEvent']],
 ['run','282a0fbb357822fa0e9d689dbf919bf21b77825004ac067124387f13844d27bb','generic-transport',['stepPersonalAppEvent']]
].map(site=>['renderBrowserSurface',...site]);
// Stage adapters on the media reader and its pinned descendants.
// Leave launch ordering, parallel lookup, error recovery and reset selection open.
// The same key adapter must occur exactly once under each of its two owners.
export const reviewedStageAdapters=[
 ['current','eb3e9bf15a03bdd73a4e4b30879a8a0b87121143ebe219661f94ce2366811adf','generic-host',['openPersonalAppStage']],
 ['route','cdc15cf83ed56427b0d947cea206b0330136ea887524d49802f036b25cb09b31','generic-host',['openPersonalAppStage']],
 ['key','8dfd571a33221e7a9d7e1bbfc958f5ff82c5417ff49243b6b50295e1569a36e6','generic-host',['openPersonalAppStage','stepPersonalAppEvent']],
 ['emission','a030be4457b6d4fbb05fabbc11e80988b587e2c9ed7bd3a617e6a79da264361a','generic-host',['openPersonalAppStage']],
 ['visit','76f9ec1ba5c505fbe750803f0e0f70b8ffa1d19f354435ed7bc64c83a08d54f2','generic-host',['openPersonalAppStage']],
 ['current','3e1f1ea65556c0bfecbdbce9e86932fed5a02610f5b5a20de6a9550f5146b803','generic-host',['stepPersonalAppEvent']],
 ['current','3f79990b5d685a89eb539786df7dc0056d388692c124495f33c5297caff859e1','generic-host',['stepPersonalAppEvent']],
 ['observe','a9a7e269bf5b33bb01e3f455c654517f1843c243c500c5caab55dcef031d6154','generic-host',['stepPersonalAppEvent']],
 ['select','17b3ce8b85c3ef35ee73417cce690d6cec0568462c16f94a5d00b0b11efcad25','generic-display',['openPersonalAppStage']],
 ['address','74d7754bca85854a46fa141ed78876fa21cf501ee3162c312b539d3e70c08297','generic-display',['openPersonalAppStage']],
 ['wait','becb473787b08fea4d249ae7e248c0156d449de2562fad305106fd085f88a5f3','generic-display',['openPersonalAppStage']],
 ['describe','40b12329a85ff21944d9ae7c2b68e80030f0145815be56edafead7eaefec2b8f','generic-display',['openPersonalAppStage']],
 ['log','e5474b9ee7f7af747cde43437f1b8e664d4764b708400dbe30d9b67501a55976','generic-display',['stepPersonalAppEvent']],
 ['call','9e6e27d5a34423a8bfc756bdc5528eb4c3a377ea9ccf1a596a54f609d59ca5d9','generic-transport',['openPersonalAppStage']],
 ['confirm','d909eb94f8cf034d88d4ae57b999d274af72eb6494f0755eac9ca442190e2a50','generic-transport',['openPersonalAppStage']],
 ['run','2076002fc1117462cb538c1ac66d79c2b393ab6cea5f316eaf713b77a8358a55','generic-transport',['stepPersonalAppEvent']],
 ['body','161aeb1bbda6bc21dd68caedf53746fc04af7124d5758faf8d58d73ed1b2b3cc','generic-interpreter',['openPersonalAppStage']],
 ['model','96f8081246525c08bd71316d6f9f1f3e27eadc49030f31b1c97c21f48aca8c3d','generic-interpreter',['openPersonalAppStage']],
 ['receipt','24984e83d7135ca6753e39e249057c186c8724587b6b647fd2da141c39373b09','generic-interpreter',['openPersonalAppStage']],
 ['resolve','29bf3730f60b8bc546bb7efe03e564f1093f67cc34ce577d2999ae83e288f005','generic-interpreter',['openPersonalAppStage']],
 ['stage','f263bc8abbc2ea768cc0ef9c3801fe682a3491aa8104a7b2ae52c7ad08904cde','generic-interpreter',['openPersonalAppStage']],
 ['apply','482867b2bd549e95c6041071501d7545206be7248409eba1c35ec3dc4c5f7653','generic-interpreter',['stepPersonalAppEvent']]
].map(site=>['renderBrowserSurface',...site]);
// Final independent review on b689766b (#8, issuecomment-8008497935).
export const readerOwnershipSites=[
 ['renderHome','reader','f255756e40617c4f6af96662422d1ab39987d36adf3ea3cfac8494d34c79608b','generic-host',['drawerRequest']],
 ['APP_STREAM_TYPES','renderMediaStage','453756a33f75223d23340e32740504323733c965c6b6262a16c2cd2413e234f9','generic-display',['renderMediaStage']],
 ['renderBrowserSurface','openBrowserUri','afc5d13debc7dbb8b05c9e827ae17567a8e77cbe913792d1fb5896558f242a96','generic-host',['openBrowserUri']]
];
// Independent reader review on 9b0920a0 (#8, issuecomment-8007965050).
// Only the 16 sites still byte-identical on the media successor.
export const readerNavigationSites=[
 ['renderBrowserSurface','2560c578c4f8507f181068146f6cd1e2656a9bf3f66afdd599e8db122f692ace','generic-display','renderBrowserSurface'],
 ['entries','d2918bb60ff6f51c77a6e3954af33ac86a2c50f6eb1dd4210c537c93cbe34f6d','generic-display','renderBrowserSurface'],
 ['route','f858b5de9c4be71eb500e312583f6f14122db32d3f45249e57615b76177d9c64','generic-host','openBrowserUri'],
 ['select','d3f11f121a323bec9a723f693df092cc6799e1325a8a35bee7a5951035017fda','generic-host','openBrowserUri'],
 ['address','fff3855fb9093c03ae5992b9413dd043558ff291e445976cb742f175c90e0242','generic-display','openBrowserUri'],
 ['wait','128ea740a64875b8579552ca3c846ff85e78c2d64b7cc8fd6b40372385e39383','generic-display','openBrowserUri'],
 ['current','18a25a0db2954b84e4390cad174e0640ae8a139187e5fdd3651a4f63df984fe0','generic-host','openBrowserUri'],
 ['resolve','664bd7bb7df6ea0de73d93811bc67f072edf36ebea7912dd1e42d30219e60f9d','generic-transport','openBrowserUri'],
 ['(anonymous)','de5eec636c606f46d5b16101c4bf89eb594c549d915150fc1e40cb3b1ba6aa79','generic-transport','openBrowserUri'],
 ['local','6c21e9a234722a3cf6096a71554262967e35818de08696bd93d9f081cf12369b','generic-transport','openBrowserUri'],
 ['(anonymous)','06eb46f03d88a1992b45a45c268f30218e365b1592a27152037e68e79216ec78','generic-transport','openBrowserUri'],
 ['(anonymous)','bf12c627aedabf005e25bb199de08b0e4aa7045d811d6337d037a32213406b98','generic-transport','openBrowserUri'],
 ['keep','f6ebe6bce99cfadab4ea26d7f6d616d4368af7fbba70f78c6f2acf385e44d32e','generic-host','openBrowserUri'],
 ['visit','f81131e5cbf8eee65bdb739c1e1baa60b3206e2b1e06c73e305681e2372f1e40','generic-host','openBrowserUri'],
 ['describe','62d7d952ab532b46fd147ba701b2687baee78e1fe97cfc5aeac8f6e6b61e289f','generic-display','openBrowserUri'],
 ['resolveOmniboxUri','51990d5c62bebd9d2763de1bc67f62b1f8874ab8e9a4b474d59f798acfbd154d','generic-host','resolveOmniboxUri']
].map(([name,hash,category,owner])=>['renderBrowserSurface',name,hash,category,[owner]]);
export const readerDisplaySites=[
 ['(anonymous)','f85ee14d9e498d22b94adbcea04384f22f8ae64d84bbdd071cdde70ba3a9218b'],
 ['(anonymous)','2e26bc54bc071010739259f0b7f0cc688a05ebe9b196edfb1caf0d7a68f9cade'],
 ['(anonymous)','6268968e3a706d114d8cfe8256acce8ab4b45bdc893d1bd91150548d6f0a480a'],
 ['hero','eca1e1750780935c79b8fea3dbb461f3bd5172610556b65513a9baffd088854c'],
 ['(anonymous)','b3980d940806075d08ad836e05891c57765a532cbaa48853a68296c0a4de638d'],
 ['(anonymous)','2f57476bfea0d0c4ecabf2bc7d1d63239fff80d3f2f099c65f49c3f50a244f70'],
 ['fields','7152f834460fb24d15bcf2ef5bc4d2b5fe290a676c86756e7afe45be1361d677'],
 ['(anonymous)','8c1a902230122178bb03d37f4b1c8d791507bab1ddd92dff71fc52b576c8dd62'],
 ['related','185c9da838884aa07caf19f324db7a09c3b99f8618f82a5d5107ed6bd7a21549'],
 ['(anonymous)','bb2b162659d606bdbd683135fba18d97a1e5d5d647731baab40820383970d197'],
].map(([name,digest])=>['renderBrowserSurface',name,digest,'generic-display',['renderBrowserSurface']]);
export const orderedSiteOwners=[...new Set([...orderedSites,...readerDisplaySites].map(site=>site[4][0]))];
// tests/worker-helpers.mjs exercises only these closures on the original
// worker. The surrounding selection, flows and execution remain unresolved.
const workerHelpers=[
 ['serveGraphPreview','reject','02c3b9300c3a884a4a0229c456b0ae52f448d031f607af8692662299a7974136','generic-transport',['serveGraphPreview']],
 ['serveGraphPreview','(anonymous)','48aa1d41c36e1e795facb52c916995c9abc5c7f75e2dd05b89f257d93c30259d','generic-display',['serveGraphPreview']],
 ['serveGraphPreview','deny','2637181f501a45e973b59dc8e2856cede93898f51b96c8a3d14939a99f60e009','generic-host',['executeMachine']],
 ['serveGraphPreview','get','839555c58a02d9bead7f69bd8750ffdba1c6a5c31fd1b4c0efb881c20560de6c','generic-host',['executeMachine']],
 ['serveGraphPreview','doc','92bb148077078f46df7a25199e67094a00c19586c6d91cc469d48f16495e9e88','generic-encoding',['runSavedMachine']],
 ['serveGraphPreview','(anonymous)','f547454eb5051006ac3fcecef93030e9045ee44e66f1843eba579728051fd553','generic-host',['runSavedMachine']],
 ['serveGraphPreview','answer','2061493503f4e38d96b89213ec94e46015c68a5105551a848b58f8be47eeeff2','generic-transport',['runWorkspaceFlow']],
 ['serveGraphPreview','fail','b0911dd1012a334fc7d8a0c22eba01ff56461d68921faa143978f9e83625d754','generic-transport',['runWorkspaceFlow']],
];
// Account rule, text and row interpreters only. The callers choosing
// which rule to apply remain outstanding. See tests/account-readers.mjs.
const accountReaders=[
 ['delegationResults','accountIs','e9134e3929d14f8b4def1cb3c673ccb8ae10ea6e4db53a4ea9c35ab24f3968e4','generic-interpreter',['accountIs']],
 ['delegationResults','accountStep','9bd6d5a6390c7ba49811cb2d53259dfd87b57faca2747efa1d72668421fbddb4','generic-interpreter',['accountStep']],
 ['delegationResults','accountText','fb7e2d89b44fbf3f797710d2c03c07e1edb67e9277ca896f275610d67fae592b','generic-display',['accountText']],
 ['delegationResults','accountView','15ec8ab7e4a888780f1b8c00c852e85ff41f61f29031216ef26dc792a0fa6de8','generic-display',['accountView']],
 ['delegationResults','(anonymous)','b9f0969dd36b9e428763e46b1e06c58a82b9d89d6fd203a7575a6a64c7b600b3','generic-display',['accountView']],
 ['delegationResults','(anonymous)','fe2fc3d505fc94fe266c49d6669668b7975252264030b0adf623e9b502e924d2','generic-display',['accountView']],
 ['delegationResults','accountList','1f1fc69d1c7d884a25dd2c8c46d78b561a8dbfaf634bfef895eab9a8afec8047','generic-display',['accountList']],
 ['delegationResults','(anonymous)','e8cde6a230bdea306c3733ff76a520624b80d57e4d64519826d9c887bf69f35d','generic-display',['accountList']],
];
// The journey readback rules on e78f20a3. The browser modules differ only there,
// see composed-review. checkPersonalStatement is not the reviewed one.
// The worker's dispatch rules on f78d6e9f. Only the worker differs, and only in
// the functions that edge-dispatch.mjs lists. No review covers those.
const dispatchImages=new Set([stagePortsImage,readerFlowImage,sessionPinsImage,combinedSessionImage,streamRouteImage,cutoverImage,enrollmentImage,graphVersionImage,grantVersionImage,operationImage,decisionImage,readbackContextImage,...sharedEditorImages,proposalEditorImage,grantUiImage,privateRowsImage,combinedEnrollmentImage,editorChoicesImage,streamSessionImage,grantPolicyImage,sharedEnrollmentImage,streamIssuanceImage,issuerUiImage,issuerFormsImage,issuerExchangeImage,interactionPolicyImage,streamRetryImage,setupFlowsImage,namespacePageImage,drawerPolicyImage,stageTransitionImage,stagePlanImage,requestReviewImage,projectionReviewImage,workerReviewImage,readerSigningImage,readerMediaImage,readerOwnerImage,readerActionsImage,readerResetImage,readerSessionImage,signingFlowsImage,combinedPortsImage,combinedFlowsImage,combinedEditorImage,combinedBrowserImage,'0236dabf2bb9051482a4ba283433bbc1d90ddc1be7de3113205075f20d11d4f1']);
// The workspace editor's order of work on e78f20a3. Only the console differs,
// and only in the functions that editor-flows.mjs lists.
const flowImages=new Set([stagePortsImage,readerFlowImage,sessionPinsImage,combinedSessionImage,streamRouteImage,combinedBrowserImage,'e74f6a43b5b8954b63e5af6eb864df5ebc02ffbd7b242de21b82ea29eb54c451']);
// The same with the editor's choices, locks and places in the model.
const policyImages=new Set([cutoverImage,enrollmentImage,graphVersionImage,grantVersionImage,operationImage,decisionImage,readbackContextImage,...sharedEditorImages,proposalEditorImage,grantUiImage,privateRowsImage,combinedEnrollmentImage,editorChoicesImage,streamSessionImage,grantPolicyImage,sharedEnrollmentImage,streamIssuanceImage,issuerUiImage,issuerFormsImage,issuerExchangeImage,interactionPolicyImage,streamRetryImage,setupFlowsImage,namespacePageImage,drawerPolicyImage,stageTransitionImage,stagePlanImage,requestReviewImage,projectionReviewImage,workerReviewImage,readerSigningImage,readerMediaImage,readerOwnerImage,readerActionsImage,readerResetImage,readerSessionImage,signingFlowsImage,combinedPortsImage,combinedFlowsImage,combinedEditorImage,'a930909e2d1f5788843c1a937ffa62e47a8dea45720d527adbdc8fc5e105f246']);
const journeyReadback='15a11c4a67960ac1aac53370b2c70d5e242188c40bab9ddb74c69fc7d39edde0';
const readbackImages=new Set([displaySessionImage,stagePortsImage,readerFlowImage,sessionPinsImage,combinedSessionImage,streamRouteImage,cutoverImage,enrollmentImage,graphVersionImage,grantVersionImage,operationImage,decisionImage,readbackContextImage,...sharedEditorImages,proposalEditorImage,grantUiImage,privateRowsImage,combinedEnrollmentImage,editorChoicesImage,streamSessionImage,grantPolicyImage,sharedEnrollmentImage,streamIssuanceImage,issuerUiImage,issuerFormsImage,issuerExchangeImage,interactionPolicyImage,streamRetryImage,setupFlowsImage,namespacePageImage,drawerPolicyImage,stageTransitionImage,stagePlanImage,requestReviewImage,projectionReviewImage,workerReviewImage,readerSigningImage,readerMediaImage,readerOwnerImage,readerActionsImage,readerResetImage,readerSessionImage,signingFlowsImage,combinedPortsImage,combinedFlowsImage,combinedEditorImage,combinedBrowserImage,browserOrderImage,orderedRefreshImage,stageImage,namespaceRefresh,streamCollection,sharedBrowser,drawerCollection,orderedReadback,journeyReadback]);
// Independently exercised in tests/readback-primitives.mjs. Bind even
// anonymous closures to their enclosing owner and exact image.
const readbackHashes=new Map(readbackHelpers);
// The shape and rule comparison is in tests/readback-predicate-review.mjs.
const readbackSites=[
 ['readbackRule','generic-interpreter','09da69adee6c24f2c1f22775dd11f6181d21f991cbc4182ccfa7963fd6ceb1d4'],
 ['readbackShape','generic-interpreter','31f103dd498701aca5d69d5ea2a68aa6724cfacf8c4950222a803cae23bbc90a'],
 ['readbackRow','generic-interpreter','ce33e8f47a79a903781a50de0febe136a28d563dd9a94b0658f1f3408a396990'],
 ['readbackStep','generic-interpreter'],
 ['readbackText','generic-display'],
 ['readbackPick','generic-interpreter','65687ab00c517f3551e1197ec706975574641129939e3fe0a18ee0849b05864a'],
 ['readbackSlot','generic-storage'],
 ['readbackAsk','generic-transport'],
 ['readbackInit','generic-transport'],
 ['readbackSend','generic-transport'],
 ['readbackCall','generic-transport']
].flatMap(([owner,category,inner])=>[[owner,readbackHashes.get(owner)],...inner?[['(anonymous)',inner]]:[]]
 .map(([name,hash])=>['recordAccountAction',name,hash,category,[owner]]));
// Reviewed on the combined image only. readbackAct still chooses a default
// journey. Only its nested timer forwards a host operation unchanged.
const readbackFlowHashes=new Map(readbackFlowHelpers);
export const reviewedReadbackFlows=[
 ...['recordAccountAction','observeAccount','checkPersonalStatement','recordPersonalCommit',
     'stageAction','observePersonal','proposalHead','checkedParent','requireCurrentReview',
     'assemblyReadback','inspectHandoff','finishGraphHandoff','observeHandoff','observeJourney',
     'observeContinuity','summarizeJourneys','observeReview',
     'readbackPut','readbackVal','readbackSync','readbackRun'].map(name=>
   ['recordAccountAction',name,readbackFlowHashes.get(name),'generic-interpreter',[name]]),
 ['recordAccountAction','(anonymous)','7d25791db6d5040357d094d6f84078bdbb281bb84820091ee3baf4b9ee90c11f','generic-host',['readbackAct']]
];
// Independently verified on setupFlowsImage (fe4c0693), enrollmentImage
// (3eb80adf) and combinedEnrollmentImage (54f2c2b8); see docs/evidence/enrollment-composition.md. setupValue,
// setupAct and setupAct's two gather callbacks remain open as policy choices.
export const reviewedSetupFlows=[
 ['rebuildWorkspace','deskRun','7fca2e17610966beb55507ef4cb0784c8417bcbe4e5afa30715ae3fe755dc96b','generic-interpreter',['deskRun']],
 ...['runCrossOsUserInteropCheck','checkHandleLive','hydrateUserAccountFromRekor','enrollNewUserAccount',
     'getOidcLinkNonce','commitAccountUpdate','linkOidcIdentity','toggleOnboardingSkip','accountProgressReceipt'].map(name=>
   ['runCrossOsUserInteropCheck',name,setupFlowPin(name),'generic-interpreter',[name]]),
 ['runCrossOsUserInteropCheck','renderAccountProgress',setupFlowPin('renderAccountProgress'),'generic-display',['renderAccountProgress']],
 ...['b9d3e5667f42b41bfecf72bd6d7ed3f2998afc5a11bbe09b2937b404b46d8ae6',
     'fe1644ea28490c70315d6c3c2dba2dda21081b69ca5f76f9e88d2c6eba7d9596',
     '0c17c094655374dd8b445be63bff7c162ba2a175af68953b97588589a23cd482',
     '04a3b3cfdd91fce607cf28ce1ea242dc3f5c5a1e7733677205a0a8837ad160b5'].map(hash=>
   ['runCrossOsUserInteropCheck','(anonymous)',hash,'generic-display',['renderAccountProgress']]),
 ...['cfc8c9df9f284077b052e40db307e8fa0c1e332f5561fe7026f6eabc79b4de5c',
     '61a9e23247c138c376eae82214d296a7ca8d862004b091e9b43526cba68b7501'].map(hash=>
   ['runCrossOsUserInteropCheck','(anonymous)',hash,'generic-interpreter',['setupValue']]),
 ['runCrossOsUserInteropCheck','(anonymous)','3f71b65f2075763ef786319e63deae41cd845607fd312edc9a48be7171255900','generic-storage',['setupAct']]
];
export const readbackSiteOwners=[...new Set(readbackSites.map(site=>site[4][0]))];
// The images with the issuer's pages and grant rules in the model. Their browser
// modules are byte for byte those of 5a7c0e23 and d9ba3c6f, see composed-review.
const recoveryImage='f78d6e9fb7e77d43624a8252b45fbc95604b0452eef383f8a0f5983b03ba0e9e';
const reviewedIssuerImages=[
 recoveryImage,accountFlowImage,
 '61f5683c7290e5af58f4be12f48349d27bf629a158e266df8c5ca254473c1fec',
 'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536',
 // Ordered browser and both navigation fixes. The order review applies
 // only to the two images with the new helpers, never to openBrowserUri.
 ...orderedImages,
 '7e3d14de5b98caa6b5a0ef841c596f64a3b1b36d697355d25f33d44d6a2993b0',
 journeyReadback,...dispatchImages,...flowImages,...policyImages
];
// Home, dock, drawer, resource indexes, media presentation and state names.
// tests/browsing-views.mjs checks the exact inputs. No launch or fetch decisions.
const viewImages=new Set([
 'd9ba3c6fff5b801f009492400f43cf9b8ea8f0416109d1c65023471b6b1f3e2d',
 'b758f28b790325862095517dd5e28c0ed40b21789695fa9e3eefd6fcdf5cd708',
 '5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8',
 ...reviewedIssuerImages
]);
const viewReaders=[
 ["renderHome","renderHome","7567411650d9487e9e3c0efa9c86e55b0521dbd5561d145edfbd182d927b1c1c","generic-display",["renderHome"]],
 ["renderHome","(anonymous)","f2c62e83e42485b19e66ccc46de12e7658b934de70d50dde2a7d5234a3fda05d","generic-display",["renderHome"]],
 ["renderHome","(anonymous)","50bafb22f2b88f7e8919c2bf9c68c38f4bd496d1e3ac9a612b3f9137db6b2393","generic-display",["renderHome"]],
 ["renderHome","(anonymous)","319814a8d9473fedfa6c3103db37435d3b6a33593f1e5d7058f88464db981ecd","generic-display",["renderHome"]],
 ["renderHome","(anonymous)","e4f813e71f9fa673523400513513b62fc9845b3c0c5c762a38e9bf5d690a15b8","generic-display",["renderHome"]],
 ["renderHome","(anonymous)","ff3bd16c7804efb9cfbd1c2ac34d1ecb9378e5f640b3b92108c00664f1cfbd49","generic-display",["renderHome"]],
 ["renderHome","renderDockPinned","1702b90480b211753f130fb154c876f4da02618748089eeda9d204a7812f82e9","generic-display",["renderDockPinned"]],
 ["renderHome","(anonymous)","ccd6eab1a778b7ee0475759c0d2ad6bff825f9cd090f94edb1dfb494e052f9ca","generic-display",["renderDockPinned"]],
 ["renderHome","(anonymous)","8ac90a38adc91ff24f5002691eab5532272d28d1e97d406a8a67191907cbcdc6","generic-display",["renderDockPinned"]],
 ["renderHome","mkDrawerCard","4ee2ada79783e4723a187c91477f86e496657c316fe4e7383c911e0b9dfb739c","generic-display",["mkDrawerCard"]],
 ["APP_STREAM_TYPES","browseSpecs","5b696d0281bd105c7f7cedc22e018eb869fd68e3b7f2ee24e2b3bc2272f93e19","generic-display",["browseSpecs"]],
 ["APP_STREAM_TYPES","(anonymous)","3d543a693112e50c4481c4ed5c8d0bc60e477e146122f412145e63134579c870","generic-display",["browseSpecs"]],
 ["APP_STREAM_TYPES","(anonymous)","95eab5362087470815b4bf7a4ac5691a39b319740121f18ffa6489e37c3cf145","generic-display",["browseSpecs"]],
 ["APP_STREAM_TYPES","(anonymous)","ff5a6e320d572be4b8a5f79e9963ff379917083e4bf4c78e038b6c8b754e0979","generic-display",["browseSpecs"]],
 ["APP_STREAM_TYPES","(anonymous)","316134c297605ae6aa165ca6d96aceefba6171d8cee4b30f26447104895df0cc","generic-display",["browseSpecs"]],
 ["APP_STREAM_TYPES","(anonymous)","da3e305369a5f2cfdf057b4692930ee55d1f333a1b537f0bfb896a524c122e3a","generic-display",["browseSpecs"]],
 ["APP_STREAM_TYPES","renderMediaStage","1148c82b19d9dddae781f4f76ebdd67d9093cdd088dd2618fdd5771dd9c4a5d9","generic-display",["renderMediaStage"]],
 ["APP_STREAM_TYPES","(anonymous)","8f76a7563a1d6b064e77e986758b4b5d6ecada89d5fd6a98c0086095635fa5b7","generic-display",["renderMediaStage"]],
 ["APP_STREAM_TYPES","(anonymous)","7093da0b0756b36a526a0bd7199b375246a1e91801c70ae0cf27e26b9542fa52","generic-display",["renderMediaStage"]],
 ["renderBrowserSurface","browseState","03cf188d530b027a3bbe656bc1c943ed105d81ae6d91113a67c2abdf69b7ff17","generic-display",["browseState"]],
 ["renderBrowserSurface","(anonymous)","6779fdbfc01beb739d692ba7e651538ab375ac26c61c0fa21af2cb6ba589326d","generic-display",["browseState"]]
];
// Exact combined controller only. tests/browsing-display.mjs isolates
// rendering and navigation from the actions the rendered controls invoke.
const displayReaders=[
 ['renderHome','renderDrawer','acef9304405157903fa6b1ffd33c70f4f84c2297c4df5ea1a0d6426692b44d03','generic-display',['renderDrawer']],
 ['renderHome','(anonymous)','935dc777917aefba245a484e97ca413cca939f1a24831c257ec03f43b6019c58','generic-display',['renderDrawer']],
 ['renderHome','(anonymous)','5951564890313f66bb445835097a79cb855c93a44d5858d2c542c60404dd5878','generic-display',['renderDrawer']],
 ['renderHome','g','aaef41fc7014766d344fdbd0d86727c9c08d3976651ce91fe2092bde393928eb','generic-display',['renderDrawer']],
 ['renderHome','(anonymous)','9997534c7ee6d759eb996b9c20b1d0bf20c8af2d693ce9a53408d139b583b9d0','generic-display',['renderDrawer']],
 ['renderHome','closeDrawer','1446420d2b34463938be10c1faf8e1aaa2724b0e7e8486ff4f633552b3794ca8','generic-display',['closeDrawer']],
 ['APP_STREAM_TYPES','syncMediaSession','076b37da7d7d08724febc04034c239b58a59da90bce56ef9e5b16afcabf84fb5','generic-display',['syncMediaSession']],
 ['APP_STREAM_TYPES','renderExplorer','29129a0435acd27b5cb29923b42470b5397aa1b621befc78809b76e5f998fa3f','generic-display',['renderExplorer']],
 ['APP_STREAM_TYPES','(anonymous)','6f1cf54e1f645ea5999e835813f2100673d2a31deea300025fb4cb39f2e1fc0d','generic-display',['renderExplorer']],
 ['APP_STREAM_TYPES','(anonymous)','0c8c63bb6fa3403663c8e86aa0f6e920de828303e70b73bec14b739088660dfd','generic-display',['renderExplorer']],
 ['APP_STREAM_TYPES','(anonymous)','bcfb67cddb8f3edfb72a167c575784a9a356c5ec7300cbeb090e64afc826b24a','generic-display',['renderExplorer']],
 ['APP_STREAM_TYPES','(anonymous)','4818a48bba042a01ebfbb7ec908efdac38684b5adbc7f739e7cc9ae9e6ffbc5c','generic-display',['renderExplorer']],
 ['APP_STREAM_TYPES','(anonymous)','23aad7c74cc4ebc1a680bbc35065c22eb03daa7e4d972dcd6e51e29b1db43903','generic-display',['renderExplorer']],
 ['APP_STREAM_TYPES','(anonymous)','71c1c0a044526b0f5be4805c6e3aed2f6af2b110192fec1f1358621eeb0b71cc','generic-display',['renderExplorer']],
 ['APP_STREAM_TYPES','extractUorUris','ac3ab0a4729ce0e46638d072148d689b4a59d347b3120365253b30e2fdaa32d5','generic-display',['extractUorUris']],
 ['APP_STREAM_TYPES','mkUorBtn','34362726e6bdaceff9666f3f2f6bd52fab44da57312b4dc0cf965cf1799cab42','generic-display',['mkUorBtn']],
 ['APP_STREAM_TYPES','browseVisit','bca773c8d1535851ff7086d02d309a8c0c062a5a178f4651f951ed96d00fc5ab','generic-display',['browseVisit']],
 ['APP_STREAM_TYPES','browseLinks','05302d1faed29958715346f33e91ca7221942ac46c19e3c6c6a5324144a37b16','generic-display',['browseLinks']],
 ['APP_STREAM_TYPES','(anonymous)','b89599f9a2b42c425a9b21e6c53169400313bb1864b6bdcf1069b99f3f5d0224','generic-display',['browseLinks']],
 ['APP_STREAM_TYPES','browseCards','1f933636d51731ccad23cf25be764606aa74f1175f125d5bd33422e5bfc46985','generic-display',['browseCards']],
];
// Measurement readers only. Source implementations and test sequencing stay open.
// Exact member locations, excluding the application operations in this object.
const sourceReaders=[
 ['browserSamples','written','44a4e6bcade9614d7bbdc193014af8ba6d41a7f531c82608f18ed9beac8d98e4','generic-host',['probeSources.written']],
 ['browserSamples','(anonymous)','a6d17915dec171486054ad6354e9f4a4d8a81fb2bf9535657bd78f1201315436','generic-host',['probeSources.written']],
 ['browserSamples','(anonymous)','52f4c1231656c0dc7cade9188d04377b7be53ae883eeb3e72dc6ca2103186cac','generic-host',['probeSources.written']],
 ['browserSamples','stored','bbb8edb35e1a7483acc8662f3ddb9b439b9da785a4eeb0688868975a66a932c5','generic-storage',['probeSources.stored']],
 ['browserSamples','graph','be68c3c5edf4886d005a417350b4708c0db2f16ef954605c145183c08ad5f017','generic-transport',['probeSources.graph']],
 ['browserSamples','read','84a6bce6a0e7827e04c5c4128ce40d5467db8222f4355687adfde67d00532dc7','generic-transport',['probeSources.read']],
 ['browserSamples','status','b70edf13735b8ea0c3b9570079027fb1c4db50eb9e0418888fa6193021b02a46','generic-transport',['probeSources.status']],
 ['browserSamples','answer','f71e956b35fe2b9e5d1e0cc19916516db39bd7e10d1ee16d9256b59d06831db0','generic-transport',['probeSources.answer']],
 ['browserSamples','reply','889188041957a0140a766f2ccba7d7382813e0fa80dfcfd498ee3019d98b4dd1','generic-transport',['probeSources.reply']],
 ['browserSamples','(anonymous)','c080bcec3682bfe7ed646b685e24b1616cf8d4fac84c5b1cdef04aed76c6ea36','generic-transport',['probeSources.reply']],
 ['browserSamples','state','6c6bc04fcfc99b9017ef0ef86c1c8f2be93a7ed0ee5b402176a958c4fbb4ab08','generic-interpreter',['probeSources.state']],
 ['browserSamples','setting','105450369f7783f9e80767de7282dd13b7ebf0671c18f4857a6d009f1d8b089c','generic-interpreter',['probeSources.setting']],
 ['browserSamples','model','192fc50c615f59e67f623f618538cbf1ae25f4b8292342a4f4a21b57aa9efba6','generic-interpreter',['probeSources.model']],
 ['browserSamples','style','487d0128c8a2bf746f5ebf809eec42eb3df0700bb33b4270761406c5e5b18a89','generic-host',['probeSources.style']],
 ['browserSamples','(anonymous)','2c8314723942be4839e59650530c6f958a7746fdcc795ea54e9935d8ef7e3286','generic-host',['probeSources.style']],
 ['browserSamples','offers','85233966cb5df2876a06114a300321ec7e14ccff4dc21900232f9f0552b7ee3a','generic-host',['probeSources.offers']],
 ['browserSamples','worker','52ebd7c1299fe7178737b5811bd65797745b96864dfb4f74b75fd2b346471da6','generic-host',['probeSources.worker']],
 ['browserSamples','attribute','d646525ffdb01bf67b57d347ab8471ce1b9b86555a264abd8ee4d560e0b7f086','generic-host',['probeSources.attribute']],
 ['browserSamples','present','64e00c9c8ce684c8443d74b8198f92226c04d0455a6d5ae5e8377e5663cb7b59','generic-host',['probeSources.present']],
 ['browserSamples','count','c378209d880f167835b8260f5eb7694c71d72789d3134e5d76eb463d86a3e095','generic-host',['probeSources.count']],
 ['browserSamples','each','ebe49dea2d58cbbd378646083d48ed0ca0ad58645d99bb0649baeecb8bf13f6d','generic-host',['probeSources.each']],
 ['browserSamples','(anonymous)','7ee0e71f59eeebfb3d561631533d96c0744121ee283d700e4532791365a49535','generic-host',['probeSources.each']],
 ['browserSamples','(anonymous)','8375494ce61b892d4cf1004d32a849909eaebe8a4cdbccb8f8be539ddfa642fa','generic-host',['probeSources.each']],
];
const probeReaders=[
 ['browserSamples','probePick','ba61095cb42b8672eb94289945b6434ecd57a4dd0f7bee1034d66f0b0073166f','generic-interpreter',['probePick']],
 ['browserSamples','(anonymous)','c9dfc26f7788a5ed3799270b5d14a409df40ad1863e51eccacd99ca553919b8e','generic-interpreter',['probePick']],
 ['browserSamples','probeFetch','986acea3c73576608f22fc0ae9c2f0d7cfbc462b41a97e4f15ab3fa826c9a9e2','generic-transport',['probeFetch']],
 ['browserSamples','probeGraph','8f987b550b3de69b866e80687eeb1bdc7fafe1550606dbda7211c3c5e4bb2a63','generic-transport',['probeGraph']],
 ['browserSamples','probePort','73e8c72c4df680ad627868ac1785abe302f79c39b84e5b707c0feea922ded304','generic-interpreter',['probePort']],
 ['browserSamples','e','1f75cdd057b39217253668e65bbd993ecf44dcc0004f0ac2d50947ca8ab63ac7','generic-interpreter',['probePort']],
 ['browserSamples','(anonymous)','97addef6ef6c700380e7baa806e9d9b0cfee16220d8235b1691e831a7bc405ca','generic-interpreter',['probePort']],
 ['browserSamples','(anonymous)','3ac34838f1c34e6d0ac70b694aee382a7c508235ecc407770a13f0340d1cea2e','generic-interpreter',['probePort']],
 ['browserSamples','browserSamples','0d7d478b361654ec529fce32eb39efc34d9b0a237292ef990214bed995b485dc','generic-interpreter',['browserSamples']],
 ['browserSamples','j','809f450c49c2bba7c1d5826562d60a9f9e72104d5818db75b80e242d3c38242d','generic-interpreter',['browserSamples']],
 ['browserSamples','probeProject','01823771159acc8a930c223a76369f1e05aaddd5fc64d27dc038d21279470aea','generic-interpreter',['probeProject']],
 ['browserSamples','g','b94eff1cb9f56f66a6b437593866c792af537e27fa1c4ea5b0e5ac75ad9b9821','generic-interpreter',['probeProject']],
 ['browserSamples','evaluateBrowserProbe','30169701cf09ceca62ffa251e8fc28b314beeb806301c70bb7891d804478f9fb','generic-interpreter',['evaluateBrowserProbe']],
 ['browserSamples','g','f514a97b8b25df058c6c7b2d11276fe5fb240c06a80556b89f48d52a2d47c1b4','generic-interpreter',['evaluateBrowserProbe']],
 ['browserSamples','(anonymous)','612a14f89a5da03e6394fdc42fc97ebac1d9d11abd16d16067c6b4591180cbfa','generic-interpreter',['evaluateBrowserProbe']],
];
// Earlier builds used the same names for different functions.
export const reviewedViewOwners=[...new Set(viewReaders.flatMap(row=>row[4]))];
export const reviewedSiteOwners=[...new Set([...sites,...accessSites,...browserSites,...edgeSites,...studioSites,...combinedSites,...browsingSites,...workerHelpers,...accountReaders,...displayReaders,...probeReaders].flatMap(row=>row[4]))];
// docs/evidence/routed-handoff.md covers only the two measured projections.
// Their complete bytes bind the model inputs and the code calling the adapters.
// The partition correction was tested separately with the projected
// successor rules. Its immediate predecessor failed signed staging.
export const reviewedSuccessorImages=Object.freeze([
 '91c8d15c1083d7d51454d4a52e81992be7278a6c820269e55419d6dbeabbe4d2',
 'd96a42f5adce09312cc5270389e938c03bc409909e652c2dd8a6a31c022d3548'
]);
const routedImages=new Set([
 '6af1e036a836ba6cbad1ec6377bcf47fd4da8a948703dba3fd55fe464e152be9',
 'dad17f6fd7b7310f7b06d372998f246dc63bc9b552a41cc4a459b5c1dd2c818f'
]);
// Independent replay in tests/composed-review.mjs. Keep this separate
// from reviewedSuccessorImages. The two transaction handlers changed and have
// a review of their own, tests/graph-operations-review.mjs.
export const reviewedEditorTransaction='263051a093f38553c5b80d1f3bb0e7d92a5f92b941faa404d9b2ff418b07b18e';
// Additional replay of unchanged owners and all relocation tests on the
// combined issuer and registration build. No classification of the edits.
// tests/browser-checks.mjs compares the full library outside browserSamples.
// Its five Testnet functions stay in the application inventory.
export const reviewedProbeImage='5f55d2cadc92914e50f63e0b39c9644c5beb0ff7c52db035aba2eaf121c5d757';
export const reviewedRegistration='d119b88375a4621b1b078d1a2154fb44acb9e9c80c495f823471eed1d3c90f56';
// The combined builds with the interaction, identity and account setup rules,
// and with the browsing rules. tests/composed-review.mjs --combined-paths and
// --browsing-paths compare their unchanged owners, and
// tests/effect-dispatch-review.mjs replays its dispatcher. Nothing else is approved.
const reviewedBrowsingImage='a31e6353237ac27ccd84557dc5b9f09c432d57f215bb8ca8fd305901b01459e7';
// tests/live-sites.mjs compares the complete owners on each image with
// 352aa7f3. No nested site is carried over from a changed owner.
const liveImages=new Set([
 '6651655412c6415b005da2f266ac75170c4c3470b65d19834bb4c4038c14afce',
 '51b916f5ff088727459c5dbd894c5101beff785de18512374b8657ff0be1637e'
]);
// The combined image with the preview response step, and with the self-test
// rules. Their serveGraphPreview is not the reviewed one either.
// tests/composed-review.mjs compares all declarations and the complete
// worker against the probe image. Changed account views remain unclassified.
const probeImages=new Set([
 'd9ba3c6fff5b801f009492400f43cf9b8ea8f0416109d1c65023471b6b1f3e2d',
 'b758f28b790325862095517dd5e28c0ed40b21789695fa9e3eefd6fcdf5cd708',
 '5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8',
 ...reviewedIssuerImages
]);
const responseImages=new Set([
 '515d805dd84e15a9c847812a1dc30bbca80bd7c26a8c1a9afe200f41d53b0e7e',
 ...probeImages
]);
export const reviewedRuleImages=Object.freeze([
 '352aa7f31b7ddfb61dbd8fbfa22680b70b646aa9e228a2c2a1080f0e8bf225c8',
 reviewedBrowsingImage,...liveImages,
 '6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be',
 ...responseImages
]);
// Only these images were compared in tests/queue-controls-review.mjs.
const queueImages=new Set([
 'd9ba3c6fff5b801f009492400f43cf9b8ea8f0416109d1c65023471b6b1f3e2d',
 '5a7c0e2347f3cb540e4d91df3c6a904fd968eb5748eb519ed5d0693ca9f9bba8',
 '6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be',
 '515d805dd84e15a9c847812a1dc30bbca80bd7c26a8c1a9afe200f41d53b0e7e',
 'b758f28b790325862095517dd5e28c0ed40b21789695fa9e3eefd6fcdf5cd708',
 ...reviewedIssuerImages
]);
// The image with the platform view and the live review steps. The three view
// functions are reviewed in tests/platform-review.mjs, --combined-live.
const platformImages=new Set(['6d0bb02f6d2795164f23f8d0693de3841fb9cb396d376e13c286bfc9d32cb0be',...responseImages]);
// tests/dispatcher-equivalence.mjs verifies the unchanged declarations and policies.
const dispatcherImages=new Set([reviewedEditorTransaction,reviewedRegistration,reviewedProbeImage,...reviewedRuleImages]);
export function reviewPrimitiveSites(bundle,path,rows,tree){
 return bindPrimitiveReview(bundle)(path,rows,tree);
}
// Independent drawer review on the combined browser, PR #8 comment
// 8011527568. The separate drawer-only fixture remains the original control.
// Independent review #8 issuecomment-8012104311. Only the two exact
// images with these six private protocol callbacks qualify here.
export const privateRowSites=[
 ['roleLabel','runPrivateRow','5dbeb2b209094a8eb3b37e8c1e987da762931df3ee7791ba8c6a1254ce537556','generic-transport',['runPrivateRow']],
 ['roleLabel','revokeSelectedAssistant','9b3837f5aef14b444a23bb018032ce220f475f37d219d30ab8e3f559b0e645e6','generic-interpreter',['revokeSelectedAssistant']],
 ['roleLabel','g','befc0c42b405335932e09f87188c5194962080dd203695d7844a1b3c948c4ebf','generic-host',['revokeSelectedAssistant']],
 ['roleLabel','(anonymous)','1a86daaa6f82eef7d33745dab28425dea71a63d4fdeee48907330063a46416f1','generic-host',['revokeSelectedAssistant']],
 ['roleLabel','(anonymous)','083442dc8dc3ae49fc0ba8bbdca611387ade5973c4623fbf573cf31529b1aabc','generic-host',['revokeSelectedAssistant']],
 ['roleLabel','o','cf48df881b000cabb60b1b4069e3ede6016bf7820242e5d0875679fba6b1e37a','generic-host',['revokeSelectedAssistant']],
];
// Independent review #8 issuecomment-8011834207. The enclosing worker
// may change, but these exact four callbacks and owners must still match.
export const workerPolicySites=[
 ['serveGraphPreview','serveGraphPreview','b6ca085e25401ae7339d0c31e154179fef7fe219313545fc486cdc5c7c135f68','generic-display',['serveGraphPreview']],
 ['serveGraphPreview','compareIsolated','c0fd7664d53a7f0252a5b203b6818164c8b17138e39d00187c81bac05af8248b','generic-interpreter',['compareIsolated']],
 ['serveGraphPreview','runWorkspaceFlow','8c322e882baf5cd2259a9456654797cae4254cd16d0535e65cb3a3a6b346a856','generic-interpreter',['runWorkspaceFlow']],
 ['serveGraphPreview','I','e216b45b022606a7c6a39168214c646ebd9596ca4dd9567a594997b45f3655ac','generic-encoding',['runWorkspaceFlow']]
];
export const combinedDrawerSites=[
 ['savePersonalPins','c7515367611fde46eb019a5035f54f4fab03dfebe32134e9b1d5b1844f63eb26','generic-storage',['savePersonalPins']],
 ['enter','674d057c7d7fa3b2da2286bd78137e7f585388a04cd644987495b74c27d14c8c','generic-host',['drawerRequest']],
 ['restore','8f9ca268a8b6a8e08819484b9d27b77d84c43963175f215579a6bc677e685a33','generic-storage',['drawerRequest']],
 ['session','324ef6652952a2a392e0a54b85c117bd700bfcf1275b740c2a31b8861c6430a0','generic-interpreter',['drawerRequest']],
 ['(anonymous)','dec7a076dec41531da7f2d40bd4b896e27d45dd09ecd541190941bf88e6de894','generic-host',['drawerRequest']],
 ['mergePersonalPrisms','3f248646ec8ef030f3e9a3f1e460f81499e5b19a2e5d75c689d7453a1e6655e8','generic-interpreter',['mergePersonalPrisms']],
 ['drawer','d6d0bedbf75e3ae324bcd9dbb5dc89c5f3c8a257b98ceb0b8641b62a894e61ce','generic-display',['mergePersonalPrisms']],
 ['syncPersonalPrismsIntoDrawer','e7fa316fece18378e4b0ed31de3e36ce4fa85306bb8ed2e530b5e73348066e4c','generic-transport',['syncPersonalPrismsIntoDrawer']],
 ['c','eb5dc162317d8ddbda612f4bd9d089a4e3ffb63473a5b9e91bcfc209fb96f5e5','generic-interpreter',['syncPersonalPrismsIntoDrawer']],
 ['openDrawer','93c6f40f0174b378a0c0fa6a1799909fb04e605f9f88d2e308274b3879d102d5','generic-display',['openDrawer']],
 ['(anonymous)','a1576428084463e93c61a3235395a0ce14039eb453d7c0d2609839b43eb59193','generic-display',['openDrawer']],
 ['browseSigner','82229a46a9a3285ed7e2fcb0b602f2417f0746e73ce53e481d56312962e2d1c6','generic-host',['browseSigner']],
 ['browseKey','3c7a3d4f697b76dc20d9b175d689e17481af34caccfb41cc884716ce8c906735','generic-host',['browseKey']],
 ['(anonymous)','c017e76eebb2be69290f3604363c86b8d095bcf67e66032c3ce36995ff00b761','generic-host',['browseKey']]
].map(site=>['renderHome',...site]);
// The later stream fix changes two methods on drawerRequest.
const retainedDrawerSites=combinedDrawerSites.filter(([,name])=>name!=='enter'&&name!=='session');

// Reviewed on the seven-model assembly only. The first two functions
// were rechecked in their new template owner. Keep the surrounding
// template, transaction ordering and profile fallback open.
export const combinedInteractionSites=[
 ['roleLabel','described','6705aacb87cc1853d80e4724d747357f652e5d4f72f98fcafef166392366a894','generic-interpreter',['selectOperationTemplate']],
 ['roleLabel','(anonymous)','3125fea41c4cc4ca74cdee35972b3ef7c281d92414b8abef3c521809f484d890','generic-host',['selectOperationTemplate']],
 ['roleLabel','runInteractionService','d3af3fc4b4113f08bda345de894806e24ce6fe5f7ccbc7dd0048bf0286535266','generic-interpreter',['runInteractionService']],
 ['roleLabel','readInteractionReceipt','7f20137f65b735be4503f0fce6f0d65d4407fe5f8252bcc617641eff2ace7832','generic-interpreter',['readInteractionReceipt']],
 ['roleLabel','custody.open','c9832d184f5a8d5fe03f29d9b7c393794cbc507cd9d7f86819b802b0fc476cf9','generic-host',['installInteractions']],
 ['roleLabel','graph.evaluate','bf0269d4ba91017f62f6d73154394f4372f3d0235c4da7dce33e33cc1d1f2b56','generic-host',['installInteractions']],
 ['roleLabel','value','cf12c248ee9a8a8192fad982aee423775ab267c68491334bb406a62197f08094','generic-interpreter',['installInteractions']]
];
const templateLookups=new Set(combinedInteractionSites.filter(s=>s[4][0]==='selectOperationTemplate').map(s=>s[2]));
const combinedInteractions=[
 ...reviewedInteractionHelpers.filter(s=>!templateLookups.has(s[2])),
 ...combinedInteractionSites
];

// Negative controls vary the callback rows hundreds of times on one image.
// Hold a private copy so later caller mutations cannot change its contents.
// Never accept a caller-supplied digest or cache by mutable object identity.
export function primitiveReviewSnapshot(bundle){
 return bindPrimitiveReview(JSON.parse(JSON.stringify(bundle)));
}
function bindPrimitiveReview(bundle){
 const hash=key=>createHash('sha256').update(bundle.assets[key]?.bodyText??'').digest('hex');
 const browser=hash('/manager-app.js'),edge=hash('/artifacts/edge-translator-shim.js');
 const digest=reviewedAs(createHash('sha256').update(JSON.stringify(bundle)).digest('hex'));
 return (path,rows,tree)=>matchPrimitiveSites(bundle,browser,edge,digest,path,rows,tree);
}
function matchPrimitiveSites(bundle,browser,edge,digest,path,rows,tree){
 const tested=selfTestImages.includes(digest);
 const chosen=sharedEditorImages.includes(digest)||digest===proposalEditorImage||digest===editorChoicesImage;
 const joined=chosen||digest===graphVersionImage||digest===privateRowsImage||digest===combinedEnrollmentImage||digest===streamSessionImage||digest===grantUiImage||sharedEditorImages.includes(digest)||digest===proposalEditorImage||digest===readbackContextImage||digest===decisionImage||digest===operationImage||digest===grantVersionImage||digest===grantPolicyImage||digest===sharedEnrollmentImage||digest===streamIssuanceImage||digest===issuerUiImage||digest===issuerFormsImage||digest===issuerExchangeImage||digest===interactionPolicyImage||digest===streamRetryImage;
 const enrollment=joined||digest===enrollmentImage;
 const setupModel=enrollment||digest===setupFlowsImage;
 const correctedStage=enrollment||digest===drawerPolicyImage||digest===stageTransitionImage;
 const cutover=enrollment||digest===cutoverImage;
 const signingModel=cutover||digest===signingFlowsImage||correctedStage||digest===stagePlanImage||digest===requestReviewImage||digest===projectionReviewImage||digest===workerReviewImage||digest===readerSigningImage||digest===namespacePageImage||setupModel;
 const mediaReader=cutover||digest===readerMediaImage||correctedStage||digest===stagePlanImage||digest===requestReviewImage||digest===projectionReviewImage||digest===workerReviewImage||digest===readerSigningImage||digest===namespacePageImage||setupModel;
 const composed=digest===reviewedEditorTransaction||digest===reviewedRegistration||digest===reviewedProbeImage||reviewedRuleImages.includes(digest);
 if(path==='/manager-app.js'&&(digest===graphVersionImage||digest===grantUiImage||sharedEditorImages.includes(digest)||digest===proposalEditorImage||digest===readbackContextImage||digest===decisionImage||digest===operationImage||digest===grantVersionImage))matchSites(rows,tree,versionSites);
 if(path==='/manager-app.js'&&(sharedEditorImages.includes(digest)||digest===streamIssuanceImage))matchSites(rows,tree,issuanceSites);
 if(path==='/manager-app.js'&&[operationImage,grantUiImage,decisionImage,readbackContextImage,...sharedEditorImages,proposalEditorImage].includes(digest))matchSites(rows,tree,sharedEditorImages.includes(digest)?operationSites.filter(s=>s[1]!=='checkOperations'):operationSites);
 if(path==='/manager-app.js'&&[decisionImage,readbackContextImage,proposalEditorImage,...sharedEditorImages].includes(digest)){
  if(sharedEditorImages.includes(digest))matchSites(rows,tree,sharedArtifactSites);
  matchSites(rows,tree,sharedEditorImages.includes(digest)?decisionSites.filter(s=>s[1]!=='releaseReview'):decisionSites);
 }
 if(path==='/artifacts/edge-translator-shim.js'&&[grantPolicyImage,grantVersionImage,operationImage,decisionImage,readbackContextImage,...sharedEditorImages,proposalEditorImage,grantUiImage].includes(digest))matchSites(rows,tree,grantSites);
 if(digest===grantUiImage||sharedEditorImages.includes(digest)||digest===proposalEditorImage||digest===readbackContextImage||digest===decisionImage||digest===operationImage||digest===grantVersionImage||digest===grantPolicyImage||digest===sharedEnrollmentImage||digest===streamIssuanceImage||digest===issuerUiImage||digest===issuerFormsImage||digest===issuerExchangeImage||digest===interactionPolicyImage){
   if(path==='/manager-app.js'){matchSites(rows,tree,sharedBrowserSites);matchSites(rows,tree,tested?selfTestRefreshSites:reviewedRefreshSites);matchSites(rows,tree,readbackPortSites);}
   if(path==='/manager-app.js'&&[readbackContextImage,...sharedEditorImages].includes(digest)){
    matchSites(rows,tree,[['recordAccountAction','readbackIs',readbackContext.consumer,'generic-interpreter',['readbackIs']]]);
   }
   if(path==='/artifacts/edge-translator-shim.js'){matchSites(rows,tree,sharedWorkerSites);matchSites(rows,tree,reviewedEntrySites);}
   if(path==='/artifacts/edge-translator-shim.js'&&recoveryPolicyImages.includes(digest)){
    matchSites(rows,tree,[['renderBootstrapAnchorHtml','renderBootstrapAnchorHtml',recoveryConsumer,'generic-display',['renderBootstrapAnchorHtml']]]);
   }
 }
 if(path==='/manager-app.js'&&(composed||digest==='9bea3a7a8d4649511762bc1c4c8df4518e9d71463a8c33a17127897ba6fe9773')){
   reviewEditor(rows,tree,chosen?5:setupModel?4:signingModel?3:policyImages.has(digest)?2:flowImages.has(digest)?1:0);
   if(chosen)matchSites(rows,tree,choiceSites);
 }
 if((digest===reviewedBrowsingImage||platformImages.has(digest))&&path==='/manager-app.js')matchSites(rows,tree,browsingSites);
 if(path==='/manager-app.js'&&readbackImages.has(digest)){
  // All other composition owners changed when the readback flows moved.
  const retained=cutover?compositionSites.filter(site=>site[4].every(owner=>['readbackIs','releaseReview'].includes(owner))):compositionSites;
  matchSites(rows,tree,[...readbackSites,...retained]);
  if(cutover)matchSites(rows,tree,reviewedReadbackFlows);
 }
 if(path==='/manager-app.js'&&mediaReader){
  // Drop the original transport wherever its body changed. Only exact
  // images with the replayed stage bodies receive the five replacement sites.
  const stage=cutover||correctedStage||digest===stagePlanImage?reviewedStageAdapters.filter(([,name])=>name!=='run'):reviewedStageAdapters;
  matchSites(rows,tree,[...readerNavigationSites,...readerOwnershipSites,...stage]);
  if(correctedStage)matchSites(rows,tree,reviewedTransitionSites);
  if(joined)matchSites(rows,tree,digest===grantUiImage||sharedEditorImages.includes(digest)||digest===proposalEditorImage||digest===readbackContextImage||digest===decisionImage||digest===operationImage||digest===grantVersionImage||digest===grantPolicyImage||digest===sharedEnrollmentImage||digest===streamIssuanceImage||digest===issuerUiImage||digest===issuerFormsImage||digest===issuerExchangeImage||digest===interactionPolicyImage||digest===streamRetryImage||digest===streamSessionImage?retainedDrawerSites:combinedDrawerSites);
 }
 if(path==='/manager-app.js'&&orderedImages.has(digest))matchSites(rows,tree,[...orderedSites,...readerDisplaySites]);
 if(path==='/manager-app.js'&&streamCollectionImages.has(digest))matchSites(rows,tree,reviewedStreamCollection);
 if(path==='/manager-app.js'&&routedStreamImages.has(digest))matchSites(rows,tree,routedStreamCollection);
 const live=liveImages.has(digest),rewritten=dispatchImages.has(digest)?dispatchHelpers.map(([name])=>name):[];
 if(reviewedRuleImages.includes(digest)){
   reviewIdentityReaders(path,rows,tree);
   if(path==='/artifacts/edge-translator-shim.js')matchSites(rows,tree,live||responseImages.has(digest)?workerHelpers.filter(site=>!site[4].includes('serveGraphPreview')):workerHelpers,rewritten);
 }
 const viewed=path==='/manager-app.js'&&platformImages.has(digest);
 if(path==='/manager-app.js'&&probeImages.has(digest))matchSites(rows,tree,[...probeReaders,...sourceReaders]);
 if(viewed)matchSites(rows,tree,[...accountReaders,...displayReaders]);
 if(path==='/manager-app.js'&&viewImages.has(digest))matchSites(rows,tree,mediaReader?viewReaders.filter(([,name])=>name!=='renderMediaStage'):viewReaders);
 if(composed){
   const inEdge=([entry])=>['ISSUER','runKernelRequest'].includes(entry);
   if(path==='/manager-app.js'){
     // The three earlier editor helpers were replaced. Two enclosing
     // functions also changed, even where a nested digest helper did not.
     const changed=new Set(['checkedGraphOperations','runCrossOsUserInteropCheck']);
     if(live)changed.add('releaseReview');
     if(readbackImages.has(digest))changed.add('checkPersonalStatement');
     matchSites(rows,tree,[
       ...browserSites.filter(([entry,,,,[owner]])=>entry!=='rebuildWorkspace'&&!changed.has(owner)),
       ...guardedSites,...combinedSites.filter(site=>!inEdge(site)&&site[4].every(owner=>!changed.has(owner)))
     ]);
     // The 17 older owners have the new stageParts from authority-text.
     reviewRoutedHandoff(rows,tree,false,true);
     reviewSigningAdapters(rows,tree,queueImages.has(digest));
     if(reviewedIssuerImages.includes(digest)){
       matchSites(rows,tree,reviewedAccountSetup,setupModel?[...setupAnew,...tested?testGone:[]]:[]);
       matchSites(rows,tree,reviewedAccountDisplay);
       if(digest===accountFlowImage||digest===combinedFlowsImage||mediaReader||digest===readerOwnerImage||digest===readerActionsImage||digest===readerResetImage||digest===readerSessionImage||digest===combinedPortsImage||digest===signingFlowsImage)matchSites(rows,tree,reviewedAccountFlows,
        cutover?['accountSync','accountRun']:[]);
       if(digest!=='61f5683c7290e5af58f4be12f48349d27bf629a158e266df8c5ca254473c1fec')matchSites(rows,tree,reviewedAccountTransport);
       matchSites(rows,tree,reviewedSigningHelpers,signingModel?[...signingAnew,...chosen?choiceGone:[]]:[]);
       if(signingModel)reviewSigningSites(rows,tree,reviewedSigningSites,[...setupModel?['deskRun']:[],...chosen?choiceAnew:[]]);
       if(setupModel)matchSites(rows,tree,reviewedSetupFlows,tested?['setupAct']:[]);
       if(tested)matchSites(rows,tree,selfTestSetupSites);
       if(cutover||setupModel||digest===requestReviewImage||digest===projectionReviewImage||digest===workerReviewImage||digest===readerSigningImage||correctedStage||digest===stagePlanImage||digest===namespacePageImage)reviewSigningSites(rows,tree,chosen?reviewedJointEditorSites.filter(([,owner])=>!choiceGone.includes(owner)):reviewedJointEditorSites,chosen?choiceAnew:[]);
       const dropped=[interactionPolicyImage,sharedInteractionsImage,...selfTestImages].includes(digest)?new Set(['6705aacb87cc1853d80e4724d747357f652e5d4f72f98fcafef166392366a894','3125fea41c4cc4ca74cdee35972b3ef7c281d92414b8abef3c521809f484d890','cf12c248ee9a8a8192fad982aee423775ab267c68491334bb406a62197f08094','c131f7e0a359211eea5dabd2e2917c8d9b53ac30679e4ef4c8299383304ddd96']):null;
       matchSites(rows,tree,joined?(dropped?combinedInteractions.filter(s=>!dropped.has(s[2])):combinedInteractions):reviewedInteractionHelpers);
       if(dropped){
        matchSites(rows,tree,interactionPolicySites);
        reviewInteractionCatches(rows,tree,bundle.assets[path].bodyText);
       }
       if(digest===privateRowsImage||digest===grantUiImage||sharedEditorImages.includes(digest)||digest===proposalEditorImage||digest===readbackContextImage||digest===decisionImage||digest===operationImage||digest===grantVersionImage||digest===grantPolicyImage||digest===sharedEnrollmentImage||digest===streamIssuanceImage||digest===issuerUiImage||digest===issuerFormsImage||digest===issuerExchangeImage||digest===interactionPolicyImage)matchSites(rows,tree,privateRowSites);
       matchSites(rows,tree,reviewedProbeHelpers,tested?[...testGone,...testAnew]:[]);
       if(tested)matchSites(rows,tree,selfTestProbeSites);
     }
     if(viewed)reviewPlatformView(rows,tree);
   }
   if(path==='/artifacts/edge-translator-shim.js'){
     const selected=[...edgeSites,...combinedSites.filter(inEdge),...callSites,...accessSites,
       ...directorySites,...(dispatcherImages.has(digest)?effectSites:[])];
     matchSites(rows,tree,live?selected.filter(site=>site[4].every(owner=>
       owner!=='serveGraphPreview'&&owner!=='runKernelRequest')):selected,rewritten);
     if(reviewedIssuerImages.includes(digest)){
       reviewIssuer(rows,tree,sharedFormsImages.includes(digest)||digest===grantUiImage||digest===issuerUiImage||digest===issuerFormsImage);
       if(sharedFormsImages.includes(digest)||digest===issuerFormsImage)matchSites(rows,tree,issuerFormSites);
       if(digest===issuerExchangeImage||sharedExchangeImages.includes(digest))matchSites(rows,tree,exchangeSites);
       // The unmodified escape closure was independently rechecked on
       // the recovery image. The enclosing renderer is still open.
       matchSites(rows,tree,reviewedDispatch,rewritten);
       if(joined||[workerReviewImage,projectionReviewImage,requestReviewImage].includes(digest))
        matchSites(rows,tree,workerPolicySites);
       matchSites(rows,tree,reviewedEdgeIdentity,rewritten);
       if(dispatchImages.has(digest))matchSites(rows,tree,reviewedDispatchSites);
     }
     reviewSelection(bundle,rows,tree);
   }
   return;
 }
 // Independent review #8 issuecomment-7978344881 also covers the
 // editable default. Pair each browser with only its own complete image.
 const approvedImage=new Map([
   ['429af85f9de656797ad3c0a7f2cd0faa1eb95d3b674224dece52977111e8559d','378ec355e89e3c733bc616e11cfff44bc0ecbb9e707fb81eee28e28298673408'],
   ['182a2cb4063d3675f11e5b0c6dddb4a8b7e3a3623c25c6f76d8a9521a7ada41e','cda5d6502ac2e4980410fe7c82489dbbd8a53d6d08344bcb6f11d575136aa99f']
 ]).get(browser);
 // The corrected peer image has a different worker. Keep its approval
 // separate from the earlier four. No approval for either intermediate.
 const corrected=browser==='fe19077d04e5b984702913be730ff3de7e82af62fa853d736e1da82426ed1a79'&&
   edge==='66e61d78fd8615c78c19d6746ba798183c330dcfad0b178aa07491621d08526f'&&
   digest==='760e202a5e771d90e69f9edaf839b7b3f66e96750ed856b47fb3395e01253a65';
 const routed=browser==='fe19077d04e5b984702913be730ff3de7e82af62fa853d736e1da82426ed1a79'&&
   edge==='a72cb0714d6e381e378f0ea241bd3610810efc762bd90f2c679c1dba35ae4239'&&
   routedImages.has(digest);
 const successor=browser==='640fc89d8098a7dbb9d41e007cd2de67d0036a28a8cd314a0e424069170f69ad'&&
   edge==='a72cb0714d6e381e378f0ea241bd3610810efc762bd90f2c679c1dba35ae4239'&&
   reviewedSuccessorImages.includes(digest);
 const authority=successor||routed||corrected||(edge==='5f4c655557655a266f0d4825e6ef7dbdaf593fcd5b2a45e6d48e7a180d4c6281'&&
   authorityImages.has(digest));
 const clock=approvedImage&&edge==='d0cbc5e88ae4469b384e0e625f1121f39b03483f1d9c1b3ba58759b70e2bf76e'&&
   digest===approvedImage;
 if(authority||clock){
   const inEdge=([entry])=>['ISSUER','runKernelRequest'].includes(entry);
   if(path==='/manager-app.js')matchSites(rows,tree,[...browserSites,...guardedSites,...combinedSites.filter(t=>!inEdge(t))]);
   if((routed||successor)&&path==='/manager-app.js')reviewRoutedHandoff(rows,tree,successor);
   if(path==='/artifacts/edge-translator-shim.js')matchSites(rows,tree,[...edgeSites,...combinedSites.filter(inEdge),...callSites,...(authority?accessSites:[])]);
   return;
 }
 if(path==='/manager-app.js'&&browser==='1503394acf8edd2305c11f6f11a7d0ca4166a40434e8b89b919f0e30c2944b92')
   matchSites(rows,tree,guardedSites);
 // #8 issuecomments 7974936873 and 7976502487 cover only these exact triples.
 const image=browser==='12e5e85720566ac57c6907b3781d950a59f0b1dc4bd22ffafdf9a1a4d0063b26'
   ?'4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc'
   :browser==='55d311e4e75ecc4c0c1a84141c50339758b7863807ce5b72ada38743545315c1'
   ?'b0e2a65d8d6ab21ed5f1e2c6f00c77568a9c1ff4595721bc15d9620f20b21547':null;
 if(image&&edge==='c59ad5032f0f307695a47fb189efb2665272498a265fd8c35f4b51c3b9c90350'&&
    digest===image){
   if(path==='/manager-app.js')matchSites(rows,tree,[...browserSites,...guardedSites]);
   if(path==='/artifacts/edge-translator-shim.js')matchSites(rows,tree,edgeSites);
   if(image==='b0e2a65d8d6ab21ed5f1e2c6f00c77568a9c1ff4595721bc15d9620f20b21547'&&(path==='/manager-app.js'||path==='/artifacts/edge-translator-shim.js'))
     matchSites(rows,tree,combinedSites.filter(([entry])=>(path==='/manager-app.js')!==['ISSUER','runKernelRequest'].includes(entry)));
   return;
 }
 if(!reviewedPairs.some(([b,e])=>b===browser&&e===edge))return;
 if(path==='/manager-app.js'){
   matchSites(rows,tree,browserSites);
   if(browser===reviewedPairs[0][0])matchSites(rows,tree,studioSites);
 }
 if(path==='/artifacts/edge-translator-shim.js')matchSites(rows,tree,edgeSites);
}
export function reviewHostSites(rows,tree,display,issuer){
 // The editable offline page changed the caller of esc, and the issuer's
 // editable texts changed both page scripts.
 matchSites(rows,tree,sites.filter(([entry])=>!(display?.offline&&entry==='renderBootstrapAnchorHtml')&&!(issuer?.pages&&entry==='ISSUER')));
}
function insideOwner(tree,owner,hits){
 let declarations;
 if(owner==='default')declarations=tree.body.filter(n=>n.type==='ExportDefaultDeclaration');
 else if(owner==='accounts.audienceEvent'){
   const member=(node,key)=>node?.type==='MemberExpression'&&!node.computed&&node.property.name===key;
   declarations=tree.body.filter(n=>{
     if(n.type!=='ExpressionStatement'||n.expression.type!=='CallExpression')return false;
     const {callee,arguments:args}=n.expression;
     return member(callee,'addEventListener')&&callee.object.name==='document'&&args.length===2&&
       member(args[0],'type')&&member(args[0].object,'audienceEvent')&&args[0].object.object.name==='accounts';
   }).map(n=>n.expression.arguments[1]);
 }else if(owner.startsWith('probeSources.')){
   const groups=tree.body.filter(n=>n.type==='VariableDeclaration'&&n.declarations[0].id.name==='probeSources');
   assert.equal(groups.length,1,'Missing probe sources');
   declarations=groups[0].declarations[0].init.properties.filter(p=>
     !p.computed&&'probeSources.'+p.key.name===owner);
 }else declarations=tree.body.map(n=>n.declaration??n).filter(n=>['oidcJson','drawerRequest'].includes(owner)
   ?n.type==='VariableDeclaration'&&n.declarations[0]?.id.name===owner
   :n.type===(owner==='DirectoryUnavailable'?'ClassDeclaration':'FunctionDeclaration')&&n.id.name===owner);
 assert.equal(declarations.length,1,'Missing host context '+owner);
 const {start,end}=declarations[0].loc;
 return hits.filter(c=>c.line>=start.line&&c.line<=end.line&&
   (c.line!==start.line||c.column>=start.column)&&(c.line!==end.line||c.column<end.column));
}
// matchHandoffHelpers checks the entire sequence, including the changed
// successor operations. Only these owners implement the reviewed
// interpreter and protocol adapters. Preserve the five more specific labels.
function reviewRoutedHandoff(rows,tree,successor,composed=false){
 const group=rows.find(r=>r.entry==='requireMatch');
 assert.equal(group.classification.category,'model-target');
 const owners=['requireMatch','isReceipt','handoffRule','reviewStep','measured',
   'checkPrivatePlan','joinBytes','resumePins','saveHandoff','loadHandoffFile',
   'reviewHandoff','sameBytes','displayHandoff','coversStandards',
   ...(successor||composed?['admittedReceipt','attachSuccessor']:[]),
   // Reviewed in docs/evidence/handoff-transaction.md, on the combined image.
   ...(composed?['checkedGraphOperations']:[]),
   'preparedStatement','checkedReviewStatement','stageParts'];
 const sites=owners.map(owner=>[owner,insideOwner(tree,owner,group.callbacks)]);
 const inventory=sites.map(([owner,hits])=>[owner,hits.map(c=>[c.name,c.sha256])]);
 assert.equal(createHash('sha256').update(JSON.stringify(inventory)).digest('hex'),
   composed?'82df108060ce5074f4ea27417093035f97eda46ced6d2b0443ae99478db7dd1a':
   successor?'f9efe8ebf15193edf8ebe21bba375eeb710be7830d49b6722f9dce2fb69d5315':
   '4bdce00b49a8eb39ace909facbb7bc9ac24081aae82b0a6591b6cac77bd7f9e2','Changed handoff inventory');
 for(const [owner,hits] of sites)for(const hit of hits){
   assert.equal(hit.kind,'library');
   if(hit.reviewed)assert.equal(hit.reviewed.owner,owner);
   else hit.reviewed={owner,category:'generic-interpreter'};
 }
}
// Only on the reviewed combined images. The v3 policy and ordered callback
// digests are pinned separately. Check the ownership of nested sites too.
function reviewSelection(bundle,rows,tree){
 const {runtime}=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 assert.equal(runtime.releaseSelection.type,'prism.release.selection.v3');
 matchReleaseHelpers(rows,tree,runtime);
 const groups={
   rekorPostJson:[
     ['rekorPostJson','generic-transport'],['rekorFetchSortedEntries','generic-transport'],
     ['verifyRekorEnvelope','generic-crypto'],['decodeKernelBundle','generic-encoding'],['verifyAndDecodeKernelEntry']
   ],
   DELEGATION_LEDGER_SUFFIX:[
     ['versionAllows'],['firstVerified'],['recordSigner','generic-encoding'],['statementFits'],
     ['resolveDelegatedOperatorKeys'],['resolveEdgeKernel'],['resolveChunkedAsset','generic-transport']
   ]
 };
 for(const [entry,owners] of Object.entries(groups)){
   const row=rows.find(r=>r.entry===entry);
   assert.equal(row.classification.category,'model-target');
   const located=owners.flatMap(([owner,category='generic-interpreter'])=>{
     const hits=insideOwner(tree,owner,row.callbacks);
     assert.equal(hits[0]?.name,owner);
     for(const hit of hits){
       assert.ok(hit.kind==='library'&&!hit.reviewed);
       hit.reviewed={owner,category};
     }
     return hits;
   });
   assert.deepEqual(located,row.callbacks,'Moved release helper in '+entry);
 }
}
// The rule, alphabet and address readers are shared on the measured
// image. No account lifecycle, request order or signature decision here.
function reviewIdentityReaders(path,rows,tree){
 const edge=path==='/artifacts/edge-translator-shim.js';
 if(!edge&&path!=='/manager-app.js')return;
 const group=rows.find(r=>r.entry===(edge?'INTEROP':'runCrossOsUserInteropCheck'));
 assert.equal(group.classification.category,'model-target');
 const names=[edge?'exchangeFacts':'identityFacts','spelled','peerAddress','elsewhere'];
 const sites=names.map(owner=>[owner,insideOwner(tree,owner,group.callbacks)]);
 const inventory=sites.map(([owner,hits])=>[owner,hits.map(c=>[c.name,c.sha256])]);
 assert.equal(createHash('sha256').update(JSON.stringify(inventory)).digest('hex'),
   edge?'d032db1ca772a1658797aee0b0de74bb8a7d6ef8106339998a33503bf5a1cfc9':
   '2215913238d17370037a6ddaec034e70883e956b1fa08fccc34f7827e268a7b9','Changed identity reader inventory');
 for(const [owner,hits] of sites){
   assert.equal(hits[0]?.name,owner);
   for(const hit of hits){
     assert.ok(hit.kind==='library'&&!hit.reviewed);
     hit.reviewed={owner,category:'generic-interpreter'};
   }
 }
}
// Review in tests/signing-adapter-review.mjs. Only the shared rule,
// display and transport adapters. Custody, selection, workflow order
// and the choice of which action to sign remain application decisions.
function reviewSigningAdapters(rows,tree,queue){
 const group=rows.find(r=>r.entry==='ensureLocalCustodyKey');
 assert.equal(group.classification.category,'model-target');
 const sites=[
   ['journeyIs','generic-interpreter'],['journeyStep','generic-interpreter'],
   ['journeyText','generic-display'],['journeyView','generic-display'],['journeyStatus','generic-display'],
   ['journeyAsk','generic-transport'],['journeyWrite','generic-transport'],['signedEnvelope','generic-crypto'],
   ['draftOptions','generic-transport'],['waitForCausalWrite','generic-transport'],
   // Pagination and numeric version comparison only. Which proposals qualify
   // and which row can be signed stay with the application.
   ...queue?[['proposalPage','generic-display'],['cmpSemver','generic-display']]:[]
 ].map(([owner,category])=>[owner,insideOwner(tree,owner,group.callbacks),category]);
 const inventory=sites.map(([owner,hits])=>[owner,hits.map(c=>[c.name,c.sha256])]);
 assert.equal(createHash('sha256').update(JSON.stringify(inventory)).digest('hex'),
   queue?'edbc93a386b78d84f7bbdbecf0629d6b622bd64dfc38586b32675129791dd996':
   '85ff550d84d0e299f3f33894a1234a3a94cf6ca94bca161afeebfd549d3e69e9','Changed signing adapter inventory');
 for(const [owner,hits,category] of sites){
   assert.equal(hits[0]?.name,owner);
   for(const hit of hits){
     assert.ok(hit.kind==='library'&&!hit.reviewed);
     hit.reviewed={owner,category};
   }
 }
}
// Every request, text, layout, binding and condition of these three functions
// comes from the platform model. The five field parsers keep their own label.
function reviewPlatformView(rows,tree){
 const group=rows.find(r=>r.entry==='loadPlatformData');
 assert.equal(group.classification.category,'model-target');
 const sites=['loadPlatformData','loadSchemaStudio','renderStudioFields'].map(owner=>[owner,insideOwner(tree,owner,group.callbacks)]);
 const inventory=sites.map(([owner,hits])=>[owner,hits.map(c=>[c.name,c.sha256])]);
 assert.equal(createHash('sha256').update(JSON.stringify(inventory)).digest('hex'),
   'f442bf0fc571e64b9eda9c2f4fe8e1a2a771747b6f7a3e42a203fcd992cb66e0','Changed platform view inventory');
 assert.deepEqual(sites.flatMap(([,hits])=>hits),group.callbacks,'Moved platform view');
 for(const [owner,hits] of sites)for(const hit of hits){
   assert.equal(hit.kind,'library');
   if(hit.reviewed)assert.ok(hit.reviewed.owner===owner&&hit.reviewed.category==='generic-json');
   else hit.reviewed={owner,category:'generic-interpreter'};
 }
}
// tests/issuer-browser-review.mjs checks both callers on the exact same
// worker. Keep application decisions in both page scripts unclassified.
const pageSites=[
 ...sites.filter(([entry])=>entry==='ISSUER'),
 ['ISSUER','onupgradeneeded','41793d5015bd068f0e2439880f07a51b319a14bac1b9e1d887a387698862eacb','generic-storage',['browserConsent','runConsentDialog']],
 ['ISSUER','issuerText','dfb5787e3c693e07af7675d5cacc33f022edf46fd6f26ef4448fc2a0c2a6b394','generic-display',['issuerText']],
 ['ISSUER','(anonymous)','6092ee9104e7a867a0a68d7f46f77862d5860d66fa57117a96f7efec30ae355d','generic-display',['issuerText']],
 ['ISSUER','issuerKeys','a18a7847f4551aa4960e2cf69c527f9df0ef6d0a79345735a01ede3dc98709de','generic-crypto',['issuerKeys']],
 ['ISSUER','(anonymous)','126557575f4cc2b170dec67bc81655a75d854bbffe2db9b2a4ede215983af5d9','generic-crypto',['issuerKeys']]
];
// Four functions of the issuer that apply its request rules, check a token and
// seal a grant. authority-hosts.mjs pins their bodies. See tests/issuer-review.mjs.
function reviewIssuer(rows,tree,uiModel=false){
 matchSites(rows,tree,uiModel?pageSites.filter(site=>site[1]!=='sign'):pageSites);
 const group=rows.find(r=>r.entry==='ISSUER');
 assert.equal(group.classification.category,'model-target');
 let total=0;
 for(const [owner] of reviewedIssuerFunctions){
   const hits=insideOwner(tree,owner,group.callbacks);
   assert.equal(hits[0]?.name,owner);
   for(const hit of hits){
     assert.ok(hit.kind==='library'&&!hit.reviewed);
     hit.reviewed={owner,category:owner==='finishGrant'?'generic-crypto':'generic-interpreter'};total++;
   }
 }
 assert.equal(total,9);
}
function reviewEditor(rows,tree,step){
 const group=rows.find(r=>r.entry==='rebuildWorkspace');
 assert.equal(group.library,[93,flowHelpers.length,policyHelpers.length,signingEditor.length,setupEditor.length,choiceEditor.length][step]);
 assert.equal(group.classification.category,'model-target');
 const categories={
   'generic-interpreter':['executeMachine','checkTransitions','deskStep','deskText','deskReport','deskWays','deskCall','deskRefusal'],
   'generic-display':['showWorkspaceGraph','drawMachine','machineField','deskLabel','deskShow','deskLayout','nextLabel','targetName','serviceField','selectedFields','showContract']
 };
 for(const [category,owners] of Object.entries(categories))for(const owner of owners){
   // The flows build each request, so no function is left for that.
   if(step&&owner==='deskCall')continue;
   // These two were written anew after their review.
   if(step>1&&['deskShow','selectedFields'].includes(owner))continue;
   const hits=insideOwner(tree,owner,group.callbacks);
   assert.equal(hits[0]?.name,owner);
   for(const hit of hits){
     assert.ok(hit.kind==='library'&&!hit.reviewed);
     hit.reviewed={owner,category};
   }
 }
 assert.equal(group.callbacks.filter(c=>c.reviewed).length,[36,35,32,32,32,32][step]);
}
// A changed function keeps the reviews of the callbacks inside it.
function reviewSigningSites(rows,tree,sites,changed=[]){
 for(const [entry,owner,name,sha256,category,count] of sites){
   if(name===owner&&changed.includes(owner))continue;
   const group=rows.find(row=>row.entry===entry);
   assert.equal(group.classification.category,'model-target');
   const candidates=group.callbacks.filter(c=>c.name===name&&c.sha256===sha256);
   const hits=insideOwner(tree,owner,candidates);
   assert.equal(hits.length,count,'Changed or moved signing site '+owner+' '+name);
   for(const hit of hits){
     assert.ok(hit.kind==='library'&&!hit.reviewed,'Unexpected signing site '+owner);
     hit.reviewed={owner,category};
   }
 }
}
function matchSites(rows,tree,selected,rewritten=[]){
 for(const [entry,name,sha256,category,all] of selected){
   // A function that was written anew keeps none of its reviews.
   const owners=all.filter(owner=>!rewritten.includes(owner));if(!owners.length)continue;
   const group=rows.find(row=>row.entry===entry);
   assert.equal(group.classification.category,'model-target');
   const outside=rewritten.length?new Set(rewritten.filter(owner=>tree.body.some(n=>(n.declaration??n).id?.name===owner)).flatMap(owner=>insideOwner(tree,owner,group.callbacks))):undefined;
   const hits=group.callbacks.filter(c=>c.sha256===sha256&&!outside?.has(c));
   assert.equal(hits.length,owners.length,'Unreviewed host helper '+entry+' '+name);
   for(const owner of owners){
     const local=insideOwner(tree,owner,hits);
     assert.equal(local.length,1,'Moved host helper '+owner+' '+name);
     const [hit]=local;
     assert.ok(hit.kind==='library'&&hit.name===name&&!hit.reviewed,'Invalid host site '+name);
     hit.reviewed={owner,category};
   }
 }
}

// Keep original boundary rows intact. Split out only reviewed callbacks
// when computing per-category totals and displaying outstanding work.
export function decisionRows(rows){
 return rows.flatMap(row=>{
   const approved=new Map(),remaining=[];
   for(const c of row.callbacks){
     if(!c.reviewed){remaining.push(c);continue}
     assert.equal(c.kind,'library','Only library callbacks can be reviewed as host sites');
     const {category}=c.reviewed;
     if(!approved.has(category))approved.set(category,[]);
     approved.get(category).push(c);
   }
   if(!approved.size)return [row];
   const count=row.callbacks.length-remaining.length;
   // Once all application code moves into models, only reviewed host
   // sites may remain. Keep the model row and conserve both kinds.
   assert.equal(remaining.filter(c=>c.kind==='library').length,row.library-count);
   assert.equal(remaining.filter(c=>c.kind==='mixed').length,row.mixed);
   assert.equal(row.callbacks.length,row.library+row.mixed);
   return [{...row,callbacks:remaining,library:row.library-count},
     ...Array.from(approved,([category,callbacks])=>({
       entry:row.entry,role:row.role,library:callbacks.length,mixed:0,model:0,callbacks,
       classification:{category,moveTo:null,note:'individually reviewed host sites'}
     }))];
 });
}
