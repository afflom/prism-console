// The issuer's pages and grant rules. The compiler takes only these values.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
export const sections=['algorithms','grants','pages'];
export const fixed=(name,digest)=>({$equal:[{$blake3:{$canonical:{$get:[{$input:'issuer'},name]}}},digest]});
// The values as written, the compiler's check, and the functions that apply
// them. The functions stay counted until someone other than the author reviews them.
export const rules='6f1f5bff7e6975c41c008cbe6507b5224cf3f8a018aa34e7831fd48ac4227cb2',guard='62611b28cb78e665992b6ee674c28b915ee3b75fc5ea0ddcd868b354bcd72b5a';
export const rewritten=['issuerText','issuerDocument','issuerKeys','browserConsent','consentDocument','runConsentDialog','renderConsent','openGrant'];
export const helpers=[
 ['issuerText','dfb5787e3c693e07af7675d5cacc33f022edf46fd6f26ef4448fc2a0c2a6b394'],['issuerDocument','4c375f29c5881960ace00c3b5c6f0fa5e607f949acc14aac6d5627aa08624eee'],['issuerKeys','a18a7847f4551aa4960e2cf69c527f9df0ef6d0a79345735a01ede3dc98709de'],['browserConsent','0082382288b10ae7137ad827400361f4ec898a838b2862b9f809f9e4e126c839'],['consentDocument','e17a10da13b45395b00861744ab158c8acdd4e6e6992bf63df3ae2094a0176e2'],
 ['runConsentDialog','e13dd435d5e2429fc976cd3c76d3b1f2813092ac4704ceaff0519b8176c43b1b'],['renderConsent','2f07dbf1897197ade1e291a56a6a25da2858c4f0b219206eb99cc6a26710f677'],['openGrant','34862be8b74aaf54adcff6c5c20c209edf844788b766e42a9bc2466f284ed14e'],
 // One limit each, and the four paths of identityRequest.
 ['identityRequest','01c4902af255ea55e32d4a4f8f1a98433fa4225c1fcbf537a05442291ba39332'], ['redeemIdentityCode','b048b346112097609414ae959c4ab8c25871d7b491749df8720d3d668fadb2a5'],['exchangeIdentityCode','65ccabd4acb5eedd6e7be6bb1004e2f7e71e304c35af8f3175f7e9d000c0575f'],['transactGrant','c13654aa1ace0b427b00432b5d0a91cc5fb10e9bd31564f67fae196acdbd6b9e']
];
// Unchanged here. tests/issuer-review.mjs computes their answers separately.
export const reviewedIssuerFunctions=[
 ['issuerClient','34074c99c2791514d9cdcf58576cfaa6e3ab36ae4f903b696bc6e9bff37d64af'],['issuerForm','8d11cfb01c08107049ad8939bbf9e50e9bde81cad1a2cc1027363e04d4794919'],['issuerUserInfo','bac6df51c867e3a62bf5842d28c3537fab6f34584332b698a154a3124b28ef72'],['finishGrant','3545c9dd628427500fc9ab662bd8034b85a8851d15f6f16cb87ab231de009bd9']
];
// Document, browser consent, dialog and redirect choices (--issuer-ui on shared-enrollment).
export const uiRules='57b2f07a0efa69748058271a2529998ecf80a43e5665075c5b3b5440fcaa193b';
export const uiCompiled='e73b102a73e3bf0e52feeeefc76d8d7df325760aa58b5a53f3eaa54f05cc0d6e';
export const grantUiGuard='3aadf1fc123d64dde819f23d918ce59560612e68510c34befa6e1bbc138d4d91';
export const uiGuard='8b1028a388f99aa1effa19c313d81f8689c31a3a2a9013a9f1cf5f0c3f6d5800';
export const uiHelpers=[
 ['issuerDocument','7e54dbc64e01fde6967add2884b5350925d59ae972c4aca0917866e84a98ec7c'],
 ['browserConsent','72b5e63d802e45cba700348e672816052784e72a150b989d79f174b2583aac63'],
 ['consentDocument','244d44fed2ea594a23cde7daf475bfd98618a25288476af769a9e7d13ec02c33'],
 ['runConsentDialog','490b58a8c0c4cf9085ea18820203a6c0fad59f68dee728e7c2aba6375f30ea4c'],
 ['renderConsent','b3a3e8d5ed3a6ffae555320ac2af8c15122309fa5182b06fc087e1ea47d5f8e8']
];
// Control-attribute markup fix (--issuer-forms on shared-enrollment).
export const uiFormHelpers=[
 ['issuerDocument','7e54dbc64e01fde6967add2884b5350925d59ae972c4aca0917866e84a98ec7c'],
 ['browserConsent','72b5e63d802e45cba700348e672816052784e72a150b989d79f174b2583aac63'],
 ['consentDocument','1d15b164c9b1c8833e74490b0a5759b5adabb75bc1fab4810ab3169563df2b5a'],
 ['runConsentDialog','490b58a8c0c4cf9085ea18820203a6c0fad59f68dee728e7c2aba6375f30ea4c'],
 ['renderConsent','ba6ee2a2685aecc60ecf659135aee03a44921cd8724e34ba5b624aa067fa9893']
];

// The five emitted functions and four nested sites checked in Chromium.
export const issuerFormSites=[
 ...uiFormHelpers.map(([name,hash])=>['ISSUER',name,hash,'generic-interpreter',[name]]),
 ['ISSUER','redirect','ae13621237ca805d6e60507f66d06b19b5a6f4bbcb59542895cc2945a6246cbd','generic-interpreter',['browserConsent']],
 ['ISSUER','(anonymous)','45f9cb9a8bb8b1679dd77b8b6dc38b256c87a09dece408064ba5a4dc9ad08e5e','generic-interpreter',['browserConsent']],
 ['ISSUER','sign','0c4f433d4f4305958438d1dfadbb957aed856b4749174596bcd2fae44c3b0148','generic-crypto',['runConsentDialog']],
 ['ISSUER','dispatch','92bae00d86120202ccf219034680f92dfd20cdd471672862653de3a24ff4c048','generic-interpreter',['runConsentDialog']]
];
// Spent-code redemption, token exchange and identity routing (--issuer-exchange).
export const exchangeRules='7ba74dd54b55a9ae610c34fc197b2ecd3b87be017a44ad1270b41acaaf813703';
export const sharedExchangeGuard='24dd5e90596d28a9d59a39dbe630a55d69a12a043664506de1ee359da5a02a8c';
export const exchangeGuard='cb0557d8ff1492bbe6a02bae1a439f71c600a493f2d3359d24f09d2b136242ac';
export const exchangeHelpers=[
 ['redeemIdentityCode','a738524637999e7370b744056e970504b109a31a219d0c891741034f683f8209'],
 ['exchangeIdentityCode','ffc1d58828f9b0bef336ed813b1551a6f4960d03e81d5107177f49b1d3957c8e'],
 ['identityRequest','827a6885d1dcef3050a4aa2d806127458e20e07549734c477b326e11e912e69b']
];

// Exchange lookups, spent-code transaction and the two error responses.
export const exchangeSites=[
 ...exchangeHelpers.map(([name,hash])=>['ISSUER',name,hash,'generic-interpreter',[name]]),
 ['ISSUER','(anonymous)','d3a5c787de791cc826d7e9e8e4a43909a89bec03a0839faa94ccc29e15c35e80','generic-host',['redeemIdentityCode']],
 ['ISSUER','q','1c7f5ea55196f6f9e412c5f8f2fa8b429a925fb55626ae2590c3f80b7dbb81a7','generic-interpreter',['exchangeIdentityCode']],
 ['ISSUER','n','670dded3b2603547f183836aa03cc60966cb369c03347c9a6a4cadd649f3c693','generic-interpreter',['identityRequest']]
];
