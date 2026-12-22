import {protocolSeed,edgeProtocol} from '../verifier/protocol.mjs';
// Find remaining literal decisions by enclosing function. Counts are review
// leads, never an admission metric. Exclude every model-generated span.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {sections} from '../verifier/driver-ports.mjs';
import {manifestProgram} from '../verifier/manifest-rules.mjs';
import {cutSeed} from '../verifier/browser-release.mjs';
import {sealedSeed} from '../verifier/sealed.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=name=>readFileSync('build/'+name+'.json');
function inventory(profile,pin){
 const raw=read(profile+'-seed');
 assert.equal(sha(raw),pin);
 const bundle=JSON.parse(raw);
 const doc=id=>JSON.parse(bundle.assets['/artifacts/prism-'+id+'.json'].bodyText);
 const source=doc('workspace-source'),blocks=sections(source,doc('runtime-library').drivers);
 const spans={
  '/manager-app.js':[blocks.stateWrites,blocks.eventInputs,blocks.rowEffects,blocks.browserBindings+manifestProgram(source)],
  '/artifacts/edge-translator-shim.js':[blocks.host,blocks.issuerBindings,...(source.runtime.workspaceProtocol?[edgeProtocol(source.runtime)]:[])]
 };
 const {modules}=JSON.parse(read(profile+'-boundary'));
 const rows=[];
 for(const {path,sha256} of modules){
   const code=bundle.assets[path].bodyText;
   assert.equal(sha(code),sha256);
   const generated=spans[path].map(text=>{
     const start=code.indexOf(text);
     assert.ok(start>=0&&start===code.lastIndexOf(text));
     return [start,start+text.length];
   });
   const tree=parse(code,{sourceType:'module',ecmaVersion:'latest',locations:true});
   const literal=node=>node?.type==='Literal'&&['string','number','boolean'].includes(typeof node.value);
   for(const statement of tree.body){
     const root=statement.declaration??statement;
     const name=root.id?.name??root.declarations?.[0]?.id?.name??'(top level)';
     if(name==='wireEvents')continue;
     const tests=[];
     function visit(node){
       if(generated.some(([a,b])=>a<=node.start&&node.end<=b))return;
       const {type,operator,left,right,test,callee}=node;
       const comparison=type==='BinaryExpression'&&['===','!==','==','!=','>','>=','<','<='].includes(operator)&&
         (literal(left)||literal(right))&&left.operator!=='typeof'&&right.operator!=='typeof';
       const member=type==='CallExpression'&&callee.property?.name==='includes'&&callee.object?.type==='ArrayExpression'&&callee.object.elements.every(literal);
       const option=type==='SwitchCase'&&literal(test);
       if(comparison||member||option){
         const target=option?test:node;
         tests.push({line:node.loc.start.line,expression:code.slice(target.start,target.end).replaceAll(/\s+/g,' ').slice(0,150)});
       }
       for(const child of Object.values(node)){
         if(Array.isArray(child)){for(const c of child)if(c?.type)visit(c)}
         else if(child?.type)visit(child);
       }
     }
     visit(statement);
     if(tests.length)rows.push({path,name,line:statement.loc.start.line,count:tests.length,tests});
   }
 }
 return rows.sort((a,b)=>b.count-a.count);
}
const protocol=process.argv.includes('--protocol');
const parent=protocol?sealedSeed:cutSeed,bundle=protocol?protocolSeed:sealedSeed,profile=protocol?'protocol':'sealed';
const previous=inventory(protocol?'sealed':'cuts',parent),current=inventory(profile,bundle);
const count=rows=>rows.reduce((n,r)=>n+r.count,0);
const changed=(protocol?['checkedGraphOperations','runWorkspaceFlow']:['reviewHandoff','selectService','showContract','signAndSubmitDraft']).map(name=>{
 const total=rows=>count(rows.filter(r=>r.name===name));
 return {name,before:total(previous),after:total(current)};
});
const report={scope:'Literal comparisons, switch cases and membership tests outside generated regions. Includes ordinary host behavior. No completeness claim.',
 parent,bundle,previous:count(previous),remaining:count(current),changed,current};
writeFileSync('build/'+profile+'-host-rules.json',JSON.stringify(report,null,2)+'\n');
console.log(report.previous,report.remaining,changed);
console.log(current.slice(0,10).map(r=>[r.name,r.count]));
