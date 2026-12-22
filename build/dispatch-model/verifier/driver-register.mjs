import {uploadProgram} from './upload-records.mjs';
// Trace a rule to its rows, host inputs and emitted assets in both directions.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {fileProgram} from './manifest-rules.mjs';
import {relationProgram} from './relations.mjs';
import {sections,driverGroups} from './driver-ports.mjs';
import {reviewAdapters} from './adapters.mjs';
export function driverRegister(bundle){
 const source=JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
 const groups=driverGroups(source);
 const emitted=sections(source,JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).drivers);
 const {bundleSha256,scripts}=reviewAdapters(bundle);
 const index=new Map(),definitions=[],outputs=[];
 function register(definition){
   definitions.push(definition);
   for(const op of definition.operations){
     if(!index.has(op))index.set(op,[]);
     index.get(op).push(definition.id);
   }
 }
 const target={mediaNetwork:'media.description',worker:'/sw.js',host:'/artifacts/edge-translator-shim.js',issuerBindings:'/artifacts/edge-translator-shim.js'};
 for(const [section,programs] of Object.entries(groups)){
   const path=target[section]??'/manager-app.js';
   const text=emitted[section];
   if(section==='mediaNetwork'){
     const output=source.runtime.services['compiler.intrinsicCatalog'].output;
     const rule=(output.$data??output.$let[1].$with[0].$data).operators.$mediaScript;
     assert.ok(JSON.stringify(rule.body).includes(JSON.stringify(['compiler.driverModule',['literal','mediaNetwork']])));
   }else assert.equal(bundle.assets[path].bodyText.split(text).length,2);
   const byteLength=Buffer.byteLength(text);
   outputs.push({section,path,byteLength,sha256:createHash('sha256').update(text).digest('hex')});
   for(const {name,rows,output} of programs){
     const id=section+'.'+name;
     const reachable=new Set(),operations=new Set(),reads=new Set();
     function walk(i){
       if(reachable.has(i))return;
       const {operation,operands=[],value}=rows[i];
       reachable.add(i);operations.add(operation);
       if(operation==='reference')reads.add(value);
       for(const j of operands){assert.ok(Number.isInteger(j)&&j>=0&&j<i);walk(j)}
     }
     walk(output);
     assert.equal(reachable.size,rows.length,id+' contains unused operands');
     register({id,section,path,nodes:rows.length,operations:[...operations].sort(),references:[...reads].sort()});
   }
 }
 const catalog=source.graph.authoring,path='/manager-app.js';
 function trace(section,text,type,required){
   if(!text)return;
   assert.equal(bundle.assets[path].bodyText.split(text).length,2);
   outputs.push({section,path,byteLength:Buffer.byteLength(text),sha256:createHash('sha256').update(text).digest('hex')});
   const rules=Object.entries(catalog.contracts).filter(([,v])=>v.type===type);
   for(const [name,refs] of [...required,...rules.map(([name,rule])=>['contract.'+name,rule.targets])]){
     const operations=type==='manifest'?[...new Set(refs)].sort():['equal'];
     register({id:section+'.'+name,section,path,nodes:type==='manifest'?refs.length:1,
       operations,references:[...refs],dependencies:[...new Set(refs.map(x=>type==='manifest'?'manifest':x.split('.')[0]))]});
   }
 }
 trace('draftFiles',fileProgram(source),'manifest',[['required',['manifest/path','manifest/count','manifest/media']]]);
 trace('checkPrivateRelations',relationProgram(source),'match',(catalog?.requiredRelations??[]).map((pair,n)=>
   ['required.'+n,pair.map(({record,field})=>record+'.'+field)]));
 const program=uploadProgram(source);
 if(program){
   assert.equal(bundle.assets[path].bodyText.split(program).length,2);
   const section='uploadChecks';
   outputs.push({section,path,byteLength:Buffer.byteLength(program),sha256:createHash('sha256').update(program).digest('hex')});
   for(const [group,list] of Object.entries(catalog.browserGuards??{required:catalog.uploadChecks}))
   for(const [n,[op,left,right]] of list.entries())
     register({id:section+'.'+group+'.'+n,section,path,nodes:1,operations:[op],references:(op==='same'||op==='samePresent'?[left,right]:[left]).map(field=>Array.isArray(field)?field.join('.'):field)});
 }
 const operations=Array.from(index,([operation,consumers])=>({operation,consumers:consumers.sort()})).sort((a,b)=>b.consumers.length-a.consumers.length||a.operation.localeCompare(b.operation,'en'));
 assert.equal(new Set(definitions.map(r=>r.id)).size,definitions.length);
 for(const [path,entry] of Object.entries(scripts))
   assert.equal(outputs.filter(x=>x.path===path).reduce((n,x)=>n+x.byteLength,0),entry.sources.driverModel);
 const unresolved=Object.entries(scripts).map(([path,{functionOrigins:f}])=>({path,library:f.library??0,mixed:f.mixed??0}));
 return {bundleSha256,outputs,operations,definitions,unresolved};
}
