// Derive the release byte limit from the encoder and binary paths from the
// media catalog. Only the markup-specific policy belongs to this workspace.
import assert from 'node:assert/strict';
import {installation} from './release-install.mjs';
const {source,controller,rules,change,finish}=await installation('statements','cuts',
 '4b5243e61be38b97ac311f7f4e3ffbc0941acd50032a5c430a7d46df93097e5d',[572,590,799]);
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input}),get=op('$get'),item=op('$item');
const guarded=rules['compiler.editOne'].output.$branch[2].$let[0][1].$branch[2].$branch[0].$all[1].$any;
guarded.push({$equal:[get(i('edit'),'service'),'emission.stage']});
source.graph.authoring.partitions={
 text:[{op:'utf8'}],
 files:[{path:'/index.html',steps:[{op:'utf8'},{op:'delimited',open:60,close:62},
  {op:'prefer',prefixes:['<section id="prism-viewport-','<nav id="prism-favorites-dock"']}]}]
};
const terms=get(item(get(i('root'),'runtime','services','emission.stage','output','$branch'),0),'$all');
// At this point publishMedia has lowered the recordings into binary assets.
const binary={$map:{from:{$keys:i('assets')},as:'filePath',
 where:{$present:get(i('assets'),i('filePath'),'bodyBase64')},select:i('filePath')}};
const plan={limit:item(get(item(terms,3),'$atLeast'),0),binary,
 rules:get(i('graph'),'authoring','partitions')};
let found=0;
function attach(x){
 if(!x||typeof x!=='object')return;
 if(x.statementChecks&&x.browserGuards){x.partitionPlan=plan;found++;return}
 for(const child of Object.values(x))attach(child);
}
attach(rules['compiler.assetDocuments']);
assert.equal(found,1);
const render=rules['compiler.controller'].output.value.$map.select.$branch[1].$join;
render.push('const partitionPlan=',{$json:get(i('ui'),'partitionPlan')},';\n');
const start=controller[4].indexOf('function stageParts(');
const stop=controller[4].indexOf('async function runCrossOsUserInteropCheck',start);
assert.ok(start>0&&stop>start);
change(controller[4].slice(start,stop),`function stageParts(path,bytes,limit){
if(!Number.isSafeInteger(limit)||limit<1)throw Error('Invalid release part size');
const {binary,rules}=partitionPlan;
const steps=binary.includes(path)?[]:rules.files.find(f=>f.path===path)?.steps??rules.text;
const parts=[];
for(let start=0;start<bytes.length;){
let end=Math.min(bytes.length,start+limit);
if(end<bytes.length)for(const step of steps){
if(step.op==='utf8'){
while(end>start&&(bytes[end]&192)===128)end--;
}else if(step.op==='delimited'){
const part=bytes.subarray(start,end),tag=part.lastIndexOf(step.open);
if(tag>part.lastIndexOf(step.close))end=start+tag;
}else if(step.op==='prefer'){
let best=start;
for(const word of step.prefixes){
for(let k=bytes.lastIndexOf(word.charCodeAt(0),end);k>best;k=bytes.lastIndexOf(word.charCodeAt(0),k-1)){
let j=1;while(j<word.length&&bytes[k+j]===word.charCodeAt(j))j++;
if(j===word.length){best=k;break}
}
}
if(best>start)end=best;
}else throw Error('Unknown release boundary');
}
if(end<=start)throw Error('Oversized indivisible item in '+path);
parts.push(bytes.subarray(start,end));start=end;
}
if(!parts.length)throw Error('Empty release asset '+path);
return parts;
}

`);
change('const CHUNK_SZ=38000;', 'const CHUNK_SZ=partitionPlan.limit;');
await finish('const partitionPlan={');
