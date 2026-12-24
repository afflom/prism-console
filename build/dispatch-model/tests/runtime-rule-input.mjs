// Only the two coupled declarations and their exact rule tables may leave
// the verifier. Normalize to the original reviewed bytes after checking the
// actual digest, so a changed predicate cannot ride along with a new flag.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {digest} from '../verifier/lowering.mjs';
import policy from '../verifier/policy.json' with {type:'json'};

function read(text,path,key,flags){
 const value=JSON.parse(text);
 const fields={...value};
 delete fields[key];
 assert.ok(JSON.stringify({...fields,[key]:value[key]})===text,'Noncanonical '+path);
 assert.equal(value[key],'blake3:'+digest(fields),'Invalid digest '+path);
 for(const flag of flags){
  assert.equal(typeof fields[flag],'boolean');
  fields[flag]=false;
 }
 const original=JSON.stringify({...fields,[key]:'blake3:'+digest(fields)});
 assert.equal(createHash('sha256').update(original).digest('hex'),policy.outputs[path],'Unreviewed '+path);
 return value;
}

export function runtimeRuleInput(declaration,table){
 const flags=['inPrismRuntimeComplete','graphicalAuthoringOnly'];
 const caps=read(declaration,'/artifacts/runtime-capabilities.json','modelKappa',flags);
 const rules=read(table,'/artifacts/uorc-rule-table-v1.json','kappa',flags.slice(0,1));
 assert.equal(caps.inPrismRuntimeComplete,caps.graphicalAuthoringOnly,'Split declaration');
 assert.equal(rules.inPrismRuntimeComplete,caps.inPrismRuntimeComplete,'Stale rule table');
 return {caps,kappa:rules.kappa,ranks:rules.ranks};
}
