// Initial installation only. Later definition, replay, execution and discovery
// all use the workspace graph and the resident model compiler.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {reviewedChild} from '../tests/replay-inputs.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/replay-child.json');
assert.equal(sha(raw),reviewedChild);
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rules=source.runtime.services,links=lib.kernel.functions,pin=x=>host.blake3Hex(Buffer.from(canonical(x)));
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input});
const get=op('$get'),eq=op('$equal'),all=op('$all'),any=op('$any'),when=op('$branch'),bind=op('$let'),call=op('$project');
const len=$length=>({$length}),keys=$keys=>({$keys}),no=$not=>({$not}),ge=op('$atLeast');
const present=$present=>({$present}),is=($type,type)=>eq({$type},type);
const member=(list,value)=>call('compiler.member',list,value),valid=x=>call('compiler.validKey',x);
const name='compiler.editContract',entry=i('entry'),edit=i('edit'),root=i('root');
const action=get(edit,'op'),key=get(edit,'control'),value=get(edit,'value');
const catalog=i('catalog'),fields=get(catalog,'fields'),contracts=get(catalog,'contracts');
const targets=i('targets'),target=i('target'),column=i('column'),field=get(fields,column);
const define=eq(action,'defineContract'),apply=eq(action,'applyContract');
const alphabet=Array.from('abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ',c=>c.charCodeAt(0));
const admitted=all(eq(len(keys(edit)),3),any(define,apply),valid(key),ge(32,len(key)),
 {$every:{from:call('compiler.byteSequence',key),as:'letter',where:member(get({$data:{alphabet}},'alphabet'),i('letter'))}});
const typed=all(is(targets,'array'),ge(len(targets),1),ge(4,len(targets)),
 {$every:{from:targets,as:'column',where:all(valid(column),member(keys(fields),column),eq(get(field,'type'),i('kind')))}},
 eq(len(keys({$indexBy:{from:targets,as:'column',where:true,key:column,select:true}})),len(targets)));
const install=when(all(no(present(get(contracts,key))),ge(15,len(keys(contracts)))),
 {value:{target:contracts,key,value:{type:i('kind'),targets}}},{error:'CONTRACT_NAME_UNAVAILABLE'});
const applyOne={$with:[get(fields,target,'edit'),{value}]};
const run=when(all(eq(i('kind'),{$type:value}),eq(get(contracts,key,'type'),i('kind'))),
 {edits:{$map:{from:targets,as:'target',where:true,select:applyOne}}},
 {error:'CONTRACT_VALUE_TYPE'});
const plan=when(admitted,bind(['catalog',get(root,'graph','authoring')],
 ['targets',when(define,value,get(contracts,key,'targets'))],
 when(is(targets,'array'),bind(['kind',get(fields,{$item:[targets,0]},'type')],
 when(typed,when(define,install,run),{error:'INVALID_CONTRACT_TARGETS'})),{error:'UNKNOWN_EDIT_CONTRACT'})),
 {error:'INVALID_EDIT_CONTRACT'});
const definition=rules[name]={action:'return',inputs:['root','edit'],output:plan};
assert.equal(links.length,818);
links.push({type:2,derive:'projection',service:name,kinds:'vv',action:'return',context:[],
 dependencies:['compiler.validKey','compiler.byteSequence','compiler.member'],layouts:[pin(definition)]});
// The planner is pure. Only editOne can commit a definition. Replaying a
// contract expands it into ordinary checked edits in the private rebuild.
const writer=links[572],one=rules[writer.service];
assert.equal(writer.service,'compiler.editOne');assert.equal(writer.layouts[0],pin(one));
const decide=one.output.$let[0];
assert.equal(decide[0],'changeResult');
decide[1]=when(define,call(name,root,edit),decide[1]);
writer.dependencies.push(name);writer.layouts=[pin(one)];
const replay=links[550],rule=rules[replay.service];
assert.equal(replay.service,'compiler.replay');assert.equal(replay.layouts[0],pin(rule));
let edits=0;
function change(node){
 if(!node||typeof node!=='object')return;
 if(node.$reduce?.as==='entry'){
   const pass=node.$reduce.select.$branch;
   assert.deepEqual(pass[2],call('compiler.editOne',root,entry));
   const result=i('contractPlan');
   pass[2]=when(eq(get(entry,'op'),'applyContract'),
    bind(['contractPlan',call(name,root,entry)],when(present(get(result,'error')),result,
     {$reduce:{from:get(result,'edits'),as:'mapped',initial:{value:true},where:no(present(get(i('mapped.current'),'error'))),
       select:call('compiler.editOne',root,i('mapped'))}})),pass[2]);
   edits++;return;
 }
 Object.values(node).forEach(change);
}
change(rule);assert.equal(edits,2);
replay.dependencies.push(name);replay.layouts=[pin(rule)];
for(const n of [550,572,818])console.log(n,links[n].layouts[0]);
if(process.argv.includes('--compile')){
 await (await import('../tests/decision-compile.mjs')).compile(parent,source,lib.kernel,[550,572,818]);
 process.exit(process.exitCode??0);
}
{
const schema=source.graph.contextSchema.properties.edits.items;
const ui=source.models['/artifacts/console-ui-model.json'];
function find(root,id){
 if(!root||typeof root!=='object')return;
 if(root.attributes?.id===id)return root;
 for(const child of Object.values(root)){const match=find(child,id);if(match)return match}
}
const options=find(ui.document,'workspace-target').children;
const fields={};
for(const node of [...options.slice(0,5),...options.find(x=>x.attributes.label==='Flow policy').children]){
 const id=node.attributes.value,[op,property]=id.split('/');
 const type=['setFlowPolicy','setPartBytes'].includes(op)?'integer':'text';
 fields[id]={label:node.children[0],type,edit:{op,...(property?{[op==='setFlowPolicy'?'field':'control']:property}:{})}};
}
for(const item of schema.allOf.find(x=>x.if.properties.op.const==='setReaderLimit').then.oneOf){
 const setting=item.properties.setting.const;
 fields['setReaderLimit/'+setting]={label:item.title,type:'integer',edit:{op:'setReaderLimit',setting}};
}
assert.equal(Object.keys(fields).length,15);
source.graph.authoring={type:'prism.edit-contracts.v1',fields,contracts:{}};
const identity={type:'string',pattern:'^[A-Za-z]{1,32}$',not:{enum:['prototype','constructor']}};
for(const op of ['defineContract','applyContract']){
 schema.properties.op.enum.push(op);
 const value=op==='defineContract'?{type:'array',minItems:1,maxItems:4,uniqueItems:true,items:{type:'string',enum:Object.keys(fields)},
  description:'Bind one to four distinct fields of the same type in graph.authoring.fields. Names are immutable. Use up to sixteen contracts.'}:
  {oneOf:[{type:'string'},{type:'integer'}],description:'Supply a single typed value to the named contract in graph.authoring.contracts. Every target must accept it.'};
 schema.allOf.push({if:{properties:{op:{const:op}}},then:{required:['control'],maxProperties:3,properties:{control:identity,value}}});
}
options.splice(5,0,{element:'optgroup',attributes:{label:'Shared edit contracts'},children:[
 ['defineContract/text','Link text fields'],['defineContract/integer','Link whole number fields'],['applyContract','Use a saved contract']
].map(([value,label])=>({element:'option',attributes:{value},children:[label]}))});
const controller=lib.drivers.controller;
const replace=(match,text)=>{
 assert.equal(controller[4].split(match).length,2,match);
 controller[4]=controller[4].replace(match,()=>text);
};
const marker='async function selectService(target) {';
replace(marker,`function typedInput(kind,raw) {
  if(kind==='text')return raw;
  if(kind!=='integer'||!/^\\d+$/.test(raw)||!Number.isSafeInteger(Number(raw)))throw Error('Enter a whole number.');
  return Number(raw);
}
function selectedFields() {
  return Array.from(el('workspace-field').selectedOptions,item=>item.value);
}
function showContract() {
  const form=editor.contract;
  if(!form)return;
  const names=selectedFields();
  const spec=form.catalog.contracts[names[0]];
  const ids=form.define?names:spec?.targets||[];
  const labels=ids.map(id=>form.catalog.fields[id].label);
  txt('workspace-service-inputs',labels.join(' · ')||'No fields selected');
  txt('workspace-service-binding',form.define?
    'Select up to four fields. Enter a new name using 1 to 32 letters. Save and reopen this revision to use the contract.':
    spec?'Enter one '+(spec.type==='integer'?'whole number':'text value')+' for all linked fields.':'Open a revision with a saved contract first.');
}
`+marker);
replace('  editor.machine=null;',`  editor.machine=null;editor.contract=null;`);
replace("  select.replaceChildren();\n  txt('workspace-status','');",`  select.replaceChildren();
  select.multiple=false;select.removeAttribute('size');
  txt('workspace-status','');
  if(op==='defineContract'||op==='applyContract'){
    const define=op==='defineContract';
    el('workspace-service').hidden=false;
    el('workspace-field-label').hidden=false;
    txt('workspace-service-name',el('workspace-target').selectedOptions[0].textContent);
    txt('workspace-field-title',define?'Linked fields':'Contract');
    el('workspace-value').disabled=true;
    const model=await workspaceRequest({view:'graph',...(editor.prior||{})});
    if(token!==editor.selection)return;
    const catalog=model.graph.authoring;
    editor.contract={catalog,define};
    if(define){select.multiple=true;select.size=5;}
    for(const [id,entry] of Object.entries(define?catalog.fields:catalog.contracts)){
      if(!define||entry.type===service)select.add(new Option(define?entry.label:id,id));
    }
    el('workspace-value').disabled=!select.options.length;
    showContract();
    return;
  }`);
replace('    }else serviceField(field);','    }else if(editor.contract)showContract();else serviceField(field);');
replace('  const form=JSON.stringify([property,field,raw,nextState]);',`  const form=JSON.stringify([property,editor.contract?selectedFields():field,raw,nextState]);`);
replace('  const pin = async () => {',`  let authoring;
  const pin = async () => {`);
replace('    editor.base = graph.sourceBlake3;',`    authoring=graph.graph.authoring;
    editor.base = graph.sourceBlake3;`);
const original=controller[4],begin=original.indexOf("      const value=op==='setPartBytes'"),end=original.indexOf('\n    }',begin);
assert.ok(begin>0&&end>begin);
replace(original.slice(begin,end),`      const template=el('workspace-target').selectedOptions[0]?.dataset.edit;
      const scalar=authoring.fields[property];
      if(editor.contract){
        const names=selectedFields();
        if(!names.length)throw Error('Choose a field or contract first.');
        ctx.edits=[editor.contract.define?{op,control:raw,value:names}:
          {op,control:names[0],value:typedInput(editor.contract.catalog.contracts[names[0]].type,raw)}];
      }else if(scalar)ctx.edits=[{...scalar.edit,value:typedInput(scalar.type,raw)}];
      else ctx.edits=[template?JSON.parse(template):op==='setTransition'?transitionEdit(control,Number(field),nextState):
        op==='setProjection'?projectionEdit(control,field,raw):{op,control,value:raw}];`);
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
writeFileSync('build/contracts-seed.json',pack(bundle));
}
