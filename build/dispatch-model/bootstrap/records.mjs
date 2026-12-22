// Install read-only upload records on the last reviewed compiler.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/context-parts-seed.json');
assert.equal(sha(raw),'fba564ab5297e647c757b522438a5369fa0b2edcd822d0ba10e465980c2beb67');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rules=source.runtime.services,links=lib.kernel.functions,pin=x=>host.blake3Hex(Buffer.from(canonical(x)));
const slots=[562,590,799,818,820];
for(const n of slots)assert.equal(links[n].layouts[0],pin(rules[links[n].service]));
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input}),type=$type=>({$type}),len=$length=>({$length});
const get=op('$get'),eq=op('$equal'),all=op('$all'),when=op('$branch'),bind=op('$let'),join=op('$join'),at=op('$item');
const keys=$keys=>({$keys}),ge=op('$atLeast'),json=$json=>({$json}),no=$not=>({$not});
const ui='/artifacts/console-ui-model.json',author=source.graph.authoring;
function change(model,test,convert){
 let n=0;
 function walk(x){
  if(!x||typeof x!=='object')return x;
  if(test(x)){n++;return convert(x)}
  for(const k of Object.keys(x))x[k]=walk(x[k]);
  return x;
 }
 walk(model);assert.equal(n,1);
}
const ids=[];
for(const [record,fields] of Object.entries({file:['path','contentType','chunkCount'],chunk:['chunkIndex','rawBytes','blake3'],header:['draftId','targetVersion']})){
 for(const field of fields){
   const id='upload/'+field;
   ids.push(id);
   const dataType=['chunkIndex','rawBytes','chunkCount'].includes(field)?'integer':'text';
   author.fields[id]={type:'record',label:record+' / '+field,record,field,dataType};
 }
}
const schema=source.graph.contextSchema.properties.edits.items.allOf.find(x=>x.if.properties.op.const==='defineContract').then.properties.value;
schema.items.enum.push(...ids);
schema.description+=' Select one to four upload fields for a read-only record on each private part. Columns and dependencies are derived.';
schema.allOf.push({if:{contains:{enum:ids}},then:{items:{enum:ids}}});
change(rules['compiler.formEdit'],x=>Array.isArray(x)&&x.length===4&&x[0]==='integer'&&x[3]==='match',x=>[...x,'record']);
change(source.models[ui].document,x=>x.attributes?.label==='Shared edit contracts',x=>{
 x.children.splice(4,0,{element:'option',attributes:{value:'defineContract/record'},children:['Define a private upload record']});return x;
});
const ctl=lib.drivers.controller;
function replace(before,after){
 assert.equal(ctl[4].split(before).length,2,before);
 ctl[4]=ctl[4].replace(before,()=>after);
}
replace("!['manifest','match'].includes(entry.type)","!['manifest','match','record'].includes(entry.type)");
replace("form.service==='match'?", "form.service==='record'?'Name the record using 1 to 32 letters. Choose up to four fields to verify on each upload.':form.service==='match'?");
const edit=rules['compiler.editContract'].output.$branch[1].$let.at(-1).$branch[1].$let.at(-1).$branch;
const assign=edit[1].$branch[1].$branch[1].value;
const targets=i('targets'),ref=get(i('catalog'),'fields',i('ref'));
const map={from:targets,as:'ref',where:true};
assign.value=when(eq(i('kind'),'record'),{type:'record',targets,
 columns:{$map:{...map,select:{record:get(ref,'record'),field:get(ref,'field'),dataType:get(ref,'dataType')}}},
 dependencies:keys({$indexBy:{...map,key:get(ref,'record'),select:true}})},assign.value);
const h=rules['compiler.handoff'].output,plan=h.value.$with[1];
h.bindings.find(x=>x[0]==='allParts')[1].$flatMap.select.$map.select.chunk=at(get(i('file'),'chunks'),i('part.index'));
const contracts=get(i('root'),'graph','authoring','contracts'),spec=get(contracts,i('recordName')),col=i('column');
plan.uploadRecords={$map:{...plan.uploads.$map,select:bind(['facts',{file:i('entry'),chunk:get(i('entry'),'chunk'),header:get(i('finish'),'arguments')}],
 {$indexBy:{from:keys(contracts),as:'recordName',where:eq(get(spec,'type'),'record'),key:i('recordName'),
 select:{$indexBy:{from:get(spec,'columns'),as:'column',where:true,key:get(col,'field'),
 select:get(i('facts'),get(col,'record'),get(col,'field'))}}}})}};
// Mandatory predicates use only facts supplied by the adapter. The edited
// workspace can add projections but cannot weaken the installed policy.
author.uploadChecks=[
 ['equal','call','prism_workspace_draft'],['equal','arity',8],['same','part','index'],['same','sequence','index'],
 ['equal','assigned',false],['equal','encoding','string'],['maximum','characters',52000]
];
change(rules['compiler.assetDocuments'],x=>!!x.manifestContracts,x=>({...x,uploadChecks:get(i('graph'),'authoring','uploadChecks')}));
rules['compiler.controller'].output.value.$map.select.$branch[1].$join.push('const uploadChecks=',json(get(i('ui'),'uploadChecks')),';\n');
// The trusted catalog comes from the rebuilt revision, separate from the
// plan returned for review. Never transmit its extra records to storage.
replace('return{bundle,receipt,handoff};','return{bundle,receipt,handoff,contracts:definitionSource.graph.authoring.contracts};');
replace('const{receipt,bundle,handoff}=await rebuildWorkspace','const{receipt,bundle,handoff,contracts}=await rebuildWorkspace');
replace('reference:editor.reference,receipt,handoff};','reference:editor.reference,receipt,handoff,contracts};');
replace('Array.isArray(plan.uploads)&&','Array.isArray(plan.uploads)&&Array.isArray(plan.uploadRecords)&&plan.uploadRecords.length===plan.uploads.length&&');
const start=ctl[4].indexOf("requireMatch(call?.name==='prism_workspace_draft'&&privateUpload");
assert.ok(start>0);
replace(ctl[4].slice(start,ctl[4].indexOf('const bytes=b64d',start)),`const facts={call:call?.name,arity:Object.keys(a??{}).length,part:a?.chunkIndex,index,sequence:chunk.chunkIndex,
assigned:Object.hasOwn(chunk,'recordUuid'),encoding:typeof a?.contentBase64,characters:a?.contentBase64?.length};
requireMatch(uploadChecks.every(([op,key,value])=>op==='same'?facts[key]===facts[value]:
op==='equal'?facts[key]===value:op==='maximum'&&facts[key]<=value)&&privateUpload(a,header,file),'Unexpected private upload.');
const inputs={header,file,chunk};
const projected=Object.fromEntries(Object.entries(preview.contracts).filter(([,spec])=>spec.type==='record').map(([name,spec])=>
[name,Object.fromEntries(spec.columns.map(({record,field,dataType})=>{
const value=inputs[record][field];
requireMatch(dataType==='integer'?Number.isSafeInteger(value):dataType==='text'&&typeof value==='string','Invalid private field.');
return[field,value];
}))]));
requireMatch(sameRecord(projected,plan.uploadRecords[n-1]),'Private record mismatch.');
`);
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
writeFileSync('build/records-seed.json',pack(seed));
