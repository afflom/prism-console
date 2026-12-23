import {choicePageHelpers} from './editor-choices.mjs';
// The in-page self-test, account setup and the custody key once what their
// reviews kept open is in the source model. See docs/evidence/self-test.md.
export const selfTestImage='95551bbd65b55fc8bbce0cdcdebcbb9c048309921cb31981f32e039fda597669';
export const probes={rules:'c5a44ba78f2ebf7d42eca90ffb928eec5c18006b4d02e0f95932c3c11218ab6e',compiled:'b4736c9a80cf0e83ef0c5e7b4ff2865df0cb2868bec3878a2fa2f0ddb40abb50'},setup={rules:'d780b27251865875a4284413eaa3714f78ffeb5b4acde2579c8ef76920b87646',compiled:'9e7b57f532efa68a70ed6e0082616ac50b9f02f1a00ca9e8e4bfae116882f4a5'},signing={rules:'b7c94105e780f7678c655a33630cf51dec949748d3e3a8be75eb61e9dcd57764',compiled:'9db3a55b24a2c5786ac93cb4f2e5dd38d3efd05f150c929c0d6045df6107ef7d'};
// Functions that are gone. Their decisions are flows and rules now.
export const removed=['setupEnvelope','intentFaults','applyIntentFaults'];
// Functions that were written anew. They keep no earlier review.
export const rewritten=['setupAct','runInPrismTestnet'];
// Exact bodies. They stay counted until someone other than the author reviews
// them: the self-test, account setup, and the list of private Prisms.
export const probeHelpers=[
 ['probePick','ba61095cb42b8672eb94289945b6434ecd57a4dd0f7bee1034d66f0b0073166f'],
 ['probeFetch','986acea3c73576608f22fc0ae9c2f0d7cfbc462b41a97e4f15ab3fa826c9a9e2'],
 ['probeGraph','8f987b550b3de69b866e80687eeb1bdc7fafe1550606dbda7211c3c5e4bb2a63'],
 ['probeSources','11b8d397efc3d64135b3f80affaa63ca4f9c6d167f7133d8dfb073121cc1783b'],
 ['probePort','73e8c72c4df680ad627868ac1785abe302f79c39b84e5b707c0feea922ded304'],
 ['browserSamples','0d7d478b361654ec529fce32eb39efc34d9b0a237292ef990214bed995b485dc'],
 ['probeProject','01823771159acc8a930c223a76369f1e05aaddd5fc64d27dc038d21279470aea'],
 ['evaluateBrowserProbe','30169701cf09ceca62ffa251e8fc28b314beeb806301c70bb7891d804478f9fb'],
 ['setupPlace','11c79db1623b9144ff5fe7f30ffedeb5548b837299705974a7d84dcdbd38f2cc'],
 ['probeValue','49b20b24f8654eaf5637b760d1d56339d656b63f88d2c480fd213488257849a9'],
 ['probeAct','4d9c9531c6505c2fd3ddeec6bd39806f6d1c6db48a31e3e0be452744378d1ab3'],
 ['runInPrismTestnet','c1f7503b4827abc02917964257a5fe9288a8e390fe463d297c8328fbbedfb52b']
];
export const setupHelpers=[
 ['runCrossOsUserInteropCheck','f066c93160d3cfbed73bfc8bddda3170dab09105ec36b40eff7f831ea0998a06'],
 ['setupValue','be57dfd356ac0be78c5787497c52c9aef6d325d9204f477095c357ff03eb4067'],
 ['setupAct','f82c476b31e8adbb360b0b64515a100d6dcb6fa98676f4e1fefee646edcf7eb5'],
 ['setupIs','580f7d8dbff99b8bb97f20383abdbbf140bd85cd8d187dd33a52ea1a90c8fec0'],
 ['setupText','b2ae0fc16f66709f76442bfd2c6d81ebcb9413d2274845e3bb319d06b77d1281'],
 ['setupStep','d5e489a404a1929b0d06a0f8508cc38d9e398ed7322e0ca68445dadf1fa65604'],
 ['setupOwner','80a8356d61c7273ff867a7433fc48476606f6393d123c729945361f0ecbd8b20'],
 ['setupProviders','aed8523719d2c257c11f6b1314c8eb89eac4a064ff257884bdd0bd68e00e33c4'],
 ['normalizeHandleLocal','0474927f4b7c0c988f69f667547f0e9cd053cc3c023b3ccdb3a98b427b1dc46e'],
 ['isValidHandleLocal','a81124d96e012a15ffe6e376ff7f9ec7f4fe82f24da3e98b6b7465f633bcc2f4'],
 ['progressMatches','8f14004beba5cd4f6c48d38048d8b5c06ccebee05e6d047635ec0d48670d53fe'],
 ['renderAccountProgress','091a1285e5ed582709bc1c019fe825cdf9877c6c2d8b76e77f84b1f59efccca1'],
 ['accountProgressReceipt','295d302f10e47b93f12b20584a685ed6a840dac62c55fbfc732e77d22dffc1e1'],
 ['checkHandleLive','573bbcf46b8b9c704d96b32554b84e71b25b94649e430d4b90fa837fe5bb0250'],
 ['hydrateUserAccountFromRekor','d75732f19429bbf2560f6b83f913102742550c0e1aa2b84a21f0295ce7fe00b5'],
 ['enrollNewUserAccount','0a9ad10c63348c88e0bfd53c99505c60531a606543c5a164dff89a977b2d29c4'],
 ['copyTextWithFeedback','ce8665244eb6c1bf9c93bbef389ebbd9783fd6e68f3c2d03b72a5f594d37e335'],
 ['decodeJwtPayloadUnsafe','d23900b253513e7d33b31029c62a6e496f3c7407e570f4634a76959ca0868554'],
 ['getOidcLinkNonce','71f1f9765b2fe1e770d009f198a76b8ade6a93385c5639f958c151e90c34ce60'],
 ['commitAccountUpdate','2e1936c3349305f934a826d6e72f026ec2a85aba21f08e35c9b306ad38919775'],
 ['linkOidcIdentity','6f4fffa788b912bb6bb4cdafb2071888838afba2bc05d598eec3c697f15d8f73'],
 ['toggleOnboardingSkip','d467474adb8e6c6f249b42998cee149c98e9b27b5e035e5b326d5fa4b106fc25'],
 ['setupPlace','11c79db1623b9144ff5fe7f30ffedeb5548b837299705974a7d84dcdbd38f2cc']
];
export const personalList='f2adc05b04e7ae431d9433cba23f6bd61c8f3b7b553ac83c4281ced59eefa458';
// With the callback in it that hands on what the model counts as no key.
const noKey=['9717c1301c84862d2db159e5e204ad5520dc342de5ae8595036d79b29bf0f50c','cb9826d2791e545181eaf6ea25d178ee2e2d4edc3b320430f103b81310f88cac'];
export const testPageHelpers=choicePageHelpers.map(([name,pin])=>[name,name==='refreshPersonalNamespacePrisms'?personalList:pin===noKey[0]?noKey[1]:pin]);
