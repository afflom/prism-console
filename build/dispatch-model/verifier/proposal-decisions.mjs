import {operationGuard} from './operation-review.mjs';
export const proposalDecisions={
 policy:'b847984279dc6aa42669d4271366d9a0109efe819fa60ca11bf2c19b467467a2',
 consumer:'21cf0b5e6910373be3b91d35300de7b844a6fde6170152dbed7364eeefa2c042'
};
export const decisionGuard=structuredClone(operationGuard);
decisionGuard.$equal[1]=proposalDecisions.policy;
export const decisionImage='1d51b81abee018b73ca523c9349da9f8d6bd33e0348a0714bba1092e85d16a73';

// Independent review 8013083906. Keep the wrapper distinct from its nested functions.
export const decisionSites=[
 ['recordAccountAction','releaseReview',proposalDecisions.consumer,'generic-interpreter',['releaseReview']],
 ['recordAccountAction','compare','ca3a0c0a133995d9ac773e578b019b9c4960ffa392f634ed10877ef61177e6bb','generic-interpreter',['releaseReview']],
 ['recordAccountAction','authorize','7ea9b1e0cf705e6ab8a52396b3555e95fbf1ac82e8932236bdf713729ad25e67','generic-interpreter',['releaseReview']],
 ['recordAccountAction','countersign','af577cfc00efcb45f77a11d124253b36bad0f49f999399aaa50a4a41f8d7479e','generic-interpreter',['releaseReview']],
 ['recordAccountAction','proposalReview','39a3a7cae0496a55afc73182d1f90341113d5a140bb7a75ec76f770f0321fbcf','generic-host',['proposalReview']]
];
export const sharedEditorConsumer='4ade89834e5ce9392f3d5a3c08de84380eb32093397ba5558783ab643ecf6120';
export const sharedEditorImage='816ccf387bfea67d401fbf70f50d7b0c53b572f754c504f04a2535e19e5a4487';
export const sharedFormsImage='77801a811bd2da72f6d26a91eca121cd33f9136eeb166dae05c98c5cef7dbbd8';
export const recoveryPolicyImage='c915ebacf6317e0239b60f7ce122afbd78adcc2a483c5b5e68b88f68dbc3bc69';
export const sharedExchangeImage='a33da371a5eedf90037141f81d626571573e488fa0d9d70fe9628ecce285f457';
export const sharedInteractionsImage='7199852d9fb6b197acc9ac00bf8b8a3db9a66ca0572744880a625d6179a3b7c2';
// The step in self-test.mjs, on the shared interactions.
export const selfTestImage='9962ec634cb747c63e9e30b658c590a4847de560fab97357cca82ce80109898f';
// Declaration-only successor. The exact callback inventory is compared
// against the independently reviewed parent in tests/declaration-inventory.mjs.
export const declaredImage='b65ab7b1a6a16a22589da7ee28106721025912ed54fe2ace29aed2262cf16909';
export const selfTestImages=Object.freeze([selfTestImage,declaredImage]);
export const sharedExchangeImages=Object.freeze([sharedExchangeImage,sharedInteractionsImage,...selfTestImages]);
export const recoveryPolicyImages=Object.freeze([recoveryPolicyImage,...sharedExchangeImages]);
export const sharedFormsImages=Object.freeze([sharedFormsImage,...recoveryPolicyImages]);
export const sharedEditorImages=Object.freeze([sharedEditorImage,...sharedFormsImages]);
// Both the reviewer and its nested operation check now read decision.artifacts.
export const sharedArtifactSites=[
 ['recordAccountAction','releaseReview',sharedEditorConsumer,'generic-interpreter',['releaseReview']],
 ['recordAccountAction','checkOperations','b60d17c65d7eb7ca4aa27f580cf02c46a61184479a7d57bff34f0dcd5917ccf1','generic-host',['releaseReview']]
];
