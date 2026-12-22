// Install the generic interface author. Only typed action inputs are visible to authored functions.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/interface-seed.json');
assert.equal(sha(raw),'f287ee3b6a4acf9d64e350bdcc47a99593ea30fe8bb80611ff53569c2512d04c');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rules=source.runtime.services,links=lib.kernel.functions;
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input}),data=$data=>({$data});
const get=op('$get'),eq=op('$equal'),all=op('$all'),any=op('$any'),when=op('$branch'),bind=op('$let'),call=op('$project');
const count=$length=>({$length}),keys=$keys=>({$keys}),exists=$present=>({$present}),no=$not=>({$not}),ge=op('$atLeast');
const hash=x=>({$blake3:{$canonical:x}}),join=op('$join'),put=(o,k,v)=>({$update:['put',o,k,v]}),push=(o,v)=>({$update:['append',o,v]});
const pin=x=>host.blake3Hex(Buffer.from(canonical(x)));
const slots=[572,605,820,822,823],ui='/artifacts/console-ui-model.json';
for(const n of slots)assert.equal(links[n].layouts[0],pin(rules[links[n].service]));
const author=source.graph.authoring.composition;
const targets=author.targets={};
for(const [binding,iface] of Object.entries(author.interfaces)){
 iface.binding=binding;
 targets[iface.destination]={binding,label:iface.label,fields:Object.keys(author.fields).filter(k=>author.fields[k].scope===binding)};
}
targets.preview_revision={binding:'preview',label:'Revision preview',fields:targets.save_revision.fields};
const schema=source.graph.contextSchema.properties.edits.items;
schema.properties.op.enum.push('defineInterface');
const options=schema.allOf[2].then.oneOf;
assert.equal(options[4].properties.control.const,'compose');
const shape=options[4].properties.value.properties;
shape.scope={anyOf:[shape.scope,{type:'string',pattern:'^custom[.][A-Za-z]{1,30}$'}],
 description:'Choose an installed interface or one defined earlier in the same draft. Prism checks the selected inputs against that interface.'};
schema.allOf.push({if:{properties:{op:{const:'defineInterface'}}},then:{maxProperties:3,required:['control'],
 properties:{control:shape.name,value:{type:'object',additionalProperties:false,required:['destination','fields'],
 oneOf:Object.entries(targets).map(([destination,{fields}])=>({properties:{destination:{const:destination},fields:{type:'array',minItems:1,maxItems:4,uniqueItems:true,items:{enum:fields}}}})),
 properties:{fields:{type:'array',items:{type:'string'}},destination:{type:'string'}}}}}});
const root=i('root'),edit=i('edit'),payload=get(edit,'value'),name=get(edit,'control');
const model=get(root,'graph','authoring','composition'),interfaces=get(model,'interfaces'),destination=get(payload,'destination');
const target=i('route'),id=i('identity'),picked=i('picked'),ops=get(model,'operators');
const len=(x,n)=>eq(count(x),n),size=(x,n)=>len(keys(x),n),type=(x,k)=>eq({$type:x},k);
const member=(list,key)=>call('compiler.member',list,key),item=op('$item'),append=op('$append');
const operator=i('choiceKey'),spec=get(ops,operator);
const path=[];
function locate(rows,indices=[]){
 for(const [n,r] of rows.entries()){
  if(r?.attributes?.id==='workspace-target')path.push([...indices,n]);
  if(r?.children)locate(r.children,[...indices,n]);
 }
}
const document=source.models[ui].document;
locate(document);assert.equal(path.length,1);
const access=(doc,steps)=>steps.reduce((x,n,k)=>item(k?get(x,'children'):x,n),doc);
const select=path[0].reduce((x,n,k)=>(k?x.children:x)[n],document);
select.children.push({element:'optgroup',attributes:{label:'Define an interface'},children:Object.entries(targets).map(([k,v])=>({
 element:'option',attributes:{value:'interface/'+k},children:['Choose inputs for '+v.label]}))});
const menu=i('menu');
const row=mode=>({element:'optgroup',attributes:{label:join(name,mode==='derive'?' · Calculate':' · Require'),'data-interface':id},
 children:{$map:{from:keys(ops),as:'choiceKey',where:mode==='derive'?true:eq(get(spec,'type'),'boolean'),
 select:{element:'option',attributes:{value:join(mode+'/',operator,'/',id)},children:[join(name,' · ',get(spec,'label'),' → ',get(spec,'type'))]}}}});
const schemaRule=item(get(root,'graph','contextSchema','properties','edits','items','allOf'),2);
const compose=item(get(schemaRule,'then','oneOf'),4);
const entry=item(get(compose,'properties','value','properties','scope','anyOf'),0);
const letters=structuredClone(rules['compiler.editContract'].output.$branch[0].$all[4]);
const valid=all(size(edit,3),call('compiler.validKey',name),ge(30,count(name)),letters,
 type(payload,'object'),size(payload,2),member(keys(get(model,'targets')),destination),
 type(picked,'array'),ge(count(picked),1),ge(4,count(picked)),
 {$every:{from:picked,as:'fieldId',where:member(get(target,'fields'),i('fieldId'))}},
 eq(count(keys({$indexBy:{from:picked,as:'fieldId',where:true,key:i('fieldId'),select:true}})),count(picked)),
 no(exists(get(interfaces,id))),ge(6,count(keys(interfaces))),
 eq(get(menu,'attributes','id'),'workspace-target'),eq(get(compose,'properties','control','const'),'compose'));
const define=bind(['identity',join('custom.',name)],['route',get(model,'targets',destination)],['picked',get(payload,'fields')],
 ['menu',access(get(root,'models',ui,'document'),path[0])],['scopeSet',entry],
 when(valid,bind(['interfaceWrite',put(interfaces,id,{label:name,destination,message:join('Required for ',get(target,'label'),'.'),
 binding:get(target,'binding'),fields:picked})],
 ['schemaWrite',put(i('scopeSet'),'enum',append(get(i('scopeSet'),'enum'),id))],
 ['menuWrite',put(menu,'children',append(append(get(menu,'children'),row('derive')),row('require')))],{value:true}),{error:'INVALID_INTERFACE'}));
const editOne=rules['compiler.editOne'];
editOne.output.$let[0][1].$branch[2].$branch[0].$all[1].$any.push({$prefix:[get(edit,'service'),'compiler.custom.']},
 ...['compiler.editOne','compiler.editContract','compiler.formEdit'].map(s=>eq(get(edit,'service'),s)));
editOne.output=when(eq(get(edit,'op'),'defineInterface'),define,editOne.output);
links[572].dependencies.push('compiler.byteSequence','compiler.member');
const form=rules['compiler.formEdit'].output.$let.at(-1).$branch[1].$let.at(-1).$branch;
form[2]=when(eq(i('kind'),'interface'),when(all(eq(i('key'),join('interface/',i('target'))),len(i('path'),0),
 eq(get(i('payload'),'state'),'')),{edits:[{op:'defineInterface',control:i('rawText'),value:{destination:i('target'),fields:i('choice')}}]},
 {error:'INVALID_FORM'}),form[2]);
// An interface determines both the allowed input set and the destination.
// Dependencies are still checked against the author-defined scope.
const typed=rules['compiler.composeReceipt'].output.$let.at(-1).$branch[1].$let.at(-1).$branch[1].$branch;
const scope=i('scope'),iface=get(interfaces,scope);
const allowed=typed[0].$all[2].$every.where.$all.at(-1).$branch[2].$any;
allowed.push(member(get(iface,'fields'),i('arg')));
const ref=typed[1].$let.at(-1).$branch[1].reference;
ref.binding=get(iface,'binding');
ref.value.$indexBy.select[0].$indexBy.select[1]=ref.binding;
const match=rules['compiler.previewReceipt'].output.$get[0].$reduce.select.$branch[0].$equal;
match[0]=get(i('program'),i('step'),'binding');
const stages=rules['agent.compiled'].output.$first[1].$when[1].$first;
const accepted=structuredClone(stages[3].$when[1].$branch[0]);
accepted.$let[0][1].$project[1].scope='preview';
stages.splice(3,0,{$when:[all(eq(get(i('args'),'action'),'preview_revision'),no(accepted)),{error:'PRIVATE_PREVIEW_RULE_FAILED'}]});
const controller=lib.drivers.controller;
function replace(before,after){
 assert.equal(controller[4].split(before).length,2,before);
 controller[4]=controller[4].replace(before,()=>after);
}
replace("if(['derive','require'].includes(op)){",`if(op==='interface'){
const result=await workspaceRequest({view:'model',...(editor.prior||{})});
if(token!==editor.selection)return;
const {fields,targets}=result.graph.authoring.composition;
const target=targets[service];
el('workspace-service').hidden=false;
el('workspace-field-label').hidden=false;
txt('workspace-service-name',target.label);
txt('workspace-field-title','Available inputs');
txt('workspace-service-binding','Choose up to four fields and name this interface using 1 to 30 letters.');
select.multiple=true;select.size=4;
for(const key of target.fields)select.add(new Option(fields[key].label+' · '+fields[key].type,key));
editor.composition=()=>{
 const chosen=selectedFields();
 el('workspace-value').disabled=!chosen.length||chosen.length>4;
 txt('workspace-service-inputs',chosen.map(k=>fields[k].label).join(' · ')||'Choose inputs');
};
editor.composition();return;
}
if(['derive','require'].includes(op)){`);
replace("item.scope===scope||item.scope==='shared'","item.scope===scope||item.scope==='shared'||interfaces[scope].fields?.includes(id)");
replace('if(action===\'reset\'){',`const restoreMenus=bundle=>{
 const menu=el('workspace-target');
 for(const node of menu.querySelectorAll('[data-draft-interface]'))node.remove();
 if(!bundle)return;
 const model=JSON.parse(bundle.assets['/artifacts/console-ui-model.json'].bodyText);
 const visit=nodes=>{for(const node of nodes){
 if(node.attributes?.id==='workspace-target'){
 for(const group of node.children){
 const id=group.attributes?.['data-interface'];
 if(!id||Array.from(menu.children).some(g=>g.dataset.interface===id))continue;
 const box=document.createElement('optgroup');box.label=group.attributes.label;box.dataset.draftInterface=id;
 for(const option of group.children)box.append(new Option(option.children[0],option.attributes.value));
 menu.append(box);
 }
 }else if(node.children)visit(node.children);
 }};
 visit(model.document);
};
if(action==='reset'){
restoreMenus();`);
replace('editor.prior={expectedSource,checkpoint,checkpointBlake3:result.checkpointBlake3};',
 'editor.prior={expectedSource,checkpoint,checkpointBlake3:result.checkpointBlake3};\nrestoreMenus(bundle);');
for(const n of slots){
 const fn=links[n];fn.layouts=[pin(rules[fn.service])];console.log(n,fn.service,fn.layouts[0]);
}
if(process.argv.includes('--compile')){
 await (await import('../tests/decision-compile.mjs')).compile(parent,source,lib.kernel,slots);
 process.exit(process.exitCode??0);
}
source.library='blake3:'+host.blake3Hex(pack(lib));
const inputs=new Map([[sourcePath,{body:pack(source)}],[library,{body:pack(lib)}]]);
async function build(doc,assets=inputs){
 const run=await boot(host,Buffer.from(doc.wasmBase64,'base64'),assets);
 const response=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 if(response.isError)throw Error(JSON.stringify(response.structuredContent).slice(0,310));
 const {bundle,releaseReady}=response.structuredContent;
 assert.equal(releaseReady,false);
 assert.equal(sha(bundle.assets[sourcePath].bodyText),sha(assets.get(sourcePath).body));
 assert.equal(sha(bundle.assets[library].bodyText),sha(assets.get(library).body));
 console.log('Generated',sha(pack(bundle)),bundle.manifest.sha256,pack(bundle).length);
 return bundle;
}
const first=await build(parent);
globalThis.gc?.();
const seed=await build(first);
assert.equal(first.manifest.sha256,seed.manifest.sha256);
assert.ok(seed.assets['/manager-app.js'].bodyText.includes('const workspaceGuards={'));
assert.ok(pack(seed).length<8388608);
const runtime=await host.decodeKernelBundle(seed,null,seed.manifest.sha256,0,new Set(),'fixture');
const installed=await boot(host,runtime.wasmBytes,runtime.assets);
const audit=(await installed({},'prism_verify_standards')).structuredContent;
const pending='UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN';
assert.deepEqual(audit.contradictions.map(x=>x.code),[pending,pending,'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN']);
writeFileSync('build/route-seed.json',pack(seed));
