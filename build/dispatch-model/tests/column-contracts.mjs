import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import Ajv from 'ajv';
import {checkColumnContracts} from '../verifier/check.mjs';
import {edits,reviewedChild} from './factor-inputs.mjs';
import {boot,loadHost} from './runtime.mjs';
const load=n=>fs.readFileSync('build/'+n+'.json','utf8'),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=load('columns-child'),prior=load('factor-child'),doc=JSON.parse(raw);
assert.equal(sha(prior),reviewedChild);
const inspection=checkColumnContracts(load('factor-seed'),raw,edits);
assert.equal(inspection.releaseReady,false);
assert.equal(inspection.built.functions,807);
console.log('Independent reconstruction',inspection.bundleSha256);
const manifest=b=>JSON.parse(b.assets['/mcp-manifest.json'].bodyText);
function gaps(row){
 if(!row||typeof row!=='object')return 0;
 return Number(row.type==='array'&&(!row.items||typeof row.items!=='object'||Array.isArray(row.items)))+
    Object.values(row).reduce((n,v)=>n+gaps(v),0);
}
assert.equal(gaps(manifest(JSON.parse(prior))),16);
assert.equal(gaps(manifest(doc)),0);
const ajv=new Ajv({strict:false});
let accepted=0,rejected=0;
for(const tool of manifest(doc).tools.filter(t=>['prism_compile','prism_workspace_draft'].includes(t.name))){
 const s=tool.inputSchema;
 const {items}=tool.name==='prism_compile'?s.then.properties.context.properties.edits:s.properties.edits;
 const validate=ajv.compile(items);
 for(const v of items.allOf[2].then.properties.value.oneOf){
   const field=v.properties.columns;
   if(!field?.enum)continue;
   const create=columns=>({op:'defineProjection',value:{contract:v.properties.contract.const,columns}});
   for(const columns of field.enum){
     assert.ok(validate(create(columns)),JSON.stringify(validate.errors)?.slice(0,310));accepted++;
   }
   for(const columns of [[null],[1],['unlisted'],[{}]]){
     assert.equal(validate(create(columns)),false);rejected++;
   }
 }
 for(const edit of edits)assert.ok(validate(edit),JSON.stringify(validate.errors)?.slice(0,198));
}
assert.equal(rejected,64);
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const b=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const unverified='UNVERIFIED_OR_PARTIAL_STANDARD_FORBIDDEN',expected=[unverified,unverified,'HOST_TOOLCHAIN_DEPENDENCY_FORBIDDEN','NON_GRAPHICAL_AUTHORING_FORBIDDEN'];
const engines=[];
for(const portable of [false,true]){
 globalThis.gc?.();
 const call=await boot(host,b.wasmBytes,b.assets,portable);
 const check=(await call({},'prism_verify_standards')).structuredContent;
 assert.equal(check.allPassed,false);
 const codes=check.contradictions.map(r=>r.code);
 assert.deepEqual(codes,expected);
 const r=(await call({action:'project_context'})).structuredContent;
 assert.deepEqual([r.standardCount,r.ranks,r.closureGates],[36,42,22]);
 engines.push({engine:portable?'portable':'native',codes});
 console.log(engines.at(-1).engine,'MJ-48 matches the expected refusals');
}
fs.writeFileSync('build/columns-inspection.json',JSON.stringify(inspection,null,2)+'\n');
fs.writeFileSync('build/columns-contracts.json',JSON.stringify({bundleSha256:sha(raw),kernel:doc.manifest.sha256,from:reviewedChild,
 scope:'Rebuilt contracts and standards inventory only. Prior evidence does not transfer.',before:16,after:0,accepted,rejected,engines,releaseReady:false},null,2)+'\n');
