// Independent host-site & policy-boundary review of delegationResults
// (51 open callbacks on e78f20a3). Clears 22 strictly model-/caller-driven
// display, host, and transport adapters (434 -> 412 open on e78f20a3) and keeps
// 29 account-action, credential, and delegation policy callbacks open.
//   [entry, name, sha256, category, [enclosingOwner]]
export const reviewedAccountDisplay=Object.freeze([
 ['delegationResults','accountRole','c0c1f10ac959e0280a619171c8fcf660ffdfb07b914eb0634a2a0f0de6a8dfff','generic-display',['accountRole']],
 ['delegationResults','accountLocked','2b1119087ca2bfd55f48847c8c03b233ec8b70831efa1154a0ad5fbe2d8d4004','generic-host',['accountLocked']],
 ['delegationResults','linkedRows','55d053830a0873371ad9d2b3c00ea1cf927cb7400ea23b8f4791ba00f33aaa18','generic-display',['linkedRows']],
 ['delegationResults','(anonymous)','93f9b400eedf6b0cf51028490ea712c67a303bfe2663036eb4a7bcc03da5dbef','generic-display',['linkedRows']],
 ['delegationResults','setOnboardingStep','4a0280909d644b85ad989853f2fc80b3fb4941d5198150036f8e2300039af90b','generic-display',['setOnboardingStep']],
 ['delegationResults','restoreAudience','159968d29502c82dfe455f0f9c6fc1558a3c582a17ea46c5647f3d1e61c18fd1','generic-display',['restoreAudience']],
 ['delegationResults','renderOnboardingWizard','356ee1c481bb31d8c9775332d67172dd09420a504689fec15b3f05ca19035e14','generic-display',['renderOnboardingWizard']],
 ['delegationResults','(anonymous)','9ddf00ffbf7230b011aba5ca01104aff9774284573d5e81874bfb0c0f8f42fc0','generic-display',['renderOnboardingWizard']],
 ['delegationResults','renderProfileFields','14425548d744d34056f87895ff86280ccb25bdceb60ac70c50c0c042089878ad','generic-display',['renderProfileFields']],
 ['delegationResults','(anonymous)','e338bdcacc2be442b512e4c80a75ca1eb50e870a609375639d0d0fd2fa84cff9','generic-display',['renderProfileFields']],
 ['delegationResults','(anonymous)','abbf86e5a14ac928eaf85dcd4308f9c99457e0936945382c49391342a648a21a','generic-display',['renderProfileFields']],
 ['delegationResults','handleAvatarFile','f1792e812a548e3100cf21d7927dcb942b3ea393a95784cb523c63d03785a1de','generic-display',['handleAvatarFile']],
 ['delegationResults','onload','a2d7b510dc1f050bd811e30697496e2188093494ee805e82e3ee78c16893f84a','generic-display',['handleAvatarFile']],
 ['delegationResults','onload','3f71e4d042a477db05db18fac125e64047c22aa90ab0d77fe07082eaaec86b85','generic-display',['handleAvatarFile']],
 ['delegationResults','renderAccountView','1192943dc4620ec926316a9e8ebab9f4a1ce04d5b4f6eb2e72c50d488d7e1d7e','generic-display',['renderAccountView']],
 ['delegationResults','(anonymous)','f8ca6f5a1ff35ec8c25b47dacefb4456a364ad733ee1f7524886a2ac3896e812','generic-display',['renderAccountView']],
 ['delegationResults','(anonymous)','d41c121bd5b98b4fe94134b5fc2939ae3344766122176f11f35f4e636a561aa5','generic-display',['renderAccountView']],
 ['delegationResults','(anonymous)','08e8fa9c8790a7a555ad9fc24f5e5dec7cab8698153f8f6f8c139e0bcfac47f0','generic-display',['renderAccountView']],
 ['delegationResults','(anonymous)','661f47186253c12b2add4543599e6d4ff6c2f3464662e98da3ba639af742a234','generic-display',['renderAccountView']],
 ['delegationResults','(anonymous)','54c6a24a0db9b9772d636ebcda4fa92ee12416d3621a3d8e3500d2531ddbc837','generic-display',['renderAccountView']],
 ['delegationResults','(anonymous)','e01683d37c7bfacbfd3c2ebe7895078b6673455603d42f82d1482f082ae9569a','generic-display',['renderAccountView']],
]);

// Post-transport issuer images only (excludes 61f5683c).
export const reviewedAccountTransport=Object.freeze([
 ['delegationResults','delegatedQuery','0fb09079259d253b97d0968e5fff85992e0eea2e50c575479f295130c268457b','generic-transport',['delegatedQuery']],
]);

export const reviewedAccountControl=Object.freeze([...reviewedAccountDisplay,...reviewedAccountTransport]);

// Exact 29 callbacks in delegationResults kept open (inventory order).
export const openAccountControl=Object.freeze([
 ['delegationResults','readOwnAccount','d03a3c04b0b0878dbb8e4a88ba003b0367507b4879210f3766c8139b429e30a3'],
 ['delegationResults','markContact','66cf2317edb0a92dc92f154210534bc0f77715101c281d26be45a24d9a6e92ac'],
 ['delegationResults','(anonymous)','f6fcb8701ddffe096999c352bd7c37ed457a9ed26afe92a98c6247f433ebc9b9'],
 ['delegationResults','markLinked','677ca0736859e35796cf445146f663ee9299d0ff0ec42a4cf36039224cb036e0'],
 ['delegationResults','(anonymous)','999e3162894b3e68d979ad3a1880a67ac02cf273bd1b8304b6f33504b65f8d9e'],
 ['delegationResults','unlinkOidcIdentity','f15f70e90238f19c265952304218cbc3ca7e89739db5d819b90ff8020e200cec'],
 ['delegationResults','(anonymous)','cae3e2c4d5a1c9ec98eecc130b9fd2f5dc801c659f7d96e67757c5f011929337'],
 ['delegationResults','k','1e2cd7d5947a8795badb1ba32cae50a0f00870116f23ccdf81ed1f9c67abb6d7'],
 ['delegationResults','subject','197a6ce18f04931f0b72d4dff1eb092e4dfd6196dbbcdd9d32b8c99f13e5a5f4'],
 ['delegationResults','proof','9cd11e63b96b3145290185d9c699c355202f434bab4a77b135b3caf60ae14443'],
 ['delegationResults','(anonymous)','090369568fdc821fdcc585018532a9996a5d2a6570b2e60fecf20761fdf4d526'],
 ['delegationResults','(anonymous)','afddf95608ad764532f0cef1c4756f075ceb8a678ad558407f839a05a8fd2652'],
 ['delegationResults','(anonymous)','96cf36da59e42678be8acae54aba096e46a2357a18f74bf42ad82b6fcdefdaae'],
 ['delegationResults','testTemporaryAssistant','297756cf4297abd71dbcff1baa2fd759c8eabbbf895561e1186ece759748f29a'],
 ['delegationResults','i','b59690f7ef5cb93e915c33c7b82c8fa8d612d2516b3e47914bd0896514f808c0'],
 ['delegationResults','n','81e5a7d9b3a269fea9a0f040debaa7c8427574c4ed08fc1e2546bdd8e1357d2f'],
 ['delegationResults','(anonymous)','c1f6470081ee4b6167a2aebf0143d83f9a7db5fdc73c31c24cda5eea16428c79'],
 ['delegationResults','j','85f0fdb7b64bbcd1df889ec34174f96ea926deb9251260183656f06f56e9ce3d'],
 ['delegationResults','(anonymous)','f3788401622df4c007a55c20247c5fdc87a8025f5b10e1d53011bc62d33ae200'],
 ['delegationResults','(anonymous)','435d024a2d62ef9b870ec5ff4b5dd5f2fbfea4109fe50056a7cd792ac8fbef7a'],
 ['delegationResults','(anonymous)','bebaece573a024848a2d45c367b57ae05086db3f90fe8a646ad440835ce994db'],
 ['delegationResults','observeDelegation','51c7d6cfce332ed819c9016c50ac673754da92271f317eb9af3b443f7a33e186'],
 ['delegationResults','(anonymous)','e221f145ab872f191080cb349a5265714f2c782e5397fb902dff4c19a37a8595'],
 ['delegationResults','(anonymous)','eb477de9dd90fc7e2bbd24b9ed3e3d8620f301c3dfd7aca31c2efe0deccf7a7b'],
 ['delegationResults','registerAssistantToAccount','e0aa3d18e06afa0d8e69b710c7a290d71168edcc24f09b54c91b4391f5629700'],
 ['delegationResults','(anonymous)','ad57f4e94ef87a40ce9a24c8d6332197fb6a681eddd1d72a06c61a8f6d22ba61'],
 ['delegationResults','generateAndRegisterAgent','56a8865e56dc0c623ab4f3895495477bf42871531d4d4ae56bfc402af20bbf02'],
 ['delegationResults','(anonymous)','72f189288df71a47e57948f08f9c9900c954faca805d047380c69f3f9836c807'],
 ['delegationResults','loadConnectedAgents','e01d871c764208a4bc3ab6a104303821745eb5155918166af056196ac9c9608a'],
]);

// The v5 synchronous and asynchronous row interpreters and fixed entry
// adapters. Their exact bodies contain no role, identity or grant decision.
// accountPut, accountVal, accountAct and the change listener stay open.
export const accountFlowImage='201db9530fb5dbf874d4b80bcbe49e8fa4a763585cc12e860b0af221b18a22f2';
export const reviewedAccountFlows=Object.freeze([
 ['delegationResults','accountSync','4e54f008c931016b882fa3183df5c290858a6e8432fa0eb945197fd3b4ba5006','generic-interpreter',['accountSync']],
 ['delegationResults','accountRun','92ff0dc75515706f21d2f0d8be30d71de15bf934d9206963ce46b90cb1bd2b24','generic-interpreter',['accountRun']],
 ['delegationResults','readOwnAccount','a29c00f2ba49aae964eacbd40d97d954c799e851f0a57a3a3477bb4bc81f32d8','generic-interpreter',['readOwnAccount']],
 ['delegationResults','markContact','3e0931a0c186f33c15137dfc7aa9b971a54d3e13e45b996e26b54e9e8a22a462','generic-interpreter',['markContact']],
 ['delegationResults','markLinked','aca625f6becb77898f95bf1a6cb4db492f7a3437c955479e279ea0014f58fb44','generic-interpreter',['markLinked']],
 ['delegationResults','unlinkOidcIdentity','ade750f972ffb667f61635f2a9729e555c4316657464bdf02a367f63fdc83380','generic-interpreter',['unlinkOidcIdentity']],
 ['delegationResults','testTemporaryAssistant','140f3c5dff9dd9fbb217afc06043985faf158789c11860a778dd2999cf16c31e','generic-interpreter',['testTemporaryAssistant']],
 ['delegationResults','observeDelegation','944df545e891593d13c50a5a4bda4347e89e26b327648f0529c566970c55c626','generic-interpreter',['observeDelegation']],
 ['delegationResults','registerAssistantToAccount','0c57ffcda75e667b9e6cc809aaca34885e21b68c5fa2a50df4483dfd6ce4409d','generic-interpreter',['registerAssistantToAccount']],
 ['delegationResults','generateAndRegisterAgent','9251fdf3cb33c1447d4d01cd81c48c4ab72e8db2fe774f08131d90eaebccd2ec','generic-interpreter',['generateAndRegisterAgent']],
 ['delegationResults','loadConnectedAgents','8f91a245e474aba2c89dc0180561fd9d0d17e72ea39089839add1cd1806b6e17','generic-interpreter',['loadConnectedAgents']],
]);
