// First introduce typed binary writer ports. Use that generated kernel to
// install the assembly model and require the resulting child to self-rebuild.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync,unlinkSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {installCore} from './core-model.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/components-child.json');
assert.equal(sha(raw),'90e53683bd25cfba3017db523250ca295441ca7e117d9321c19c110242144987');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
const rules=source.runtime.services,k=lib.kernel;
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const digest=x=>host.blake3Hex(Buffer.from(canonical(x)));
const catalog=rules['compiler.intrinsicCatalog'],declarations=rules['compiler.intrinsicBindings'].output.bindings[0][1].$data;
const main=catalog.output.$let[1].$with[0].$data;
for(const slot of [518,520,521,522,523,527]){
 const f=k.functions[slot],member=f.name;
 assert.equal(f.derive,'span');
 const tag='link.'+member;
 assert.ok(!main.ports[tag]&&!declarations[tag]);
 main.ports[tag]=declarations[tag]={origin:'generated',derive:'span',field:'name',member,signature:k.types[f.type]};
}
const pin=name=>{
 const service='compiler.'+name,f=k.functions.find(f=>f.service===service);
 f.layouts=[digest(rules[service])];console.log(name,f.layouts[0]);
};
assert.ok(Buffer.byteLength(canonical(main))<=65536);
pin('intrinsicBindings');pin('intrinsicCatalog');
console.log('ports',digest(declarations));
const compile=async(parent,models)=>{
 globalThis.gc?.();
 source.library='blake3:'+host.blake3Hex(pack(lib));
 const assets=models?new Map([[library,{body:pack(lib)}],[sourcePath,{body:pack(source)}]]):
   (await host.decodeKernelBundle(parent,null,parent.manifest.sha256,0,new Set(),'fixture')).assets;
 const run=await boot(host,Buffer.from(parent.wasmBase64,'base64'),assets);
 const reply=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 if(reply.isError)throw Error(JSON.stringify(reply.structuredContent).slice(0,300));
 const {bundle,releaseReady}=reply.structuredContent;
 assert.equal(releaseReady,false);
 for(const [path,model] of [[library,lib],[sourcePath,source]])assert.equal(sha(bundle.assets[path].bodyText),sha(pack(model)));
 return bundle;
};
const inspect=process.argv.includes('--inspect'),cache='build/core-bridge.json';
const intermediate=async()=>{
 source.library='blake3:'+host.blake3Hex(pack(lib));
 if(existsSync(cache)){
   const b=JSON.parse(readFileSync(cache));
   assert.equal(sha(pack(b)),'938d707499f477343930e40046779822db3858b39a4d9712012f520da7188f17');
   assert.equal(sha(pack(source)),sha(b.assets[sourcePath].bodyText));
   assert.equal(sha(pack(lib)),sha(b.assets[library].bodyText));
   assert.equal(sha(Buffer.from(b.wasmBase64,'base64')),b.manifest.sha256);
   return b;
 }
 const b=await compile(base,true);writeFileSync(cache,pack(b));return b;
};
const bridge=inspect?null:await intermediate();
if(bridge)console.log('bridge',sha(pack(bridge)));
installCore(k,rules,digest);
pin('intrinsicCatalog');pin('assembleImage');
if(inspect)process.exit(0);
const child=await compile(bridge,true);
console.log('core',sha(pack(child)),child.manifest.sha256);
const repeated=await compile(child,false);
console.log('rebuilt',sha(pack(repeated)),repeated.manifest.sha256);
assert.equal(sha(pack(child)),sha(pack(repeated)));
writeFileSync('build/core-child.json',pack(child));unlinkSync(cache);
