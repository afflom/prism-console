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
