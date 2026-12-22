import {deriveViews} from './views.mjs';
import {planProjection} from './plan.mjs';
// Reference derivation from the pinned seed and the reviewer's explicit edit.
// No child layouts, service tables or receipts are inputs to this contract.
import assert from 'node:assert/strict';
import {blake3} from '@noble/hashes/blake3';
import {createHash} from 'node:crypto';
import {canonical} from './canonical.mjs';
import {assembleComponent} from './component.mjs';
const digest=x=>'blake3:'+Buffer.from(blake3(Buffer.from(x))).toString('hex');
const sha=x=>createHash('sha256').update(x).digest('hex');
const name='compiler.moduleExports';
const i=$input=>({$input}),g=(...$get)=>({$get}),length=$length=>({$length});
const equal=(...$equal)=>({$equal}),call=(method,...args)=>({$project:['compiler.'+method,...args]});
import {spanProjection} from './span-table.mjs';
import {lowering} from './lowering.mjs';
import {publication} from './publication.mjs';
export function projection(spec,runtime){
 if(spec.contract==='expression.planning.v1')return planProjection(spec,runtime);
 if(['catalog.media.v1','application.render.v1','verification.subjects.v1','audit.rules.v1'].includes(spec.contract))return publication(spec,runtime);
 if(['record.fields.v1','observer.arguments.v1','expression.dispatch.v1'].includes(spec.contract))return lowering(spec,runtime);
 if(spec.contract==='span.table.v1')return spanProjection(spec);
 const out=i('output'),constants=g(out,'constants'),names=i('names'),key=i('name');
 const indices=Array.from({length:8},(_,n)=>'constants.'+n);
 const grouped=spec.columns.length===4;
 assert.deepEqual(spec,{contract:'guest.exports.v1',columns:['memory',...(grouped?['constants']:indices),'transition','evaluation']});
 const from=[[g(out,'memory')],...(grouped?[constants]:indices.map((_,n)=>[{$item:[constants,n]}])),[g(out,'transition')],[g(out,'evaluation')]];
 const alphabet=Array.from('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ_0123456789',c=>c.charCodeAt(0));
 const unique={$indexBy:{as:'symbol',from:names,key:i('symbol'),select:true,where:true}};
 const allowed={$every:{as:'letter',from:call('byteSequence',key),where:call('member',g({$data:{rows:alphabet}},'rows'),i('letter'))}};
 const valid={$every:{as:'name',from:names,where:{$all:[call('validKey',key),{$atLeast:[63,length(key)]},allowed]}}};
 const definition={action:'result',inputs:['destination','source'],output:{
   bindings:[['output',g(i('source'),'runtime','services','app.module','output')],['names',{$flatMap:{as:'section',select:i('section'),where:true,from}}]],
   checks:[{error:'ARRAY_REQUIRED',unless:equal({$type:constants},'array')},
     {error:'INVALID_APP_EXPORT',unless:{$all:[equal(length(constants),8),equal(length(names),length({$keys:unique})),valid]}}],
   value:names}};
 const binding={action:'result',context:[],dependencies:['compiler.validKey','compiler.byteSequence','compiler.member'],derive:'projection',
   kinds:'pv',service:name,type:8,layouts:[digest(canonical(definition)).slice(7)]};
 return {slot:477,property:"guestExports",definition,binding};
}
export function expectedBundle(seed,spec,wasm){
 const b=JSON.parse(seed),a=b.assets,read=p=>JSON.parse(a[p].bodyText);
 const path=s=>'/artifacts/'+s+'.json';
 const source=read(path('prism-workspace-source')),lib=read(path('prism-runtime-library'));
 const edits=Array.isArray(spec)?spec:[spec];
 assert.ok(edits.length>=1&&edits.length<=9);
 const previousService=Object.keys(source.runtime.services).at(-1);
 const added=[];
 for(const edit of edits){
   const {definition,binding,slot,property}=projection(edit,source.runtime);
   assert.equal(lib.kernel.functions[slot].type,binding.type);
   assert.ok(!Object.hasOwn(source.runtime.services,binding.service));
   source.runtime.services[binding.service]=definition;
   source.runtime[property]={contract:edit.contract,columns:edit.columns};
   lib.kernel.functions[slot]=binding;
   added.push(binding.service);
 }
 return transportFromModels(b,source,lib,previousService,added,wasm);
}
export function transportFromModels(b,source,lib,previousService,added,wasm,routed=false){
 const a=b.assets,read=p=>JSON.parse(a[p].bodyText);
 const write=(p,x)=>a[p].bodyText=JSON.stringify(x);
 const path=s=>'/artifacts/'+s+'.json';
 source.library=digest(write(path('prism-runtime-library'),lib));
 const sourceBlake3=digest(write(path('prism-workspace-source'),source));
 if(typeof wasm==='function')wasm=wasm(lib.kernel,source);
 const sha256=sha(wasm),component=assembleComponent(lib.kernel,source,wasm);
 const prev=b.manifest;
 const update=(doc,fields)=>Object.assign(doc,fields);
 const values={sha256,sourceBlake3,blake3:digest(wasm),bytes:wasm.length};
 const edge=update(read(path('edge-kernel-manifest')),values);
 update(edge.machineComponent,{blake3:digest(component),kernelSha256:sha256,bytes:component.length});
 write(path('edge-kernel-manifest'),edge);
 write(path('uor-kernel-bundle-manifest'),update(read(path('uor-kernel-bundle-manifest')),values));
 write('/simd-lowering-manifest.json',update(read('/simd-lowering-manifest.json'),{sha256}));
 for(const part of ['standards-conformance-witness','capability-conformance-transcript']){
   const p=path(part);
   write(p,update(read(p),{kernelSha256:sha256}));
 }
 const stamp=(p,change)=>{
   const doc=read(path(p));delete doc.kappa;change(doc);doc.kappa=digest(canonical(doc));write(path(p),doc);
 };
 const extend=schema=>{
   if(routed){
     const expected=source.graph.contextSchema.properties.edits.items;
     Object.assign(schema,structuredClone(expected));
     schema.properties.service.enum=Object.keys(source.runtime.services);
   }else schema.properties.service.enum.push(...added);
 };
 stamp('agent-operating-context',doc=>{
   extend(doc.workspaceGraph.contextSchema.properties.edits.items);
   if(routed){doc.workspaceGraph.authoring=source.graph.authoring;doc.workspaceGraph.handoff=source.graph.handoff;}
 });
 stamp('standards-catalog',doc=>doc.standards.find(r=>r.validatorKind==='w3c-wasm-portable-no-sign-ext').validatorIntegrity='sha256:'+sha256);
 const mcp=read('/mcp-manifest.json');
 const input=n=>mcp.tools.find(t=>t.name===n).inputSchema;
 const draftTool='prism_workspace_draft';
 const declared=source.models['/mcp-manifest.json'].tools.find(t=>t.name===draftTool).inputSchema;
 if(declared.properties.action.enum.includes('run_testnet')){
   const actions=input(draftTool).properties.action.enum;
   if(!actions.includes('run_testnet'))actions.push('run_testnet');
   assert.deepEqual(actions,declared.properties.action.enum);
 }
 if(declared.properties.kind?.description)input(draftTool).properties.kind.description=declared.properties.kind.description;
 if(declared.allOf)input(draftTool).allOf=declared.allOf;
 extend(input('prism_compile').then.properties.context.properties.edits.items);
 extend(input('prism_workspace_draft').properties.edits.items);
 write('/mcp-manifest.json',mcp);
 const option=n=>'<option value="setProjection/'+n+'">'+n+'</option>';
 const last=option(previousService);
 assert.ok(a['/index.html'].bodyText.includes(last));
 a['/index.html'].bodyText=a['/index.html'].bodyText.replaceAll(prev.sha256,sha256).replace(last,last+added.map(option).join(''));
 a['/sw.js'].bodyText=a['/sw.js'].bodyText.replaceAll(prev.sourceBlake3,sourceBlake3);
 const app=read(path('prism-app-bundle-manifest'));
 for(const p of ['/index.html','/sw.js'])app.entries[p]=digest(a[p].bodyText);
 write(path('prism-app-bundle-manifest'),app);
 b.manifest=edge;b.wasmBase64=wasm.toString('base64');
 if(routed){
   const uiPath=path('console-ui-model'),ui=source.models[uiPath];
   const modelKappa=digest(canonical(ui)),old=read(uiPath).modelKappa;
   write(uiPath,{...ui,modelKappa});
   const {html,css}=deriveViews(b);
   a['/index.html'].bodyText=html;
   a['/brand-theme.css'].bodyText=css;
   for(const name of ['/manager-app.js','/sw.js'])a[name].bodyText=a[name].bodyText.replaceAll(old,modelKappa);
   app.modelKappa=modelKappa;
   for(const name of Object.keys(app.entries))app.entries[name]=digest(a[name].bodyText);
   write(path('prism-app-bundle-manifest'),app);
 }
 return b;
}
