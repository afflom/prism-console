// Give legacy probes their own working directory. No replacements of files
// or pins in the release workspace, even on a failed probe.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync,execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {assembleComponent} from '../verifier/component.mjs';
const args=process.argv.slice(2);
const measurement=args[0]==='--measurement';
if(measurement)args.shift();
const workspace=args[0]==='--workspace';
let originPaths,baseBytes,workspaceReview,candidateBytes;
if(workspace){
 const [,basePath,candidatePath]=args.splice(0,3);
 assert.ok(basePath&&candidatePath,'Usage: --workspace REVIEWED_BASE CANDIDATE [--edits REVIEWED_EDITS] [suites...]');
 baseBytes=fs.readFileSync(basePath);
 candidateBytes=fs.readFileSync(candidatePath);
 const {readReviewedEdits,reviewWorkspaceObservation}=await import('../verifier/workspace-observation.mjs');
 if(args[0]==='--origin'){
   args.shift();
   originPaths=args.splice(0,5).map(p=>path.resolve(p));
   const {readOriginArguments,trustOriginInstallation}=await import('../verifier/origin-installation.mjs');
   trustOriginInstallation(...readOriginArguments(originPaths));
 }
 const operations=readReviewedEdits(args);
 workspaceReview=reviewWorkspaceObservation(baseBytes,fs.readFileSync('build/factor-seed.json'),operations,candidateBytes);
}
const receipts=args.includes('--testnet-receipts');
const records=measurement||workspace||receipts||args.includes('--standards-records');
const parentSeed=receipts?'range-operators-seed':'testnet-console-seed';
const trial=measurement?'measurement':workspace?'workspace':receipts?'testnet-receipts':records?'standards-records':args.includes('--replay')?'replay':'factor';
const {reviewedChild,bootstrap,image,scoped}=workspaceReview??await import('./'+trial+'-inputs.mjs');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const root=process.cwd(),out=path.resolve('build/'+(measurement&&scoped?image:trial)+'-probes',...(workspace?[reviewedChild]:[]));
const distribution=measurement?image:trial+(records?'-seed':'-child');
const raw=candidateBytes??fs.readFileSync('build/'+distribution+'.json');
assert.equal(sha(raw),reviewedChild);
if(!records)assert.equal(sha(fs.readFileSync('build/'+trial+'-seed.json')),bootstrap);
const doc=JSON.parse(raw),asset=n=>JSON.parse(doc.assets['/artifacts/prism-'+n+'.json'].bodyText);
const component=assembleComponent(asset('runtime-library').kernel,asset('workspace-source'),Buffer.from(doc.wasmBase64,'base64'));
if(!records)assert.equal(sha(component),JSON.parse(fs.readFileSync('build/'+trial+'-inspection.json')).built.componentSha256);
const dir=fs.mkdtempSync(path.resolve('build/.'+trial+'-probe-')),local=path.join(dir,'build');
const suites={enrollment:[],creation:[],machine:['--factor'],pipelines:[],'machine-routes':['--factor'],'capability-replay':[],admission:[],issuer:[],'flow-journey':['--factor'],account:['--factor'],studio:[],cache:['--factor'],personal:['--factor'],offline:[],grants:[],handoff:[],browser:['--probes','--diagnostics'],navigation:['--factor'],onboarding:['--factor','--passkey'],transactions:[],'factor-observe':[]};
if(trial==='replay'||records){
 for(const args of Object.values(suites))if(args[0]==='--factor')args[0]='--'+trial;
 suites['factor-observe']=['--'+trial];
}
const sdkMeasurement=measurement&&image==='declared-successor';
if(sdkMeasurement){
 suites['successor-peer']=['--measurement','--passkey','--modeled-peer'];
 suites.onboarding.push('--passkey-only');
}
if(workspace){
 if(originPaths){
   suites['passkey-observation']=['--workspace','--passkey','--passkey-only'];
   suites['stage-observation']=[];
 }
 suites['onboarding-progress']=['--workspace','--progress'];
 suites['testnet-registry']=['--workspace','--runtime'];
 suites['rebind-admission']=['--workspace'];
 suites['capability-replay']=['--workspace'];
}
const selected=args.filter(v=>v!=='--replay'&&v!=='--standards-records'&&v!=='--testnet-receipts');
if(records&&!selected.length)selected.push('issuer','navigation','onboarding','transactions','factor-observe');
const failed=[];
try{
 fs.mkdirSync(out,{recursive:true});
 if(workspace)fs.chmodSync(out,0o700);
 fs.mkdirSync(local);
 fs.cpSync('tests',path.join(dir,'tests'),{recursive:true});
 for(const name of ['verifier','bootstrap','package.json','package-lock.json'])fs.cpSync(path.join(root,name),path.join(dir,name),{recursive:true});
 if(originPaths||sdkMeasurement){
   fs.mkdirSync(path.join(dir,'publisher'));
   fs.copyFileSync('publisher/storage.mjs',path.join(dir,'publisher/storage.mjs'));
 }
 fs.writeFileSync(path.join(local,'bundle.json'),raw);
 for(const name of ['factor-seed',...(records&&!measurement&&!workspace?[parentSeed]:[]),...(trial==='replay'?['replay-seed']:[])])
   fs.copyFileSync('build/'+name+'.json',path.join(local,name+'.json'));
 if(workspace){
   const basePath=path.join(local,'workspace-base.json');
   if(workspaceReview.baseSha256===reviewedChild)fs.linkSync(path.join(local,'bundle.json'),basePath);
   else fs.writeFileSync(basePath,baseBytes);
   fs.writeFileSync(path.join(local,'workspace-review.json'),JSON.stringify(workspaceReview,null,2)+'\n',{mode:0o600});
 }
 fs.writeFileSync(path.join(local,'machine.wasm'),component);
 if(!records)fs.copyFileSync('build/'+trial+'-inspection.json',path.join(local,'independent-report.json'));
 if(!selected.length||selected.includes('machine-routes')){
   const captures=fs.readFileSync('../queries-v103-dev/build/live-transition.json');
   assert.equal(sha(captures),'0d1feed0de463ae49e68dad4518291790f8271ce4530e8f12e9c8da1b4f76d59');
   fs.writeFileSync(path.join(local,'live-transition.json'),captures);
 }
 const prerequisites={issuer:'issuer-report',navigation:'navigation-report',onboarding:'passkey-report',transactions:'stage-envelope'};
 if(selected.includes('factor-observe'))for(const [suite,name] of Object.entries(prerequisites)){
   if(selected.includes(suite))continue;
   const p=path.join(out,name+'.json');
   if(fs.existsSync(p)&&JSON.parse(fs.readFileSync(p)).bundleSha256===reviewedChild)fs.copyFileSync(p,path.join(local,name+'.json'));
 }
 if(sdkMeasurement&&selected.includes('onboarding'))selected.splice(selected.indexOf('onboarding'),0,'successor-peer');
 for(const name of selected.length?selected:Object.keys(suites)){
   assert.ok(Object.hasOwn(suites,name));
   if(name==='factor-observe')execFileSync('cp',['-al','node_modules',path.join(dir,'node_modules')]);
   console.log(name);
   const log=fs.openSync(path.join(out,name+'.log'),'w',0o600);
   try{
     const test=['account','onboarding-progress','passkey-observation','successor-peer'].includes(name)?'onboarding':name;
     const files=originPaths&&name==='factor-observe'?['--origin',...originPaths]:[];
     const run=spawnSync(process.execPath,['--max-old-space-size=2500','--expose-gc','tests/'+test+'.mjs',...suites[name],...files],{cwd:dir,stdio:['ignore',log,log]});
     if(!measurement&&records&&name==='factor-observe'&&run.status===0){
       const archive=path.join(out,'verification-inputs.tar.gz');
       execFileSync('tar',['--sort=name','--mtime=@0','--owner=0','--group=0','--numeric-owner',
         '-czf',archive,'-C',dir,...(originPaths?['publisher']:[]),'verifier','bootstrap','tests','package.json','package-lock.json']);
     }
     if(run.status!==0){
       console.log('Failed',name,run.status,run.signal);failed.push(name);
       if(trial==='replay'||records)break;
     }
   }finally{fs.closeSync(log)}
   for(const f of fs.readdirSync(local)){
     if(!f.endsWith('.json')||['bundle.json','workspace-base.json','factor-seed.json','replay-seed.json',parentSeed+'.json','live-transition.json','independent-report.json'].includes(f))continue;
     fs.copyFileSync(path.join(local,f),path.join(out,f));
   }
 }
}finally{
 fs.rmSync(dir,{recursive:true,force:true});
}
assert.deepEqual(failed,[]);
