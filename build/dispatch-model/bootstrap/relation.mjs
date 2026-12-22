// Extend the last reviewed workspace. No user-defined relation includes
// source text, a numeric slot, code address, external effect or approval bit.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/manifest-child.json');
assert.equal(sha(raw),'99bd483e03fa6c5983cdc884e0cb3a42e0021afa10a2a8bb6e6e054a28e316b1');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rules=source.runtime.services,links=lib.kernel.functions,pin=x=>host.blake3Hex(Buffer.from(canonical(x)));
const slots=[466,562,590,799,818,820];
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
// Share the unstamped operating context with resource.resolve. The plane
// reconstructs its stamped copy from the same literal and the digest.
change(rules['compiler.planeDocument'],x=>x.$let?.[0]?.[0]==='derived'&&x.$let[0][1].$observe?.[0]==='context',x=>{
 const body=x.$let[1].$branch[2].$let[2].$flatMap.from;
 assert.equal(body[0][1],'parse');
 body[0][0].literal=json({$without:[i('document'),'kappa']});
 body.splice(2,0,when(eq(i('stamp'),'kappa'),['document',{literal:'kappa'},{literal:get(i('document'),'kappa')},'put'],[]));
 return x;
});
links[466].layouts=[pin(rules['compiler.planeDocument'])];
const intermediate=pack(source),intermediateLib=pack(lib);
// The graph owns the read-only fields. Only like domains may be joined.
const domains={
 'parent':['plan.parentRevision','receipt.parentRevision','binding.parentRevision','checkpoint.parentRevision','header.expectedRevision'],
 'base':['plan.baseSource','binding.baseSource','checkpoint.baseSource'],
 'source':['plan.sourceBlake3','receipt.sourceBlake3','binding.sourceBlake3','checkpoint.resultSource','header.candidateRevision'],
 'library':['plan.libraryBlake3','receipt.libraryBlake3','binding.libraryBlake3'],
 'bundle':['plan.bundleBlake3','receipt.bundleBlake3','binding.bundleBlake3','header.releaseKappa'],
 'checkpoint':['plan.checkpointBlake3','preview.checkpointBlake3','binding.checkpointBlake3'],
 'review':['plan.reviewSubjectBlake3','receipt.reviewSubjectBlake3','binding.reviewSubjectBlake3'],
 'version':['header.targetVersion','binding.targetVersion'],
 'summary':['request.summary','header.summary','binding.summary'],
 'kind':['binding.type','policy.type','header.kind']
};
const ids=[];
for(const [domain,names] of Object.entries(domains))for(const name of names){
 const [record,field]=name.split('.');
 ids.push(name);
 author.fields[name]={type:'match',label:domain+' · '+record+' / '+field,domain,record,field};
}
const required=author.requiredRelations=[
 ['plan.reviewSubjectBlake3','receipt.reviewSubjectBlake3'],['plan.bundleBlake3','receipt.bundleBlake3'],
 ['plan.parentRevision','checkpoint.parentRevision'],['plan.checkpointBlake3','preview.checkpointBlake3'],
 ['binding.baseSource','checkpoint.baseSource'],['binding.summary','request.summary'],
 ['binding.type','policy.type'],['plan.sourceBlake3','receipt.sourceBlake3'],
 ['header.targetVersion','binding.targetVersion'],['header.summary','request.summary']
].map(pair=>pair.map(name=>{const {record,field}=author.fields[name];return {record,field}}));
const schema=source.graph.contextSchema.properties.edits.items.allOf.find(x=>x.if.properties.op.const==='defineContract').then.properties.value;
schema.items.enum.push(...ids);
schema.description+=' For equality choose two distinct match fields from the same domain. The compiler derives the read-only inputs and record dependencies. All handoff relations are cumulative.';
schema.allOf=[{if:{contains:{pattern:'^[a-z]+[.]'}},then:{minItems:2,maxItems:2,oneOf:Object.values(domains).map(names=>({items:{enum:names}}))}}];
console.log("Graph growth",pack(source.graph).length-pack(JSON.parse(intermediate).graph).length);
change(rules['compiler.formEdit'],x=>Array.isArray(x)&&x.length===3&&x[0]==='integer'&&x[2]==='manifest',x=>[...x,'match']);
change(source.models[ui].document,x=>x.attributes?.label==='Shared edit contracts',x=>{
 x.children.splice(3,0,{element:'option',attributes:{value:'defineContract/match'},children:['Match private handoff fields']});return x;
});
const ctl=lib.drivers.controller;
function replace(before,after){
 assert.equal(ctl[4].split(before).length,2,before);
 ctl[4]=ctl[4].replace(before,()=>after);
}
replace("entry.type!=='manifest'","!['manifest','match'].includes(entry.type)");
replace("form.service==='manifest'?", "form.service==='match'?'Name the rule using 1 to 32 letters. Choose exactly two fields with the same label before the dot. The values must match.':form.service==='manifest'?");
const edit=rules['compiler.editContract'].output.$branch[1].$let.at(-1).$branch[1].$let.at(-1).$branch;
const match=eq(i('kind'),'match'),targets=i('targets'),entry=id=>get(i('catalog'),'fields',id);
const left=entry(at(targets,0)),right=entry(at(targets,1));
const record=x=>get(x,'record'),domain=x=>get(x,'domain');
edit[0].$all.push(when(match,all(eq(len(targets),2),eq(domain(left),domain(right)),no(eq(record(left),record(right)))),true));
const assign=edit[1].$branch[1].$branch[1].value;
assert.equal(assign.value.type.$input,'kind');
assign.value=when(match,{type:'match',targets,domain:domain(left),operator:'equal',
 inputs:{$map:{from:targets,as:'ref',where:true,select:{record:record(entry(i('ref'))),field:get(entry(i('ref')),'field')}}},
 dependencies:[record(left),record(right)]},assign.value);
// Use the same operands for the kernel plan and the generated browser checks.
const relations=(base,table)=>({$flatMap:{from:[base,{$map:{from:keys(table),as:'ruleName',
 where:eq(get(table,i('ruleName'),'type'),'match'),select:get(table,i('ruleName'),'inputs')}}],as:'ruleList',where:true,select:i('ruleList')}});
const pair=i('pair'),ref=n=>at(pair,n),field=x=>get(x,'field');
const handoff=rules['compiler.handoff'].output;
const [binding,draft,plan]=handoff.value.$let;
const parts=plan.$with[1];
handoff.bindings.push(binding,draft,['finish',parts.finish],['records',{plan:i('report'),receipt:i('report'),preview:i('report'),
 binding:i('binding'),checkpoint:get(i('report'),'checkpoint'),header:get(i('finish'),'arguments'),request:i('context'),policy:i('policy')}]);
parts.finish=i('finish');
handoff.value=plan;
const lookup=n=>get(i('records'),record(ref(n)),field(ref(n)));
const read=get(i('root'),'graph','authoring');
// A result action admits at most eight checks. Both file policy and
// typed joins must hold before a private manifest can leave the compiler.
const validation=handoff.checks.find(row=>row.error==='PRIVATE_MANIFEST_RULE_FAILED');
validation.unless=all(validation.unless,{$every:{from:relations(get(read,'requiredRelations'),get(read,'contracts')),as:'pair',
 where:bind(['a',lookup(0)],['b',lookup(1)],all(eq(len(pair),2),eq(type(i('a')),'text'),ge(len(i('a')),1),eq(i('a'),i('b'))))}});
change(rules['compiler.assetDocuments'],x=>!!x.manifestContracts,x=>({...x,requiredRelations:get(i('graph'),'authoring','requiredRelations')}));
const emit=n=>join('r[',json(record(ref(n))),']?.[',json(field(ref(n))),']');
const lines={$reduce:{from:relations(get(i('ui'),'requiredRelations'),get(i('ui'),'manifestContracts')),as:'pair',where:true,initial:'',
 select:join(i('pair.current'),"requireMatch(typeof ",emit(0),"==='string'&&",emit(0),".length>0&&",emit(0),"===",emit(1),",",
 json(join('Private handoff mismatch · ',record(ref(0)),'.',field(ref(0)),' = ',record(ref(1)),'.',field(ref(1)))),");\n")}};
rules['compiler.controller'].output.value.$map.select.$branch[1].$join.push('function checkPrivateRelations(r){\n',lines,'}\n');
replace('requireMatch(handoffIdentity(binding,receipt,receipt.reviewSubject)&&',
 'checkPrivateRelations({plan,receipt,binding,checkpoint,header,request:{summary},preview:preview.result,policy:preview.handoff});\nrequireMatch(handoffIdentity(binding,receipt,receipt.reviewSubject)&&');
for(const [a,b] of required){
 const term=o=>o.record==='preview'||o.record==='request'?o.field:o.record==='policy'?'preview.handoff.'+o.field:o.record+'.'+o.field;
 replace(term(a)+'==='+term(b)+'&&','');
}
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
const prior=JSON.parse(intermediate);
prior.library='blake3:'+host.blake3Hex(intermediateLib);
const compiler=await build(parent,new Map([[sourcePath,{body:pack(prior)}],[library,{body:intermediateLib}]]));
globalThis.gc?.();
const first=await build(compiler);
globalThis.gc?.();
const seed=await build(first);
assert.equal(first.manifest.sha256,seed.manifest.sha256);
assert.equal(seed.assets['/manager-app.js'].bodyText.split('Private handoff mismatch · ').length,1+required.length);
assert.ok(pack(seed).length<8388608);
writeFileSync('build/relation-seed.json',pack(seed));
