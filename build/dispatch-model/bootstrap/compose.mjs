// One-time installation of typed projection composition in the resident compiler.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/policy-child.json');
assert.equal(sha(raw),'ddc7b296629c243e19f2ca5bcf4d4df7c5f9f62c62f6b333cc97bb3d36369112');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rules=source.runtime.services,links=lib.kernel.functions;
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input}),data=$data=>({$data});
const get=op('$get'),eq=op('$equal'),all=op('$all'),any=op('$any'),when=op('$branch'),bind=op('$let'),call=op('$project');
const count=$length=>({$length}),keys=$keys=>({$keys}),exists=$present=>({$present}),no=$not=>({$not}),ge=op('$atLeast');
const hash=x=>({$blake3:{$canonical:x}}),join=op('$join'),put=(o,k,v)=>({$update:['put',o,k,v]}),push=(o,v)=>({$update:['append',o,v]});
const pin=x=>host.blake3Hex(Buffer.from(canonical(x)));
const slots=[562,572,602,815,820];
for(const n of slots)assert.equal(links[n].layouts[0],pin(rules[links[n].service]));
assert.equal(links.length,821);
const add=(service,inputs,output,dependencies=[])=>{
 const rule=rules[service]={action:'return',inputs,output};
 slots.push(links.length);
 links.push({type:[null,1,2,0][inputs.length],derive:'projection',service,kinds:'v'.repeat(inputs.length),action:'return',context:[],dependencies,layouts:[pin(rule)]});
};
const values='compiler.receiptValues',planner='compiler.composeReceipt',preview='compiler.previewReceipt',prefix='compiler.receipt.';
const ref=n=>join(prefix,n),at=op('$item'),kind=$type=>({$type}),sum=op('$sum'),gt=op('$greater');
const names=Object.keys;
const fields={
 'file.path':{type:'text',field:'path',label:'File path'},
 'file.media':{type:'text',field:'contentType',label:'Media type'},
 'file.parts':{type:'integer',field:'chunkCount',label:'Parts per file'},
 'part.index':{type:'integer',field:'chunkIndex',label:'Part index'},
 'number.zero':{type:'integer',literal:0,label:'Zero'},
 'number.one':{type:'integer',literal:1,label:'One'}
};
const table=[
 ['size','Text length','text',null,'integer','$length'],
 ['same','Same text','text','text','boolean','$equal'],
 ['starts','Starts with','text','text','boolean','$prefix'],
 ['larger','Greater than','integer','integer','boolean','$greater'],
 ['minimum','At least','integer','integer','boolean','$atLeast'],
 ['equal','Same number','integer','integer','boolean','$equal'],
 ['both','Both conditions','boolean','boolean','boolean','$all'],
 ['either','Either condition','boolean','boolean','boolean','$any'],
 ['invert','Reverse condition','boolean',null,'boolean','$not']
];
const operators=Object.fromEntries(table.map(([key,label,left,right,type])=>[key,{label,inputs:right?[left,right]:[left],type}]));
const syntax=Object.fromEntries(table.map(([k,,,,,token])=>[k,token]));
source.graph.authoring.composition={fields,operators};
const node=(key,select)=>({$indexBy:{from:[key],as:'symbol',where:true,key:i('symbol'),select}});
const invoke=n=>node('$project',[ref(n),data(i('entry'))]);
add(values,['entry'],{});
const root=i('root'),edit=i('edit'),model=get(root,'graph','authoring','composition'),v=get(edit,'value');
const name=i('name'),args=i('args'),catalog=i('catalog'),entries=get(catalog,'output'),rows=i('rows'),services=i('services');
const opcode=i('opcode'),spec=i('spec'),mode=get(v,'mode'),arg=i('arg'),known=get(entries,arg);
const validKey=x=>call('compiler.validKey',x),member=(keys,k)=>call('compiler.member',keys,k);
const alphabet=Array.from('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',c=>c.charCodeAt(0));
const shape=all(eq(get(edit,'op'),'defineProjection'),eq(count(keys(edit)),3),eq(kind(v),'object'),eq(count(keys(v)),4),
 validKey(name),ge(30,count(name)),{$every:{from:call('compiler.byteSequence',name),as:'letter',where:member(get(data({alphabet}),'alphabet'),i('letter'))}},
 validKey(opcode),member(names(operators),opcode),eq(kind(args),'array'),any(eq(mode,'derive'),eq(mode,'require')));
const field=get(model,'fields',arg);
const inputsOk=all(eq(count(args),count(get(spec,'inputs'))),any(eq(mode,'derive'),eq(get(spec,'type'),'boolean')),
 {$every:{from:args,as:'arg',where:all(validKey(arg),any(member(keys(get(model,'fields')),arg),member(keys(entries),arg)),
 eq({$first:[get(field,'type'),get(known,'type')]},at(get(spec,'inputs'),i('arg.index'))))}},
 when(eq(count(args),2),no(eq(at(args,0),at(args,1))),true));
const typed={$map:{from:args,as:'arg',where:true,select:when(exists(known),invoke(arg),
 when(exists(get(field,'field')),node('$get',[data(i('entry')),get(field,'field')]),get(field,'literal')))}};
const cost={$reduce:{from:args,as:'arg',where:true,initial:1,select:sum(i('arg.current'),{$first:[get(known,'cost'),1]})}};
const operands=i('operands'),definition=i('definition');
const portName=ref(name),slot=i('slot');
const plan=bind(['name',get(v,'name')],['args',get(v,'inputs')],['opcode',get(v,'operator')],
 when(shape,bind(['services',get(root,'runtime','services')],['catalog',get(services,values)],['rows',get(i('library'),'kernel','functions')],
 ['slot',at(rows,821)],['spec',get(model,'operators',opcode)],
 when(all(eq(get(slot,'service'),values),eq(at(get(slot,'layouts'),0),hash(catalog)),ge(11,count(keys(entries))),
    no(exists(get(entries,name))),no(exists(get(services,portName)))),
 when(inputsOk,bind(['cost',cost],['operands',typed],['token',get(data(syntax),opcode)],
   ['definition',{action:'return',inputs:['entry'],output:{$indexBy:{from:['operation'],as:'item',where:true,key:i('token'),
    select:when(eq(count(args),1),at(operands,0),operands)}}}],
   when(ge(64,i('cost')),{services,rows,slot,catalog,name,service:portName,definition,
    reference:{operator:opcode,inputs:args,type:get(spec,'type'),mode,position:count(keys(entries)),cost:i('cost'),value:invoke(name)},
    port:{type:1,derive:'projection',service:portName,kinds:'v',action:'return',context:[],
     dependencies:{$map:{from:args,as:'arg',where:exists(known),select:ref(arg)}},layouts:[hash(definition)]}},
   {error:'COMPOSITION_COST_LIMIT'})),{error:'INVALID_COMPOSITION_INPUTS'}),{error:'STALE_PROJECTION_TARGET'})),
 {error:'INVALID_PROJECTION_CONTRACT'}));
add(planner,['root','library','edit'],plan,['compiler.validKey','compiler.byteSequence','compiler.member']);
const control=rules['compiler.describeControl'].output.$branch;
const compose=eq(get(edit,'control'),'compose');
control[0]=any(compose,control[0]);control[1]=when(compose,call(planner,root,i('library'),edit),control[1]);
links[815].dependencies.push(planner);
// Scalar editing may not overwrite bindings or the policy catalogue.
const route=rules['compiler.editOne'].output.$let[0][1].$branch;
route[2]=when(all(eq(get(edit,'op'),'setProjection'),{$prefix:[get(edit,'service'),'compiler.receipt']}),
 {error:'PROTECTED_COMPOSITION'},route[2]);
// Check required outputs before opening the ledger. Existing permits and
// authenticated byte comparisons still apply to every successful recovery.
const check=rules['agent.workspace'].output.$first[0].$when[1].$let.at(-1).$branch;
const result=get(i('calculated'),i('outputName'));
check[1]=bind(['calculated',call(values,i('args'))],when({$every:{from:keys(i('calculated')),as:'outputName',
 where:any(no(eq(get(result,'mode'),'require')),eq(get(result,'value'),true))}},check[1],{error:'PRIVATE_RECEIPT_RULE_FAILED'}));
links[602].dependencies.push(values);
// A new definition is unavailable in its parent's Wasm. Evaluate the same
// typed rows in order when planning a handoff from a pending edit.
const prior=i('step.current'),rule=get(i('program'),i('step')),position=get(i('program'),arg,'position');
const a=at(i('params'),0),b=at(i('params'),1);
const expression={size:count(a),same:eq(a,b),starts:{$prefix:[a,b]},larger:gt(a,b),minimum:ge(a,b),equal:eq(a,b),both:all(a,b),either:any(a,b),invert:no(a)};
const evaluate=names(expression).reduceRight((next,key)=>when(eq(get(rule,'operator'),key),expression[key],next),false);
const fieldSpec=get(i('fields'),arg);
const params={$map:{from:get(rule,'inputs'),as:'arg',where:true,select:when(exists(position),at(get(prior,'list'),position),
 when(exists(get(fieldSpec,'field')),get(i('entry'),get(fieldSpec,'field')),get(fieldSpec,'literal')))}};
const fold={$reduce:{from:keys(i('program')),as:'step',initial:{list:[],ok:true},where:get(prior,'ok'),
 select:bind(['params',params],['answer',evaluate],{list:{$append:[get(prior,'list'),i('answer')]},
 ok:any(eq(get(rule,'mode'),'derive'),eq(i('answer'),true))})}};
add(preview,['program','fields','entry'],get(fold,'ok'));
const handoff=rules['compiler.handoff'].output;
handoff.checks.at(-2).unless.$all.push({$every:{from:i('allParts'),as:'entry',
 where:call(preview,get(root,'runtime','services',values,'output'),get(model,'fields'),i('entry'))}});
links[562].dependencies.push(preview);
// The form resolves to the same high-level edit as the MCP path.
const ui='/artifacts/console-ui-model.json';
const modes=['derive','require'];
const form=rules['compiler.formEdit'].output.$let.at(-1).$branch[1].$let.at(-1).$branch;
const key=i('key'),target=i('target'),operation=i('kind'),choice=i('choice'),state=get(i('payload'),'state');
const column=get(i('entries'),'composition','operators',target);
form[2]=when(member(modes,operation),when(all(eq(key,join(operation,'/',target)),member(names(operators),target),
 eq(count(i('path')),0),eq(count(choice),1),eq(eq(count(get(column,'inputs')),1),eq(state,''))),
 {edits:[{op:'defineProjection',control:'compose',value:{name:i('rawText'),operator:target,
 inputs:when(eq(state,''),choice,{$append:[choice,state]}),mode:operation}}]},{error:'INVALID_FORM'}),form[2]);
const projection=source.graph.contextSchema.properties.edits.items.allOf.find(x=>x.if.properties.op.const==='defineProjection');
projection.then.oneOf.push({required:['control'],properties:{control:{const:'compose'},value:{
 type:'object',required:['name','operator','inputs','mode'],additionalProperties:false,
 description:'Compose a private receipt calculation. Use a field or an earlier result for each ordered input. Require a boolean result to guard a private recovery. See graph.authoring.composition.',
 properties:{name:{type:'string',pattern:'^[A-Za-z]{1,30}$',not:{enum:['constructor','prototype']}},
 operator:{enum:names(operators)},mode:{enum:modes},inputs:{type:'array',minItems:1,maxItems:2,uniqueItems:true,items:{type:'string',maxLength:30}}}
}}});
let inserted=0;
function visit(x){
 if(!x||typeof x!=='object')return;
 if(x.attributes?.id==='workspace-target'){
   for(const mode of modes)x.children.push({element:'optgroup',attributes:{label:mode==='derive'?'Calculate a receipt value':'Require a receipt condition'},
    children:Object.entries(operators).filter(([,o])=>mode==='derive'||o.type==='boolean').map(([k,o])=>({
      element:'option',attributes:{value:mode+'/'+k},children:[o.label+' → '+o.type]}))});
   inserted++;return;
 }
 Object.values(x).forEach(visit);
}
visit(source.models[ui].document);assert.equal(inserted,1);
const controller=lib.drivers.controller;
function replace(old,updated){
 assert.equal(controller[4].split(old).length,2,old);
 controller[4]=controller[4].replace(old,()=>updated);
}
replace("editor.machine=null;editor.contract=null;","editor.machine=null;editor.contract=null;editor.composition=null;");
replace("el('workspace-next-label').hidden=!machine;","el('workspace-next-label').firstChild.textContent='Destination';\nel('workspace-next-label').hidden=!machine;");
replace('if(contract){\nconst define=multiple;',`if(['derive','require'].includes(op)){
el('workspace-service').hidden=false;
el('workspace-field-label').hidden=false;
el('workspace-value').disabled=true;
txt('workspace-service-name',el('workspace-target').selectedOptions[0].textContent);
txt('workspace-service-inputs','Reading available inputs…');
txt('workspace-service-binding','');
const result=await workspaceRequest({view:'model',...(editor.prior||{})});
if(token!==editor.selection)return;
const {fields,operators}=result.graph.authoring.composition;
const catalog=result.runtime.services['compiler.receiptValues'].output;
const spec=operators[service],second=el('workspace-next-state');
const options=Object.entries({...fields,...catalog});
txt('workspace-field-title','First input');
el('workspace-next-label').firstChild.textContent='Second input';
el('workspace-next-label').hidden=spec.inputs.length===1;
for(const [index,type] of spec.inputs.entries()){
 const box=index?second:select;
 for(const [id,item] of options)if(item.type===type)box.add(new Option((item.label||id)+' · '+type,id));
}
editor.composition=()=>{
 const pair=spec.inputs.length===2;
 if(pair)for(const option of second.options)option.disabled=option.value===select.value;
 if(pair&&second.selectedOptions[0]?.disabled)second.value=Array.from(second.options).find(x=>!x.disabled)?.value||'';
 const ready=select.value&&(!pair||second.value);
 el('workspace-value').disabled=!ready;
 txt('workspace-service-inputs',[select.value,pair&&second.value].filter(Boolean).join(' · ')+' → '+spec.type);
 txt('workspace-service-binding',ready?'Name the result using 1 to 30 letters. '+(op==='require'?'Private recovery will require this condition.':'Save and reopen to reuse this result.'):'Define more '+spec.inputs.join(' and ')+' inputs first.');
};
editor.composition();
return;
}
if(contract){
const define=multiple;`);
replace('}else if(editor.contract)showContract();else serviceField(field);','}else if(editor.composition)editor.composition();else if(editor.contract)showContract();else serviceField(field);');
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
assert.ok(seed.assets['/manager-app.js'].bodyText.includes('const uploadChecks=['));
assert.ok(pack(seed).length<8388608);
writeFileSync('build/compose-seed.json',pack(seed));
