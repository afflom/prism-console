// The profile page chooses who may see a profile. An account reply that arrives
// late could overwrite a choice that the user has not saved yet. The reviewed
// correction keeps that choice for the same signed-in key. This file states the
// four places it may change and the exact text there. Nothing is read from the
// image or from the program that made it.
import assert from 'node:assert/strict';
export const helpers=`const pendingAudience=new WeakMap();
document.addEventListener('change',event=>{
 const control=event.target;
 if(control.id==='onb-visibility-select'||control.id==='prof-visibility-select')pendingAudience.set(control,privateIdentity());
});
function restoreAudience(control,value){
 const owner=privateIdentity();
 if(owner&&pendingAudience.get(control)===owner&&control.value!==value)return;
 pendingAudience.delete(control);
 control.value=value;
}
`;
const wizard='function renderOnboardingWizard(){',field="if(n)n.value=(k==='handle'&&state.profile.handle==='Guest')?'':(state.profile[k]||fb);";
const saved="recordAccountAction('profile',upd);";
export const changes=[
 [wizard,helpers+wizard],
 ["if(el('onb-visibility-select'))el('onb-visibility-select').value=state.profile.visibility||'everyone';",
  "if(el('onb-visibility-select'))restoreAudience(el('onb-visibility-select'),state.profile.visibility||'everyone');"],
 [field,"if(n&&k==='visibility')restoreAudience(n,state.profile[k]||fb);else "+field],
 ['if(b.profile)'+saved,'if(b.profile){state.profile.visibility=upd.account.profile.visibility;'+saved+'}']
];
// Returns the one controller part that changes, before and after.
export function keepAudience(drivers){
 const parts=drivers.controller,all=parts.filter(part=>typeof part==='string').join('\n');
 assert.ok(!all.includes('pendingAudience'),'The audience correction is already present');
 for(const [from] of changes)assert.equal(all.split(from).length,2,'Unexpected audience control');
 const index=parts.findIndex(part=>typeof part==='string'&&part.includes(wizard)),prior=parts[index];
 let next=prior;
 for(const [from,to] of changes){assert.ok(prior.includes(from),'The audience controls are in different parts');next=next.replace(from,()=>to);}
 parts[index]=next;
 return [prior,next];
}
