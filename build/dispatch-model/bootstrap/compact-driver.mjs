// Normalize whitespace between tokens in the installed browser adapter.
// Preserve comments, quoted data, template literals and all line breaks.
import {parse} from 'acorn';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const ast=(text,options={})=>parse(text,{ecmaVersion:'latest',sourceType:'module',...options});
const hash=tree=>createHash('sha256').update(JSON.stringify(tree,(k,v)=>k==='start'||k==='end'?undefined:typeof v==='bigint'?String(v):v)).digest('hex');
export function compactDriver(parent,previous,current){
 let original=parent;
 for(const n of [2,4,6]){
   assert.equal(original.split(previous[n]).length,2);
   original=original.replace(previous[n],()=>current[n]);
 }
 const tokens=[],comments=[],tree=ast(original,{onToken:tokens,onComment:comments});
 const all=[...tokens,...comments].sort((a,b)=>a.start-b.start);
 let compact=original;
 for(const n of [2,4,6]){
   const text=current[n],offset=original.indexOf(text),limit=offset+text.length;
   let at=offset,output='';
   for(let i=1;i<all.length;i++){
     const left=all[i-1].end,right=all[i].start;
     if(left<offset||right>limit||right<=left)continue;
     const gap=original.slice(left,right);
     if(!/^[ \t\r\n]+$/.test(gap))continue;
     if(!gap.includes('\n')&&!/[(){};,=:?\[\]]/.test(original[left-1]+original[right]))continue;
     output+=original.slice(at,left)+gap.replace(/[ \t]/g,'');
     at=right;
   }
   output+=original.slice(at,limit);
   compact=compact.replace(text,()=>output);
   current[n]=output;
 }
 const before=hash(tree);
 assert.equal(hash(ast(compact)),before);
 console.log('Browser AST',before,'bytes saved per copy',Buffer.byteLength(original)-Buffer.byteLength(compact));
}
