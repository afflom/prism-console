// Review an image that serves another origin, without a pin for that image.
// BASE is a reviewed Studio image, MODEL the reviewed origin model and IMAGE
// what bootstrap/isolated-oauth.mjs --model builds from both on the publisher
// branch. The receipt is made up here, so nothing establishes a publisher.
// --changes names what a later build adds, in order and separated by commas.
// Without it, the test expects the layout that #35 builds for this image.
// node --max-old-space-size=2600 tests/modeled-origin-review.mjs BASE MODEL IMAGE [--changes LIST] [CASE...]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFile} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {boot,loadHost} from './runtime.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {verifyOriginDistribution} from '../verifier/form-release.mjs';
import {ownedImage,studioImage} from '../verifier/compact-image.mjs';
import {readOriginModel,originSource,originAssets,originChanges,checkOriginEdits,originRules,stable} from '../verifier/modeled-origin.mjs';
import {keepAudience} from '../verifier/kept-audience.mjs';
import {originRequest,checkOriginFiles,servedLayout,verifyOriginInstallation} from '../verifier/origin-installation.mjs';
import {edits as pages} from './page-authoring-inputs.mjs';

const sha=x=>createHash('sha256').update(x).digest('hex'),pack=x=>Buffer.from(canonical(x));
const [baseFile,modelFile,imageFile,...chosen]=process.argv.slice(2),named=chosen[0]==='--changes'?chosen.splice(0,2)[1].split(','):undefined;
assert.ok(imageFile,'Pass the base, the origin model and the image');
const [base,model,image]=[baseFile,modelFile,imageFile].map(file=>readFileSync(file)),installed=JSON.parse(image);
const run=name=>!chosen.length||chosen.includes(name),read=name=>JSON.parse(readFileSync(new URL('../models/'+name+'.json',import.meta.url)));
const sourceOf=bundle=>JSON.parse(bundle.assets['/artifacts/prism-workspace-source.json'].bodyText);
const {origin}=JSON.parse(model);
// The public stable release that every request names for recovery.
const recovery={admissionKernelVersion:'7.8.0',
 candidate:'3f28651b144fe93c61f3d766d4e2401316cc2dfd27a6434f3b55cf2506f74e3c03c487d890f7f81f',
 channel:'stable',
 entryPointSha256:'8de5976ea52c43a7d31b2887e655ab0f7eef752c9125e407ed498d84c59a9625',
 executable:'blake3:1a8b52f8dc8cfba3e3a5f5c944d6141b28d166663b890cb7538504b043d9c3d5',
 imageSha256:'4149d5e0c0fed3444c77b20f9de5b905b8f7d6fc49faddfbda5113e08a7f4d01',
 kernelManifest:'blake3:d3be069ddcf8ff05e9fc378754d4ae6208e662023ea2bb8e0fbd09f915b8fb1f',
 mcpRevision:'d4a123b247ed29a52ccf1899a123b67964c4fac917365a442e97c2afb17f2514',
 promotion:'3f28651b144fe93c8c0962a1e46ea56c9ef4aa33a7ac22ca9b0293fa772b5b89e862a520e849fac8',
 release:'blake3:89eea175d88c13211a508efb45db27cf0536b752a14e4620e943bf9145898394',
 revision:'daafc388c282712bdc09ae151c7ad7165459613c44318a4fe6480ac96d5d5e8f',
 version:'1.51.0',
 workspace:'uor://uor/containers'};
// Two published examples. They check the review and are not an input to it.
const published={'6dec2709385b40d13271df05cbdcbcbff8735a12accbd8e0c424747ee38f6998':[studioImage,'4c17b0b1c16116b106db41cd6f18c98e9dacdc9dd28ca4dfa2b922a706715672'],
 '31f2e08775bd2c5b9ecf1fe37d7bee8404cdf4e71ed51e9e095979d781000744':[ownedImage,'1b4000fb2b6f1662949dab8685e6653132c798b36ba0c4e3fc788ab4b89a08e3'],
 'a33a0f8cfe04a848704cd51427541db6d14675ffda0afcc89d10e1e60d6d6385':[ownedImage,'0b713bcc661d7599b03fd53a74af99daf556eba4725e86ed3ae95754cf88640c'],
 'dd10b70172628177746a221727efc2beaf82ec2873084f0966b8bade42de24f6':[ownedImage,'48ee867439671cf8e9c1b7864eb270ac1eeee95c4fa0a2c97799fb82dc05226c']};
const request=pack(originRequest(image,readOriginModel(model,sha(model)),sha(model),recovery));
if(published[sha(image)])assert.deepEqual([sha(base),sha(request)],published[sha(image)]);
const receiptFor=(r,change={})=>pack({type:'prism.publisher.installation.v1',publisher:'uor://uor.foundation',scope:'isolated-testnet',status:'installed',
 requestSha256:sha(r),bundleSha256:JSON.parse(r).imageSha256,entryPointSha256:JSON.parse(r).entryPointSha256,ledgerSha256:sha('ledger'),slotSha256:sha('slot'),
 recoveryReportSha256:sha('recovery'),...change});
const receipt=receiptFor(request),files={base,model,image,request,receipt};
const pins={modelSha256:sha(model),imageSha256:sha(image),requestSha256:sha(request),receiptSha256:sha(receipt)},layout=servedLayout(image,model),changes=named??layout;
if(named)pins.changes=named;
const report={image:pins.imageSha256,base:sha(base),origin,requestSha256:pins.requestSha256};
const kernelSha256=installed.manifest.sha256;

if(run('unchanged')){
 const {bundle,ledger,functions}=verifyOriginInstallation(files,pins);
 assert.equal(bundle,pins.imageSha256);assert.equal(ledger.installationSha256,pins.receiptSha256);assert.equal(functions,831);
 report.unchanged=bundle;
}
const host=await loadHost(installed.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(installed,null,installed.manifest.sha256,0,new Set(),'fixture');
async function build(edits){
 const send=await boot(host,decoded.wasmBytes,new Map(decoded.assets));
 const reply=await send({action:'rebuild_workspace',context:{view:'bundle',edits,expectedSource:installed.manifest.sourceBlake3}});
 assert.ok(!reply.isError,JSON.stringify(reply.structuredContent).slice(0,300));
 return Buffer.from(JSON.stringify(reply.structuredContent.bundle));
}
const title={op:'setPublisherTitle',value:'Reviewed at another origin ☁'},lineage=read('compiler-release-lineage');
for(const [name,edits] of Object.entries({title:[title],file:[{op:'setHandoffFile',control:'remove',value:'/brand-theme.css'}],
 combined:[...lineage,title,...pages]}))if(run(name)){
 // The image's own compiler and the separate assembler must agree.
 const candidate=await build(edits),{bundle,functions}=verifyOriginInstallation(files,pins,edits,candidate);
 assert.equal(bundle,sha(candidate));assert.notEqual(bundle,pins.imageSha256);
 assert.ok(!candidate.equals(image));report[name]={bundle,functions};
 if(name==='title')assert.throws(()=>verifyOriginInstallation(files,pins,[{...title,value:'Another title'}],candidate),/Independent distribution differs/);
}
if(run('refusals')){
 let refused=0;
 const refuse=(change,reason)=>{const f={...files},p={...pins};change(f,p);assert.throws(()=>checkOriginFiles(f,p),reason);refused++};
 checkOriginFiles(files,pins);
 // One changed file at a time, then files that agree with each other only.
 for(const name of ['model','image','request'])refuse(f=>{f[name]=Buffer.concat([f[name],Buffer.from(' ')])},/Unreviewed/);
 refuse(f=>{f.receipt=Buffer.concat([receipt,Buffer.from(' ')])},/not the one that the operator trusts/);
 for(const name of ['modelSha256','imageSha256','requestSha256','receiptSha256']){
   refuse((f,p)=>{p[name]=sha('stale')},/Unreviewed|operator trusts/);refuse((f,p)=>{delete p[name]},/exactly the four/);
   refuse((f,p)=>{p[name]='0'.repeat(64)},/trusted/);
 }
 refuse((f,p)=>{p.note=sha('note')},/exactly the four/);refuse((f,p)=>{p.receiptSha256=p.imageSha256},/must differ/);
 const swap=change=>(f,p)=>{const r=JSON.parse(request);change(r);f.request=pack(r);p.requestSha256=sha(f.request);f.receipt=receiptFor(f.request);p.receiptSha256=sha(f.receipt)};
 for(const [field,value] of Object.entries(JSON.parse(request))){
   const other=typeof value==='boolean'?!value:typeof value==='number'?value+1:typeof value==='string'?value+'0':{...value,extra:true};
   refuse(swap(r=>{r[field]=other}),/another installation|Unknown recovery/);refuse(swap(r=>{delete r[field]}),/another installation|Unknown recovery|undefined/);
 }
 refuse(swap(r=>{r.authorization.resource=stable+'/mcp'}),/another installation/);refuse(swap(r=>{r.extra=true}),/another installation/);
 const answer=change=>(f,p)=>{f.receipt=receiptFor(request,change);p.receiptSha256=sha(f.receipt)};
 for(const change of [{status:'planned'},{scope:'stable'},{publisher:'uor://other'},{requestSha256:sha('other')},{bundleSha256:sha(base)},{entryPointSha256:sha('other')},{extra:true},{type:'other'}])
   refuse(answer(change),/another installation/);
 for(const change of [{ledgerSha256:'0'.repeat(64)},{slotSha256:'slot'},{recoveryReportSha256:null}])refuse(answer(change),/empty digest/);
 refuse(answer({slotSha256:sha('ledger')}),/repeats a digest/);refuse(answer({ledgerSha256:pins.imageSha256}),/repeats a digest/);

 // A model that the operator never pinned, or one that says anything more.
 const changed=(change,reason)=>{const m=JSON.parse(model);change(m);const bytes=pack(m);
   assert.throws(()=>readOriginModel(bytes,pins.modelSha256),/not reviewed/);assert.throws(()=>readOriginModel(bytes,sha(bytes)),reason);refused+=2};
 const moved=to=>m=>Object.assign(m,JSON.parse(JSON.stringify(m).replaceAll(origin,to)));
 for(const to of [stable,'https://review.workers.dev','https://workers.dev'])changed(moved(to),/isolated from stable/);
 for(const to of ['http://review.test','https://review.test:8443','https://review.test.','https://localhost','https://127.0.0.1','https://review.test/path','https://REVIEW.test'])changed(moved(to),/exact HTTPS origin/);
 for(const change of [m=>{m.peerAudience=stable},m=>{m.extra=1},m=>{m.type='other'},m=>{m.client.redirect_uris.push(stable+'/oauth/callback')},m=>{m.client.client_secret='x'},
   m=>{m.client.client_id=stable+'/oauth/client-metadata.json'},m=>{m.client.scope+=' other'}])changed(change,/other fields/);
 changed(m=>{m.client.client_name=' '},/no name/);changed(m=>{m.openid={keys:[],clients:[]}},/two keys/);
 if(JSON.parse(model).openid)for(const change of [o=>{o.keys[0].kid='issuer-'+sha('x')},o=>{o.keys[1].alg='none'},o=>{o.keys[1].d='private'},o=>{o.jwksPath='/other.json'},o=>{o.extra=1},o=>{o.clients[0].secret='x'}])
   changed(m=>change(m.openid),/other fields/);
 if(JSON.parse(model).openid){changed(m=>{m.openid.clients.push(m.openid.clients[0])},/repeated/);changed(m=>{m.openid.clients[0].redirect_uri='http://relying.example/'},assert.AssertionError);changed(m=>{m.openid.clients=[]},/two keys and a client/);}
 for(const value of [undefined,'',7])assert.throws(()=>readOriginModel(model,value),/No reviewed origin model/);
 for(const value of ['kept-audience',null,{},[7],['other'],['modeled-replay','kept-audience'],['modeled-replay','modeled-replay']])refuse((f,p)=>{p.changes=value},/Unknown origin change|once, in order/);
 if(!JSON.parse(model).openid?.jwksPath)refuse((f,p)=>{p.changes=['separate-issuer']},/own key path/);
 {const {drivers}=JSON.parse(JSON.parse(base).assets['/artifacts/prism-runtime-library.json'].bodyText);keepAudience(drivers);
  assert.throws(()=>keepAudience(drivers),/already present/);refused++;}

 // The model decides these places, so an edit may not. Each is checked before
 // anything is built.
 const at=readOriginModel(model,pins.modelSha256),before=sourceOf(JSON.parse(base)),edited=change=>{const s=structuredClone(before);change(s);return s};
 checkOriginEdits(before,before,[title],at);
 for(const service of originRules){assert.throws(()=>checkOriginEdits(before,edited(s=>{s.runtime.services[service].output={}}),[],at),/changes the origin rule/);refused++}
 for(const change of [s=>{s.runtime.interop.audience=origin},s=>{s.runtime.issuer.discovery.issuer=origin},s=>{s.models['/artifacts/oauth-protocol-model.json'].jwks.keys.pop()}]){
   assert.throws(()=>checkOriginEdits(before,edited(change),[],at),assert.AssertionError);refused++}
 for(const text of [stable,origin]){assert.throws(()=>verifyOriginDistribution(base,model,pins.modelSha256,[{...title,value:text}],{bundle:sha('x'),kernel:kernelSha256}),assert.AssertionError);refused++}
 // Every place is counted, so a missing or an added address is refused.
 for(const change of [s=>{s.runtime.services['oauth.authorize'].note=stable},s=>{s.runtime.services['ingress.client'].output={}},s=>{s.runtime.interop.audience=origin},
   s=>{s.models['/artifacts/oauth-protocol-model.json'].protectedResourceMetadata.resource=origin}]){assert.throws(()=>originSource(edited(change),{model:at,changes}),/Unexpected address|strictly equal/);refused++}
 {const after=originSource(before,{model:at,changes}),{assets}=JSON.parse(base);assets['/artifacts/edge-translator-shim.js'].bodyText+=JSON.stringify(before.runtime.interop);
  assert.throws(()=>originAssets(assets,before,after),/policy in the translator/);refused++;}
 // The origin image itself is not a base, and neither is another image.
 for(const bytes of [image,Buffer.from('{}')]){assert.throws(()=>verifyOriginDistribution(bytes,model,pins.modelSha256,[],{bundle:pins.imageSha256,kernel:kernelSha256}),/no reviewed base/);refused++}
 report.refused=refused;
}
assert.deepEqual(changes,layout,'The image has another layout than #35 builds for this model');
// The operator states the changes. Any other statement gives other bytes.
for(const name of originChanges)if(run('toggle-'+name)){
 const other=changes.includes(name)?changes.filter(x=>x!==name):[...changes,name].sort(),p={...pins,changes:other};
 const reason=/Independent distribution differs|Edited kernel hash mismatch|A separate issuer needs its own key path/;
 assert.throws(()=>verifyOriginInstallation(files,p),reason,name);report.layouts=(report.layouts??0)+1;
}
if(run('audience')&&changes.includes('kept-audience'))report.audience=await checkAudience();
if(run('altered')){
 // A changed image fails even when the operator pins it by mistake.
 const altered=structuredClone(installed);altered.assets['/oauth/client-metadata.json'].bodyText=altered.assets['/oauth/client-metadata.json'].bodyText.replace('uor:read ','');
 const raw=Buffer.from(JSON.stringify(altered)),again=pack(originRequest(raw,readOriginModel(model,pins.modelSha256),pins.modelSha256,recovery)),proof=receiptFor(again);
 assert.throws(()=>verifyOriginInstallation({...files,image:raw,request:again,receipt:proof},{...pins,imageSha256:sha(raw),requestSha256:sha(again),receiptSha256:sha(proof)}),/Independent distribution differs/);
 report.altered='refused';
}
if(run('command')){
 // The operator's command reads the same files. It fails for another base, and
 // when the pins file does not state the changes that the image includes.
 const dir=mkdtempSync(join(tmpdir(),'prism-origin-'));
 try{
   const kept=(name,bytes)=>{writeFileSync(join(dir,name),bytes,{mode:0o600});return join(dir,name)};
   const paths=[modelFile,kept('request',request),kept('receipt',receipt)],{changes:_,...unstated}=pins;
   const plain=kept('unstated',JSON.stringify(unstated)),full=changes.length?kept('pins',JSON.stringify({...unstated,changes})):plain;
   const commandWith=(stated,from,...rest)=>promisify(execFile)(process.execPath,['--max-old-space-size=2600','verifier/origin-installation.mjs',imageFile,from,...paths,stated,...rest],{encoding:'utf8'});
   const command=(from,...rest)=>commandWith(full,from,...rest);
   const [passed,...failed]=await Promise.allSettled([command(baseFile),command(kept('base',Buffer.concat([base,Buffer.from(' ')]))),command(baseFile,'--unknown'),...changes.length?[commandWith(plain,baseFile)]:[]]);
   assert.equal(passed.status,'fulfilled',passed.reason?.stderr);
   const {bundle,origin:served,receiptSha256}=JSON.parse(passed.value.stdout);
   assert.deepEqual([bundle,served,receiptSha256],[pins.imageSha256,origin,pins.receiptSha256]);
   for(const [i,reason] of [/no reviewed base/,/Usage/,...changes.length?[/Edited kernel hash mismatch/]:[]].entries()){assert.equal(failed[i].status,'rejected');assert.match(failed[i].reason.stderr,reason);}
   report.command='passed';
 }finally{rmSync(dir,{recursive:true,force:true})}
}
console.log(JSON.stringify(report,null,1));
// Run the served program's own functions with stand-in controls. An account
// reply that arrives late must keep an unsaved choice, for the same key only.
async function checkAudience(){
 const {default:vm}=await import('node:vm'),code=installed.assets['/manager-app.js'].bodyText;
 const cut=(from,to)=>{const i=code.indexOf(from),j=code.indexOf(to,i);assert.ok(i>=0&&j>i&&code.indexOf(from,i+1)<0,'Unexpected program near '+from);return code.slice(i,j)};
 const controls={'onb-visibility-select':{id:'onb-visibility-select',value:'everyone'},'prof-visibility-select':{id:'prof-visibility-select',value:'everyone'},other:{id:'other',value:''}};
 let key='first',listen,recorded=0;
 const state={profile:{visibility:'everyone',orgs:[],contacts:[]}},context=vm.createContext({WeakMap,state,privateIdentity:()=>key,el:id=>controls[id],document:{addEventListener:(name,run)=>{assert.equal(name,'change');listen=run}},recordAccountAction:()=>{recorded++}});
 vm.runInContext(cut('const pendingAudience=new WeakMap();','function renderOnboardingWizard(){')+
   'function onboarding(){'+cut("if(el('onb-visibility-select'))restoreAudience",'for(const[bid,iss]of')+'}'+
   'function profile(){'+cut("for(const[id,k,fb]of[['prof-name-input'",'for(const[cid,arr]of')+'}'+
   'function saved(b,upd){'+cut('if(b.profile){state.profile.visibility=','accountProgressReceipt(c,upd);')+'}',context);
 let cases=0;
 for(const [id,render] of [['onb-visibility-select','onboarding'],['prof-visibility-select','profile']]){
   const control=controls[id],show=()=>vm.runInContext(render+'()',context),choose=value=>{control.value=value;listen({target:control})};
   const expect=(value,why)=>{show();assert.equal(control.value,value,id+' '+why);cases++};
   key='first';state.profile.visibility='everyone';expect('everyone','starts from the account');
   state.profile.visibility='members';expect('members','follows the account without a choice');
   choose('private');expect('private','keeps an unsaved choice');state.profile.visibility='everyone';expect('private','keeps it after a late reply');
   vm.runInContext('saved({},{})',context);expect('private','keeps it after another update');
   vm.runInContext("saved({profile:{}},{account:{profile:{visibility:'private'}}})",context);assert.equal(state.profile.visibility,'private');expect('private','shows the saved value');
   state.profile.visibility='members';expect('members','follows the account after saving');
   choose('private');key='second';expect('members','drops the choice of another key');
   choose('private');key=undefined;expect('members','drops the choice after sign-out');
   listen({target:controls.other});
 }
 assert.equal(recorded,2);return cases;
}
