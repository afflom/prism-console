// Apply only the updated numeric reader to the already packed #8 review image.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {installPublisherHead} from './publisher-head.mjs';
import {sourcePath,boot,loadHost} from '../tests/runtime.mjs';
import {library,uiPath,section} from './studio-types.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const pack=x=>Buffer.from(JSON.stringify(x));
const bytes=readFileSync('build/runtime-expanded.json');
assert.equal(sha(bytes),'89efdfd334f0bc5353d2978ab61ab2a458a46f1f480a168b193909e3caa92236');
const base=JSON.parse(bytes);
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
const studio=source.models[uiPath].configuration.studio;
delete studio.numbers;
assert.deepEqual(studio,JSON.parse(readFileSync('models/studio-types.json')));
const controller=lib.drivers.controller;
const from='const studio=config.studio.fields',to='if(origVal===null)';
const [piece]=controller.filter(p=>typeof p==='string'&&p.includes(from));
const before=section(piece,from,to);
assert.ok(before.includes('new RegExp('));
const after=section(readFileSync('src/studio-fields.js','utf8'),from,to);
controller[controller.indexOf(piece)]=piece.replace(before,()=>after);
const combined=process.argv.includes('--publisher-head');
const reference={drivers:{controller:[base.assets['/manager-app.js'].bodyText]}};
if(combined){
 installPublisherHead(lib);
 installPublisherHead(reference);
}
source.library='blake3:'+host.blake3Hex(pack(lib));
assets.set(sourcePath,{body:pack(source)});
assets.set(library,{body:pack(lib)});
const run=await boot(host,wasmBytes,assets);
const result=await run({action:'rebuild_workspace',context:{view:'bundle'}});
assert.ok(!result.isError,result.structuredContent.code);
const child=result.structuredContent.bundle;
assert.equal(child.assets['/manager-app.js'].bodyText,reference.drivers.controller[0].replace(before,()=>after).replaceAll(JSON.parse(base.assets[uiPath].bodyText).modelKappa,JSON.parse(child.assets[uiPath].bodyText).modelKappa));
assert.ok(!child.assets['/manager-app.js'].bodyText.includes('RegExp('));
const out=pack(child);
assert.ok(out.length<=8388607);
writeFileSync(combined?'build/combined-handoff.json':'build/studio-handoff.json',out);
console.log(sha(out),child.manifest.sourceBlake3,out.length);
