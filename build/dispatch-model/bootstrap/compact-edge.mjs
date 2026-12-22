// Only discard trivia between tokens. Preserve line terminators by default,
// token spelling (including templates and regex), and every syntax node.
import assert from 'node:assert/strict';
import {parse} from 'acorn';
const ast=(text,tokens=[])=>JSON.stringify(parse(text,{ecmaVersion:'latest',sourceType:'module',onToken:tokens}),
 (k,v)=>k==='start'||k==='end'?undefined:typeof v==='bigint'?String(v):v);
export function equivalent(before,after){
 assert.ok(ast(before)===ast(after),'Edge program changed');
}
export function compactEdge(parts,joinStatements=false){
 return parts.map((text,i)=>{
   const stub=i===3?'':'null;';
   const body=text.replace('@prism:host@','__prismHost:0,').replace('@prism:issuerBindings@','__prismIssuer();')+stub;
   const tokens=[];
   ast(body,tokens);
   let result='',end=0;
   for(const token of tokens){
     const gap=body.slice(end,token.start);
     const spelling=body.slice(token.start,token.end);
     const left=result.at(-1)??'',right=spelling[0]??'';
     if(/copyright|license|@preserve/i.test(gap))result+=gap;
     else if(/[\r\n]/.test(gap)){
       // Joining after delimiters is opt-in and subject to the full AST comparison.
       if(!joinStatements||![';','{','}',','].includes(left))result+='\n';
     }
     else if(gap&&(/[\w$]/.test(left)&&/[\w$]/.test(right)||/[+\-\/]/.test(left)||/[.]/.test(right)))result+=' ';
     result+=spelling;
     end=token.end;
   }
   equivalent(body,result);
   if(stub)assert.ok(result.endsWith(stub));
   return result.slice(0,result.length-stub.length).replace('__prismHost:0,','@prism:host@').replace('__prismIssuer();','@prism:issuerBindings@');
 });
}
