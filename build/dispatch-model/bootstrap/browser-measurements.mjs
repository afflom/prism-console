import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boot,loadHost,sourcePath} from '../tests/runtime.mjs';
const pack=x=>Buffer.from(JSON.stringify(x));
const hash=x=>createHash('sha256').update(x).digest('hex');
const library='/artifacts/prism-runtime-library.json';
const ui='/artifacts/console-ui-model.json';
export function installMeasurements(source,lib){
 const model=source.models[ui];
 assert.ok(!model.browserMeasurements);
 model.browserMeasurements=JSON.parse(readFileSync(new URL('../models/browser-measurements.json',import.meta.url)));
 const code=readFileSync(new URL('../src/browser-probes.js',import.meta.url),'utf8');
 const readers=code.slice(code.indexOf('function browserSamples'),code.indexOf('function evaluateBrowserProbe'));
 const parts=lib.drivers.controller;
 const i=parts.findIndex(x=>typeof x==='string'&&x.includes('function browserSamples'));
 const start=parts[i].indexOf('function browserSamples'),end=parts[i].indexOf('function evaluateBrowserProbe');
 assert.ok(start>=0&&end>start);
 parts[i]=parts[i].slice(0,start)+readers+parts[i].slice(end);
}
if(import.meta.main){
 const raw=readFileSync(process.argv[2]);
 const selection=process.argv.includes('--selection');
 assert.equal(hash(raw),selection?'9add5e8940a8463c91dd6fd465334704e680c8f8bdd50fd68bf19d959c2819cf':'4931d293c901188e049f273f31fa092a71945aae62a9293eff3691112d219adc');
 const base=JSON.parse(raw),host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const {assets,wasmBytes}=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
 const [source,lib]=[sourcePath,library].map(p=>JSON.parse(base.assets[p].bodyText));
 installMeasurements(source,lib);
 source.library='blake3:'+host.blake3Hex(pack(lib));
 assets.set(sourcePath,{body:pack(source)});
 assets.set(library,{body:pack(lib)});
 const run=await boot(host,wasmBytes,assets);
 const r=await run({action:'rebuild_workspace',context:{view:'bundle'}});
 assert.ok(!r.isError,JSON.stringify(r.structuredContent).slice(0,250));
 const child=pack(r.structuredContent.bundle);
 assert.ok(child.length<8388608);
 writeFileSync(selection?'build/selection-measurements.json':'build/measurements.json',child);
 console.log(hash(child),child.length);
}
