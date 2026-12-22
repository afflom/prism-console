import assert from 'node:assert/strict';
export const service='compiler.chunks',asset='/artifacts/prism-workspace-source.json';
const selected=['$branch',1,'$let',1,1];
export const policyPath=[...selected,'$let',0,1,'artifacts',asset];
export function replaceWidth(rule){
 assert.deepEqual(rule.inputs,['args','action']);
 const output=structuredClone(rule.output);
 const width=output.$branch[1].$let.find(pair=>pair[0]==='width');
 assert.equal(width,output.$branch[1].$let[1]);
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
export const reviseWidth={op:'setProjection',service,path:policyPath,value:24576};
