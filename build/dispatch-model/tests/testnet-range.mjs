import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
const read=name=>readFileSync('build/'+name+'-seed.json');
const current=read('testnet-range'),prior=read('testnet-drafts');
const plan=bytes=>JSON.parse(JSON.parse(bytes).assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.services['compiler.rangePlan'].output;
const before=plan(prior),after=plan(current);
const decode=after.value.$branch[1].$let[0][1].$reduce;
const dictionary=decode.from.$let[0][1].$get[0].$data.rows;
let total=0,references=0;
for(let choice=after.bindings[1][1];choice.$branch;choice=choice.$branch[2]){
  for(const recipe of Object.values(choice.$branch[1].$get[0].$data)){
    recipe.rows=recipe.rows.map(row=>{
      total++;
      if(Array.isArray(row))return row;
      references++;
      assert.ok(Number.isInteger(row)&&row>=0&&row<dictionary.length);
      return dictionary[row];
    });
  }
}
decode.from=decode.from.$let[1].$map.from;
assert.deepEqual(after,before);
const proof=verifyFormDistribution(current,read('factor'),[],{
 bundle:'163d43d81c2dfbd01a6bdcc018399dc65d83619d56fbbcff421d7922d91a7412',
 kernel:'3c9560065fe36ef8ac8cf0d1807c6db8880e29475b5e538deef42ed7a58976df'
},prior);
writeFileSync('build/testnet-range-review.json',JSON.stringify({...proof,total,references,
  sharedRows:dictionary.length,savedBytes:prior.length-current.length,bytes:current.length},null,2)+'\n');
