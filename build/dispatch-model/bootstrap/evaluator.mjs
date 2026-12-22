// Install the sealed expander, then run the self-hosting check in a new kernel.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,unlinkSync} from 'node:fs';
import {canonical} from '../verifier/canonical.mjs';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
import {installEvaluator} from './evaluator-model.mjs';
const pack=x=>Buffer.from(JSON.stringify(x)),sha=x=>createHash('sha256').update(x).digest('hex');
const raw=readFileSync('build/core-child.json');
assert.equal(sha(raw),'40e57bacf0fb0fb3ca2d22a89e7deb3faa22753a3af07982167cdd11be743f2a');
const base=JSON.parse(raw),library='/artifacts/prism-runtime-library.json';
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
const rules=source.runtime.services,k=lib.kernel;
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const digest=x=>host.blake3Hex(Buffer.from(canonical(x)));
const pin=name=>{
 const service='compiler.'+name,f=k.functions.find(f=>f.service===service);
 f.layouts=[digest(rules[service])];console.log(name,f.layouts[0]);
};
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
installEvaluator(k,rules,digest);
pin('intrinsicCatalog');pin('expandPlan');
const plan=rules['compiler.intrinsicCatalog'].actions.actions.expandPlan;
console.log('Rules',Object.keys(plan.dictionary).length,'bytes',pack(plan).length);
if(process.argv.includes('--inspect'))process.exit(0);
const child=await compile(base,true);
console.log('child',sha(pack(child)),child.manifest.sha256);
writeFileSync('build/evaluator-pending.json',pack(child));
const copy=await compile(child,false);
console.log('second',sha(pack(copy)),copy.manifest.sha256);
assert.equal(sha(pack(child)),sha(pack(copy)));
writeFileSync('build/evaluator-child.json',pack(child));
unlinkSync('build/evaluator-pending.json');
