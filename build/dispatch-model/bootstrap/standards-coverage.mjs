// The graphical release form and the standards service consume the same row contract.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
import {recordInstallation} from '../verifier/record-authoring.mjs';
import {recordingPath} from '../verifier/recording-input.mjs';

const slots=[490,657];
const {source,rules,links,change,finish}=await installation('record-authoring','standards-coverage',recordInstallation,slots);
const input=$input=>({$input}),get=(...$get)=>({$get}),eq=(...$equal)=>({$equal});
// The count operations in the frozen ABI use signed 32-bit integers.
source.graph.authoring.verification.verification.maximumCount=2147483647;
change('Number.isSafeInteger(row[key])&&row[key]>0','Number.isSafeInteger(row[key])&&row[key]>0&&row[key]<=contract.maximumCount');
const binding='standardsCoverage',selector=eq(input('name'),binding);
const projection=rules['compiler.modelInput'].output,allowed=projection.checks[0].unless.$all;
allowed[0].$some.from.$get[0].$data.names.push(binding);
// Preserve the previous installation's minimum checks when authoring future policies.
// Extra catalog bindings, constant fields, counts and a smaller limit can tighten it.
const policy=get(input('source'),'graph','authoring','verification','verification');
const readPolicy=(...path)=>get(input('policy'),...path);
const required=source.graph.authoring.verification.verification;
const countLimit=readPolicy('maximumCount'),counts=readPolicy('positiveCounts');
const minimum=[
 eq({$type:counts},'array'),eq({$type:countLimit},'integer'),eq(countLimit,{$integer:countLimit}),{$atLeast:[countLimit,1]},
 ...['catalogFields','fields'].flatMap(group=>Object.entries(required[group]).map(([key,value])=>eq(readPolicy(group,key),value))),
 ...required.positiveCounts.map(name=>({$some:{from:counts,as:'requiredCount',where:eq(input('requiredCount'),name)}}))
];
const validator='compiler.validWitnessPolicy';
slots.push(links.length);
rules[validator]={action:'return',inputs:['policy'],output:{$all:minimum}};
links.push({type:1,derive:'projection',service:validator,kinds:'v',action:'return',context:[],dependencies:[]});
links[490].dependencies.push(validator);
allowed.push({$any:[{$not:selector},{$all:[eq(input('service'),'standards.report'),{$project:[validator,policy]}]}]});
const choice=projection.value.$let[0][1].$branch;
choice[0]={$any:[selector,choice[0]]};
choice[1]={$branch:[selector,{kind:'document',value:policy},choice[1]]};

function bindReport(){
 const steps=rules['standards.report'].output.$let;
 const pass=steps.findIndex(([name])=>name==='pass');
 const every=steps[pass][1].$all.find(x=>x.$every).$every;
 const condition=every.where.$equal[0].$count;
 assert.equal(condition.as,'record');assert.equal(condition.where.$all.length,10);
 const contract=input('coverage'),field=input('column');
 const read=key=>get(input('record'),key);
 const keys=group=>({$keys:get(contract,group)});
 const each=(from,where)=>({$every:{from,as:'column',where}});
 const positive=n=>({$all:[eq({$type:n},'integer'),eq(n,{$integer:n}),{$atLeast:[n,1]},{$atLeast:[get(contract,'maximumCount'),n]}]});
 const catalogValue=get(input('profile'),get(contract,'catalogFields',field));
 condition.where={$all:[
   each(keys('catalogFields'),{$all:[eq({$type:catalogValue},'text'),{$greater:[{$length:catalogValue},0]},eq(read(field),catalogValue)]}),
   each(keys('fields'),eq(read(field),get(contract,'fields',field))),
   each(get(contract,'positiveCounts'),positive(read(field)))
 ]};
 steps.splice(pass,0,['coverage',{$model:binding}]);
 return [657];
}
await finish('function coversStandards(',bindReport,[recordingPath]);
