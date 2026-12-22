import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {capacity} from './plan-capacity.mjs';
import {checkRangeRows} from '../verifier/check.mjs';
import {boot,loadHost} from './runtime.mjs';
const bytes=n=>readFileSync('build/'+n+'.json');
const sha=b=>createHash('sha256').update(b).digest('hex');
const prior=bytes('recovery-child'),raw=bytes('range-rows-seed');
const before=capacity(prior),after=capacity(raw);
assert.equal(sha(prior),'b39056e0a860806fc2c1b7d55427e190e3cdf3c89508b01b3604cda21af70d5e');
assert.ok(prior.length>raw.length&&after.remaining>before.remaining);
const doc=JSON.parse(raw);
const engines=['native','portable'];
const file=n=>'build/range-rows-'+n+'.json';
if(process.argv.includes('--review')){
 const report=checkRangeRows(bytes('factor-seed').toString(),prior.toString(),raw.toString());
 assert.ok(report.built.byteIdentical&&report.releaseReady===false);
 assert.equal(report.bundleSha256,sha(raw));
 assert.equal(report.built.functions,821);
 for(const path of ['/manager-app.js','/artifacts/edge-translator-shim.js','/mcp-manifest.json','/artifacts/agent-operating-context.json'])
   assert.equal(sha(doc.assets[path].bodyText),sha(JSON.parse(prior).assets[path].bodyText));
 writeFileSync(file('review'),JSON.stringify(report,null,2)+'\n');
 console.log('Independent assembly',sha(raw),report.assets);
}else if(process.argv.includes('--summary')){
 const report=JSON.parse(readFileSync(file('review')));
 assert.equal(report.bundleSha256,sha(raw));
 for(const engine of engines)assert.deepEqual(JSON.parse(readFileSync(file(engine))),{engine,bundle:sha(raw),releaseReady:false});
 const recovery=engines.map(engine=>JSON.parse(readFileSync(file('recovery-'+engine))));
 assert.deepEqual({...recovery[0],engine:'portable'},recovery[1]);
 assert.equal(recovery[0].bootstrap,sha(raw));
 assert.deepEqual([recovery[0].refused.length,recovery[0].mutations,recovery[0].recoveryWrites],[19,44,0]);
 const result={before,after,recovery:{invalidRequests:19,changedFields:44,additionalWrites:0},bytes:raw.length,saved:prior.length-raw.length,available:8388607-raw.length,engines,releaseReady:false};
 writeFileSync(file('summary'),JSON.stringify(result,null,2)+'\n');
 console.log('Bytes saved',result.saved,'available',result.available);
}else{
 const portable=process.argv.includes('--portable'),engine=engines[Number(portable)];
 const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const d=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
 const call=await boot(host,d.wasmBytes,d.assets,portable);
 const response=await call({action:'rebuild_workspace',context:{view:'bundle',expectedSource:doc.manifest.sourceBlake3}});
 assert.ok(!response.isError,response.structuredContent.code);
 const {bundle,releaseReady}=response.structuredContent;
 assert.equal(releaseReady,false);
 assert.equal(sha(JSON.stringify(bundle)),sha(raw));
 writeFileSync(file(engine),JSON.stringify({engine,bundle:sha(raw),releaseReady})+'\n');
 console.log(engine,'cold rebuild',sha(raw));
}
