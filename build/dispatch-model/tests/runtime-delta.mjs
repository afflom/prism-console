// Compare each library/mixed callback, preserving repeated anonymous functions.
// AST identity is stricter than comparing counts across implementation groups.
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {parse} from 'acorn';
import assert from 'node:assert/strict';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
function inventory(file,pin){
 const raw=readFileSync('build/'+file+'.json');
 assert.equal(sha(raw),pin);
 const bundle=JSON.parse(raw),review=runtimeReview(bundle);
 const groups=new Map();
 for(const module of review.callbacks.modules){
   const program=bundle.assets[module.path].bodyText,functions=new Map();
   function visit(node){
     if(!node?.type)return;
     if(['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(node.type)){
       const {line,column}=node.loc.start;
       functions.set(line+':'+column,node);
     }
     for(const value of Object.values(node)){
       if(Array.isArray(value))value.forEach(visit);
       else if(value?.type)visit(value);
     }
   }
   visit(parse(program,{ecmaVersion:'latest',sourceType:'module',locations:true}));
   for(const {entry,callbacks,classification} of module.rows){
     assert.ok(!groups.has(entry));
     const rows=callbacks.map(c=>{
       const node=functions.get(c.line+':'+c.column);
       assert.equal(sha(program.slice(node.start,node.end)),c.sha256);
       const tree=JSON.stringify(node,(k,v)=>['start','end','loc'].includes(k)?undefined:typeof v==='bigint'?String(v):v);
       return {name:c.name,kind:c.kind,hash:sha(tree)};
     });
     groups.set(entry,{classification,rows});
   }
 }
 return groups;
}
const base=inventory('handoff-files-child','197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const expanded=process.argv.includes('--expanded');
const combined=expanded?inventory('runtime-expanded','89efdfd334f0bc5353d2978ab61ab2a458a46f1f480a168b193909e3caa92236'):inventory('runtime-integration','5d28454653f4c8d950093bcdeac62025e92fd8a9070776baa4c0440309dcef4b');
assert.deepEqual([...base.keys()],[...combined.keys()]);
const report=[];
for(const [entry,{classification,rows}] of combined){
 const previous=base.get(entry);
 assert.deepEqual(classification,previous.classification);
 const remaining=previous.rows.slice(),changes=[];
 for(const row of rows){
   const index=remaining.findIndex(r=>r.hash===row.hash&&r.kind===row.kind&&r.name===row.name);
   if(index<0)changes.push(row);
   else remaining.splice(index,1);
 }
 const category=classification.category;
 if(category!=='model-target')assert.deepEqual([...changes,...remaining],[],entry);
 report.push({entry,category,before:previous.rows.length,after:rows.length,
   unchanged:rows.length-changes.length,removedOrChanged:remaining,addedOrChanged:changes});
}
writeFileSync(expanded?'build/expanded-delta.json':'build/runtime-delta.json',JSON.stringify(report,null,2)+'\n');
console.log('Compared',report.length,'groups, changed',report.filter(r=>r.removedOrChanged.length||r.addedOrChanged.length).map(r=>r.entry));
