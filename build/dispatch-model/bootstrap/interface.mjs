// Install shared typed application interfaces on the verified composition base.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/compose-seed.json');
assert.equal(sha(raw),'d8ff5e461cd0ab58af07240a2a4f24c20f0d7baa166ce403d040096e2f2adfcb');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rules=source.runtime.services,links=lib.kernel.functions;
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input}),data=$data=>({$data});
const get=op('$get'),eq=op('$equal'),all=op('$all'),any=op('$any'),when=op('$branch'),bind=op('$let'),call=op('$project');
const count=$length=>({$length}),keys=$keys=>({$keys}),exists=$present=>({$present}),no=$not=>({$not}),ge=op('$atLeast');
const hash=x=>({$blake3:{$canonical:x}}),join=op('$join'),put=(o,k,v)=>({$update:['put',o,k,v]}),push=(o,v)=>({$update:['append',o,v]});
const pin=x=>host.blake3Hex(Buffer.from(canonical(x)));
const slots=[562,572,590,602,605,799,820,822,823];
for(const n of slots)if(n!==605)assert.equal(links[n].layouts[0],pin(rules[links[n].service]));
assert.equal(links[605].service,'agent.compiled');
assert.equal(links.length,824);
const ui='/artifacts/console-ui-model.json',author=source.graph.authoring;
const {fields,operators}=author.composition;
const interfaces=author.composition.interfaces={
 receipt:{label:'Private receipt',destination:'resume_artifact',message:'Recovery will require this condition.'},
 draft:{label:'Private draft',destination:'save_revision',message:'Saving a draft will require this condition.'},
 handoff:{label:'Release handoff',destination:'handoff',message:'Preparing a handoff will require this condition.'}
};
for(const spec of Object.values(fields))spec.scope=spec.field?'receipt':'shared';
for(const [id,n] of Object.entries({eight:8,sixteen:16,thirtyTwo:32,sixtyFour:64,onePage:4096,partBytes:32000}))
 fields['number.'+id]={scope:'shared',type:'integer',literal:n,label:String(n)};
const bindings={draft:{scope:'draft'},handoff:{scope:'handoff'}};
function field(scope,field,type,label,expr){
 fields[scope+'.'+field]={scope,field,type,label};
 bindings[scope][field]=expr;
}
const reply=get(i('frame'),'reply'),checkpoint=get(reply,'checkpoint'),ops=get(checkpoint,'operations');
field('draft','edits','integer','Checkpoint edits',count(ops));
field('draft','bytes','integer','Checkpoint bytes',count({$utf8:{$canonical:checkpoint}}));
field('draft','first','text','First edit kind',get({$item:[ops,0]},'op'));
field('draft','source','text','Base source digest',get(checkpoint,'baseSource'));
field('draft','result','text','Result source digest',get(checkpoint,'resultSource'));
field('handoff','edits','integer','Checkpoint edits',count(get(i('report'),'checkpoint','operations')));
field('handoff','parts','integer','Total upload parts',i('count'));
field('handoff','files','integer','File count',count(i('files')));
field('handoff','operations','integer','Graph operations',count(get(i('context'),'operations')));
field('handoff','summary','text','Change summary',get(i('context'),'summary'));
field('handoff','target','text','Target namespace',get(i('binding'),'target'));
field('handoff','version','text','Target version',get(i('binding'),'targetVersion'));
const values='compiler.receiptValues',preview='compiler.previewReceipt';
const scope=i('scope'),v=get(i('edit'),'value'),rawScope=get(v,'scope'),root=i('root');
const model=get(root,'graph','authoring','composition');
const plan=rules['compiler.composeReceipt'].output.$let;
plan.splice(3,0,['scope',when(exists(rawScope),rawScope,'receipt')]);
const shape=plan.at(-1).$branch[0].$all;
shape[3]=eq(count(keys(v)),when(exists(rawScope),5,4));
shape.push(call('compiler.member',keys(get(model,'interfaces')),scope));
const typed=plan.at(-1).$branch[1].$let.at(-1).$branch[1].$branch;
const arg=i('arg'),sourceField=get(model,'fields',arg),prior=get(i('catalog'),'output',arg);
typed[0].$all[2].$every.where.$all.push(when(exists(prior),eq(get(prior,'scope'),scope),
 any(eq(get(sourceField,'scope'),'shared'),eq(get(sourceField,'scope'),scope))));
const ref=typed[1].$let.at(-1).$branch[1].reference;
ref.scope=scope;
const node=(key,select)=>({$indexBy:{from:[key],as:'envelope',where:true,key:i('envelope'),select}});
const predicate={$indexBy:{from:['$equal'],as:'testKey',where:true,key:i('testKey'),select:[data(get(i('entry'),'scope')),scope]}};
ref.value=node('$branch',[predicate,ref.value,true]);
function scoped(x){
 if(!x||typeof x!=='object')return;
 if(x.$join?.[0]==='compiler.receipt.')x.$join.splice(0,1,'compiler.',scope,'.');
 for(const child of Object.values(x))scoped(child);
}
scoped(plan);
const protectedService=rules['compiler.editOne'].output.$let[0][1].$branch[2].$branch[0].$all;
const service=get(i('edit'),'service');
protectedService[1]=any(protectedService[1],{$prefix:[service,'compiler.handoff.']},{$prefix:[service,'compiler.draft.']},
 ...['compiler.handoff','compiler.composeReceipt',preview,'agent.workspace','agent.compiled','agent.permit'].map(k=>eq(service,k)));
// The interface is chosen by the application, never by draft contents.
// Inactive rows keep their position but cannot participate in another interface.
const stage=rules[preview].output.$get[0].$reduce;
stage.select=when(eq(get(i('program'),i('step'),'scope'),get(i('entry'),'scope')),stage.select,
 {list:{$append:[get(i('step.current'),'list'),true]},ok:true});
const installed=rules['agent.workspace'].output.$first[0].$when[1].$let.at(-1).$branch[1].$let;
const accepts=record=>bind(['calculated',call(values,record)],installed[1].$branch[0]);
installed[0][1].$project[1]={$with:[i('args'),{scope:'receipt'}]};
const save=rules['agent.compiled'].output.$first[1].$when[1].$first[3].$when;
assert.equal(save[0].$equal[1],'save_revision');
save[1]=when(accepts(bindings.draft),save[1],{error:'PRIVATE_DRAFT_RULE_FAILED'});
links[605].dependencies.push(values);
const handoff=rules['compiler.handoff'].output;
const guarded=handoff.checks.at(-2).unless.$all;
guarded.at(-1).$every.where.$project[3]={$with:[i('entry'),{scope:'receipt'}]};
const gate=bind(['packet',bindings.handoff],all(accepts(i('packet')),
 call(preview,get(root,'runtime','services',values,'output'),get(model,'fields'),i('packet'))));
guarded.push(gate);
links[562].dependencies.push(values);
// Add explicit destinations while retaining the original receipt requests.
const form=rules['compiler.formEdit'].output.$let.at(-1).$branch[1].$let.at(-1).$branch[2].$branch[1].$branch;
const key=i('key'),tag={$split:[key,'/',2]},stem=join(i('kind'),'/',i('target'));
form[0].$all[0]=any(eq(key,stem),all(eq(key,join(stem,'/',tag)),
 call('compiler.member',keys(get(i('entries'),'composition','interfaces')),tag)));
const edit=form[1].edits[0];
edit.value=when(eq(key,stem),edit.value,{$with:[edit.value,{scope:tag}]});
const schema=source.graph.contextSchema.properties.edits.items.allOf.find(x=>x.if.properties.op.const==='defineProjection')
 .then.oneOf.find(x=>x.properties.control?.const==='compose').properties.value;
schema.properties.scope={enum:Object.keys(interfaces)};
schema.description='Select a scope, operator, ordered inputs and result mode from graph.authoring.composition. Use earlier results only within their own scope. A required condition must be boolean. Omitting scope selects receipt recovery.';
let inserted=0;
function visit(x){
 if(!x||typeof x!=='object')return;
 if(x.attributes?.id==='workspace-target'){
   for(const [id,iface] of Object.entries(interfaces)){
     if(id==='receipt')continue;
     for(const mode of ['derive','require'])x.children.push({element:'optgroup',attributes:{label:iface.label+(mode==='derive'?' · Calculate':' · Require')},
       children:Object.entries(operators).filter(([,o])=>mode==='derive'||o.type==='boolean').map(([k,o])=>({
        element:'option',attributes:{value:mode+'/'+k+'/'+id},children:[iface.label+' · '+o.label+' → '+o.type]}))});
   }
   inserted++;return;
 }
 Object.values(x).forEach(visit);
}
visit(source.models[ui].document);assert.equal(inserted,1);
const controller=lib.drivers.controller;
function replace(before,after){
 assert.equal(controller[4].split(before).length,2,before);
 controller[4]=controller[4].replace(before,()=>after);
}
replace('const {fields,operators}=result.graph.authoring.composition;',
 "const {fields,operators,interfaces}=result.graph.authoring.composition;\nconst [operator,scope='receipt']=parts;");
replace('const spec=operators[service],','const spec=operators[operator],');
replace('if(item.type===type)box.add','if(item.type===type&&(item.scope===scope||item.scope===\'shared\'))box.add');
replace("'Private recovery will require this condition.'","interfaces[scope].message");
// Emit mandatory browser decisions from the same vocabulary of typed facts.
// The browser supplies observations and cannot choose which predicates run.
author.browserGuards={
 upload:author.uploadChecks,
 handoff:[['equal','name','prism_workspace_draft'],['equal','arity',12],['equal','hasUploads',true],['equal','hasRecords',true],
  ['same','records','parts'],['same','count','parts'],['greater','count',0]],
 pending:[['equal','failed',true],['equal','code','REVISION_PENDING'],['equal','action','save_revision']],
 saved:[['equal','code','REVISION_PENDING']]
};
delete author.uploadChecks;
let updated=0;
function attach(x){
 if(!x||typeof x!=='object')return;
 if(x.manifestContracts){
   delete x.uploadChecks;x.browserGuards=get(i('graph'),'authoring','browserGuards');updated++;
 }
 for(const v of Object.values(x))attach(v);
}
attach(rules['compiler.assetDocuments']);assert.equal(updated,1);
const emit=rules['compiler.controller'].output.value.$map.select.$branch[1].$join;
const allGuards=get(i('ui'),'browserGuards');
const term=n=>({$item:[i('guardTerm'),n]}),json=$json=>({$json}),expr=k=>join('facts[',json(k),']');
const and={$reduce:{from:get(allGuards,i('guardId')),as:'guardTerm',where:true,initial:'true',
 select:join(i('guardTerm.current'),'&&',expr(term(1)),
   when(eq(term(0),'maximum'),'<=',when(eq(term(0),'greater'),'>','===')),
   when(eq(term(0),'same'),expr(term(2)),json(term(2))))}};
const code={$reduce:{from:keys(allGuards),as:'guardId',where:true,initial:'',
 select:join(i('guardId.current'),json(i('guardId')),':facts=>',and,',')}};
assert.equal(emit.at(-3),'const uploadChecks=');
emit.splice(-3,3,'const workspaceGuards={',code,'};\n');
replace("r?.isError && r.structuredContent?.code==='REVISION_PENDING' && plan.arguments.action==='save_revision'",
 "workspaceGuards.pending({failed:!!r?.isError,code:r?.structuredContent?.code,action:plan.arguments.action})");
replace("if(result.code==='REVISION_PENDING'){","if(workspaceGuards.saved(result)){");
replace("plan.finish.name==='prism_workspace_draft'&&\nObject.keys(header).length===12&&",
 "workspaceGuards.handoff({name:plan.finish.name,arity:Object.keys(header).length,hasUploads:Array.isArray(plan.uploads),hasRecords:Array.isArray(plan.uploadRecords),records:plan.uploadRecords?.length,parts:plan.uploads?.length,count:plan.uploadCount})&&");
replace('sameRecord(header.operations,operations)&&\nArray.isArray(plan.uploads)&&Array.isArray(plan.uploadRecords)&&plan.uploadRecords.length===plan.uploads.length&&plan.uploadCount===plan.uploads.length&&plan.uploadCount>0,',
 'sameRecord(header.operations,operations),');
replace("uploadChecks.every(([op,key,value])=>op==='same'?facts[key]===facts[value]:\nop==='equal'?facts[key]===value:op==='maximum'&&facts[key]<=value)",
 'workspaceGuards.upload(facts)');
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
writeFileSync('build/interface-seed.json',pack(seed));
