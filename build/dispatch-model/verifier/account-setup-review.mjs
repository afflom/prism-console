// Independent host-site & policy-boundary review of runCrossOsUserInteropCheck
// (45 open callbacks on e78f20a3, authored by handoff-model in verifier/account-setup.mjs).
// Clears 15 strictly model-/caller-driven shared adapters (449 -> 434 open on e78f20a3)
// and keeps 30 policy-deciding/workflow callbacks open.
//   [entry, name, sha256, category, [enclosingOwner]]
export const reviewedAccountSetup=Object.freeze([
 ['runCrossOsUserInteropCheck','setupIs','580f7d8dbff99b8bb97f20383abdbbf140bd85cd8d187dd33a52ea1a90c8fec0','generic-interpreter',['setupIs']],
 ['runCrossOsUserInteropCheck','setupText','b2ae0fc16f66709f76442bfd2c6d81ebcb9413d2274845e3bb319d06b77d1281','generic-display',['setupText']],
 ['runCrossOsUserInteropCheck','setupStep','d5e489a404a1929b0d06a0f8508cc38d9e398ed7322e0ca68445dadf1fa65604','generic-interpreter',['setupStep']],
 ['runCrossOsUserInteropCheck','setupOwner','80a8356d61c7273ff867a7433fc48476606f6393d123c729945361f0ecbd8b20','generic-host',['setupOwner']],
 ['runCrossOsUserInteropCheck','setupEnvelope','1f5945695f699fcee1715c916035e44e82833e968aa561dfd7fd45ef789c3ffd','generic-encoding',['setupEnvelope']],
 ['runCrossOsUserInteropCheck','setupProviders','aed8523719d2c257c11f6b1314c8eb89eac4a064ff257884bdd0bd68e00e33c4','generic-display',['setupProviders']],
 ['runCrossOsUserInteropCheck','(anonymous)','66482ce9036f332fe6ba4b8cc1dafafb72c1535111fad7a5eef7a24ade5a0206','generic-display',['setupProviders']],
 ['runCrossOsUserInteropCheck','normalizeHandleLocal','0474927f4b7c0c988f69f667547f0e9cd053cc3c023b3ccdb3a98b427b1dc46e','generic-encoding',['normalizeHandleLocal']],
 ['runCrossOsUserInteropCheck','isValidHandleLocal','a81124d96e012a15ffe6e376ff7f9ec7f4fe82f24da3e98b6b7465f633bcc2f4','generic-interpreter',['isValidHandleLocal']],
 ['runCrossOsUserInteropCheck','progressMatches','8f14004beba5cd4f6c48d38048d8b5c06ccebee05e6d047635ec0d48670d53fe','generic-interpreter',['progressMatches']],
 ['runCrossOsUserInteropCheck','copyTextWithFeedback','ce8665244eb6c1bf9c93bbef389ebbd9783fd6e68f3c2d03b72a5f594d37e335','generic-host',['copyTextWithFeedback']],
 ['runCrossOsUserInteropCheck','decodeJwtPayloadUnsafe','d23900b253513e7d33b31029c62a6e496f3c7407e570f4634a76959ca0868554','generic-encoding',['decodeJwtPayloadUnsafe']],
 ['runCrossOsUserInteropCheck','(anonymous)','1a0bc77dbfaddca7a817fba05df8f703aedf18fd2d5ecf6d6d3d3119446327e2','generic-crypto',['runCrossOsUserInteropCheck']],
 ['runCrossOsUserInteropCheck','c','e42fc894da707870473536c8bf733b596c2696c56cf5c8d429e196cac93a1697','generic-encoding',['identityReceipt']],
 ['runCrossOsUserInteropCheck','(anonymous)','990e23c9f9c2789096afc72ef27153592ab46a762b32612a2d0c9dc14981483e','generic-host',['identityReceipt']],
]);

// Exact 30 callbacks in runCrossOsUserInteropCheck kept open (inventory order).
export const openAccountSetup=Object.freeze([
 ['runCrossOsUserInteropCheck','runCrossOsUserInteropCheck','6e356a0d61ff55678084f06230b6940d428a67936171b1d3543c65a6622616c8'],
 ['runCrossOsUserInteropCheck','(anonymous)','0282cca06bc4099c8b0beba16ac4414c362d94c579a09701e951d95a9347d9b8'],
 ['runCrossOsUserInteropCheck','(anonymous)','9717c1301c84862d2db159e5e204ad5520dc342de5ae8595036d79b29bf0f50c'],
 ['runCrossOsUserInteropCheck','(anonymous)','9717c1301c84862d2db159e5e204ad5520dc342de5ae8595036d79b29bf0f50c'],
 ['runCrossOsUserInteropCheck','(anonymous)','9717c1301c84862d2db159e5e204ad5520dc342de5ae8595036d79b29bf0f50c'],
 ['runCrossOsUserInteropCheck','(anonymous)','b9bcb8dc85a4e6c0b33ff04e91cade787ababb9d6a8eeb42e7bc7853476cf439'],
 ['runCrossOsUserInteropCheck','identityReceipt','f86197b7c6c04c8fe386598737d7f9e9fec40f6ff3bc130707819ce0774a1e4c'],
 ['runCrossOsUserInteropCheck','(anonymous)','8732038ab7765be191b739fcd348166f54329f1b6a2c24a36a803dad0d511be1'],
 ['runCrossOsUserInteropCheck','renderAccountProgress','f22db02727088ac5a57976be90ffb5355c32ffdf6b2947fd3211911d488ca4b6'],
 ['runCrossOsUserInteropCheck','(anonymous)','cc67ea41c7ea99c59504f226512095b45357c59e5e6251d598c745cdc27434de'],
 ['runCrossOsUserInteropCheck','accountProgressReceipt','900a31343041190e810cd6515c203eb62de917162b2220e1815e61a658765429'],
 ['runCrossOsUserInteropCheck','checkHandleLive','8295f792958b6d61e37de9eed92b0890466368f6ccf05f2f754e6c86a869c92e'],
 ['runCrossOsUserInteropCheck','hydrateUserAccountFromRekor','c28eae3783312af22391a2b6df2ddbe3c0bcd0325a0abf513c0c654997e9c711'],
 ['runCrossOsUserInteropCheck','g','3977fbbb1c27e2396ed7df1d2dce1b77d4b15bd29354515901e13e323e4381bf'],
 ['runCrossOsUserInteropCheck','(anonymous)','b0df57601ebc2591687be290a8d713d84dd8690a8858b8ceed9d11bf5ed12dd9'],
 ['runCrossOsUserInteropCheck','(anonymous)','f6e07fed2c9b30c06ea13120926f11faddb943c8e7ec8778792b9b16aee86dad'],
 ['runCrossOsUserInteropCheck','(anonymous)','d3aed80b9f59e2bd2e7d51e35a1269c525c914088d1e151b62cc15be54631564'],
 ['runCrossOsUserInteropCheck','(anonymous)','85fd6bf4b596b139cea6511dd12bc012b444dfc954ddd579ec084b7635bbf205'],
 ['runCrossOsUserInteropCheck','enrollNewUserAccount','341685d97b1abd43bdfafa36d9e9e67d9a41802682c6de69083761d35ddc1fb6'],
 ['runCrossOsUserInteropCheck','getOidcLinkNonce','67d05ddfd910eb8b93ca228cb4673420fdfb1e10a58338554f580ceb3210b047'],
 ['runCrossOsUserInteropCheck','commitAccountUpdate','807c95529bce0260919207edd7747e4411d51d2f4f58a55c31ff9a26b73e8c11'],
 ['runCrossOsUserInteropCheck','c','54b3edf1d53f5768fa9a35421199d0665024c39726b4f4845ddb2f00020b9d6f'],
 ['runCrossOsUserInteropCheck','(anonymous)','2aa54b645fd9b1d834c3888a659044f0485626fb45b163f1afdf178341442be9'],
 ['runCrossOsUserInteropCheck','linkOidcIdentity','ba655e5723de2ccd493fa8fd3a055bd5cef73514965becc08153b475c36c1f44'],
 ['runCrossOsUserInteropCheck','k','9fb1a1c4d04c11392166d44ffbdb822b01041d32e19d48ca82769e43873af55a'],
 ['runCrossOsUserInteropCheck','(anonymous)','321f4f52fc09cc6e5f8e3289d43cda187b3cc93dc7f78b5291aec538a4581cf5'],
 ['runCrossOsUserInteropCheck','l','bf028eeb6810c5b57d9433e4e05eac87bf2f52cfbef87ba33a41c5cdfc19e34e'],
 ['runCrossOsUserInteropCheck','(anonymous)','3d0106b8e7d043815a37e3039887433b39e02e5e17d3290ea40e53e237c6cd22'],
 ['runCrossOsUserInteropCheck','(anonymous)','5108832b101f6141fac997b1427367372fc881185a3ef18737d5b4446f41c2d6'],
 ['runCrossOsUserInteropCheck','toggleOnboardingSkip','25f7b9728bf9a7a856c62ef7dd87510efa70a252232ab5f9cf1f70aa125fce97'],
]);
