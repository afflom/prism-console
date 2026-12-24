// Compare the wide measured image with the one whose compiler refuses a field
// that an identity rule does not define. Every other reply must stay the same.
//   node tests/identity-fields.mjs [--portable] [--update] [--parts 3]
// The cases are split over that many processes.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {service,error} from '../bootstrap/identity-fields.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex'),pack=x=>Buffer.from(JSON.stringify(x));
const library='/artifacts/prism-runtime-library.json',portable=process.argv.includes('--portable');
const option=(name,other)=>{const at=process.argv.indexOf(name);return at<0?other:process.argv[at+1]};
const parts=Number(option('--parts','3')),part=Number(option('--part','0'));let turn=0;const mine=()=>turn++%parts===part;
const others=part?[]:Array.from({length:parts-1},(_,i)=>promisify(execFile)(process.execPath,[...process.execArgv,process.argv[1],'--parts',String(parts),'--part',String(i+1),...portable?['--portable']:[]],{maxBuffer:1e7}));
const raws=['measured-wide','identity-fields'].map(n=>fs.readFileSync('build/'+n+'.json')),[before,after]=raws.map(r=>JSON.parse(r));
assert.equal(sha(raws[0]),'823780b8452775f748c4dd0cf7500484220cd2263b4860e4b4cc11025443c895');
const read=(b,path)=>JSON.parse(b.assets[path].bodyText);

// One service changed, with its layout digest and the library digest.
const [s,t]=[before,after].map(b=>read(b,sourcePath)),[l,m]=[before,after].map(b=>read(b,library));
assert.notDeepEqual(t.runtime.services[service],s.runtime.services[service]);t.runtime.services[service]=s.runtime.services[service];
assert.notEqual(t.library,s.library);t.library=s.library;assert.deepEqual(t,s);
const layouts=x=>x.kernel.functions.find(f=>f.service===service);
assert.notDeepEqual(layouts(m).layouts,layouts(l).layouts);layouts(m).layouts=layouts(l).layouts;assert.deepEqual(m,l);
for(const path of ['/manager-app.js','/artifacts/edge-translator-shim.js','/mcp-manifest.json'])assert.equal(after.assets[path].bodyText,before.assets[path].bodyText,path);

const host=await loadHost(before.assets['/artifacts/edge-translator-shim.js'].bodyText);
const [old,fresh]=await Promise.all([before,after].map(b=>host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture')));
const ask=async(kernel,change)=>{
 const source=JSON.parse(Buffer.from(old.assets.get(sourcePath).body));change(source.graph.identityKeys);
 const assets=new Map(old.assets).set(sourcePath,{...old.assets.get(sourcePath),body:pack(source)});
 const r=(await (await boot(host,kernel,assets,portable))({action:'rebuild_workspace',context:{view:'bundle'}})).structuredContent;
 return r.bundle?'built '+sha(pack(r)):r.code;
};
const both=async change=>[await ask(old.wasmBytes,change),await ask(fresh.wasmBytes,change)];
const names=Object.keys(s.graph.identityKeys);
// A field that no rule defines, in every rule and in every shape.
const extra={number:['extra',1],null:['extra',null],empty:['',''],list:['extra',[]],object:['extra',{domain:'x'}],capital:['Domain','uor-x:v1:'],inherited:['constructor','x']};
const add=(rule,[key,value])=>Object.defineProperty(rule,key,{value,enumerable:true});
let refused=0;
for(const name of names)for(const [shape,row] of Object.entries(extra)){if(!mine())continue;assert.equal(await ask(fresh.wasmBytes,k=>add(k[name],row)),error,name+' '+shape);refused++}
if(mine()){assert.equal(await ask(fresh.wasmBytes,k=>names.forEach(name=>add(k[name],extra.number))),error);refused++}
if(mine()){assert.equal(await ask(fresh.wasmBytes,k=>{add(k[names[0]],extra.number);add(k[names[0]],extra.empty)}),error);refused++}
// The compiler before this change accepts it.
if(mine())assert.match(await ask(old.wasmBytes,k=>add(k.accountKey,extra.number)),/^built /);
// Every rule that was already refused is refused for the same reason.
const broken=[...names.flatMap(n=>[k=>{delete k[n]},...['domain','input','digest'].flatMap(f=>[k=>{delete k[n][f]},k=>{k[n][f]=''},k=>{k[n][f]=1},k=>{k[n][f+'s']=k[n][f];delete k[n][f]}]),k=>{k[n]=[]},k=>{k[n]='rule'}]),
 ...names.flatMap((a,i)=>names.slice(i+1).map(b=>k=>{k[b].domain=k[a].domain})),k=>{k.other={...k.accountKey,domain:'other:'}}];
const reasons={};
for(const change of broken){if(!mine())continue;const [x,y]=await both(change);assert.equal(y,x);assert.doesNotMatch(x,/^built/);reasons[x]=(reasons[x]??0)+1}
// Valid rules still build the same bytes, also with another domain.
const valid=[()=>{},k=>{k.accountHandle.domain='another-handle:v2:'}];
let equal=0;for(const change of valid){if(!mine())continue;const [x,y]=await both(change);assert.equal(y,x);assert.match(x,/^built/);equal++}
if(part){console.log(JSON.stringify([refused,reasons,equal]));process.exit()}
for(const {stdout} of await Promise.all(others)){const [a,b,c]=JSON.parse(stdout);refused+=a;equal+=c;for(const [k,v] of Object.entries(b))reasons[k]=(reasons[k]??0)+v}
const sorted=Object.fromEntries(Object.entries(reasons).sort());
assert.equal(refused,names.length*Object.keys(extra).length+2);assert.equal(equal,valid.length);assert.equal(Object.values(sorted).reduce((a,b)=>a+b),broken.length);
const report={type:'prism.identity-fields.v1',before:sha(raws[0]),after:sha(raws[1]),bytes:raws[1].length,change:raws[1].length-raws[0].length,extraFieldsRefused:refused,alreadyRefused:{same:broken.length,reasons:sorted},validBuildsEqual:valid.length};
const evidence='../../docs/evidence/identity-fields.json';
if(process.argv.includes('--update'))fs.writeFileSync(evidence,JSON.stringify(report,null,2)+'\n');else assert.deepEqual(report,JSON.parse(fs.readFileSync(evidence)));
console.log(portable?'portable':'native',JSON.stringify(report));
