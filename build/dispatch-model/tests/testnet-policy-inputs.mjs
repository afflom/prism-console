export const installation='25fa9b35b2fb3b678aac3639f95f9556d45b588a8f7e9df95d5326728d0faaa7';
export const kernel='50c8657f868f297bdef87caf7278a78625869bd13e366684dcffbcf0f7cce41b';
export const gate={op:'defineInterface',control:'RollbackReview',value:{destination:'testnet-run-selection',fields:['testnet.versions']}};
export const rule={op:'defineProjection',control:'compose',value:{name:'NoPendingRollback',operator:'minimum',
 scope:'custom.RollbackReview',inputs:['number.zero','testnet.versions'],mode:'require'}};
