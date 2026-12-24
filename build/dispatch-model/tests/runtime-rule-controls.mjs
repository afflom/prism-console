// No network, generated distribution or publisher verdict.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {selfTestImage} from '../verifier/proposal-decisions.mjs';
import {digest} from '../verifier/lowering.mjs';
import {runtimeRuleInput} from './runtime-rule-input.mjs';
const raw=readFileSync('build/self-test.json');
assert.equal(createHash('sha256').update(raw).digest('hex'),selfTestImage);
const {assets}=JSON.parse(raw);
const declaration=assets['/artifacts/runtime-capabilities.json'].bodyText;
const table=assets['/artifacts/uorc-rule-table-v1.json'].bodyText;
const before=runtimeRuleInput(declaration,table);
function update(text,key,edit){
 const value=JSON.parse(text);
 delete value[key];
 edit(value);
 return JSON.stringify({...value,[key]:'blake3:'+digest(value)});
}
const next=update(declaration,'modelKappa',v=>v.inPrismRuntimeComplete=v.graphicalAuthoringOnly=true);
const rules=update(table,'kappa',v=>v.inPrismRuntimeComplete=true);
const after=runtimeRuleInput(next,rules);
assert.deepEqual(after.ranks,before.ranks);
assert.notEqual(after.kappa,before.kappa);
for(const [caps,body,error] of [
 [declaration,rules,/Stale/],[next,table,/Stale/],
 [update(next,'modelKappa',v=>v.graphicalAuthoringOnly=false),rules,/Split/],
 [update(next,'modelKappa',v=>v.hostToolchainRequired=true),rules,/Unreviewed/],
 [next,update(rules,'kappa',v=>v.ranks.find(x=>x.rank===30).ruleExpr=true),/Unreviewed/],
 [next,update(rules,'kappa',v=>v.ranks.reverse()),/Unreviewed/],
 [next,table.replace('false','true'),/Invalid digest/],
 [next+' ',rules,/Noncanonical/]
])assert.throws(()=>runtimeRuleInput(caps,body),error);
console.log('Two reviewed input shapes, eight substitutions rejected');
