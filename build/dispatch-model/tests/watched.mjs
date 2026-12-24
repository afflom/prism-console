// Load this before another test to watch each kernel that the test starts:
//   node --import ./tests/watched.mjs tests/stage.mjs
// It ends the run with an error if the kernel reads an address that
// verifier/unused-data.mjs lists as dropped.
import {dropped} from '../verifier/unused-data.mjs';
import {watchedKernel} from '../verifier/watched-kernel.mjs';
const mark=dropped[0][0],memories=[],made=new WeakSet(),{compile,instantiate}=WebAssembly;
const view=bytes=>Buffer.from(bytes.buffer??bytes,bytes.byteOffset??0,bytes.byteLength),large=1<<20;
const change=bytes=>{const all=view(bytes);return all.length>large?watchedKernel(all,dropped,mark).wasm:bytes};
const keep=instance=>{if(instance.exports.memory&&!made.has(instance)){made.add(instance);memories.push(instance.exports.memory)}return instance};
const kernels=new WeakSet();
WebAssembly.compile=async bytes=>{const module=await compile.call(WebAssembly,change(bytes));if(view(bytes).length>large)kernels.add(module);return module};
WebAssembly.instantiate=async(source,imports)=>{
 if(source instanceof WebAssembly.Module){const instance=await instantiate.call(WebAssembly,source,imports);return kernels.has(source)?keep(instance):instance}
 const out=await instantiate.call(WebAssembly,change(source),imports);if(view(source).length>large)keep(out.instance);return out;
};
process.on('exit',()=>{
 const read=memories.filter(memory=>new DataView(memory.buffer).getInt32(mark,true)===1).length;
 console.error('Watched',memories.length,'kernels,',read,'read dropped data');if(read)process.exitCode=9;
});
