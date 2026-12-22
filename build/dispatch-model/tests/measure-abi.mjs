import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {loadHost,sourcePath} from './runtime.mjs';
import assert from 'node:assert/strict';
const doc=JSON.parse(readFileSync('build/measure-seed.json'));
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const model=()=>[sourcePath,'/artifacts/prism-runtime-library.json'].map(p=>JSON.parse(doc.assets[p].bodyText));
const op=(mode,input)=>execFileSync('wasm-tools',[mode,'-'],{input,maxBuffer:24<<20});
const wat=op('print',Buffer.from(doc.wasmBase64,'base64')).toString();
const bytes=op('parse',wat.slice(0,wat.lastIndexOf(')'))+'(export "install" (func 827)))');
const edit=(key,value)=>({op:'defineProjection',control:'measure.'+key,value});
const first=edit('services','Build compiler'),second=edit('dependencies','Links compiler');
for(const portable of [false,true]){
 const env=host.createHostEnv(),mod=portable?{parsed:host.parseWasmPortable(bytes)}:await host.compileKernel(bytes);
 const instance=await host.instantiateKernel(mod,env.imports);env.attach(instance);
 const [s,l]=model(),args=[env.alloc(s),env.alloc(l)];
 const call=e=>env.get(instance.exports.install(...args,env.alloc(e)));
 const trial=call(first);assert.deepEqual(trial,{value:true});
 const svc=s.runtime.services,ports=l.kernel.functions;
 assert.ok(svc['compiler.measure.Build']);
 assert.deepEqual(call(second),{value:true});
 assert.deepEqual(call(edit('sum','Size Build Links')),{value:true});
 assert.deepEqual(call(edit('maximum','Upper Build Size')),{value:true});
 if(!portable)console.log(JSON.stringify(svc['compiler.measurements']),JSON.stringify(svc['compiler.measure.Build']),JSON.stringify(svc['compiler.measure.Size']));
 const common='INVALID_PROJECTION_CONTRACT',stale='STALE_PROJECTION_TARGET';
 const negative=[
 ...['','Bad.Name compiler','Invalid','A  compiler','A compiler ','constructor compiler','A prototype','É core','A1 core','A'.repeat(31)+' compiler',42,{},null].map(v=>[edit('services',v),common]),
 ...['body','authority','slot','dependencies','layouts','path','service'].map(k=>[{...first,[k]:false},common]),
 [first,stale],[edit('services','OK unknownNamespace'),stale],[edit('constant','OK compiler'),common],
 [edit('sum','Third Missing Size'),stale],[edit('maximum','Third Third Size'),stale],
 [edit('sum','Dup Build Build'),common],[edit('sum','Third Size'),common]];
 const original=JSON.stringify([s,l]);
 for(const [bad,expected] of negative)assert.deepEqual(call(bad),{error:expected},JSON.stringify(bad));
 assert.ok(original===JSON.stringify([s,l]));
 for(const name of ['A','B','C','D'])assert.deepEqual(call(edit('arguments',name+' compiler')),{value:true});
 assert.deepEqual(call(edit('arguments','Overflow compiler')),{error:stale});
 assert.equal(ports.length,817);
 console.log(portable?'portable':'native',negative.length+1,'refusals and eight new services');
}
