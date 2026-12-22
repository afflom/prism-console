// Probe the compiled planner and independently replay its proposed changes.
// Only the test module's export section differs from the reviewed kernel.
import assert from 'node:assert/strict';
import Ajv from 'ajv';
import {execFileSync} from 'node:child_process';
import {loadHost,sourcePath} from './runtime.mjs';
import {replayEditorCase} from '../verifier/editor-cases.mjs';

export async function checkEditorCaseContract(bundle){
 const model=JSON.parse(bundle.assets[sourcePath].bodyText);
 const catalog=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
 const index=catalog.functions.findIndex(row=>row.service==='compiler.planEditorCase');assert.ok(index>=0);
 const wasm=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:24<<20});
 const wat=wasm('print',Buffer.from(bundle.wasmBase64,'base64')).toString();
 const bytes=wasm('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "plan" (func '+(catalog.imports.length+index)+')))');
 const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
 const forms=model.graph.authoring.forms,targets=Object.keys(forms).filter(key=>forms[key].type==='text'&&forms[key].edit.op!=='defineEditCase');
 const edit={op:'defineEditCase',control:'requireTestnetMatch/builtSource',value:'Review/Source'};
 const invalidNames=['','/A','A/','One/Two/Three','Space /Case','Long/'+'A'.repeat(31),'Š/Source',7,null].map(value=>({...edit,value}));
 const invalid=[...invalidNames,{...edit,control:'unknown'},{...edit,control:'defineCase/'+edit.control},{...edit,extra:'property'}];
 const manifest=JSON.parse(bundle.assets['/mcp-manifest.json'].bodyText);
 const schema=name=>manifest.tools.find(tool=>tool.name===name).inputSchema;
 const editSchemas=[schema('prism_compile').then.properties.context.properties.edits.items,
   schema('prism_workspace_draft').properties.edits.items];
 for(const spec of editSchemas){
   const validate=new Ajv({strict:false}).compile(spec);
   for(const control of [...targets,'case/Review/Source'])assert.ok(validate({...edit,control}),JSON.stringify(validate.errors));
   for(const bad of [...invalidNames,{...edit,control:''},{...edit,extra:'property'}])assert.equal(validate(bad),false);
 }
 const current=structuredClone(model);replayEditorCase(current,edit);
 const rows=[];
 for(const portable of [false,true]){
   const mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
   const env=host.createHostEnv(),vm=await host.instantiateKernel(mod,env.imports);env.attach(vm);
   const root=env.alloc({graph:{authoring:{forms}}}),child=env.alloc({graph:{authoring:{forms:current.graph.authoring.forms}}});
   const plan=(id,value)=>env.get(vm.exports.plan(id,env.alloc(value)));
   for(const [id,controls] of [[root,targets],[child,['case/Review/Source']]]){
     for(const control of controls){
       const result=plan(id,{...edit,control,value:'A'.repeat(30)+'/Z'});
       assert.equal(result.key,'case/'+'A'.repeat(30)+'/Z');
       assert.deepEqual(result.source,forms[control]??forms[edit.control]);
       assert.deepEqual(result.registration,{type:'text',edit:{op:edit.op,control:result.key}});
     }
   }
   const refuse=(id,operation,source)=>{
     assert.deepEqual(plan(id,operation),{error:'INVALID_EDITOR_CASE'});
     assert.throws(()=>replayEditorCase(source,operation));
   };
   invalid.forEach(operation=>refuse(root,operation,model));
   refuse(child,edit,current);
   rows.push({engine:portable?'portable':'native',installedBases:targets.length,authoredBases:1,refused:invalid.length+1});
 }
 return rows;
}
