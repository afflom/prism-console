// Add a graphical Studio field path preference without changing operation paths.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {canonical} from '../verifier/canonical.mjs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
const pack=x=>Buffer.from(JSON.stringify(x));
const hash=x=>createHash('sha256').update(x).digest('hex');
const library='/artifacts/prism-runtime-library.json';
export function installStudioPaths(source,lib,host){
 installPathModel(source,lib,host);
 installPathController(lib);
}
export function installPathModel(source,lib,host){
 const ui=source.models['/artifacts/console-ui-model.json'];
 const policy=ui.configuration.studio.fields;
 const op='setStudioPaths',fields=source.graph.authoring.fields;
 assert.ok(!fields[op]&&!Object.hasOwn(policy,'style'));
 policy.style='compact';
 const plan=source.runtime.services['compiler.editDecision'];
 const slot=lib.kernel.functions.find(f=>f.service==='compiler.editDecision');
 const layout=()=>host.blake3Hex(Buffer.from(canonical(plan)));
 assert.deepEqual(slot.layouts,[layout()]);
 const {bindings,checks}=plan.output;
 const allowed=bindings.find(([key])=>key==='allowed')[1].$get[0].$data;
 assert.ok(!Object.hasOwn(allowed,op));
 allowed[op]=[];
 const item=source.graph.contextSchema.properties.edits.items;
 item.properties.op.enum.push(op);
 item.allOf.find(c=>c.if?.properties?.op?.const==='defineContract').then.properties.value.items.enum.push(op);
 const label='Studio field paths (compact or full)';
 fields[op]={label,type:'text',edit:{op}};
 let inserted=0;
 function visit(nodes){
   if(!Array.isArray(nodes))return;
   const at=nodes.findIndex(n=>n?.element==='option'&&n.attributes?.value==='setAccountReads');
   if(at>=0){nodes.splice(at+1,0,{element:'option',attributes:{value:op},children:[label]});inserted++}
   for(const node of nodes)visit(node?.children);
 }
 visit(ui.document);
 assert.equal(inserted,1);
 const selected={$equal:[{$input:'input.op'},op]},value={$input:'input.value'};
 const text=checks.find(c=>c.error==='INVALID_EDIT_TEXT');
 text.unless.$any[1].$all.push({$any:[{$not:selected},{$equal:[value,'compact']},{$equal:[value,'full']}]});
 const choices=plan.output.value.$branch;
 choices[0].$any.push(selected);
 choices[1]={$branch:[selected,{target:{$get:[{$input:'ui'},'configuration','studio','fields']},key:'style',value},choices[1]]};
 // Share repeated operation tests within the existing expression budget.
 if(source.runtime.handoffReview){
   // Collapse disjoint equality alternatives into a literal membership map.
   // Keep non-equality branches (reader and label predicates) intact.
   for(const list of [bindings.find(([key])=>key==='nonTextEdit')[1].$any,choices[0].$any]){
     const operations=list.filter(t=>t.$equal?.[0]?.$input==='input.op'&&typeof t.$equal[1]==='string');
     assert.ok(operations.length>=5);
     const members=Object.fromEntries(operations.map(t=>[t.$equal[1],true]));
     list.splice(0,list.length,...list.filter(t=>!operations.includes(t)),{$present:{$get:[{$data:members},{$input:'input.op'}]}});
   }
 }
 for(const [name,operation] of [['isLabel','setControlLabel'],['isTransition','setTransition']]){
   assert.ok(!bindings.some(([key])=>key===name));
   const expr={$equal:[{$input:'input.op'},operation]};
   let count=0;
   function factor(x){
     if(!x||typeof x!=='object'||Object.hasOwn(x,'$data'))return;
     for(const [key,v] of Object.entries(x)){
       if(JSON.stringify(v)===JSON.stringify(expr)){x[key]={$input:name};count++;}
       else factor(v);
     }
   }
   factor(plan.output);
   assert.ok(count>=7);
   assert.equal(bindings[0][0],'input.op');
   bindings.splice(1,0,[name,expr]);
 }
 slot.layouts=[layout()];
}
export function installPathController(lib){
 const parts=lib.drivers.controller;
 const old='(path[0]===d.payload&&path.length>1?path.slice(1):path).join(d.separator)';
 const matches=parts.filter(p=>typeof p==='string'&&p.includes(old));
 assert.equal(matches.length,1);
 const [code]=matches;
 assert.equal(code.split(old).length,2);
 const start='const next=JSON.parse(rawStr);',end='if(!sameTypes(origVal,next))';
 const fieldsSource=readFileSync(new URL('../src/studio-fields.js',import.meta.url),'utf8');
 const guard=fieldsSource.slice(fieldsSource.indexOf(start),fieldsSource.indexOf(end));
 assert.ok(guard.includes('Number.isFinite(item)'));
 assert.equal(code.split(start+end).length,2);
 parts[parts.indexOf(code)]=code.replace(start+end,guard+end).replace(old,old.replace('(path[0]',"(d.style==='compact'&&path[0]"));
}
if(import.meta.main){
 const ownership=process.argv.includes('--ownership');
 const raw=readFileSync(ownership?'build/service-edge.json':'build/short-scopes.json');
 assert.equal(hash(raw),ownership?'b932883647126da9719db4bb51fdf5b83e877b3dbd0143ecc4b2cae3fb1d6569':'317617dab225d793a044aa82001f9b759ab742914383cd6bf0ee7a7b2a7cc584');
 const base=JSON.parse(raw),host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
 if(ownership){
   const {installProviderOwnership}=await import('./provider-ownership.mjs');
   const {compactScopes}=await import('./compact-scopes.mjs');
   installProviderOwnership(source,lib,host);
   compactScopes(source,lib,host,true);
 }
 installStudioPaths(source,lib,host);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 const call=await boot(host,wasmBytes,assets);
 const result=await call({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!result.isError,result.structuredContent.code);
 assert.equal(result.structuredContent.releaseReady,false);
 const child=pack(result.structuredContent.bundle);
 assert.ok(child.length<8388608);
 writeFileSync(ownership?'build/studio-owned.json':'build/studio-paths.json',child);
 console.log(hash(child),child.length);
}
