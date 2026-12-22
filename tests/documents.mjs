// Keep the real manifest unchanged to distinguish the lexical inspection from
// the separate digest mismatch on every modified document.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {boot,loadHost} from './runtime.mjs';
import './fixtures.mjs';
const raw=fs.readFileSync('build/bundle.json'),bundle=JSON.parse(raw);
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const kernel=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
const path='/index.html',file=kernel.assets.get(path),source=bundle.assets[path].bodyText;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const report={bundleSha256:sha(raw),runs:[]};
const old=98304,button=source.lastIndexOf('<button',96000);
const prefix=Buffer.byteLength(source.slice(0,button));
const spacing=(old-120)-prefix;
assert.ok(spacing>0);
const moved=' '.repeat(spacing)+source;
assert.match(Buffer.from(moved).subarray(old-120,old).toString(),/^<button(?![^>]*>)/);
assert.ok(!Buffer.from(moved).subarray(old-120,old).toString().includes('data-uor-role'));
const inserted=(doc,extra)=>doc.replace('</body>',extra+'</body>');
for(const engine of ['native','portable']){
 const assets=new Map(kernel.assets);
 const call=await boot(host,kernel.wasmBytes,assets,engine==='portable');
 const cases=[];
 for(const [id,text,invalid] of [
   ['original',source,false],['divided control',moved,false],
   ['late control',inserted(moved,'<button>Unbound</button>'),true],
   ['late style',inserted(source,'<p style="color:red">test</p>'),true],
   ['missing controller',source.replace('/manager-app.js','/other.js'),true],
   ['oversize',source+'Ω'.repeat(524288),true]]){
   const body=Buffer.from(text);
   assets.set(path,{...file,body,bodyText:text});
   const result=(await call({},'prism_verify_standards')).structuredContent;
   const problems=result.contradictions.filter(x=>x.prism==='console-ui').map(x=>x.message);
   const expected=[];
   if(invalid)expected.push('index.html failed in-Prism HTML5/DTCG provenance or role check');
   if(id!=='original')expected.push('Bundle manifest BLAKE3 digest mismatch (tamper detected) for /index.html');
   assert.deepEqual(problems,expected,id);
   assert.equal(result.allPassed,false);
   cases.push({id,bytes:body.length,sha256:sha(body),problems});
 }
 report.runs.push({engine,cases});
}
fs.writeFileSync('build/documents-report.json',JSON.stringify(report,null,2));
console.log('Both engines checked the complete page, distinguished the manifest mismatch and refused late defects or oversized inputs.');
