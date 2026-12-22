export const bootstrap='fcbf40b56204566b83f62677754581835a321b959cdd8941666716880474249b';
export const define={op:'defineContract',control:'LibraryAgreement',value:['plan.libraryBlake3','receipt.libraryBlake3']};
export const apply={op:'defineContract',control:'ParentSource',value:['plan.baseSource','checkpoint.baseSource']};
export const edits=[define,apply];
const form=edit=>({op:'submitForm',control:'defineContract/match',value:{text:edit.control,selected:edit.value,path:[],state:''}});
export const formDefinition=form(define),formApplication=form(apply),profile='relation';
