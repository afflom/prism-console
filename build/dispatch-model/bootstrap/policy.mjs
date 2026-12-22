// Install model-defined bounds on private handoff and receipt recovery.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/range-rows-seed.json');
assert.equal(sha(raw),'ca430c7c7077c08ac757d62535862ffc075f0d56e810282712ad64a77573700b');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rules=source.runtime.services,links=lib.kernel.functions,pin=x=>host.blake3Hex(Buffer.from(canonical(x)));
const slots=[550,562,572,589,590,773,799,814,818,820];
for(const n of slots)assert.equal(links[n].layouts[0],pin(rules[links[n].service]));
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input}),type=$type=>({$type}),len=$length=>({$length});
const get=op('$get'),eq=op('$equal'),all=op('$all'),when=op('$branch'),bind=op('$let'),join=op('$join'),at=op('$item');
const keys=$keys=>({$keys}),ge=op('$atLeast'),json=$json=>({$json}),no=$not=>({$not});
const ui='/artifacts/console-ui-model.json',author=source.graph.authoring;
function change(model,test,convert,count=1){
 let n=0;
 function walk(x){
  if(!x||typeof x!=='object')return x;
  if(test(x)){n++;return convert(x)}
  for(const k of Object.keys(x))x[k]=walk(x[k]);
  return x;
 }
 walk(model);assert.equal(n,count);
}
const ids=[];
for(const [record,field,maximum,label] of [['file','chunkCount',8192,'Parts per file'],['chunk','chunkIndex',8191,'Highest part index']]){
 const id='ceiling/'+field;ids.push(id);
 author.fields[id]={type:'ceiling',label,record,field,maximum};
}
const schema=source.graph.contextSchema.properties.edits.items.allOf.find(x=>x.if.properties.op.const==='defineContract').then.properties.value;
schema.items.enum.push(...ids);
schema.description+=' Select one ceiling field to limit private handoff and recovery. Use applyContract with a positive integer up to the field maximum to revise it.';
schema.allOf.push({if:{contains:{enum:ids}},then:{maxItems:1}});
change(rules['compiler.formEdit'],x=>Array.isArray(x)&&x.length===5&&x[0]==='integer'&&x[4]==='record',x=>[...x,'ceiling']);
change(rules['compiler.formEdit'],x=>x.$project?.[1]?.op==='applyContract',x=>{
 const kind=x.$project[2];x.$project[2]=when(eq(kind,'ceiling'),'integer',kind);return x;
});
change(source.models[ui].document,x=>x.attributes?.label==='Shared edit contracts',x=>{
 x.children.splice(5,0,{element:'option',attributes:{value:'defineContract/ceiling'},children:['Define a private upload limit']});return x;
});
const ctl=lib.drivers.controller;
function replace(before,after){
 assert.equal(ctl[4].split(before).length,2,before);
 ctl[4]=ctl[4].replace(before,()=>after);
}
replace("form.service==='record'?", "form.service==='ceiling'?'Name this limit using 1 to 32 letters. Choose one field. Apply the saved contract to set its maximum.':form.service==='record'?");
replace("spec?'Enter one '+","spec?.type==='ceiling'?'Current maximum '+spec.maximum+'. Enter a whole number from 1 to '+form.catalog.fields[ids[0]].maximum+'.':spec?'Enter one '+");
replace("if(define){select.multiple=true;select.size=5;}","if(define&&service!=='ceiling'){select.multiple=true;select.size=5;}");
const edit=rules['compiler.editContract'].output.$branch[1].$let.at(-1).$branch[1].$let.at(-1).$branch;
const assign=edit[1].$branch[1].$branch[1].value;
const targets=i('targets'),entry=get(i('catalog'),'fields',at(targets,0)),ceiling=eq(i('kind'),'ceiling');
edit[0].$all.push(when(ceiling,eq(len(targets),1),true));
assign.value=when(ceiling,{type:'ceiling',targets,operator:'atMost',record:get(entry,'record'),field:get(entry,'field'),
 maximum:get(entry,'maximum'),dependencies:[get(entry,'record')]},assign.value);
const target=get(i('catalog'),'contracts'),key=get(i('edit'),'control'),current=get(target,key),value=get(i('edit'),'value');
const apply=edit[1].$branch;
apply[2]=when(ceiling,when(all(eq(type(value),'integer'),ge(value,1),ge(get(entry,'maximum'),value),
 no(eq(value,get(current,'maximum'))),eq(get(current,'type'),'ceiling')),
 {value:{target,key,value:{$with:[current,{maximum:value}]}}},{error:'CONTRACT_VALUE_TYPE'}),apply[2]);
const contracts=get(i('root'),'graph','authoring','contracts');
change(rules['compiler.replay'],x=>x.$branch?.[0]?.$equal?.[1]==='applyContract',x=>{
 x.$branch[0]=all(x.$branch[0],no(eq(get(contracts,get(i('entry'),'control'),'type'),'ceiling')));return x;
},2);
const route=rules['compiler.editOne'].output.$let[0][1].$branch;
route[0]={$any:[route[0],eq(get(i('edit'),'op'),'applyContract')]};
// Reject any handoff that its own receipt policy could not recover.
const h=rules['compiler.handoff'].output,limit=get(contracts,i('limitName'));
const actual=get(i('entry'),get(limit,'field'));
h.checks.at(-2).unless.$all.push({$every:{from:keys(contracts),as:'limitName',where:when(eq(get(limit,'type'),'ceiling'),
 {$every:{from:i('allParts'),as:'entry',where:all(eq(type(actual),'integer'),ge(get(limit,'maximum'),actual))}},true)}});
// Reuse the two adapters' receipt compiler. Append constraints after the fixed checks.
const moduleRule=rules['compiler.driverModule'].output.$let;
moduleRule[4][1].$branch[1]={$first:[get(i('driverRequest'),'section'),'browserBindings']};
const args=moduleRule[6][1].$reduce.from.$branch[1].$append,shared=args[1].$data;
const fixed=structuredClone(shared);
const table=get(i('graph'),'authoring','contracts'),rule=get(table,i('policyName'));
shared.rows[0].value={$reduce:{from:keys(table),as:'policyName',where:eq(get(rule,'type'),'ceiling'),
 initial:shared.rows[0].value,select:{$append:[i('policyName.current'),{field:get(rule,'field'),maximum:get(rule,'maximum')}]}}};
const criteria=shared.rows[0].value;shared.rows[0].value=i("limits");shared.rows={$append:[[],shared.rows[0]]};args[1]=shared;
args[1]={$first:[get(i('driverRequest'),'policies'),{$data:fixed}]};
rules['compiler.assetDocuments'].output.$let.splice(4,0,['limits',criteria],['recoveryRule',shared]);
change(rules['compiler.driverPredicate'],x=>x.$reduce?.as==='criterion',x=>{
 const r=x.$reduce,field=r.select.$join[2],cap=get(i('criterion'),'maximum');
 r.select=when({$present:cap},join(i('criterion.current'),'&&Number.isSafeInteger(',field,')&&',field,'<=',json(cap)),r.select);
 return x;
});
rules['compiler.controller'].output.value.$map.select.$branch[1].$join[0].$project[1].policies=get(i('ui'),'recoveryRule');
change(rules['compiler.assetDocuments'],x=>!!x.manifestContracts,x=>({...x,recoveryRule:i('recoveryRule')}));
change(rules['compiler.assetDocuments'],x=>x.$observe?.[0]==='render',x=>{
 const library=x.$observe[4];
 x.$observe[4]=when(eq(get(i('item'),'role'),'edgeHost'),{drivers:{edgeHost:get(library,'drivers','edgeHost'),policies:i('recoveryRule')}},library);return x;
});
change(rules['compiler.edgeHost'],x=>x.$project?.[0]==='compiler.driverModule'&&x.$project[1]==='issuerBindings',x=>{
 x.$project[1]={section:'issuerBindings',policies:get(i('drivers'),'policies')};return x;
});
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
writeFileSync('build/policy-seed.json',pack(seed));
