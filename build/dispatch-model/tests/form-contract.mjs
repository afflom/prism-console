import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {installation,edits,form,limit,policyEdits} from './form-contract-inputs.mjs';
const hash=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/form-contract-seed.json');assert.equal(hash(raw),installation);
const seed=JSON.parse(raw);
const model=doc=>JSON.parse(doc.assets[sourcePath].bodyText);
const host=await loadHost(seed.assets['/artifacts/edge-translator-shim.js'].bodyText);
async function client(doc){
 const d=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const call=await boot(host,d.wasmBytes,d.assets);
 return async(view,edits)=>{
   const r=await call({action:'rebuild_workspace',context:{view,expectedSource:doc.manifest.sourceBlake3,...(edits?{edits}:{})}});
   return r;
 };
}
async function generate(call,changes){
 const r=await call('bundle',changes);
 assert.ok(!r.isError,r.structuredContent.code);assert.equal(r.structuredContent.releaseReady,false);
 return r.structuredContent.bundle;
}
function inspect(doc,nameLimit,fieldLimit){
 const s=model(doc),forms=s.graph.authoring.formSelection;
 assert.deepEqual([forms.nameLimit,forms.fieldLimit],[nameLimit,fieldLimit]);
 const read=doc.assets['/manager-app.js'].bodyText.match(/const formSelection=(.*);\n/);
 assert.deepEqual(JSON.parse(read[1]),forms);
 const agent=JSON.parse(doc.assets['/artifacts/agent-operating-context.json'].bodyText);
 assert.deepEqual(agent.workspaceGraph.authoring.formSelection,forms);
 for(const key of ['nameLimit','fieldLimit'])assert.equal(doc.assets['/index.html'].bodyText.split('value="setFormLimit/'+key+'"').length,2);
 return {bundle:hash(JSON.stringify(doc)),kernel:doc.manifest.sha256,nameLimit,fieldLimit};
}
const setup=inspect(seed,30,4),root=await client(seed);
if(process.argv.includes('--operation')){
 const [definition,application]=policyEdits;
 const authored=await generate(root,[definition]),clientOfChild=await client(authored);
 assert.deepEqual(model(authored).graph.authoring.contracts.CompactAuthoring,{type:'integer',targets:definition.value});
 const refused=await clientOfChild('edit',[{...application,value:5}]);
 assert.equal(refused.isError,true);
 const unchanged=model(await generate(clientOfChild)).graph.authoring.formSelection;
 assert.deepEqual([unchanged.nameLimit,unchanged.fieldLimit],[30,4]);
 const result=await generate(clientOfChild,[application]);
 const first=inspect(authored,30,4),second=inspect(result,3,3);
 const combined=await generate(root,policyEdits);
 assert.equal(second.bundle,hash(JSON.stringify(combined)));
 writeFileSync('build/form-contract-operation.json',JSON.stringify({installation,first,second,edits:policyEdits,
   overLimitRefusal:refused.structuredContent.code,releaseReady:false},null,2)+'\n');
}else{
const child=await generate(root,[form('nameLimit',12)]),first=inspect(child,12,4);
console.log('First revision',first.bundle);
const next=await client(child),final=await generate(next,[edits[1]]),second=inspect(final,12,2);
assert.equal(second.bundle,hash(JSON.stringify(await generate(root,edits))));
assert.equal(second.bundle,hash(JSON.stringify(await generate(await client(final)))));
const changed=await client(final);
const iface=(control,fields)=>({op:'defineInterface',control,value:{destination:'preview_revision',fields}});
const compose=name=>({op:'defineProjection',control:'compose',value:{name,operator:'size',inputs:['file.path'],mode:'derive',scope:'receipt'}});
const samples=[
 [compose('TwelveLetter'),true],[compose('ThirteenNames'),false],
 [iface('NewScope',['draft.edits','draft.bytes']),true],[iface('ThreeFields',['draft.edits','draft.bytes','draft.first']),false],
 [limit('nameLimit',30),true],[limit('fieldLimit',4),true],[limit('nameLimit',31),false],
 [limit('fieldLimit',0),false],[limit('projections',1),false],[form('nameLimit','1.5'),false]
];
for(const [edit,valid] of samples){
 const r=await changed('edit',[edit]);
 assert.equal(!r.isError,valid,JSON.stringify([edit,r.structuredContent.code]));
}
writeFileSync('build/form-contract-review.json',JSON.stringify({installation:setup,first,second,cases:samples.length,releaseReady:false},null,2)+'\n');
}
