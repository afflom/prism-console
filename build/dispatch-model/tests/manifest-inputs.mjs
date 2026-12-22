export const bootstrap='80160136300795078fd4562a012778100dd6aa18c7778d01440b9555af7619db';
export const define={op:'defineContract',control:'PartSequence',value:['manifest/order','manifest/size']};
export const apply={op:'defineContract',control:'FileIntegrity',value:['manifest/total','manifest/digest']};
export const edits=[define,apply];
const form=edit=>({op:'submitForm',control:'defineContract/manifest',value:{text:edit.control,selected:edit.value,path:[],state:''}});
export const formDefinition=form(define),formApplication=form(apply),profile='manifest';
