import {operationGuard} from './operation-review.mjs';
export const proposalDecisions={
 policy:'b847984279dc6aa42669d4271366d9a0109efe819fa60ca11bf2c19b467467a2',
 consumer:'21cf0b5e6910373be3b91d35300de7b844a6fde6170152dbed7364eeefa2c042'
};
export const decisionGuard=structuredClone(operationGuard);
decisionGuard.$equal[1]=proposalDecisions.policy;
export const decisionImage='1d51b81abee018b73ca523c9349da9f8d6bd33e0348a0714bba1092e85d16a73';
