// Review complete and earlier images without rebuilding any input here.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const path='/artifacts/prism-workspace-source.json';
const ui='/artifacts/console-ui-model.json';
const profile=s=>s.models[ui].configuration.accountProfile;
function chain(s){
 let arm=s.runtime.services['compiler.controller'].output.value.$map.select.$branch;
 while(!arm[0].$equal?.[0]?.$type)arm=arm[2].$branch;
 const parts=[];
 for(let node=arm[1];node.$branch;node=node.$branch[2])parts.push(node);
 return parts;
}
for(const [name,sha] of [
 ['measured-owner','851727026f01ce4a4e0d2d55790ea32d7f2d2cc4bbd978e5387ab144db2e17d8'],
 ['measured-profile','38ac09531fc27473580d7e29480aae1e1e5f589f8b22358f5bc518fc1be5a927'],
 ['signing-combined','59bc5508d9fc5edf3b17b8e115550ff01492472f8f3a74e33c97f070751ea026'],
 ['account-profile','32ea416e75320c6fed7fe4451a466c566cd7620b5bbeda86c49f49b935f11baa']
]){
 const raw=readFileSync('build/'+name+'.json');
 assert.equal(createHash('sha256').update(raw).digest('hex'),sha);
 const image=JSON.parse(raw),src=image.assets[path],base=JSON.parse(src.bodyText);
 const review=runtimeReview(image);
 let refused=0;
 function reject(edit){
   const s=JSON.parse(src.bodyText);
   edit(s);
   const bodyText=JSON.stringify(s);
   assert.notEqual(bodyText,src.bodyText);
   const altered={...image,assets:{...image.assets,[path]:{...src,bodyText}}};
   assert.throws(()=>runtimeReview(altered),assert.AssertionError);
   refused++;
 }
 if(profile(base)){
   reject(s=>profile(s).editable.selectionPolicy='unknown');
   const op='setAccountGuestLabel';
   const schema=s=>s.graph.contextSchema.properties.edits.items;
   const plan=s=>s.runtime.services['compiler.editDecision'].output;
   function find(node,predicate){
     if(!node||typeof node!=='object')return;
     if(predicate(node))return node;
     for(const child of Object.values(node)){
       const hit=find(child,predicate);
       if(hit)return hit;
     }
   }
   reject(s=>{
     const menu=find(s.models[ui].document,n=>n.attributes?.id==='workspace-target');
     menu.children=menu.children.filter(n=>n.attributes?.value!==op);
   });
   reject(s=>s.graph.authoring.fields[op].edit.op='setDndLabel');
   reject(s=>schema(s).properties.op.enum.push(op));
   reject(s=>schema(s).allOf.find(c=>c.if?.properties?.op?.const==='defineContract').then.properties.value.items.enum.push(op));
   reject(s=>delete plan(s).bindings.find(([name])=>name==='allowed')[1].$get[0].$data[op]);
   reject(s=>find(plan(s).value,n=>n.$present?.$get?.[0]?.$data?.[op]).$present.$get[0].$data[op]='dnd');
   reject(s=>find(plan(s).value,n=>n.key?.$get?.[0]?.$data?.[op]).target.$get[3]='storage');
   reject(s=>find(plan(s).checks,n=>n.$any?.[0]?.$not?.$equal?.[1]==='setAccountSelectionPolicy').$any.pop());
 }
 if(base.runtime.signingJourney)reject(s=>s.runtime.signingJourney.attempts=7);
 const length=chain(base).length;
 for(let i=1;i<length;i++){
   reject(s=>{const arms=chain(s);arms[i-1].$branch[2]=arms[i].$branch[2]});
   reject(s=>{const a=chain(s)[i];a.$branch[2]=structuredClone(a)});
   reject(s=>chain(s)[i].$branch[0].$equal[1]='@prism:unexpected@');
   reject(s=>chain(s)[i].$branch[0].$equal[0]={$input:'unexpected'});
   reject(s=>chain(s)[i].$branch[1]={$input:'piece'});
   if(i+1<length)reject(s=>{
     const arms=chain(s),a=arms[i].$branch,b=arms[i+1].$branch;
     [a[0],a[1],b[0],b[1]]=[b[0],b[1],a[0],a[1]];
   });
 }
 console.log(name,review.decisions.counts,refused,'alterations refused');
}
