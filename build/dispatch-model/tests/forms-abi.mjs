import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {loadHost,sourcePath} from './runtime.mjs';
import assert from 'node:assert/strict';
const raw=readFileSync('build/forms-seed.json'),doc=JSON.parse(raw);
const seed=createHash('sha256').update(raw).digest('hex');
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const op=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:24<<20});
const wat=op('print',Buffer.from(doc.wasmBase64,'base64')).toString();
const bytes=op('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "form" (func 851))(export "replay" (func 581)))');
const results=[];
for(const portable of [false,true]){
 const env=host.createHostEnv(),mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
 const instance=await host.instantiateKernel(mod,env.imports);env.attach(instance);
 const source=JSON.parse(doc.assets[sourcePath].bodyText),root=env.alloc(source);
 const form=(control,text='',selected=[],path=[],state='')=>({op:'submitForm',control,value:{text,selected,path,state}});
 const call=edit=>env.get(instance.exports.form(root,env.alloc(edit)));
 let accepted=0,refused=0;
 function test(input,expected){
   const result=call(input);
   assert.deepEqual(result,{edits:[expected]},JSON.stringify({input,result}).slice(0,460));
   accepted++;
 }
 const bad=edit=>{
   const r=call(edit);assert.ok(r?.error&&!r.edits,JSON.stringify({edit,r}).slice(0,470));refused++;
 };
 test(form('setTitle','Hello'),{op:'setTitle',value:'Hello'});
 test(form('setFlowPolicy/initialCredits','5'),{op:'setFlowPolicy',field:'initialCredits',value:5});
 test(form('setReaderLimit/queryVariable.limit','7'),{op:'setReaderLimit',setting:'queryVariable.limit',value:7});
 const ids=['setFlowPolicy/initialCredits','setFlowPolicy/maxCredits'];
 test(form('defineContract/integer','Pair',ids),{op:'defineContract',control:'Pair',value:ids});
 const ui=source.models['/artifacts/console-ui-model.json'];
 const machine=ui.builtInPrisms.find(x=>x.prism==='prism-shell').facets.uml;
 const edge=machine.transitions[0],state=machine.states.find(x=>x!==edge.to);
 test(form('setTransition/prism-shell','',['0'],[],state),{op:'setTransition',prism:'prism-shell',from:edge.from,event:edge.event,value:state});
 let transitionChecks=0;
 for(const {prism,facets:{uml}} of ui.builtInPrisms){
   for(const [index,edge] of uml.transitions.entries())for(const state of uml.states){
     const input=form('setTransition/'+prism,'',[String(index)],[],state);
     if(edge.to===state)bad(input);
     else test(input,{op:'setTransition',prism,from:edge.from,event:edge.event,value:state});
     transitionChecks++;
   }
 }
 assert.equal(transitionChecks,81);
 const seen=new Set();
 let forms=0,fields=0;
 function visit(node){
   if(!node||typeof node!=='object')return;
   if(node.attributes?.id!=='workspace-target')return Object.values(node).forEach(visit);
   for(const option of node.children.flatMap(n=>n.element==='optgroup'?n.children:[n])){
     const key=option.attributes.value;
     if(!key.startsWith('defineProjection/'))continue;
     assert.ok(!seen.has(key));seen.add(key);
     const preset=option.attributes['data-edit'];
     test(form(key,'Alpha'),preset?JSON.parse(preset):{op:'defineProjection',control:key.split('/')[1],value:'Alpha'});
     forms++;
   }
 }
 visit(ui.document);
 assert.deepEqual([...seen],Object.keys(source.graph.authoring.forms));
 for(const key of Object.keys(source.graph.authoring.fields)){
   const [op,id]=key.split('/');
   const target={setFlowPolicy:'field',setReaderLimit:'setting',setRoute:'control',setControlLabel:'control'}[op];
   const value=['setFlowPolicy','setPartBytes','setReaderLimit'].includes(op)?9:'Hello';
   test(form(key,String(value)),{op,...(target?{[target]:id}:{}),value});
   fields++;
 }
 // Independently sample scalar leaves, across every service with literals.
 const samples={boolean:0,number:0,string:0};
 let projections=0;
 for(const [name,definition] of Object.entries(source.runtime.services)){
   const found=new Set();
   function leaf(value,path){
     if(!value&&value!==false&&value!==0)return;
     if(typeof value==='object'){
       for(const [k,n] of Object.entries(value)){
         if(['$input','$context','$model','$absent'].includes(k))continue;
         if(['$project','$observe'].includes(path.at(-1))&&k==='0')continue;
         if(path.at(-1)==='$refresh'&&k!=='1')continue;
         if(path[0]==='$cases'&&path.length===2&&k==='id')continue;
         leaf(n,[...path,Array.isArray(value)?Number(k):k]);
       }
       return;
     }
     const t=typeof value;
     if(found.has(t)||path.length>48||path.some(x=>['__proto__','constructor','prototype',''].includes(x)))return;
     const replacement={boolean:!value,number:17,string:'Checked'}[t];
     if(replacement===undefined)return;
     test(form('setProjection/'+name,String(replacement),['0'],path),{op:'setProjection',service:name,path,value:replacement});
     found.add(t);samples[t]++;
   }
   leaf(definition.output,[]);
   if(found.size)projections++;
 }
 const service=source.runtime.services['compiler.editContract'];
 const path=['$branch',0,'$all',0,'$equal',1];
 assert.equal(path.reduce((v,k)=>v[k],service.output),3);
 test(form('setProjection/compiler.editContract','4',[],path),{op:'setProjection',service:'compiler.editContract',path,value:4});
 for(const raw of ['','1.4','0x1','01','true',' 6','4294967296','1e2','Infinity','[1]','1 '])bad(form('setPartBytes',raw));
 for(const target of ['','__proto__','constructor','setProjection','unknown','defineProjection/group/other','setTransition/unknown','defineContract/text','applyContract'])
   bad(form(target,'x',ids));
 bad(form('setTransition/prism-shell','',['0'],[],edge.to));
 bad(form('setTransition/prism-shell','',['-1'],[],state));
 bad(form('setProjection/compiler.editContract','4',[],['constructor']));
 bad(form('setProjection/compiler.editContract','4',[],['$branch',0]));
 bad(form('setTitle','bad',[],['x']));
 bad({...form('setTitle','ignored'),authority:'operator'});
 bad({...form('setTitle'),value:{...form('setTitle').value,edit:{op:'setTitle',value:'override'}}});
 assert.equal(JSON.stringify(source),doc.assets[sourcePath].bodyText);
 const run=edits=>env.get(instance.exports.replay(root,env.alloc({edits,expectedSource:doc.manifest.sourceBlake3}),env.alloc(doc.manifest.sourceBlake3),env.alloc({})));
 assert.equal(run([form('setTitle','z'),form('setTitle','y')]).error,'INVALID_FORM');
 const r=run([form('defineContract/integer','Pair',ids)]);
 assert.equal(r.error,undefined);
 test(form('applyContract','5',['Pair']),{op:'applyContract',control:'Pair',value:5});
 assert.equal(run([form('applyContract','5',['Pair'])]).error,undefined);
 const policy=source.models['/artifacts/flow-control-model.json'].backpressurePolicy;
 assert.deepEqual([policy.initialCredits,policy.maxCredits],[5,5]);
 results.push({engine:portable?'portable':'native',accepted,refused,transitionChecks,fields,forms,projections,samples});
 console.log(results.at(-1));
}
writeFileSync('build/forms-abi.json',JSON.stringify({seed,results},null,2)+'\n');
