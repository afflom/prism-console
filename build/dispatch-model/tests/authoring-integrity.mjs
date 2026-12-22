// Re-seal an internally consistent envelope around a different valid module.
// This exercises byte reconstruction after all manifest checks agree.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {checkProjection,check} from '../verifier/check.mjs';
import {expectedBundle} from '../verifier/authoring.mjs';
const read=id=>readFileSync('build/'+id+'.json','utf8');
const seed=read('bundle'),child=read('child'),revision=read('revision');
const spec={contract:'expression.dispatch.v1',columns:['scalars','containers']};
const substitute=Buffer.from(JSON.parse(revision).wasmBase64,'base64');
assert.ok(WebAssembly.validate(substitute));
const forged=expectedBundle(seed,spec,substitute);
assert.throws(()=>checkProjection(seed,JSON.stringify(forged),spec),/Independent wasm-tools build differs/);
assert.throws(()=>checkProjection(seed,revision,spec),/Projection bundle drift/);
assert.throws(()=>checkProjection(seed,child,{...spec,approve:true}),{code:'ERR_ASSERTION'});
assert.throws(()=>checkProjection(child,revision,spec),{code:'ERR_ASSERTION'});
assert.throws(()=>check(child),{code:'ERR_ASSERTION'});
for(const key of ['drivers','kernel','source']){
 const edited=JSON.parse(child);
 const path='/artifacts/prism-'+(key==='source'?'workspace-source':'runtime-library')+'.json';
 const a=edited.assets[path],m=JSON.parse(a.bodyText);
 if(key==='drivers')m.drivers.controller[4]+=' ';
 if(key==='kernel')m.kernel.functions[442].dependencies.push('compiler.publish');
 if(key==='source')m.runtime.services['compiler.expression'].output.checks=[];
 a.bodyText=JSON.stringify(m);
 assert.throws(()=>checkProjection(seed,JSON.stringify(edited),spec),/Projection bundle drift/);
}
console.log('Independent verification rejected resealed kernel substitution, wrong edit, extra authority, stale seed, implicit promotion, driver change, dependency injection and missing validation');
