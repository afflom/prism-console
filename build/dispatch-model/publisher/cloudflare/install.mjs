import {readFileSync,writeFileSync,mkdtempSync,rmSync,chmodSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createInterface} from 'node:readline/promises';
import {appoint,checkFirstInstall} from './founder.mjs';
import assert from 'node:assert/strict';
const base=dirname(fileURLToPath(import.meta.url)),modules=join(base,'worker');
const read=file=>readFileSync(file,'utf8');
const sha=value=>createHash('sha256').update(value).digest('hex');
const args=process.argv.slice(2);
const apply=args[0]==='--deploy';
if(apply)args.shift();
const [name,source]=args;
if(!/^[a-z0-9][a-z0-9-]{0,61}$/.test(name??'')||args.length!==2)throw Error('Use node install.mjs [--deploy] WORKER_NAME (--founder | --existing | PRIVATE_JSON)');
const generated=read(join(modules,'shim52.mjs'));
assert.equal(sha(generated),'0f0e8e4b579468132283e5375f4f0c30f6ba217b05462164c3adb23776b9013e');
const {publisherHost}=await import('./worker/shim52.mjs');
const {readDirectory,PRIVATE_DIRECTORY}=publisherHost(null);
const founder=source==='--founder';
const cli=['--yes','wrangler@4.177.0'];
const target=['--config','dry-run.json','--name',name];
const options={cwd:modules,env:{...process.env,WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true'}};
function metadata(args){
 const r=spawnSync('npx',[...cli,...args,...target,'--json'],{...options,encoding:'utf8',stdio:['ignore','pipe','pipe']});
 try{if(r.status===0)return JSON.parse(r.stdout)}catch{}
 throw Error('Unable to verify the current Worker. Check Wrangler login, account and Worker name. No upload attempted.');
}
let appointment,previous;
if(founder){
 if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Use --founder in an interactive terminal.');
 if(apply)previous=checkFirstInstall(metadata);
 const prompt=createInterface({input:process.stdin,output:process.stdout});
 try{appointment=await appoint({PRIVATE_DIRECTORY,readDirectory},name,apply,q=>prompt.question(q))}
 finally{prompt.close()}
}
const temp=mkdtempSync(join(tmpdir(),'prism-worker-check-'));
chmodSync(temp,0o700);
try {
 const secretArgs=[];
 if(source!=='--existing'){
   let directory;
   try{
     const doc=appointment??JSON.parse(read(resolve(source)));
     if(doc.type!==PRIVATE_DIRECTORY.type||doc.publisher!==PRIVATE_DIRECTORY.publisher||!Array.isArray(doc.issuedCertificates))throw Error();
     const certs=readDirectory(doc).issuedCertificates;
     if(!certs.some(({certificate:c})=>c.issuer===PRIVATE_DIRECTORY.publisher&&c.role==='maintainer'&&!c.revoked))throw Error();
     for(const {certificate:c} of doc.issuedCertificates){
       if(!Object.keys(c).every(k=>['subject','issuer','publicKey','role','revoked','attestedClaims'].includes(k))||
          Object.keys(c.publicKey).some(k=>k!=='raw')||
          c.attestedClaims?.some(x=>Object.keys(x).some(k=>!['issuer','subject'].includes(k))))throw Error();
     }
     if(Object.keys(doc).length!==3||doc.issuedCertificates.some(x=>Object.keys(x).length!==1))throw Error();
     directory=JSON.stringify(doc);
   }catch{throw Error('Private Foundation directory input failed validation. No upload attempted.')}
   const seedFile=join(temp,'one-time.json');
   writeFileSync(seedFile,JSON.stringify({PRISM_DIRECTORY_SEED:directory}),{mode:0o600,flag:'wx'});
   secretArgs.push('--secrets-file',seedFile);
 }
 const command=[...cli,'deploy',...target,'--keep-vars',...secretArgs];
 const run=extra=>{
   const r=spawnSync('npx',[...command,...extra],{...options,stdio:'inherit'});
   if(r.status!==0)throw Error('Wrangler command failed');
 };
 const out=join(temp,'out');
 run(['--dry-run','--outdir',out]);
 for(const f of ['worker.mjs','shim52.mjs'])assert.equal(sha(read(join(out,f))),sha(read(join(modules,f))));
 console.log('Both upload modules verified. No bundling changes.');
 if(apply){
   if(founder&&checkFirstInstall(metadata)!==previous)throw Error('Deployment changed. No upload attempted.');
   run([]);
   await import('./verify-live.mjs');
 }
 else console.log('Dry run only. No deployment requested.');
}finally{rmSync(temp,{recursive:true,force:true})}
