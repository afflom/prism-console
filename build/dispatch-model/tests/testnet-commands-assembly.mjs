import {guardProfile} from './testnet-guard-profiles.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {boundary} from '../verifier/runtime-boundary.mjs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
const raw=name=>readFileSync('build/'+name+'.json');
const recording=process.argv.includes('--recording-input');
const lifecycle=process.argv.includes('--lifecycle-model');
const building=process.argv.includes('--testnet-build');
const installationProfile=process.argv.includes('--handoff-files')?{name:'handoff-files',parent:'handoff-part-read'}:process.argv.includes('--handoff-part-read')?{name:'handoff-part-read',parent:'onboarding-receipts'}:guardProfile;
const profile=installationProfile?.name??(recording?'recording-input':lifecycle?'testnet-lifecycle':building?'testnet-build':'testnet-commands');
const parent=installationProfile?installationProfile.parent+'-seed':recording?'testnet-lifecycle-seed':lifecycle?'testnet-build-seed':building?'testnet-commands-seed':'app-compiler-child';
const bytes=raw(profile+'-seed');
const review=verifyFormDistribution(bytes,raw('factor-seed'),[],{
 bundle:createHash('sha256').update(bytes).digest('hex'),kernel:JSON.parse(bytes).manifest.sha256
},raw(parent));
const bundle=JSON.parse(bytes),report=boundary(bundle);
const edge=bundle.assets['/artifacts/edge-translator-shim.js'].bodyText;
const edgeSha256=createHash('sha256').update(edge).digest('hex');
assert.equal(edgeSha256,'c03fe71e49ee801c95d60dedfdb28c1537e7a7228a68ac4b803d4a214ddaf821');
assert.equal(report.interfaceSha256,'fa8c483e0c808f1e800a5fee0863e0c25e7be4c8af1f8de11625ba38d731454a');
const hostInterface={
 sha256:report.interfaceSha256,edgeSha256,imports:report.abi.imports.length,exports:report.abi.exports.length,
 libraries:report.modules.map(module=>({path:module.path,functionsWithLibraryCode:module.rows.reduce((total,row)=>total+row.library+row.mixed,0)}))
};
let graphicalSuccessor;
if(process.argv.includes('--browser-successor')){
 const {successor,installation}=JSON.parse(raw(profile+'-browser'));
 assert.equal(installation,review.bundle);
 graphicalSuccessor=verifyFormDistribution(bytes,undefined,successor.operations,{bundle:successor.bundle,kernel:successor.kernel});
}
writeFileSync('build/'+profile+'-assembly.json',JSON.stringify({...review,hostInterface,graphicalSuccessor,releaseReady:false},null,2)+'\n');
