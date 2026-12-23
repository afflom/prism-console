// The historical browser and generation fixtures expect this exact edit.
// The sandboxed agent receives only chunk-policy-authoring.mjs.
import {asset,service} from './chunk-policy-authoring.mjs';
export {asset,service,replaceWidth} from './chunk-policy-authoring.mjs';
const selected=['$branch',1,'$let',1,1];
export const policyPath=[...selected,'$let',0,1,'artifacts',asset];
export const reviseWidth={op:'setProjection',service,path:policyPath,value:24576};
