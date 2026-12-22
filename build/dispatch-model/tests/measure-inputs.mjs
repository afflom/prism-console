export const bootstrap='4c83e1344da8f2e7188202ba4210bb1139251b35a0397fb9e01dd26cbd51273c';
const define=(control,value)=>({op:'defineProjection',value,control:'measure.'+control});
export const edits=[
 define('services','Build compiler'),
 define('dependencies','Links compiler'),
 define('sum','Volume Build Links'),
 define('maximum','Larger Build Links'),
 define('arguments','Slots compiler')
];
