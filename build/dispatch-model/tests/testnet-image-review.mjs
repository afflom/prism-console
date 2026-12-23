// Rebuild edited releases of the isolated Testnet image with the independent
// assembler. The image comes from bootstrap/testnet-ledger.mjs on the publisher
// branch. The compact image adds one service. The Studio image has the same
// services and new account rules. Its corrected build changes two of them. The
// evidence record says how to rebuild each one. No network or accounts are used.
// node --max-old-space-size=2400 tests/testnet-image-review.mjs IMAGE [CASE...]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {boot,loadHost} from './runtime.mjs';
import {testnetImage,replayPublisherTitle} from '../verifier/testnet-image.mjs';
import {compactImage,studioImage,ownedImage,studioBuild,checkCompactServices,restoreNames,signingPolicy,surfaceText} from '../verifier/compact-image.mjs';
import {browserGuardProgram} from '../verifier/interfaces.mjs';
import {relationProgram} from '../verifier/relations.mjs';
import {replayFormWorkspace} from '../verifier/form-workspace.mjs';
import {verifyFormDistribution} from '../verifier/form-release.mjs';
import {edits as pages} from './page-authoring-inputs.mjs';
import {replaceWidth,reviseWidth} from './chunk-policy-inputs.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex');
const [file,...chosen]=process.argv.slice(2);
assert.ok(file,'Pass the Testnet image');
const seed=readFileSync(file),image=sha(seed),studio=studioBuild(image),compact=!!studio||image===compactImage;
assert.ok(compact||image===testnetImage,'This is not a reviewed Testnet image');
const last=compact?'admission.inventory':'compiler.handoffFileAssignment',baseline=compact?831:830;
const base=JSON.parse(seed),model=name=>JSON.parse(readFileSync(new URL('../models/'+name+'.json',import.meta.url)));
const title=value=>({op:'setPublisherTitle',value});
const [compilerIdentity,kernelIdentity]=model('compiler-release-lineage');
const chunks=JSON.parse(base.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.services['compiler.chunks'];
const generation=[compilerIdentity,replaceWidth(chunks)];
const cases={
 unchanged:[],
 title:[title('Publisher "review" & overview ☁')],
 file:[{op:'setHandoffFile',control:'remove',value:'/brand-theme.css'}],
 pages,
 lineage:model('compiler-release-lineage'),
 combined:[...model('compiler-release-lineage'),title('Publisher service overview'),...pages],
 generation,
 successor:[...generation,kernelIdentity,reviseWidth],
 handoff:[{op:'definePage',value:'Handoff'},{op:'setPageTitle',control:'Handoff',value:'Übergabe 引き渡し 🚀'},{op:'setPageText',control:'Handoff',value:'Δ rebuilt'},
  {op:'setTransition',prism:'prism-compiler',from:'Idle',event:'summon',value:'OfflineReady'}]
};
// Releases of the Studio image that other pull requests published.
const published=studio===studioImage?{generation:'085a69f0664d46457d97c54a9e76358988d54cf84e31960e5bf7eb5bf002bee3',
 successor:'11879d1d2e29de7dabb353a94e9e9b7577a3e7f6dd379f100865c0eb60996a91',handoff:'bbe75866596437120b31605bc7693cac2c14accc93a077240b8ad2a3131758dc'}:{};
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
 if(published[name])assert.equal(subject.bundle,published[name]);
 const {assets,functions}=verifyFormDistribution(seed,undefined,edits,subject);
 // Authored services follow the installed ones. None may take or move a slot.
 const rows=JSON.parse(reply.structuredContent.bundle.assets['/artifacts/prism-runtime-library.json'].bodyText).kernel.functions;
 assert.equal(rows.length,functions);assert.equal(rows[baseline-1].service,last);
 assert.deepEqual(rows.slice(0,baseline).map(row=>row.service),installed.map(row=>row.service));
 assert.equal(functions>baseline,['lineage','combined','generation','successor'].includes(name));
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
 checkCompactServices(library().kernel.functions,studio);
 // Each image has its own reviewed list.
 assert.throws(()=>checkCompactServices(library().kernel.functions,!studio),/reviewed image|Unexpected final service/);
 if(studio)assert.throws(()=>checkCompactServices(library().kernel.functions,studio===ownedImage?studioImage:ownedImage),/reviewed image/);
 const extra={...installed[0],service:'review.unexpected'},order=/reviewed image|Unexpected final service/;
 for(const change of [rows=>rows.push(extra),rows=>rows.splice(-1,0,extra),rows=>rows.pop(),rows=>rows.splice(700,1),rows=>rows.splice(700,1,extra),
   rows=>rows.push(rows.splice(-2,1)[0]),rows=>rows.splice(700,0,...rows.splice(701,1)),rows=>{rows[830].layouts=['0'.repeat(64)]},
   rows=>{rows[725].layouts=['0'.repeat(64)]},rows=>{rows[830].context=['pendingProof']}]){
   const lib=library();change(lib.kernel.functions);
   assert.throws(()=>checkCompactServices(lib.kernel.functions,studio),order);
   const src=source();
   assert.throws(()=>replayFormWorkspace(src,lib,[],src.graph.authoring.formSelection,()=>false,true,true,true,true,true,true,true,true,studio),order);
 }
 // The two counts stay separate. Neither image accepts the other's.
 {const src=source();assert.throws(()=>replayFormWorkspace(src,library(),[],src.graph.authoring.formSelection,()=>false,true,true,true,true,true,true,true),/831 !== 830/);}
 // Restoring names is exact, so a changed rule still differs from its pin.
 {const src=source(),lib=library(),rule=src.runtime.services['compiler.coverage'];
  restoreNames(source(),library().kernel,studio);
  rule.output={$branch:[true,rule.output,null]};assert.throws(()=>restoreNames(src,lib.kernel,studio));}
 for(const patch of [{maxBytes:65535},{maxBytes:98305},{operation:'sign'},{destination:{}},{note:1}])
   assert.throws(()=>signingPolicy({draftSigning:{...source().runtime.draftSigning,...patch}}));
 {const ui=JSON.parse(base.assets['/artifacts/console-ui-model.json'].bodyText);surfaceText(ui);
  ui.configuration.surfaceClient.bindings.createFlowRun.pop();assert.throws(()=>surfaceText(ui));}
 // These newer operations have no independent replay yet and stay refused.
 for(const op of ['setDndLabel','setStreamsLabel','setUpdatesLabel','setAssistantsLabel','setSurfaceFormat','setDraftFrameLimit','setAccountReads','setReviewPartLimit','setStudioPaths'])
   refuse(seed,[{op,value:65536}],subject,/strictly equal/);
 report.services={count:baseline,last,refused:true};
}
if(studio&&(!chosen.length||chosen.includes('tables'))){
 // The modeled image reads its release rules from tables. Compare the shared
 // code that applies them with the earlier code written out rule by rule.
 const source=JSON.parse(base.assets['/artifacts/prism-workspace-source.json'].bodyText),plain=structuredClone(source),{authoring}=source.graph;
 delete plain.runtime.handoffReview;
 const relations=src=>new Function('requireMatch',relationProgram(src)+'return checkPrivateRelations;')((ok,message)=>{if(!ok)throw Error(message)});
 const [table,written]=[source,plain].map(relations),pairs=[...authoring.requiredRelations,...Object.values(authoring.contracts).filter(row=>row.type==='match').map(row=>row.inputs)];
 const good=()=>{const r={};for(const f of pairs.flat())(r[f.record]??={})[f.field]='same';return r};
 let relationCases=0;
 const outcome=(check,r)=>{try{check(r);return 'accepted'}catch(e){return e.message}};
 assert.deepEqual([outcome(table,good()),outcome(written,good())],['accepted','accepted']);
 for(const pair of pairs)for(const {record,field} of pair)for(const value of [undefined,null,'','other',7,true,['same'],{same:1}]){
   const r=good();r[record][field]=value;
   assert.match(outcome(table,r),/^Private handoff mismatch · /);assert.equal(outcome(table,r),outcome(written,r));relationCases++;
 }
 for(const {record} of pairs.flat()){const r=good();delete r[record];assert.equal(outcome(table,r),outcome(written,r));assert.notEqual(outcome(table,r),'accepted')}
 const guards=compact=>new Function(browserGuardProgram(authoring,authoring.browserGuards.upload,compact)+'return workspaceGuards;')();
 const [rows,code]=[guards(true),guards(false)];assert.deepEqual(Object.keys(rows),Object.keys(code));
 let guardCases=0,passed=0;
 const set=(facts,path,value)=>{const keys=[path].flat(),end=keys.pop();let at=facts;for(const k of keys)at=at[k]=typeof at[k]==='object'&&at[k]?at[k]:{};at[end]=value};
 for(const [name,tests] of Object.entries(authoring.browserGuards)){
   const valid=()=>{const facts={};for(const [op,l,r] of tests){
     if(['same','samePresent'].includes(op)){const value=[r].flat().reduce((v,k)=>v?.[k],facts)??1;set(facts,l,value);set(facts,r,value)}
     else set(facts,l,op==='greater'?r+1:r);}
     return facts};
   assert.equal(Boolean(rows[name](valid())),Boolean(code[name](valid())),name);passed+=Number(Boolean(rows[name](valid())));
   for(const path of tests.flatMap(([op,l,r])=>['same','samePresent'].includes(op)?[l,r]:[l]))for(const value of [undefined,null,'','other',0,1,-1,1e9,true,false]){
     const facts=valid();set(facts,path,value);assert.equal(Boolean(rows[name](facts)),Boolean(code[name](facts)),name+' '+path);guardCases++;
   }
 }
 assert.equal(passed,Object.keys(rows).length,'A guard refuses its own valid case');
 report.tables={relationCases,guards:passed,guardCases};
}
console.log(JSON.stringify({image,...report},null,1));
