export const bootstrap='045fc20c682978950c7d781bfd60278866866a64ae731cb376b1867fc6cebc15';
export const define={op:'defineContract',control:'PartPosition',value:['upload/path','upload/chunkCount','upload/chunkIndex']};
export const apply={op:'defineContract',control:'PartVersion',value:['upload/blake3','upload/targetVersion']};
export const edits=[define,apply];
const form=edit=>({op:'submitForm',control:'defineContract/record',value:{text:edit.control,selected:edit.value,path:[],state:''}});
export const formDefinition=form(define),formApplication=form(apply),profile='recovery';
