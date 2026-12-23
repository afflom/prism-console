// Offline controls against the public combined install. No publisher writes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {canonical} from '../verifier/canonical.mjs';
import {combinedBrowser as pins} from '../verifier/combined-origin.mjs';
import {modeledRequest} from '../verifier/publisher-installation.mjs';
import {reviewTeamOrigin} from '../verifier/team-origin.mjs';

const seed=readFileSync(pins.seedPath),raw=readFileSync(pins.projectionPath);
const model=readFileSync('tests/replay-bound-origin.json');
const modelSha256='4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90';
const spec=modeledRequest(raw,model,{modelSha256,imageSha256:pins.projected});
const request=Buffer.from(canonical(spec)),slot=JSON.parse(raw);
assert.equal(createHash('sha256').update(request).digest('hex'),pins.requestSha256);
function check({pin=pins.candidate,metadata=model,document=request,image=slot}={}){
 reviewTeamOrigin(seed,pin,metadata,modelSha256,image,spec,document);
}
check();
assert.throws(()=>check({pin:pins.projected}),/Different development distribution/);
assert.throws(()=>check({metadata:readFileSync('tests/review-origin.json')}),/origin model was not reviewed/);
assert.throws(()=>check({document:Buffer.from(canonical({...spec,changeStable:true}))}),/Different unsigned request/);
function replace(path,edit){
 const original=slot.assets[path];
 const changed={...original,bodyText:edit(original.bodyText)};
 assert.notEqual(changed.bodyText,original.bodyText);
 return {...slot,assets:{...slot.assets,[path]:changed}};
}
const library='/artifacts/prism-runtime-library.json';
assert.throws(()=>check({image:replace(library,text=>{
 const lib=JSON.parse(text);
 lib.drivers.edgeHost[3]+=' ';
 return JSON.stringify(lib);
})}),/Different isolated adapter/);
const append=text=>text+' ';
for(const [path,error] of [
 [library,/Different runtime library/],
 ['/artifacts/prism-workspace-source.json',/Different workspace source/],
 ['/artifacts/edge-translator-shim.js',/Different projection/],
 ['/oauth/client-metadata.json',/Different projection/]
])assert.throws(()=>check({image:replace(path,append)}),error);
console.log('Refused eight substituted inputs before worker execution');
