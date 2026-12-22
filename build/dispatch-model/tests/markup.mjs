import {markupPolicy,markupCases,assignedMarkup} from './markup-cases.mjs';
import {loadHost} from './runtime.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const file=path=>fs.readFileSync(path);
const raw=file('build/bundle.json'),bundle=JSON.parse(raw);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText+'\nexport {createHostEnv,instantiateKernel};');
const convert=(command,input)=>execFileSync('wasm-tools',[command,'-'],{input,maxBuffer:16<<20});
const library=JSON.parse(bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel;
const slot=library.functions.findIndex(f=>f.service==='admission.markup');
assert.equal(slot,263);
const text=convert('print',Buffer.from(bundle.wasmBase64,'base64')).toString();
const module=convert('parse',text.slice(0,text.lastIndexOf(')'))+'(export "observe" (func '+(slot+library.imports.length)+')))');
const code='UNVERIFIED_ORPHAN_SURFACE_FORBIDDEN';
const extras=[{source:'<button\rid="control">ok</button>',expected:code},{source:'<a\fhref="#">text</a>',expected:code},
 {source:'<button>',expected:code},{source:'<a>',expected:code},{source:'Δ'.repeat(52000)+'<button>bad</button>',expected:code},
 {source:bundle.assets['/index.html'].bodyText,expected:null}];
const cases=[...markupCases(),...assignedMarkup(),...extras];
const observations=[];
for(const portable of [false,true]){
 const env=host.createHostEnv();
 const compiled=portable?{parsed:host.parseWasmPortable(module)}:await host.compileKernel(module);
 const instance=await host.instantiateKernel(compiled,env.imports);env.attach(instance);
 const memory=new DataView(instance.exports.memory.buffer),raw=new Uint8Array(memory.buffer);
 const read=offset=>{
  const address=memory.getUint32(offset,true),len=memory.getUint32(offset+4,true);
  return address?Buffer.from(raw.subarray(address,address+len)).toString():null;
 };
 const rows=[];
 for(const [i,{source,expected}] of cases.entries()){
  const bytes=Buffer.from(source);
  assert.ok(bytes.length<262144);
  raw.set(bytes,166992);raw.fill(0,800000,800016);
  instance.exports.observe(800000,166992,bytes.length,env.alloc(markupPolicy));
  const reason=read(800000),detail=read(800008);
  assert.equal(reason,expected,'markup case '+i+' '+source.slice(0,85));
  if(reason)assert.ok(detail?.length>0);
  rows.push([reason,detail]);
 }
 observations.push(rows);
 console.log(portable?'Portable':'Native','verified',rows.length,'markup cases including the generated index document.');
}
assert.deepEqual(observations[1],observations[0]);
console.log('Bundle SHA-256',createHash('sha256').update(raw).digest('hex'));
