// Align the release consumer with the standards witness emitted by Prism.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {installation as parent} from '../tests/testnet-console-inputs.mjs';
const {source,rules,change,finish}=await installation('testnet-console','standards-records',parent,[657]);
const contract=source.graph.authoring.verification;
assert.deepEqual(contract.verification,{allPassed:true,failedChecks:0});
contract.verification={
  fields:{conformance:'full',failedChecks:0},
  catalogFields:{standardId:'id',validatorIntegrity:'validatorIntegrity'},
  positiveCounts:['passedChecks','negativeChecks']
};
const rows=rules['standards.report'].output.$let;
const pass=rows.find(([key])=>key==='pass');
const checks=pass[1].$all.at(-1).$every.where.$equal[0].$count.where;
const field=(name,key)=>({$get:[{$input:name},key]});
pass[1].$all.push({$equal:[field('evidence','verifiedCount'),{$length:{$input:'records'}}]},
  {$equal:[field('evidence','failedChecks'),0]});
const distinct={$indexBy:{from:{$input:'standards'},as:'profile',where:true,key:field('profile','id'),select:true}};
pass[1].$all.push({$equal:[{$length:{$keys:distinct}},{$length:{$input:'standards'}}]});
checks.$all=[
  ...Object.entries(contract.verification.catalogFields).map(([key,sourceKey])=>({$equal:[field('record',key),field('profile',sourceKey)]})),
  ...Object.entries(contract.verification.fields).map(([key,value])=>({$equal:[field('record',key),value]})),
  ...contract.verification.positiveCounts.flatMap(key=>{
    const n=field('record',key);
    return [{$equal:[{$type:n},'integer']},{$equal:[n,{$integer:n}]},{$atLeast:[n,1]}];
  })
];
rows.at(-1).failedChecks={$optional:{$when:[{$input:'pass'},0]}};
const old=`const ids=JSON.parse(bundle.assets[c.catalog].bodyText).standards.map(row=>row.id);
requireMatch(matches(s,c.standards)&&matches(s,subject)&&ids.length>0&&ids.length===new Set(ids).size&&
s.verifiedCount===ids.length&&Array.isArray(s.verifications)&&s.verifications.length===ids.length&&
ids.every(id=>typeof id==='string'&&id.length&&s.verifications.some(row=>row?.id===id&&matches(row,c.verification)&&
Number.isSafeInteger(row.passedChecks)&&row.passedChecks>0)),'Independent standards evidence is missing or incomplete.');`;
change(old,`const catalog=JSON.parse(bundle.assets[c.catalog].bodyText).standards;
requireMatch(matches(s,c.standards)&&matches(s,subject)&&s.verifiedCount===catalog.length&&
coversStandards(catalog,s.verifications,c.verification),'Independent standards evidence is missing or incomplete.');`);
const start='async function checkedGraphOperations';
assert.equal(contract.standards.independent,true);
// The generic renderer evaluates the field bindings supplied by the model.
const matcher=`function coversStandards(catalog,rows,contract){
 if(!Array.isArray(catalog)||!catalog.length||!Array.isArray(rows)||rows.length!==catalog.length)return false;
 const ids=new Set();
 return catalog.every(profile=>{
   if(typeof profile?.id!=='string'||!profile.id||ids.has(profile.id))return false;
   ids.add(profile.id);
   return rows.filter(row=>row&&Object.entries(contract.catalogFields).every(([name,key])=>
     typeof profile[key]==='string'&&profile[key].length&&row[name]===profile[key])&&
     Object.entries(contract.fields).every(([key,value])=>row[key]===value)&&
     contract.positiveCounts.every(key=>Number.isSafeInteger(row[key])&&row[key]>0)).length===1;
 });
}
`;
change(start,matcher+start);
await finish('function coversStandards(');
