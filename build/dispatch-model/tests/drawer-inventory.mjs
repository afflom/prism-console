import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {drawerPolicyImage,stageTransitionImage} from '../verifier/signing-journey.mjs';
import {load} from './stream-fixture.mjs';

function inventory(name,pin){
 const image=load(name,pin);
 const {callbacks}=runtimeReview(image.bundle);
 const row=callbacks.modules.find(m=>m.path==='/manager-app.js').rows.find(r=>r.entry==='renderHome');
 const {body}=parse(image.text,{ecmaVersion:'latest',sourceType:'module',locations:true});
 const targets=['savePersonalPins','drawerRequest','mergePersonalPrisms','syncPersonalPrismsIntoDrawer',
  'openDrawer','browseSigner','browseKey'];
 const offsets=[0];
 for(const line of image.text.split('\n'))offsets.push(offsets.at(-1)+line.length+1);
 return row.callbacks.filter(c=>!c.reviewed).map(c=>{
  const at=offsets[c.line-1]+c.column;
  const owners=body.filter(n=>targets.includes(image.pick(n))&&n.start<=at&&at<n.end);
  assert.equal(owners.length,1,c.name);
  return {owner:image.pick(owners[0]),name:c.name,sha256:c.sha256};
 });
}
const before=inventory('stage-transition',stageTransitionImage);
const after=inventory('drawer-policy',drawerPolicyImage);
assert.equal(before.length,14);
const callbacks=after.map(({owner,name,sha256},i)=>{
 const prior=before[i];
 assert.equal(owner,prior.owner);
 assert.equal(name,prior.name);
 return {owner,name,sha256,unchanged:sha256===prior.sha256};
});
assert.equal(callbacks.length,before.length);
console.log(JSON.stringify({parent:stageTransitionImage,image:drawerPolicyImage,entry:'renderHome',callbacks},null,2));
