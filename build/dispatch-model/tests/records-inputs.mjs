export const bootstrap='9574105c61f5a202128a08f58ca576796c41c69c0922954fc709d68e433e61c1';
export const define={op:'defineContract',control:'PartReceipt',value:['upload/path','upload/chunkIndex','upload/rawBytes','upload/blake3']};
export const apply={op:'defineContract',control:'DraftTarget',value:['upload/contentType','upload/chunkCount','upload/draftId','upload/targetVersion']};
export const edits=[define,apply];
const form=edit=>({op:'submitForm',control:'defineContract/record',value:{text:edit.control,selected:edit.value,path:[],state:''}});
export const formDefinition=form(define),formApplication=form(apply),profile='records';
