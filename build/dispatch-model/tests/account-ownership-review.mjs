// Independently inspect provider-ownership response rules in any Studio image,
// including fail-closed malformed-index and second-read checks. No network or
// accounts are used, and no operator/reviewer pins are modified.
// node tests/account-ownership-review.mjs IMAGE [--expect-gap]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {loadHost} from './runtime.mjs';
import {inspectOwnership,inspectOwnershipFailClosed} from '../verifier/account-ownership.mjs';
import {openInspector} from '../verifier/records.mjs';
import {printWat} from '../verifier/wat.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const args=process.argv.slice(2);
const expectGap=args.includes('--expect-gap');
const file=args.find(arg=>!arg.startsWith('--'));
assert.ok(file,'Pass the Studio image path');

const raw=readFileSync(file),image=sha(raw),base=JSON.parse(raw);
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const {kernel}=JSON.parse(base.assets['/artifacts/prism-runtime-library.json'].bodyText);
const source=JSON.parse(base.assets['/artifacts/prism-workspace-source.json'].bodyText);

const services=['response.links','response.accounts','response.identity','response.account'];
const slots=Object.fromEntries(services.map(name=>{
 const index=kernel.functions.findIndex(fn=>fn.service===name);
 assert.ok(index>=0,'Missing ownership service '+name);
 return [name,kernel.imports.length+index];
}));

const wat=printWat(decoded.wasmBytes);
const baseImports=Object.fromEntries(kernel.imports.map(([name])=>[name,()=>{throw Error('Unexpected host import: '+name)}]));
const {exports,memory,store,get}=openInspector(wat,slots,baseImports);
const lookup=name=>exports['inspect.'+name];
const handleDigest=handle=>createHash('sha256').update(source.graph.identityKeys.accountHandle.domain+handle).digest('hex');

const baselineCases=inspectOwnership(memory,store,get,lookup,handleDigest);
const result=inspectOwnershipFailClosed(memory,store,get,lookup,{collect:expectGap});
if(expectGap){
 assert.ok(result.failed>0,'Expected fail-closed ownership gap on '+image);
 assert.ok(result.failures.some(f=>f.service==='account'&&/500|503|empty|malformed|missing/.test(f.name)),
   'Expected second-read gap on response.account');
 console.log(JSON.stringify({image,baselineCases,failClosed:{total:result.total,passed:result.passed,failed:result.failed,expectedGap:true}},null,1));
}else{
 console.log(JSON.stringify({image,baselineCases,failClosedCases:result,expectedGap:false},null,1));
}
