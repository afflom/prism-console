export const bootstrap='8b0083276b3a6b849e52a27e1dd9a3d5ac2d709e506da9af4e2c4c12dc445b46',profile='route';
export const define={op:'defineInterface',control:'PreviewBudget',value:{destination:'preview_revision',fields:['draft.edits','draft.first']}};
export const apply={op:'defineProjection',control:'compose',value:{name:'SingleChange',operator:'minimum',inputs:['number.one','draft.edits'],mode:'require',scope:'custom.PreviewBudget'}};
export const edits=[define,apply];
export const formDefinition={op:'submitForm',control:'interface/preview_revision',value:{text:'PreviewBudget',selected:['draft.edits','draft.first'],path:[],state:''}};
export const formApplication={op:'submitForm',control:'require/minimum/custom.PreviewBudget',value:{text:'SingleChange',selected:['number.one'],path:[],state:'draft.edits'}};
