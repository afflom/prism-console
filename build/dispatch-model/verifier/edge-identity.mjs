// The two remaining edge identity groups INTEROP (12 open) and ISSUER (27 open)
// on worker d57cb58f (e78f20a3). See docs/evidence/edge-identity-review.md and
// tests/edge-identity-review.mjs. No image changes.
// Shared adapters: every choice in them comes from a model or their caller.
export const reviewedEdgeIdentity=[
 // INTEROP (8 cleared)
 ['INTEROP','c','c34f788257dd4539ca10621d09d10065c26a51eb24355631388775a5aae8868a','generic-transport',['projectionActor']],
 ['INTEROP','d','4cb11106201a67f5e17ced5e76b9e766a73059a69707a83de44760e17b0f1a86','generic-transport',['projectionRequest']],
 ['INTEROP','u','1e2cd7d5947a8795badb1ba32cae50a0f00870116f23ccdf81ed1f9c67abb6d7','generic-host',['projectionRequest']],
 ['INTEROP','A','35f55790ecc33a3dfa97ccce2aa304a28b262c40073e2a2e714f9fd4be17e9f5','generic-encoding',['projectionRequest']],
 ['INTEROP','(anonymous)','861057f11412bc6f17169cb0a26a4f15529aab9b19dc6b8ddaed29228e2ee382','generic-host',['projectionRequest']],
 ['INTEROP','(anonymous)','f19ec2d98550481e2c62411159b2cba65e5b8798710d32b3db6c307dfdd487de','generic-host',['projectionRequest']],
 ['INTEROP','(anonymous)','2d293f4c72d5070acb6caeb3857e4c7d2934d832f47cfd0d33d7520ea17ba43b','generic-host',['projectionRequest']],
 ['INTEROP','(anonymous)','814c95c6b6ad5e101f681462704f09c76aff75a30974bf24b3ab650d4a076737','generic-host',['projectionRequest']],
 // ISSUER (9 cleared)
 ['ISSUER','(anonymous)','56fd862e9d066feab61b4277ab4fa69e87954a94370ed72b57d7fe837b995e16','generic-host',['exchangeIdentityCode']],
 ['ISSUER','(anonymous)','9db30835ff36d7406240207f97d59cae086295fdb8508a4b9830f70a059b1d76','generic-crypto',['exchangeIdentityCode']],
 ['ISSUER','(anonymous)','299dcfe4932c15d29150c06437a6e08aac2ca8b203c74838f34786f4fcf9b86d','generic-host',['browserConsent']],
 ['ISSUER','(anonymous)','8b3aa605fdd26907234eb82488f9d2c5bb39d4e1b60c8aa63e979a958c72a20c','generic-host',['identityRequest']],
 ['ISSUER','(anonymous)','53f19316ef7464d35055cf95fb44769e0ba9b481fb4dd9c1539aedea2931f587','generic-host',['identityRequest']],
 ['ISSUER','(anonymous)','21eefeae7e9cc41605d8cb6a436c27ae824e4a281c149c101b617cc5e3267e69','generic-crypto',['identityRequest']],
 ['ISSUER','(anonymous)','a39aaed0e0757d019cfbae3e148182708adef6477c08fcf96c8cd0a057201eb8','generic-display',['runConsentDialog']],
 ['ISSUER','(anonymous)','bd5235f12e67e264417aa806a2ffe55eafb8f8e4b224f5034854fabce70e39a8','generic-host',['runConsentDialog']],
 ['ISSUER','(anonymous)','63aa69136b52e212ad9f61605fe1386a2b3de3561b932ad37e413d2abe001f61','generic-host',['openGrant']]
];
// Not cleared: each still decides something that no model holds.
export const openEdgeIdentity=[
 // INTEROP (4 open)
 ['INTEROP','projectionActor','ab3e87e6b14c11c4d6f4d470deec1e1534ebc63f13b971756c4888fa09ea5e92'],
 ['INTEROP','projectionRequest','74299676fd597c1a19f2cc286f622517c23b8a26461ada1e5fb8ddad390dcdac'],
 ['INTEROP','n','b3c4ecf8920b14ab88195fc8ae73277d5376a88b321108b02230bcd4307c4890'],
 ['INTEROP','(anonymous)','be60ff3474f74cfba88b21e09055a94adef0b313906db4ce549040c05c266347'],
 // ISSUER (18 open)
 ['ISSUER','issuerDocument','4c375f29c5881960ace00c3b5c6f0fa5e607f949acc14aac6d5627aa08624eee'],
 ['ISSUER','redeemIdentityCode','b048b346112097609414ae959c4ab8c25871d7b491749df8720d3d668fadb2a5'],
 ['ISSUER','(anonymous)','6b82d97b4a006ae2c3817e586492c636c554a48281aa96b1bcc214af9a4ac838'],
 ['ISSUER','exchangeIdentityCode','65ccabd4acb5eedd6e7be6bb1004e2f7e71e304c35af8f3175f7e9d000c0575f'],
 ['ISSUER','q','a85b728034b648cf15be23f6e619adae47ee060e96dc17b28f4b53d6488e8263'],
 ['ISSUER','browserConsent','0082382288b10ae7137ad827400361f4ec898a838b2862b9f809f9e4e126c839'],
 ['ISSUER','redirect','1d9aaade88bc8115c37795b3a18da1076aa7b916da58ea14267a49767c061e2a'],
 ['ISSUER','(anonymous)','42b4f0a104333eea3b8eb2b131ce5159267b9d952daa74e40f4fa4f907897f07'],
 ['ISSUER','consentDocument','e17a10da13b45395b00861744ab158c8acdd4e6e6992bf63df3ae2094a0176e2'],
 ['ISSUER','identityRequest','01c4902af255ea55e32d4a4f8f1a98433fa4225c1fcbf537a05442291ba39332'],
 ['ISSUER','n','0711af30a7e3fe4942fa9b3634d8b216dbb9db00417fb5f971d5dae504c4d146'],
 ['ISSUER','runConsentDialog','e13dd435d5e2429fc976cd3c76d3b1f2813092ac4704ceaff0519b8176c43b1b'],
 ['ISSUER','dispatch','a2e10c77d990f492ad051acf35df99d659ac9bd673d92b1b6531519cd80599c7'],
 ['ISSUER','renderConsent','2f07dbf1897197ade1e291a56a6a25da2858c4f0b219206eb99cc6a26710f677'],
 ['ISSUER','transactGrant','c13654aa1ace0b427b00432b5d0a91cc5fb10e9bd31564f67fae196acdbd6b9e'],
 ['ISSUER','(anonymous)','b69ca005b1f75960f694bf2c3a4eccf60887b73a38c8a1f27b9f0fa21786789f'],
 ['ISSUER','openGrant','34862be8b74aaf54adcff6c5c20c209edf844788b766e42a9bc2466f284ed14e'],
 ['ISSUER','denied','10d29c01d01ccd8c08839ef734f5d9921b8a4ec2b6405eff3510b1f33f21b06f']
];
