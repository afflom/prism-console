export const installation='da0c07eb8b8f3ef17dc887d5147981f5794e286b5d526eef891c1226763fc8c6';
export const limit=(control,value)=>({op:'setFormLimit',control,value});
export const form=(control,value)=>({op:'submitForm',control:'setFormLimit/'+control,value:{text:String(value),selected:[],path:[],state:''}});
export const edits=[limit('nameLimit',12),limit('fieldLimit',2)];
export const bootstrap=installation;
export const policyEdits=[
 {op:'defineContract',control:'CompactAuthoring',value:['setFormLimit/nameLimit','setFormLimit/fieldLimit']},
 {op:'applyContract',control:'CompactAuthoring',value:3}
];
