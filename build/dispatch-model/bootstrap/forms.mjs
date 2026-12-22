// First installation bridge. The browser supplies raw input and selection only.
// Conversion happens after private history replay and before the existing edit checks.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/contracts-seed.json');
assert.equal(sha(raw),'5a356d22e582ecfab07875a8bec155a9e6d0a288d09fcd8ebe2e9693b1d34c20');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rules=source.runtime.services,links=lib.kernel.functions,pin=x=>host.blake3Hex(Buffer.from(canonical(x)));
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input}),type=$type=>({$type});
const get=op('$get'),eq=op('$equal'),all=op('$all'),any=op('$any'),when=op('$branch'),bind=op('$let'),call=op('$project');
const len=$length=>({$length}),keys=$keys=>({$keys}),no=$not=>({$not}),ge=op('$atLeast');
const present=$present=>({$present}),is=(value,t)=>eq(type(value),t);
const member=(list,value)=>call('compiler.member',list,value),valid=x=>call('compiler.validKey',x);
const split=op('$split'),join=op('$join'),at=op('$item'),integer=$integer=>({$integer}),json=$json=>({$json});
const merge=op('$with'),submit='submitForm',ui='/artifacts/console-ui-model.json';
const author=source.graph.authoring;
const forms=author.forms={};
function visit(node){
 if(!node||typeof node!=='object')return;
 if(node.attributes?.id==='workspace-target'){
   for(const opt of node.children.flatMap(g=>g.element==='optgroup'?g.children:[g])){
     const key=opt.attributes.value;
     if(!key.startsWith('defineProjection/'))continue;
     const template=opt.attributes['data-edit'];
     forms[key]=template?{preset:JSON.parse(template)}:{type:'text',edit:{op:'defineProjection',control:key.split('/')[1]}};
   }
 }else Object.values(node).forEach(visit);
}
visit(source.models[ui].document);
assert.equal(Object.keys(forms).length,45);
const name='compiler.formEdit',root=i('root'),form=i('form'),key=i('key'),payload=i('payload'),rawText=i('rawText');
const choice=i('choice'),path=i('path'),kind=i('kind'),target=i('target'),entries=i('entries'),spec=i('spec');
const fail={error:'INVALID_FORM'},bad={error:'INVALID_FORM_VALUE'},result=edit=>({edits:[edit]});
const text=i('text'),expected=i('expected'),base=i('base'),parsed=i('parsed');
function extend(service,inputs,output,dependencies,signature){
 const def=rules[service]={action:'return',inputs,output};
 links.push({type:signature,derive:'projection',service,kinds:'v'.repeat(inputs.length),action:'return',context:[],dependencies,layouts:[pin(def)]});
}
const typed='compiler.formValue';
extend(typed,['base','expected','text'],
 when(eq(expected,'text'),result(merge(base,{value:text})),
  when(ge(12,len(text)),bind(['parsed',when(eq(expected,'boolean'),eq(text,'true'),integer(text))],
    when(all(any(eq(expected,'boolean'),eq(expected,'integer')),eq(type(parsed),expected),eq(json(parsed),text),
      any(eq(expected,'boolean'),eq(parsed,{$integer:parsed}))),result(merge(base,{value:parsed})),bad)),bad)),[],links.find(x=>x.kinds==='vvv'&&x.action==='return').type);
const typedEdit=(base,t)=>call(typed,base,t,rawText);
const single=eq(len(choice),1),chosen=at(choice,0),empty=eq(len(path),0);
const contracts=get(entries,'contracts');
const define=when(all(member(['integer','text'],target),empty,ge(len(choice),1),
 {$every:{from:choice,as:'id',where:all(valid(i('id')),eq(get(entries,'fields',i('id'),'type'),target))}}),
 result({op:'defineContract',control:rawText,value:choice}),fail);
const apply=when(all(single,empty,valid(chosen),member(keys(contracts),chosen)),
 typedEdit({op:'applyContract',control:chosen},get(contracts,chosen,'type')),fail);
const machine=i('machine'),edge=i('edge'),index=i('index'),state=get(payload,'state');
const transition=bind(['machine',{$find:{from:get(root,'models',ui,'builtInPrisms'),as:'node',
 where:eq(get(i('node'),'prism'),target),select:get(i('node'),'facets','uml')}}],
 ['index',integer(chosen)],['edge',at(get(machine,'transitions'),index)],
 when(all(single,empty,is(index,'integer'),ge(index,0),eq(json(index),chosen),present(edge),
   member(get(machine,'states'),state),no(eq(get(edge,'to'),state))),
  result({op:'setTransition',prism:target,from:get(edge,'from'),event:get(edge,'event'),value:state}),{error:'INVALID_FORM_TRANSITION'}));
const services=get(root,'runtime','services'),segment=i('segment'),cursor=i('segment.current');
const projection=when(member(keys(services),target),bind(
 ['constant',{$reduce:{from:path,as:'segment',where:true,initial:get(services,target,'output'),
   select:when(is(cursor,'array'),{$when:[is(segment,'integer'),at(cursor,segment)]},
    {$when:[all(is(cursor,'object'),valid(segment),member(keys(cursor),segment)),get(cursor,segment)]})}}],
 typedEdit(when(empty,{op:'setProjection',service:target},{op:'setProjection',service:target,path}),type(i('constant')))),fail);
const resolve=when(present(spec),
 when(empty,when(present(get(spec,'preset')),result(get(spec,'preset')),typedEdit(get(spec,'edit'),get(spec,'type'))),fail),
 when(eq(key,'applyContract'),apply,
 when(all(valid(target),eq(key,join(kind,'/',target))),
   when(eq(kind,'defineContract'),define,when(eq(kind,'setTransition'),transition,when(eq(kind,'setProjection'),projection,fail))),fail)));
extend(name,['root','form'],bind(
 ['key',get(form,'control')],['payload',get(form,'value')],['rawText',get(payload,'text')],['choice',get(payload,'selected')],['path',get(payload,'path')],
 ['entries',get(root,'graph','authoring')],
 when(all(is(form,'object'),eq(len(keys(form)),3),eq(get(form,'op'),submit),valid(key),ge(256,len(key)),
   is(payload,'object'),eq(len(keys(payload)),4),is(rawText,'text'),ge(65536,len(rawText)),is(state,'text'),
   is(choice,'array'),ge(4,len(choice)),{$every:{from:choice,as:'option',where:all(is(i('option'),'text'),ge(256,len(i('option'))))}},
   is(path,'array'),ge(48,len(path))),
  bind(['kind',split(key,'/',0)],['target',split(key,'/',1)],
   ['spec',{$first:[get(entries,'fields',key),get(entries,'forms',key)]}],resolve),fail)),
 ['compiler.validKey','compiler.member',typed],2);
const replay=links[550],rule=rules[replay.service];
assert.equal(replay.service,'compiler.replay');assert.equal(replay.layouts[0],pin(rule));
const edits=get(i('context'),'edits'),normalized=i('normalized');
let changed=0;
function normalize(node){
 if(!node||typeof node!=='object')return node;
 if(node.$let?.[0][0]==='chainResult'){
   const body=JSON.parse(JSON.stringify(node).replaceAll(JSON.stringify(edits),JSON.stringify(get(normalized,'edits'))));
   assert.equal(JSON.stringify(body).split('normalized').length,3);
   const first=at(edits,0);
   changed++;
   return bind(['normalized',when(eq(get(first,'op'),submit),
    when(all(is(edits,'array'),eq(len(edits),1)),call(name,root,first),fail),
    {edits})],when(present(get(normalized,'error')),normalized,body));
 }
 for(const key of Object.keys(node))node[key]=normalize(node[key]);
 return node;
}
normalize(rule);assert.equal(changed,1);
replay.dependencies.push(name);replay.layouts=[pin(rule)];
for(const n of [550,819,820])console.log(n,links[n].type,links[n].layouts[0]);
if(process.argv.includes('--compile')){
 await (await import('../tests/decision-compile.mjs')).compile(parent,source,lib.kernel,[550,819,820]);
 process.exit(process.exitCode??0);
}
const schema=source.graph.contextSchema.properties.edits.items;
schema.properties.op.enum.push(submit);
schema.allOf.push({if:{properties:{op:{const:submit}}},then:{required:['control'],maxProperties:3,properties:{
 control:{type:'string',minLength:1,maxLength:256,description:'Workspace target from the graphical menu. Submit a single form per request. The checkpoint records its resolved edit.'},
 value:{type:'object',required:['text','selected','path','state'],additionalProperties:false,properties:{
 text:{type:'string',maxLength:65536},selected:{type:'array',maxItems:4,items:{type:'string',maxLength:256}},
 path:{...schema.properties.path,minItems:0},state:{type:'string'}}}}}});
const controller=lib.drivers.controller;
function splice(from,to,value=''){
 const start=controller[4].indexOf(from),end=controller[4].indexOf(to,start);
 assert.ok(start>=0&&end>start,from);
 controller[4]=controller[4].slice(0,start)+value+controller[4].slice(end);
}
splice('function transitionEdit(','async function checkTransitions(');
splice('function projectionEdit(','async function workspaceRequest(');
splice('function typedInput(','function selectedFields(');
splice('      const [op,...parts]=property.split','    if(!result)result=await workspaceRequest',`      if(editor.prior)Object.assign(ctx,editor.prior);
      ctx.edits=[{op:'submitForm',control:property,value:{text:raw,selected:selectedFields(),
        path:editor.fields[Number(field)]?.path||[],state:nextState||''}}];
    }
`);
controller[4]=controller[4].replace('  let authoring;\n','').replace('    authoring=graph.graph.authoring;\n','');
// Presentation rules belong to the same high-level console model as the controls.
// Changing advice or field visibility has no effect on permission checks.
source.models[ui].configuration.authoring={
 modes:{
   setTransition:{machine:true},setProjection:{fields:true},setFlowPolicy:{policy:true},
   setReaderLimit:{policy:true,reader:true},defineContract:{contract:true,multiple:true},applyContract:{contract:true}
 },
 constants:{
   hiddenKeys:['$model','$context','$input','$absent'],
   exclude:{'$project':['0'],'$observe':['0']},only:{'$refresh':['1']},
   labels:{'$firstText':{last:'Fallback text'},'$cases':{name:'id',depth:2}},defaultLabel:'Output'
 },
 messages:{
   INVALID_FORM_TRANSITION:'Choose a different destination to preview a change.',
   INVALID_FORM_VALUE:'Use the field type shown. Enter a whole number, true or false for non-text values.',
   INVALID_FORM:'Choose a supported field and check the selection.',
   INVALID_CONTRACT_TARGETS:'Choose one to four distinct fields of the same type.',
   CONTRACT_NAME_UNAVAILABLE:'Choose an unused name. A workspace can hold 16 contracts.',
   INVALID_EDIT_CONTRACT:'Use a name of 1 to 32 letters.'
 }
};
function change(before,after){
 assert.equal(controller[4].split(before).length,2,before);
 controller[4]=controller[4].replace(before,()=>after);
}
change("  const service=parts.join('/'),machine=op==='setTransition';",`  const service=parts.join('/');
  const {machine=false,fields:active=false,policy=false,contract=false,multiple=false,reader=false}=config.authoring.modes[op]||{};`);
change("  const active=op==='setProjection',policy=op==='setFlowPolicy'||op==='setReaderLimit';\n",'');
change("  if(op==='defineContract'||op==='applyContract'){\n    const define=op==='defineContract';","  if(contract){\n    const define=multiple;");
change("  if(op==='setReaderLimit'){","  if(reader){");
change("  const visit=(value,path)=>{","  const rules=config.authoring.constants;\n  const visit=(value,path)=>{");
splice("        if(k.startsWith('$')","        visit(child,",`        const parent=path.at(-1),only=rules.only[parent],label=rules.labels[path[0]];
        if(rules.hiddenKeys.includes(k)||rules.exclude[parent]?.includes?.(k)||
           (Array.isArray(only)&&!only.includes(k))||(label?.depth===path.length&&label.name===k))continue;
`);
splice("      const label=definition.output.$firstText","      const i=editor.fields.push",String.raw`      const labelRule=rules.labels[path[0]],group=definition.output[path[0]];
      const start=labelRule?.name?labelRule.depth:0;
      const prefix=labelRule?.name?group[path[1]][labelRule.name]+' · ':'';
      const label=labelRule?.last&&path.length===2&&Number(path[1])===group.length-1?labelRule.last:
        prefix+(path.slice(start).map(k=>String(k).replace(/^\$/,'')).join(' › ')||rules.defaultLabel);
`);
change('clearReview();status.textContent=err.message;',`clearReview();
    const messages=config.authoring.messages;
    status.textContent=Object.hasOwn(messages,err.message)?messages[err.message]:err.message;`);
source.library='blake3:'+host.blake3Hex(pack(lib));
const inputs=new Map([[sourcePath,{body:pack(source)}],[library,{body:pack(lib)}]]);
const build=await boot(host,Buffer.from(parent.wasmBase64,'base64'),inputs);
const response=await build({action:'rebuild_workspace',context:{view:'bundle'}});
if(response.isError)throw Error(JSON.stringify(response.structuredContent).slice(0,460));
const {bundle,releaseReady}=response.structuredContent;
assert.equal(releaseReady,false);
assert.equal(sha(bundle.assets[sourcePath].bodyText),sha(pack(source)));
assert.equal(sha(bundle.assets[library].bodyText),sha(pack(lib)));
console.log('Installed',sha(pack(bundle)),bundle.manifest.sha256,pack(bundle).length);
writeFileSync('build/forms-seed.json',pack(bundle));
