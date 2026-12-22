// Isolated development experiment. The release verifier and pins stay intact.
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {loadHost,boot,sourcePath} from '../tests/runtime.mjs';
import {installAssetModel} from './asset-model.mjs';
const digest=b=>createHash('sha256').update(b).digest('hex');
const raw=readFileSync('build/revision.json');
assert.equal(digest(raw),'0e58dc68169831f3a64ab053da9832d0f8d48f360885a6a8d1d5a5a11189a145');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
installAssetModel(source,lib);
const pack=x=>Buffer.from(JSON.stringify(x));
source.library='blake3:'+host.blake3Hex(pack(lib));
const input=new Map([[library,{body:pack(lib)}],[sourcePath,{body:pack(source)}]]);
async function run(b,assets){
 const send=await boot(host,Buffer.from(b.wasmBase64,'base64'),assets);
 const response=await send({action:'rebuild_workspace',context:{view:'bundle'}});
 if(response.isError)throw Error(JSON.stringify(response.structuredContent).slice(0,400));
 assert.equal(response.structuredContent.releaseReady,false);
 const result=response.structuredContent.bundle;
 console.log('Generated',digest(pack(result)),result.manifest.sha256);
 return result;
}
const [registry,links]=[sourcePath,library].map(path=>JSON.parse(base.assets[path].bodyText));
registry.runtime.services['compiler.intrinsicCatalog']=source.runtime.services['compiler.intrinsicCatalog'];
links.kernel.functions[496]=lib.kernel.functions[496];
registry.library='blake3:'+host.blake3Hex(pack(links));
const interim=await run(base,new Map([[library,{body:pack(links)}],[sourcePath,{body:pack(registry)}]]));
const expected=await run(interim,input);
const d=await host.decodeKernelBundle(expected,null,expected.manifest.sha256,0,new Set(),'fixture');
const actual=await run(expected,d.assets);
for(const path of new Set([...Object.keys(expected.assets),...Object.keys(actual.assets)])){
 const a=JSON.stringify(expected.assets[path])||'',b=JSON.stringify(actual.assets[path])||'';
 if(a!==b){
   let pos=0;while(a[pos]===b[pos])pos++;
   console.log('Drift',path,pos,a.length,b.length);
 }
}
assert.equal(digest(pack(actual)),digest(pack(expected)));
writeFileSync('build/assembly-trial.json',pack(actual));
