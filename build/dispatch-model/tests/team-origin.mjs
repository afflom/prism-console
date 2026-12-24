// Offline controls against the public combined install. No publisher writes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {canonical} from '../verifier/canonical.mjs';
import {combinedBrowser} from '../verifier/combined-origin.mjs';
import {modeledRequest} from '../verifier/publisher-installation.mjs';
import {reviewTeamOrigin} from '../verifier/team-origin.mjs';

import {checkInventory} from '../verifier/browser-inventory-review.mjs';

const args=process.argv.slice(2),custom=args.length>0;
let pins=combinedBrowser;
if(custom){
 const [flag,seedPath,candidate,projectionPath,projected,requestSha256]=args;
 assert.equal(flag,'--candidate');
 assert.equal(args.length,6,'Supply IMAGE SHA256 ISOLATED SHA256 REQUEST_SHA256');
 for(const digest of [candidate,projected,requestSha256])assert.match(digest,/^[a-f0-9]{64}$/);
 pins={seedPath,candidate,projectionPath,projected,requestSha256};
}
const seed=readFileSync(pins.seedPath),raw=readFileSync(pins.projectionPath);
const model=readFileSync(custom?'tests/combined-review-origin.json':'tests/replay-bound-origin.json');
const modelSha256=custom?'ac1e5102b8ec712cccddd68c2aba28d8e22e4cd2bad13c3b6908773cae696b04':'4590ae6f37a84a4e50f97bece3e18c519eba0ba3da54101e3f6880deefd29f90';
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
if(custom){
 const prior=JSON.parse(seed);
 const source=structuredClone(prior),lib=JSON.parse(source.assets[library].bodyText);
 lib.drivers.edgeHost[3]+=' ';
 source.assets[library].bodyText=JSON.stringify(lib);
 const altered=Buffer.from(JSON.stringify(source));
 const hash=createHash('sha256').update(altered).digest('hex');
 assert.throws(()=>reviewTeamOrigin(altered,hash,model,modelSha256,slot,spec,request),/Unreviewed source adapter/);

 // Review the actual served inventory, independently of the workspace source.
 const ui='/artifacts/console-ui-model.json';
 const graph=image=>JSON.parse(image.assets[ui].bodyText).userJourneys;
 const rows=graph(prior),policy=JSON.parse(readFileSync('verifier/policy.json'));
 checkInventory(rows,policy.browser,seed);
 const client=rows.find(r=>r.id==='J-23-mcp-oauth-cimd-compliance').probe.checks[0];
 assert.deepEqual(client,['clientId','equals','https://prism.uor.foundation/oauth/client-metadata.json']);
 client[2]='https://review.test/oauth/client-metadata.json';
 function compare(image){assert.ok(canonical(graph(image))===canonical(rows),'Different installed journeys')}
 compare(slot);
 for(const edit of [r=>r.pop(),r=>r.reverse(),r=>r[0].postcondition='wrong',
   r=>r.find(j=>j.id==='J-23-mcp-oauth-cimd-compliance').probe.checks[0][2]='https://other.test/oauth/client-metadata.json']){
   const changed=replace(ui,text=>{
     const page=JSON.parse(text);
     edit(page.userJourneys);
     return JSON.stringify(page);
   });
   assert.throws(()=>compare(changed),/Different installed journeys/);
 }
 console.log(rows.length,'journeys bound, changed source adapter and four changed inventories refused');
}
