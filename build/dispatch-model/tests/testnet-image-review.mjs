// Rebuild edited releases of the isolated Testnet image with the independent
// assembler. The image comes from bootstrap/testnet-ledger.mjs on the publisher
// branch. The compact image adds one service; the evidence record says how to
// rebuild it. No network or accounts are used.
// node --max-old-space-size=2400 tests/testnet-image-review.mjs IMAGE [CASE...]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {boot,loadHost} from './runtime.mjs';
import {testnetImage,replayPublisherTitle} from '../verifier/testnet-image.mjs';
import {compactImage,checkCompactServices,restoreNames,signingPolicy,surfaceText} from '../verifier/compact-image.mjs';
import {replayFormWorkspace} from '../verifier/form-workspace.mjs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
import {edits as pages} from './page-authoring-inputs.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const [file,...chosen]=process.argv.slice(2);
assert.ok(file,'Pass the Testnet image');
const seed=readFileSync(file),image=sha(seed),compact=image===compactImage;
assert.ok(compact||image===testnetImage,'This is not a reviewed Testnet image');
const last=compact?'admission.inventory':'compiler.handoffFileAssignment',baseline=compact?831:830;
const base=JSON.parse(seed),model=name=>JSON.parse(readFileSync(new URL('../models/'+name+'.json',import.meta.url)));
const title=value=>({op:'setPublisherTitle',value});
const cases={
 unchanged:[],
 title:[title('Publisher "review" & overview ☁')],
 file:[{op:'setHandoffFile',control:'remove',value:'/brand-theme.css'}],
 pages,
 lineage:model('compiler-release-lineage'),
 combined:[...model('compiler-release-lineage'),title('Publisher service overview'),...pages]
};
const refuse=(bytes,operations,subject,pattern)=>assert.throws(()=>verifyFormDistribution(bytes,undefined,operations,subject),pattern);
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
async function build(edits){
 const run=await boot(host,decoded.wasmBytes,new Map(decoded.assets));
 return run({action:'rebuild_workspace',context:{view:'bundle',...(edits.length?{edits,expectedSource:base.manifest.sourceBlake3}:{})}});
}
const library=()=>JSON.parse(base.assets['/artifacts/prism-runtime-library.json'].bodyText),installed=library().kernel.functions;
assert.equal(installed.length,baseline);assert.equal(installed.at(-1).service,last);
const report={};
for(const [name,edits] of Object.entries(cases)){
 if(chosen.length&&!chosen.includes(name))continue;
 const reply=await build(edits);
 assert.ok(!reply.isError,name+' '+JSON.stringify(reply.structuredContent).slice(0,300));
 const raw=JSON.stringify(reply.structuredContent.bundle),subject={bundle:sha(raw),kernel:reply.structuredContent.bundle.manifest.sha256};
 if(!edits.length)assert.equal(subject.bundle,image);
 const {assets,functions}=verifyFormDistribution(seed,undefined,edits,subject);
 // Authored services follow the installed ones. None may take or move a slot.
 const rows=JSON.parse(reply.structuredContent.bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel.functions;
 assert.equal(rows.length,functions);assert.equal(rows[baseline-1].service,last);
 assert.deepEqual(rows.slice(0,baseline).map(row=>row.service),installed.map(row=>row.service));
 assert.equal(functions>baseline,['lineage','combined'].includes(name));
 report[name]={...subject,assets,functions,...(functions>baseline?{firstAuthored:[baseline,rows[baseline].service]}:{})};
 if(name==='title'){
   assert.equal(subject.kernel,base.manifest.sha256);
   refuse(seed,[title('Another title')],subject,/Independent distribution differs/);
   refuse(seed,[],subject,/Independent distribution differs/);
   refuse(seed,edits,{...subject,bundle:image},/Independent distribution differs/);
 }
}
if(!chosen.length||chosen.includes('refusals')){
 const subject={bundle:image,kernel:base.manifest.sha256};
 const changed=Buffer.from(seed);changed[changed.length-2]^=1;
 // An unlisted installation is refused before any of its content is read.
 for(const bytes of [changed,Buffer.from('{}'),Buffer.concat([seed,Buffer.from('\n')])])
   refuse(bytes,[],{...subject,bundle:sha(bytes)},/installation===seedPin/);
 refuse(seed,[{op:'setTitle',value:'Unreviewed'}],subject,/strictly equal/);
 for(const value of ['','<b>','line\nbreak','\x7f','x'.repeat(65),'é'.repeat(33),7,undefined]){
   assert.throws(()=>replayPublisherTitle(structuredClone(JSON.parse(base.assets['/artifacts/prism-workspace-source.json'].bodyText)),title(value)));
   const reply=await build([title(value)]);assert.equal(reply.isError,true,'kernel accepted '+value);
 }
 const page=base.assets['/artifacts/prism-workspace-source.json'].bodyText;
 assert.throws(()=>replayPublisherTitle(JSON.parse(page),{...title('Prism'),control:'extra'}));
 report.refusals=true;
}
if(compact&&(!chosen.length||chosen.includes('refusals'))){
 const subject={bundle:image,kernel:base.manifest.sha256};
 const source=()=>JSON.parse(base.assets['/artifacts/prism-workspace-source.json'].bodyText);
 checkCompactServices(library().kernel.functions);
 const extra={...installed[0],service:'review.unexpected'},order=/reviewed image|Unexpected final service/;
 for(const change of [rows=>rows.push(extra),rows=>rows.splice(-1,0,extra),rows=>rows.pop(),rows=>rows.splice(700,1),rows=>rows.splice(700,1,extra),
   rows=>rows.push(rows.splice(-2,1)[0]),rows=>rows.splice(700,0,...rows.splice(701,1)),rows=>{rows[830].layouts=['0'.repeat(64)]},
   rows=>{rows[725].layouts=['0'.repeat(64)]},rows=>{rows[830].context=['pendingProof']}]){
   const lib=library();change(lib.kernel.functions);
   assert.throws(()=>checkCompactServices(lib.kernel.functions),order);
   const src=source();
   assert.throws(()=>replayFormWorkspace(src,lib,[],src.graph.authoring.formSelection,()=>false,true,true,true,true,true,true,true,true),order);
 }
 // The two counts stay separate. Neither image accepts the other's.
 {const src=source();assert.throws(()=>replayFormWorkspace(src,library(),[],src.graph.authoring.formSelection,()=>false,true,true,true,true,true,true,true),/831 !== 830/);}
 // Restoring names is exact, so a changed rule still differs from its pin.
 {const src=source(),lib=library(),rule=src.runtime.services['compiler.coverage'];
  restoreNames(source(),library().kernel);
  rule.output={$branch:[true,rule.output,null]};assert.throws(()=>restoreNames(src,lib.kernel));}
 for(const patch of [{maxBytes:65535},{maxBytes:98305},{operation:'sign'},{destination:{}},{note:1}])
   assert.throws(()=>signingPolicy({draftSigning:{...source().runtime.draftSigning,...patch}}));
 {const ui=JSON.parse(base.assets['/artifacts/console-ui-model.json'].bodyText);surfaceText(ui);
  ui.configuration.surfaceClient.bindings.createFlowRun.pop();assert.throws(()=>surfaceText(ui));}
 // These newer operations have no independent replay yet and stay refused.
 for(const op of ['setDndLabel','setStreamsLabel','setUpdatesLabel','setAssistantsLabel','setSurfaceFormat','setDraftFrameLimit','setAccountReads'])
   refuse(seed,[{op,value:65536}],subject,/strictly equal/);
 report.services={count:baseline,last,refused:true};
}
console.log(JSON.stringify({image,...report},null,1));
