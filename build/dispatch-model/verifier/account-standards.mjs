// Run from an isolated workspace with build/{bundle,receipt}.json. Supply the
// measured predecessor's public model directory. Never change the production
// verifier policy or treat an observation report as approval.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,realpathSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';

import {assembleComponent} from './component.mjs';
import {identify,matchReview} from './subject.mjs';
const sha=value=>createHash('sha256').update(value).digest('hex');
export function inspectAccount(parentInputs){
 const raw=readFileSync('build/bundle.json');
 assert.equal(sha(raw),'129a57fc65aedf5d3a1180cc8ce11d34a6267feaa4cc1ffeb85b8e65bbe6cc35');
 const reproduced=JSON.parse(execFileSync(process.execPath,['--expose-gc',
   fileURLToPath(new URL('./account-standards-rebuild.mjs',import.meta.url)),parentInputs],
   {encoding:'utf8',timeout:180000}));
 assert.equal(reproduced.bundle,sha(raw));
 const candidate=JSON.parse(raw);
 const asset=k=>JSON.parse(candidate.assets['/artifacts/'+k+'.json'].bodyText);
 const lib=asset('prism-runtime-library'),source=asset('prism-workspace-source');
 const wasm=Buffer.from(candidate.wasmBase64,'base64');
 assert.equal(reproduced.kernel,sha(wasm));
 const component=assembleComponent(lib.kernel,source,wasm);
 const identity=identify(raw.toString(),component),s=identity.reviewSubject;
 assert.equal(s.version,'1.52.1');
 assert.equal(matchReview(identity,JSON.parse(readFileSync('build/receipt.json'))),
   'blake3:295c1600fea012ceca2c425d0bc9c459dc2c063ac35bde33a55e4babe3f92057');
 assert.equal(s.kernelSha256,reproduced.kernel);
 writeFileSync('build/machine.wasm',component);
 const assembly={bundle:reproduced.bundle,kernel:reproduced.kernel,assets:Object.keys(candidate.assets).length,
   functions:lib.kernel.functions.length};
 return {raw,assembly,identity,component,lib,caps:asset('runtime-capabilities')};
}
async function main(){
 assert.equal(process.argv.length,3,'Expected public model directory');
 const {observeAccountStandards}=await import('./standards.mjs');
 const report=await observeAccountStandards(process.argv[2]);
 writeFileSync('build/standards-report.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({subject:report.reviewSubjectBlake3,passed:report.passedProfiles.length,
   failed:report.failedProfiles,unverified:report.unverified,engines:report.engines}));
 if(report.failedProfiles.length||report.unverified.length)process.exitCode=2;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(realpathSync(process.argv[1])).href)main().catch(error=>{console.error(error);process.exitCode=1});
