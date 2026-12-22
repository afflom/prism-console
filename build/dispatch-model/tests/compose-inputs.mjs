export const bootstrap='d8ff5e461cd0ab58af07240a2a4f24c20f0d7baa166ce403d040096e2f2adfcb';
export const define={op:'defineProjection',control:'compose',value:{name:'PathSize',operator:'size',inputs:['file.path'],mode:'derive'}};
export const apply={op:'defineProjection',control:'compose',value:{name:'WithinLimit',operator:'minimum',inputs:['PathSize','file.parts'],mode:'require'}};
export const edits=[define,apply],profile='compose';
const form=({value:v})=>({op:'submitForm',control:v.mode+'/'+v.operator,value:{text:v.name,selected:[v.inputs[0]],path:[],state:v.inputs[1]||''}});
export const formDefinition=form(define),formApplication=form(apply);
