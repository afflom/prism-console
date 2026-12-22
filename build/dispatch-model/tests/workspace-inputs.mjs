import {edits as compiler} from './sequence.mjs';
import {edits as publication} from './publication-inputs.mjs';
export const bootstrap='42cc0f4c7f3bf0f9b87bdd1163df25f485641ac092c0f363047bbdaba5030900';
export const edits=[...compiler,...publication,{
 op:'defineProjection',value:{contract:'verification.subjects.v1',columns:['model','producer','output','evidence','client']}
}];
// A single checkpoint for the seven established edits, then a new change
// executed by that checkpoint's generated compiler.
export const steps=[0,7,8];
