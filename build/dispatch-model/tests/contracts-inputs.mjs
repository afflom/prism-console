export const profile=process.argv.includes('--forms')?'forms':'contracts';
export const bootstrap=profile==='forms'?'4a0f7619ddc14926af29ae5bdc022890e622e9f4c2b4126aa6d0de7373a7470b':'5a356d22e582ecfab07875a8bec155a9e6d0a288d09fcd8ebe2e9693b1d34c20';
export const define={op:'defineContract',control:'QueueBudget',value:['setFlowPolicy/initialCredits','setFlowPolicy/maxCredits']};
export const apply={op:'applyContract',control:define.control,value:6};
const form=(control,text,selected)=>({op:'submitForm',control,value:{text,selected,path:[],state:''}});
export const formDefinition=form('defineContract/integer',define.control,define.value);
export const formApplication=form('applyContract',String(apply.value),[apply.control]);
