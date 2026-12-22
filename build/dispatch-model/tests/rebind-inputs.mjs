const make=(name,operator,inputs)=>({op:'defineProjection',control:'compose',value:{name,operator,inputs,mode:'derive',scope:'receipt'}});
export const definitions=[make('PathLength','size',['file.path']),
 make('Enough','minimum',['file.parts','number.one']),make('Short','invert',['Enough'])];
export const rebind={op:'defineProjection',control:'rebind',value:{name:'Enough',inputs:['PathLength','number.one']}};
export const form={op:'submitForm',control:'rebind/Enough',value:{text:'',selected:['PathLength'],path:[],state:'number.one'}};
export const bootstrap='3226e276d81e448c834b78d080eedc03450cc80e2dd55d186ef52b478fc98102';
export const edits=[rebind];
export const installation='b128e16591ba5828421c0ae6bde20f109745647d06c100e6ad6156ec78d28ad9';
