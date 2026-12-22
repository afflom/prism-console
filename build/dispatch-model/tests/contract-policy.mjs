// Exercise the public edit path with stale, substituted and overprivileged edits.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
const read=id=>JSON.parse(readFileSync('build/'+id+'.json'));
const b=read('revision'),parent=read('child');
const source=JSON.parse(b.assets[sourcePath].bodyText);
const host=await loadHost(b.assets['/artifacts/edge-translator-shim.js'].bodyText);
const d=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
const dispatch=await boot(host,d.wasmBytes,d.assets);
const op='defineProjection',contract='expression.dispatch.v1',columns=['scalars','containers'],next={op,value:{contract,columns}};
async function refuse(label,edits,error,expectedSource=b.manifest.sourceBlake3){
 const r=await dispatch({action:'rebuild_workspace',context:{view:'bundle',expectedSource,edits}});
 assert.equal(r.isError,true,label);
 const code=r.structuredContent.code;
 assert.equal(r.structuredContent.generated,false,label);
 assert.equal(r.structuredContent.bundle,undefined);
 assert.equal(capturedPosts.length,0);
 console.log(label,code);
 if(error)assert.equal(code,error);
}
await refuse('stale parent',[next],'STALE_WORKSPACE',parent.manifest.sourceBlake3);
for(const key of ['slot','layouts','dependencies','observers','releaseReady','checks','authority'])
 await refuse(key,[{op,value:{...next.value,[key]:true}}],'INVALID_PROJECTION_CONTRACT');
for(const bad of ['constructor','__proto__',{ $observe:['run']},'signature\u0000','0..126'])
 await refuse('invalid column',[{op,value:{contract,columns:[bad]}}],'INVALID_EXPORT_COLUMNS');
await refuse('duplicate',[{op,value:source.runtime.expressionPlan}],'STALE_PROJECTION_TARGET');
const overwrite=service=>({op:'setProjection',service,value:{value:{releaseReady:true},checks:[]}});
await refuse('substitution then rebind',[overwrite('compiler.expression'),next],'STALE_PROJECTION_TARGET');
for(const target of ['compiler.installProjection','compiler.expression','compiler.adapterPlan','compiler.reviewSubject'])
 await refuse(target,[overwrite(target)],'UNREVIEWED_COMPILER_LAYOUT');
console.log('No outbound writes');
