// An isolated child of the reviewed lexical image. No release pin changes.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
const pack=x=>Buffer.from(JSON.stringify(x));
const hash=x=>createHash('sha256').update(x).digest('hex');
const library='/artifacts/prism-runtime-library.json';
export function installStudioOperation(source,lib,host){
 const ui=source.models['/artifacts/console-ui-model.json'];
 const op='setStudioOperation',fields=source.graph.authoring.fields;
 const plan=source.runtime.services['compiler.editDecision'];
 const slot=lib.kernel.functions.find(f=>f.service==='compiler.editDecision');
 const layout=()=>host.blake3Hex(Buffer.from(canonical(plan)));
 assert.deepEqual(slot.layouts,[layout()]);
 assert.ok(!Object.hasOwn(fields,op));
 ui.configuration.studio.select.initial='first';
 const {bindings,checks}=plan.output;
 bindings.find(([key])=>key==='allowed')[1].$get[0].$data[op]=[];
 const item=source.graph.contextSchema.properties.edits.items;
 item.properties.op.enum.push(op);
 item.allOf.find(c=>c.if?.properties?.op?.const==='defineContract').then.properties.value.items.enum.push(op);
 const label='Initial Studio operation (first or template name)';
 fields[op]={label,type:'text',edit:{op}};
 let inserted=0;
 function visit(nodes){
   if(!Array.isArray(nodes))return;
   const at=nodes.findIndex(n=>n?.element==='option'&&n.attributes?.value==='setStudioPaths');
   if(at>=0){nodes.splice(at+1,0,{element:'option',attributes:{value:op},children:[label]});inserted++}
   for(const node of nodes)visit(node?.children);
 }
 visit(ui.document);
 assert.equal(inserted,1);
 const selected={$equal:[{$input:'input.op'},op]},value={$input:'input.value'};
 const text=checks.find(c=>c.error==='INVALID_EDIT_TEXT');
 text.unless.$any[1].$all.push({$any:[{$not:selected},{$equal:[value,'first']},
   {$some:{from:{$keys:{$get:[{$input:'ui'},'configuration','display','studio','templates']}},as:'template',where:{$equal:[{$input:'template'},value]}}}]});
 const choices=plan.output.value.$branch;
 const members=choices[0].$any.map(x=>x.$present?.$get[0].$data).find(x=>x?.setStudioPaths);
 members[op]=true;
 if(members.setReleaseRefresh){
   // Both predicates only test presence in literal maps keyed by input.op.
   // Merge their domains to stay inside the 1024-expression budget.
   const maps=choices[0].$any.map(test=>{
     const data=test.$present.$get[0].$data;
     assert.deepEqual(test,{$present:{$get:[{$data:data},{$input:'input.op'}]}});
     assert.ok(Object.values(data).every(Boolean));
     return data;
   });
   choices[0]={$present:{$get:[{$data:Object.assign({},...maps)},{$input:'input.op'}]}};
 }
 const branch=choices[1].$branch;
 assert.equal(branch[0].$equal[1],'setStudioPaths');
 branch[0]={$any:[selected,branch[0]]};
 branch[1]={$branch:[selected,{target:{$get:[{$input:'ui'},'configuration','studio','select']},key:'initial',value},branch[1]]};
 // Use the existing binding budget. Inline the single prism read and
 // share the seven identical navigation lookups after ui is bound.
 function replace(expr,replacement){
   let count=0;
   function visit(x){
     if(!x||typeof x!=='object'||x.$data)return;
     for(const [k,v] of Object.entries(x)){
       if(JSON.stringify(v)===JSON.stringify(expr)){x[k]=replacement;count++}
       else visit(v);
     }
   }
   visit(plan.output);
   return count;
 }
 const atPrism=bindings.findIndex(([name])=>name==='input.prism');
 assert.ok(atPrism>=0);
 const [[,prism]]=bindings.splice(atPrism,1);
 assert.equal(replace({$input:'input.prism'},prism),1);
 const navigation={$get:[{$input:'ui'},'configuration','navigation']};
 assert.equal(replace(navigation,{$input:'navigation'}),7);
 bindings.splice(bindings.findIndex(([name])=>name==='ui')+1,0,['navigation',navigation]);
 // Reuse a second slot for the route predicate.
 const atPath=bindings.findIndex(([name])=>name==='input.path');
 assert.ok(atPath>=0);
 const [[,path]]=bindings.splice(atPath,1);
 assert.equal(replace({$input:'input.path'},path),2);
 const route={$equal:[{$input:'input.op'},'setRoute']};
 assert.equal(replace(route,{$input:'isRoute'}),5);
 bindings.splice(1,0,['isRoute',route]);
 slot.layouts=[layout()];
 const parts=lib.drivers.controller;
 const at=parts.findIndex(x=>typeof x==='string'&&x.includes('async function loadSchemaStudio'));
 const old='sel.value=a[0].op;';
 assert.equal(parts[at].split(old).length,2);
 // Apply only on first population, and only for an operation actually offered.
 parts[at]=parts[at].replace(old,"if(config.studio.select.initial!=='first')sel.value=config.studio.select.initial;if(config.studio.select.initial==='first'||sel.selectedIndex<0)"+old);
}
if(import.meta.main){
 const raw=readFileSync('build/lexical.json');
 assert.equal(hash(raw),'4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc');
 const base=JSON.parse(raw),host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
 installStudioOperation(source,lib,host);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 const run=await boot(host,wasmBytes,assets);
 const r=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,250));
 const child=pack(r.structuredContent.bundle);
 assert.ok(child.length<8388608);
 writeFileSync('build/studio-operation.json',child);
 console.log(hash(child),child.length);
}
