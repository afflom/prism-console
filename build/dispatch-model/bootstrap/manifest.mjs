// Install the rule vocabulary once. Later definitions are private model edits.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/sparse-seed.json');
assert.equal(sha(raw),'7b3cf2b978ac10111afbffaea1474e738e700b3e585536f0ba569c2ead007cb8');
const parent=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(parent.assets[path].bodyText));
const host=await loadHost(parent.assets['/artifacts/edge-translator-shim.js'].bodyText);
const rules=source.runtime.services,links=lib.kernel.functions,pin=x=>host.blake3Hex(Buffer.from(canonical(x)));
const slots=[562,590,799,820];
for(const n of slots)assert.equal(links[n].layouts[0],pin(rules[links[n].service]));
const op=k=>(...args)=>({[k]:args}),i=$input=>({$input}),type=$type=>({$type});
const get=op('$get'),eq=op('$equal'),all=op('$all'),when=op('$branch'),bind=op('$let'),join=op('$join'),merge=op('$with');
const len=$length=>({$length}),keys=$keys=>({$keys}),ge=op('$atLeast'),json=$json=>({$json});
const every=(from,as,where)=>({$every:{from,as,where}});
const ui='/artifacts/console-ui-model.json',author=source.graph.authoring;
const row=i('file'),part=i('fragment'),parts=get(row,'chunks'),count=get(row,'chunkCount');
const pos=x=>all(eq(type(x),'integer'),ge(x,1)),text=x=>all(eq(type(x),'text'),ge(len(x),1));
const sum={$reduce:{from:parts,as:'fragment',where:true,initial:0,select:{$sum:[i('fragment.current'),get(part,'rawBytes')]}}};
// Each test has a kernel expression and a closed browser projection. No edit
// supplies code, a property path, a function name, a layout or approval.
const checks={
 path:['Nonempty file path',text(get(row,'path')),"typeof row?.path==='string'&&row.path.length>0"],
 count:['Chunk count matches the list',all(eq(type(parts),'array'),pos(count),eq(count,len(parts))),
  'Array.isArray(row.chunks)&&row.chunkCount>0&&row.chunkCount===row.chunks.length'],
 media:['Nonempty content type',text(get(row,'contentType')),"typeof row.contentType==='string'&&row.contentType.length>0"],
 order:['Consecutive chunk indices',every(parts,'fragment',eq(get(part,'chunkIndex'),i('fragment.index'))),
  'row.chunks.every((c,n)=>c?.chunkIndex===n)'],
 size:['Positive chunk sizes',every(parts,'fragment',pos(get(part,'rawBytes'))),
  'row.chunks.every(c=>Number.isSafeInteger(c?.rawBytes)&&c.rawBytes>0)'],
 total:['File size equals sum of chunk sizes',all(pos(get(row,'rawBytes')),every(parts,'fragment',pos(get(part,'rawBytes'))),eq(get(row,'rawBytes'),sum)),
  'Number.isSafeInteger(row.rawBytes)&&row.rawBytes>0&&row.chunks.every(c=>Number.isSafeInteger(c?.rawBytes)&&c.rawBytes>0)&&row.rawBytes===row.chunks.reduce((n,c)=>n+c?.rawBytes,0)'],
 digest:['File and chunk digest lengths',all(text(get(row,'blake3')),eq(len(get(row,'blake3')),71),every(parts,'fragment',all(text(get(part,'blake3')),eq(len(get(part,'blake3')),71)))),
  "typeof row.blake3==='string'&&row.blake3.length===71&&row.chunks.every(c=>typeof c?.blake3==='string'&&c.blake3.length===71)"]
};
const required=['manifest/path','manifest/count','manifest/media'];
const ids=Object.keys(checks).map(k=>'manifest/'+k);
for(const [name,[label]] of Object.entries(checks))author.fields['manifest/'+name]={type:'manifest',label};
const schema=source.graph.contextSchema.properties.edits.items.allOf.find(x=>x.if.properties.op.const==='defineContract').then.properties.value;
schema.items.enum.push(...ids);
schema.description+=' Manifest contracts add immutable checks to every private file on generation and recovery. The path, count and media checks are mandatory. Choose manifest fields together. No apply edit is needed.';
function transform(model,test,convert){
 let n=0;
 function walk(node){
  if(!node||typeof node!=='object')return node;
  if(test(node)){n++;return convert(node)}
  for(const key of Object.keys(node))node[key]=walk(node[key]);
  return node;
 }
 walk(model);assert.equal(n,1);
}
transform(rules['compiler.formEdit'],x=>JSON.stringify(x)==='["integer","text"]',x=>[...x,'manifest']);
transform(source.models[ui].document,x=>x.attributes?.label==='Shared edit contracts',x=>{
 x.children.splice(2,0,{element:'option',attributes:{value:'defineContract/manifest'},children:['Define private file checks']});return x;
});
const ctl=lib.drivers.controller;
function replace(before,after){
 assert.equal(ctl[4].split(before).length,2,before);
 ctl[4]=ctl[4].replace(before,()=>after);
}
replace('if(!define||entry.type===service)','if(define?entry.type===service:entry.type!==\'manifest\')');
replace('editor.contract={catalog,define};','editor.contract={catalog,define,service};');
replace("'Select up to four fields. Enter a new name using 1 to 32 letters. Save and reopen this revision to use the contract.':",
 "form.service==='manifest'?'Name this rule using 1 to 32 letters. Choose up to four checks. Every private file must pass them.':'Select up to four fields. Enter a new name using 1 to 32 letters. Save and reopen this revision to use the contract.':");
const start=ctl[4].indexOf('function draftFiles('),end=ctl[4].indexOf('function checkPrivatePlan(',start);
assert.ok(start>0&&end>start);
replace(ctl[4].slice(start,end),'');
replace('file.blake3===expected&&Array.isArray(file.chunks)&&file.chunkCount===file.chunks.length&&file.chunkCount>0','file.blake3===expected');
// Derive all dependencies from the installed mandatory checks and immutable
// definitions. Unknown check IDs fail closed even in an inconsistent model.
const tests=contracts=>({$flatMap:{from:[required,{$flatMap:{from:keys(contracts),as:'name',
 where:eq(get(contracts,i('name'),'type'),'manifest'),select:get(contracts,i('name'),'targets')}}],as:'group',where:true,select:i('group')}});
const choose=(index,fallback)=>Object.entries(checks).reverse().reduce((v,[key,spec])=>when(eq(i('test'),'manifest/'+key),spec[index],v),fallback);
const handoff=rules['compiler.handoff'].output;
handoff.checks.splice(-1,0,{unless:every(i('files'),'file',every(tests(get(i('root'),'graph','authoring','contracts')),'test',choose(1,false))),error:'PRIVATE_MANIFEST_RULE_FAILED'});
// Pass the current definitions to the controller alone. No published UI model
// acquires a second, independently mutable copy of the definitions.
transform(rules['compiler.assetDocuments'],x=>x.$observe?.[0]==='render',x=>{
 const args=x.$observe;
 args[3]=when(eq(get(i('item'),'role'),'controller'),merge(args[3],{manifestContracts:get(i('graph'),'authoring','contracts')}),args[3]);
 return x;
});
const controller=rules['compiler.controller'].output.value.$map.select.$branch;
const clauses={$reduce:{from:tests(get(i('ui'),'manifestContracts')),as:'test',where:true,initial:'',
 select:join(i('test.current'),'requireMatch(',choose(2,'false'),',',json(join('Private file check failed · ',i('test'))),');\n')}};
controller[1]=join(controller[1],
 "function draftFiles(manifest){\nconst entries=new Map();\nrequireMatch(Array.isArray(manifest)&&manifest.length>0,'Missing revision manifest.');\nfor(const row of manifest){\n",
 clauses,"requireMatch(!entries.has(row.path),'Repeated or absent file path.');\nentries.set(row.path,row);\n}\nreturn entries;\n}\n");
for(const n of slots){
 const fn=links[n];fn.layouts=[pin(rules[fn.service])];console.log(n,fn.service,fn.layouts[0]);
}
if(process.argv.includes('--compile')){
 await (await import('../tests/decision-compile.mjs')).compile(parent,source,lib.kernel,slots);
 process.exit(process.exitCode??0);
}
source.library='blake3:'+host.blake3Hex(pack(lib));
const inputs=new Map([[sourcePath,{body:pack(source)}],[library,{body:pack(lib)}]]);
async function build(doc){
 const run=await boot(host,Buffer.from(doc.wasmBase64,'base64'),inputs);
 const response=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 if(response.isError)throw Error(JSON.stringify(response.structuredContent).slice(0,310));
 const {bundle,releaseReady}=response.structuredContent;
 assert.equal(releaseReady,false);
 assert.equal(sha(bundle.assets[sourcePath].bodyText),sha(pack(source)));
 assert.equal(sha(bundle.assets[library].bodyText),sha(pack(lib)));
 console.log('Generated',sha(pack(bundle)),bundle.manifest.sha256,pack(bundle).length);
 return bundle;
}
const first=await build(parent);
globalThis.gc?.();
const seed=await build(first);
assert.equal(first.manifest.sha256,seed.manifest.sha256);
assert.ok(seed.assets['/manager-app.js'].bodyText.includes('Private file check failed · manifest/count'));
assert.ok(pack(seed).length<8388608);
writeFileSync('build/manifest-seed.json',pack(seed));
