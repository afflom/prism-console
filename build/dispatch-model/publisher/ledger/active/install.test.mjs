// node publisher/ledger/active/install.test.mjs BUILD
// Offline immutable release replay, no real accounts, no TCP listener.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {existsSync,mkdtempSync,readFileSync,renameSync,rmSync,statSync,writeFileSync} from 'node:fs';
import {request} from 'node:http';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {sha} from '../account-bootstrap-test-log.mjs';
import {loggedRelease} from './participant.test.mjs';
import {issuerPackage} from './issuer-package.mjs';

function get(socketPath,host='prism.uor.foundation'){
 return new Promise((resolve,reject)=>{
   const req=request({socketPath,path:'/mcp-snapshot.json',headers:{host},agent:false},res=>{
     const parts=[];
     res.on('data',part=>parts.push(part));
     res.on('error',reject);
     res.on('end',()=>resolve({status:res.statusCode,bytes:Buffer.concat(parts)}));
   });
   req.on('error',reject);
   req.end();
 });
}

test('1.52.1 private socket installer preserves the approved layout and issuer watermark across restart',async t=>{
 const build=process.argv[2];
 assert.ok(build&&process.argv.length===3,'Expected BUILD');
 assert.equal(loggedRelease(t,build),234);
 const raw=readFileSync(join(build,'independent-review/final-bundle.json'));
 const home=mkdtempSync(join(tmpdir(),'prism-issuer-'));
 const out=join(home,'package'),root=join(home,'state'),socketPath=join(home,'issuer.sock');
 let service;
 t.after(async()=>{try{await service?.close()}finally{rmSync(home,{recursive:true,force:true})}});
 assert.throws(()=>issuerPackage(raw.subarray(1),out));
 assert.ok(!existsSync(out));
 const digest=issuerPackage(raw,out);
 const sums=readFileSync(join(out,'SHA256SUMS'));
 assert.equal(sha(sums),digest);
 for(const line of sums.toString().trim().split('\n')){
   const [hash,path]=line.split('  ');
   const file=join(out,path);
   assert.equal(sha(readFileSync(file)),hash);
   assert.equal(statSync(file).mode&0o777,0o600);
 }
 assert.throws(()=>issuerPackage(raw,out),{code:'EEXIST'});
 const entry=join(out,'ledger/active/install.mjs');
 const pin=execFileSync(process.execPath,[entry,'commission',root],{
   encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
 assert.match(pin,/^[a-f0-9]{64}$/);
 const {commissionIssuer,startIssuer}=await import(pathToFileURL(entry).href);
 await assert.rejects(commissionIssuer(root));
 const {assets}=JSON.parse(raw);
 const {authorityKappa}=JSON.parse(assets['/uor-signature.json'].bodyText).certificate;
 const publisher='uor://uor.foundation';
 // An empty, disposable fixture exercises the transport without creating
 // any enrollment. Identity and authenticated OAuth are tested separately.
 const doc={type:'prism.publisher.directory.v1',publisher,issuedCertificates:[]};
 let approved=true,sequence=1;
 const readDirectory={current:()=>({publisher,authorityKappa,revision:sha('fixture'),
   bindingHead:'blake3:'+sha('binding'),logIndex:12,grantContinuity:'prior-authorizations-excluded',
   receipt:{databaseId:sha('temporary'),sequence,digest:sha('revision '+sequence)},
   directorySha256:sha(JSON.stringify(doc))}),readDirectory:()=>doc};
 const config={root,pin,readDirectory,socketPath,isCurrent:id=>approved&&id===pin};
 await assert.rejects(startIssuer({...config,readDirectory:undefined}));
 await assert.rejects(startIssuer({...config,pin:sha('other')}));
 await assert.rejects(startIssuer({...config,isCurrent:()=>false}));
 assert.ok(!existsSync(socketPath));
 service=await startIssuer(config);
 assert.equal(service.origin,'https://prism.uor.foundation');
 assert.ok(statSync(socketPath).isSocket());
 await assert.rejects(startIssuer(config));
 assert.equal((await get(socketPath,'example.invalid')).status,421);
 async function snapshot(){
   const {status,bytes}=await get(socketPath);
   assert.equal(status,200);
   assert.equal(sha(bytes),sha(assets['/mcp-snapshot.json'].bodyText));
   assert.equal(JSON.parse(bytes).workspace.version,'1.52.1');
 }
 await snapshot();
 sequence++;
 await snapshot();
 approved=false;
 assert.equal((await get(socketPath)).status,503);
 approved=true;
 assert.equal((await get(socketPath)).status,503);
 await Promise.all([service.close(),service.close()]);
 assert.equal(existsSync(socketPath),false);
 sequence--;
 await assert.rejects(startIssuer(config));
 sequence++;
 service=await startIssuer(config);
 await snapshot();
 const file=join(root,'layout.json'),body=readFileSync(file);
 writeFileSync(file+'.new',body,{mode:0o600,flag:'wx'});
 renameSync(file+'.new',file);
 assert.equal((await get(socketPath)).status,503);
 await service.close();
 const database=join(root,'0.sqlite');
 renameSync(database,database+'.moved');
 await assert.rejects(startIssuer(config));
 assert.equal(existsSync(database),false);
 assert.equal(existsSync(socketPath),false);
 t.diagnostic('Verified package checksum index '+digest);
});
