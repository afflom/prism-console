// Example policy private to the experimental child. Never install this limit on the base.
export const bootstrap='38afb2237c9180d388d22642cb6a154b19bcfe4a672283ead087cf60d205cec5',profile='sealed';
export const define={op:'defineInterface',control:'ReviewScope',value:{destination:'handoff',fields:['handoff.operations','handoff.target']}};
export const apply={op:'defineProjection',control:'compose',value:{name:'ReviewOne',operator:'minimum',inputs:['number.one','handoff.operations'],mode:'require',scope:'custom.ReviewScope'}};
export const edits=[define,apply];
export const formDefinition={op:'submitForm',control:'interface/handoff',value:{text:'ReviewScope',selected:['handoff.operations','handoff.target'],path:[],state:''}};
export const formApplication={op:'submitForm',control:'require/minimum/custom.ReviewScope',value:{text:'ReviewOne',selected:['number.one'],path:[],state:'handoff.operations'}};
