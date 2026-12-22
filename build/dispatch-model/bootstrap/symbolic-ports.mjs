// One-time bridge for the planner. Link by model family, member and full ABI.
// Operation names carry no guest slot or host address.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/plan-child.json');
assert.equal(sha(raw),'5adf614006a406f6aec91ed8aa290743cc578f14d4c33a8879c7507af4064606');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
const rules=source.runtime.services,functions=lib.kernel.functions;
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const digest=x=>host.blake3Hex(Buffer.from(canonical(x)));
const api={};
function port(tag,count,result,derive='span',member=tag){
 const field={span:'name',projection:'service',lexicon:'relation',vector:'predicate'}[derive];
 const signature=[Array(count).fill('i32'),result?[result]:[]];
 const selected=functions.filter(f=>f.derive===derive&&(!field||f[field]===member));
 assert.equal(selected.length,1);assert.deepEqual(lib.kernel.types[selected[0].type],signature);
 api['link.'+tag]={origin:'generated',derive,...(field?{field,member}:{}),signature};
}
port('digestHex',3);port('digestBytes',3);port('writeDecimal',4);
port('sha256Format',1,'i32','projection','syntax.sha256');
port('hex64Format',2,'i32','projection','syntax.hex64');
port('blake3Format',2,'i32','projection','syntax.blake3');
port('findAscii',5);port('containsByte',3,'i32','span','contains');
port('matchesAlternative',5,'i32');port('containsAlternative',5,'i32');
port('whitespace',1,'i32','lexicon');port('nextToken',3,'i32');port('searchText',6);port('skip',3);
port('upsert',3,null,'projection','workspace.upsert');port('unsignedCounter',1,'i64');port('hexEncode',2,'i32');
port('locate',3,'i32');port('compareText',5,'i32','span','equal');port('lookupTerm',1,'i32','vocabulary');
port('reachableSubset',6,'i32','vector','evaluate_completeness_simd');
const op=k=>(...a)=>({[k]:a}),i=$input=>({$input}),g=op('$get'),eq=op('$equal'),or=op('$any'),and=op('$all'),branch=op('$branch');
const output=rules['compiler.intrinsicBindings'].output;
const requested=i('request'),row=i('row'),contract=g(i('contracts'),requested),origin=g(contract,'origin');
const generated=eq(origin,'generated'),registry=i('declared'),ref=g(registry,requested);
const match=and(eq(g(row,'derive'),g(ref,'derive')),
 or(eq(g(ref,'derive'),'vocabulary'),eq(g(row,g(ref,'field')),g(ref,'member'))));
const allowed=and(generated,{$present:ref},eq({$canonical:contract},{$canonical:ref}));
const scan=output.bindings.find(([key])=>key==='index')[1].$indexBy.select.$branch[2].$find;
const validate=output.checks[1].unless.$all[2].$every.where.$branch[2].$all;
assert.deepEqual(validate[0],eq(origin,'model'));
const counter=validate[1].$equal[0].$count;
assert.deepEqual(counter.where,scan.where);
scan.where=counter.where=branch(generated,match,scan.where);
validate[0]=or(validate[0],allowed);
output.bindings.unshift(['declared',{$data:api}]);
const pin=service=>{
 const f=functions.find(x=>x.service===service);
 f.layouts=[digest(rules[service])];console.log(service,f.layouts[0]);
};
pin('compiler.intrinsicBindings');
const compile=async(parent,models)=>{
 source.library='blake3:'+host.blake3Hex(pack(lib));
 const assets=models?new Map([[library,{body:pack(lib)}],[sourcePath,{body:pack(source)}]]):
   (await host.decodeKernelBundle(parent,null,parent.manifest.sha256,0,new Set(),'fixture')).assets;
 const run=await boot(host,Buffer.from(parent.wasmBase64,'base64'),assets);
 const r=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,r.structuredContent.code);
 const {bundle,releaseReady}=r.structuredContent;
 assert.equal(releaseReady,false);
 for(const [path,model] of [[library,lib],[sourcePath,source]])assert.equal(sha(bundle.assets[path].bodyText),sha(pack(model)));
 return bundle;
};
const inspect=process.argv.includes('--inspect');
const catalog=rules['compiler.intrinsicCatalog'];
const counts=new Map();
function translate(x){
 if(!x||typeof x!=='object')return;
 if(Array.isArray(x)&&typeof x[0]==='string'&&Object.hasOwn(api,'link.'+x[0])){
   x[0]='link.'+x[0];counts.set(x[0],1+(counts.get(x[0])??0));
 }
 Object.values(x).forEach(translate);
}
const main=catalog.output.$let[1].$with[0].$data;
Object.assign(main.ports,api);
// The current compiler reads its compiled port table but uses action
// definitions from the proposed source. Install names before using them.
pin('compiler.intrinsicCatalog');
const transition=inspect?null:await compile(base,true);
translate(catalog.output);translate(catalog.actions);
assert.equal(counts.size,Object.keys(api).length);
assert.ok(Buffer.byteLength(canonical(main))<=65536);
pin('compiler.intrinsicCatalog');
const plans=Object.fromEntries(Object.entries(main.operators).filter(([,v])=>['plan','relation','field','adapter'].includes(v.form)));
console.log('Canonical plans',sha(canonical(plans)),'API',digest(api));
console.log('Named references',counts.size,[...counts.values()].reduce((n,v)=>n+v,0));
if(inspect)process.exit(0);
const result=await compile(transition,true);
console.log('Linked bundle',sha(pack(result)),result.manifest.sha256);
assert.equal(sha(pack(await compile(result,false))),sha(pack(result)));
console.log('Named ports reproduced the exact bundle');
writeFileSync('build/linked-child.json',pack(result));
