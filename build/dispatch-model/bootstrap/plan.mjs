// Install the declarative policy catalog on the reviewed reader child. The
// incoming planner remains byte-for-byte intact until an author applies it.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {loadHost,boot,sourcePath} from '../tests/runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {planContract,planIntrinsics,auxiliaries} from './expression-policy.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const bytes=readFileSync('build/read-child.json');
assert.equal(sha(bytes),'d760c86009f5eb011f41a44c6b6bfa3226ef8b5d09e9f6751304e4980b6a2770');
const doc=JSON.parse(bytes),library='/artifacts/prism-runtime-library.json',ui='/artifacts/console-ui-model.json';
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const [root,lib]=[sourcePath,library].map(p=>JSON.parse(doc.assets[p].bodyText));
const s=root.runtime.services,slots=lib.kernel.functions,registry=root.runtime.projectionContracts;
const digest=v=>host.blake3Hex(Buffer.from(canonical(v)));
const catalog=s['compiler.intrinsicCatalog'],installer=s['compiler.installProjection'];
planIntrinsics(catalog);
const helpers=auxiliaries();
assert.equal(slots.length,802);assert.equal(lib.kernel.imports.length,31);
for(const {name,dependencies,output} of helpers){
 const rule={action:'result',inputs:['destination','frame','spec','argument'],output};
 assert.ok(!s[name]);s[name]=rule;
 slots.push({type:4,derive:'projection',service:name,kinds:'pvvv',action:'result',context:[],dependencies,layouts:[digest(rule)]});
}
const {name,slot,contract,property,variable,columns,groups,inputs,kinds,bindings,after,checks,result,dependencies,observers}=planContract(833,834);
const dictionary=Object.fromEntries([...Object.entries(groups),...columns.map(k=>[k,[k]])].map(([k,members])=>[k,{members,expr:members}]));
assert.ok(!s[name]&&slots[slot].body&&!registry[contract]);
const binding={type:slots[slot].type,derive:'projection',service:name,kinds,action:'result',context:[],dependencies,observers};
const pin=installer.output.$branch[2].$let[1][1].$get[0].$branch[0].$equal;
assert.equal(pin[1],digest(registry));
registry[contract]={contract,slot,property,name,variable,ordered:columns,dictionary,seed:digest(slots[slot]),binding,
  rule:{action:'result',inputs:['destination',...inputs]},bindings,read:{$flatMap:{as:'section',where:true,select:{$input:'section'}}},after,checks,result};
root.runtime.projectionContracts=JSON.parse(canonical(registry));
pin[1]=digest(registry);
for(const idx of [496,796])slots[idx].layouts=[digest(s[slots[idx].service])];
const choices=[['schema',columns[2]],columns];
const variants=root.graph.contextSchema.properties.edits.items.allOf.find(x=>x.if.properties.op.const==='defineProjection').then.properties.value.oneOf;
variants.push({type:'object',additionalProperties:false,required:['contract','columns'],properties:{contract:{const:contract},columns:{type:'array',enum:choices}}});
const find=x=>!x||typeof x!=='object'?null:x.attributes?.label==='Compiler definitions'?x:Object.values(x).map(find).find(Boolean);
const menu=find(root.models[ui].document);
for(const [idx,col] of choices.entries())menu.children.push({element:'option',attributes:{value:'defineProjection/plan'+idx,
 'data-edit':JSON.stringify({op:'defineProjection',value:{contract,columns:col}})},children:[idx?'Expression plan · Individual services':'Expression plan · Schema and handoff']});
const ops=catalog.output.$let[1].$with[0].$data.operators;
const plans=Object.fromEntries(Object.entries(ops).filter(([,v])=>['plan','relation','field','adapter'].includes(v.form)));
console.log('Policy',digest(registry[contract]),'registry',pin[1],'plans',sha(canonical(plans)));
for(const idx of [496,796,802,803])console.log(slots[idx].service,slots[idx].layouts[0]);
if(process.argv.includes('--inspect'))process.exit(0);
root.library='blake3:'+host.blake3Hex(pack(lib));
const assets=new Map([[library,{body:pack(lib)}],[sourcePath,{body:pack(root)}]]);
const run=await boot(host,Buffer.from(doc.wasmBase64,'base64'),assets);
const r=await run({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!r.isError,r.structuredContent.code);
const {bundle,releaseReady}=r.structuredContent;
assert.equal(releaseReady,false);
for(const [path,{body}] of assets)assert.equal(sha(bundle.assets[path].bodyText),sha(body));
writeFileSync('build/plan-seed.json',pack(bundle));
console.log('Planner installation',sha(pack(bundle)),bundle.manifest.sha256);
