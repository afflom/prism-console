import assert from 'node:assert/strict';
export const service='compiler.chunks',asset='/artifacts/prism-workspace-source.json';

// Discover a single named binding from the returned expression. Paths are
// relative to the service output, including the path in a reopened checkpoint.
function binding(expression,name){
 const matches=[];
 function visit(node,path){
   if(!node||typeof node!=='object')return;
   if(Array.isArray(node.$let)){
     for(const [i,pair] of node.$let.entries()){
       if(Array.isArray(pair)&&pair[0]===name){
         assert.equal(pair.length,2,'Invalid binding '+name);
         matches.push({pair,path:[...path,'$let',i,1]});
       }
     }
   }
   if(Array.isArray(node))node.forEach((v,i)=>visit(v,[...path,i]));
   else for(const [k,v] of Object.entries(node))visit(v,[...path,k]);
 }
 visit(expression,[]);
 assert.equal(matches.length,1,'Expected one binding for '+name);
 return matches[0];
}

export function checkpointWidth(operations){
 const planners=operations.filter(edit=>edit.service===service);
 assert.equal(planners.length,1,'Expected one checkpoint planner');
 const [planner]=planners;
 assert.equal(planner.op,'setProjection');
 assert.equal(planner.path,undefined);
 const width=binding(planner.value,'width');
 const policy=binding(width.pair[1],'policy');
 assert.equal(policy.pair[1]?.artifacts?.[asset],32768,'Unexpected checkpoint width');
 return {op:'setProjection',service,path:[...width.path,...policy.path,'artifacts',asset],value:24576};
}
export function replaceWidth(rule){
 assert.deepEqual(rule.inputs,['args','action']);
 const output=structuredClone(rule.output);
 const {pair:width}=binding(output,'width');
 assert.equal(width[1]?.$branch?.length,3,'Unexpected chunk policy');
 const [valid,explicit,fallback]=width[1].$branch;
 assert.equal(fallback,46000);
 const input=$input=>({$input}),get=(...$get)=>({$get});
 // Existing explicit requests keep their established bounds. Only a missing
 // requested width uses the per-artifact default defined by the author.
 const requested=get(input('args'),'maxChunkBytes');
 const declared=get(input('policy'),'artifacts',get(input('args'),'path'));
 width[1]={$let:[
   ['policy',{artifacts:{[asset]:32768}}],
   ['profileWidth',declared],
   {$branch:[valid,explicit,{$branch:[
     {$all:[{$not:{$present:requested}},{$atLeast:[input('profileWidth'),1024]},{$atLeast:[60000,input('profileWidth')]}]},
     input('profileWidth'),fallback]}]}
 ]};
 return {op:'setProjection',service,value:output};
}
