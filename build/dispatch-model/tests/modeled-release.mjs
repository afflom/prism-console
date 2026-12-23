// Run from dispatch-model. Uses disposable #35 keys and no hosted connections.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync} from 'node:crypto';
import {writeFileSync,readFileSync,mkdirSync} from 'node:fs';
import {createServer as createHttpsServer} from 'node:https';
import {once} from 'node:events';
import {join} from 'node:path';
import {execFile as execFileCb,execFileSync} from 'node:child_process';
import {promisify} from 'node:util';
import {edits} from './handoff-edits.mjs';
import {modeledRelease} from '../verifier/modeled-release.mjs';
const execFile=promisify(execFileCb);
const args=process.argv.slice(2).filter(a=>a!=='--stage');
const runStage=process.argv.includes('--stage');
const [bridge,reviewRoot]=args;
const {withDisposableWorkspace}=await import(join(bridge,'tests/disposable-workspace.mjs'));
const {openStorage}=await import(join(bridge,'publisher/storage.mjs'));
const {loadHost,boot}=await import(join(reviewRoot,'tests/runtime.mjs'));
const sha=x=>createHash('sha256').update(x).digest('hex');
await withDisposableWorkspace(async slot=>{
 const {workspace,image,modelPath:model,authorizationKey,packageDirectory,pins}=slot;
 const file=(name,value)=>{
  const path=join(workspace,name);
  writeFileSync(path,JSON.stringify(value),{mode:0o600,flag:'wx'});
  return path;
 };
 const installed=JSON.parse(image);
 const host=await loadHost(installed.assets['/artifacts/edge-translator-shim.js'].bodyText);
 const decoded=await host.decodeKernelBundle(installed,null,installed.manifest.sha256,0,new Set(),'fixture');
 const send=await boot(host,decoded.wasmBytes,new Map(decoded.assets));
 const reply=await send({action:'rebuild_workspace',context:{view:'bundle',edits,expectedSource:installed.manifest.sourceBlake3}});
 assert.ok(!reply.isError);
 const candidate=file('child.json',reply.structuredContent.bundle),candidateSha256=sha(readFileSync(candidate));
 const account=name=>({subject:'uor://'+name,jwk:generateKeyPairSync('ed25519').privateKey.export({format:'jwk'})});
 const author=account('one'),other=account('two');
 const config={bridge,reviewRoot,model,authorizationKey,packageDirectory,pins,candidate,candidateSha256,
   changes:['kept-audience','modeled-replay','separate-issuer'],
   base:join(bridge,'build/publisher-studio-ownership.json'),installation:join(slot.exportDirectory,'installation.json'),
   identities:file('private.json',{author,other})};
 const data=JSON.parse(readFileSync(config.installation));
 const bad=change=>assert.rejects(modeledRelease({...config,...change},edits));
 for(const field of Object.keys(pins))await bad({pins:{...pins,[field]:field==='origin'?'https://elsewhere.test':sha('wrong')}});
 await bad({installation:file('changed.json',{...data,recovery:{...data.recovery,restarted:{}}})});
 await bad({installation:file('unsigned.json',{...data,signature:''})});
 await bad({candidateSha256:sha('other')});
 await bad({candidate:join(packageDirectory,'publisher-testnet.json'),candidateSha256:pins.imageSha256});
 await bad({changes:[]});
 await bad({changes:['kept-audience','modeled-replay']});
 const configFile=file('config.json',config);
 const {stdout:output}=await execFile(process.execPath,['--max-old-space-size=3200','tests/release-handoff-network.mjs','--modeled','--config',configFile,'--dry-run'],{encoding:'utf8',maxBuffer:1<<24});
 assert.ok(!output.includes('uor://one')&&!output.includes('"d":'));
 const plan=JSON.parse(output);
 assert.deepEqual(plan.installation,{...pins,receiptSha256:slot.installed.receiptSha256,recoveryReportSha256:slot.installed.recoveryReportSha256});
 assert.equal(plan.candidate.bundleSha256,candidateSha256);
 console.log('Verified modeled installation and candidate',candidateSha256,'with ten refusals');
 if(!runStage)return;

 // Reopen the disposable workspace with the author's maintainer certificate
 // so the full multipart upload, console hold, signed staging and comparison
 // execute against the real dd10b701 slot and SQLite ledger.
 const nextDirectory={
   type:'prism.publisher.directory.v1',
   publisher:'uor://uor.foundation',
   issuedCertificates:[{
     certificate:{
       issuer:'uor://uor.foundation',
       role:'maintainer',
       revoked:false,
       subject:author.subject,
       publicKey:{raw:author.jwk.x}
     }
   }]
 };
 await slot.gateway.reopen(nextDirectory,slot.gateway.nextSequence);

 // Serve the isolated workspace over real TLS HTTPS on 127.0.0.1 with a
 // disposable CA, refusing an unrelated CA before any ledger write.
 const tlsDir=join(workspace,'tls');
 mkdirSync(tlsDir,{mode:0o700});
 const openssl=(...o)=>execFileSync('openssl',o,{cwd:tlsDir,stdio:'pipe'});
 for(const name of ['operator','other']){
   openssl('req','-x509','-newkey','rsa:2048','-nodes','-keyout',name+'.key','-out',name+'.pem',
     '-days','1','-subj','/CN='+name,'-addext','basicConstraints=critical,CA:TRUE');
 }
 openssl('req','-newkey','rsa:2048','-nodes','-keyout','server.key','-out','server.csr','-subj','/CN=127.0.0.1');
 writeFileSync(join(tlsDir,'extensions'),'subjectAltName=IP:127.0.0.1\nbasicConstraints=CA:FALSE\n');
 openssl('x509','-req','-in','server.csr','-CA','operator.pem','-CAkey','operator.key','-CAcreateserial',
   '-out','server.pem','-days','1','-extfile','extensions');
 let httpsFailed;
 const httpsServer=createHttpsServer({key:readFileSync(join(tlsDir,'server.key')),cert:readFileSync(join(tlsDir,'server.pem'))},async(req,res)=>{
   try{
     assert.equal(req.headers.host,'127.0.0.1:'+httpsServer.address().port);
     const headers=new Headers(req.headers);
     for(const key of ['host','connection','content-length'])headers.delete(key);
     const chunks=[];for await(const c of req)chunks.push(c);
     const reply=await slot.fetch(new Request(slot.model.origin+req.url,{method:req.method,headers,
       body:chunks.length?Buffer.concat(chunks):undefined}));
     res.writeHead(reply.status,Object.fromEntries(reply.headers));
     res.end(Buffer.from(await reply.arrayBuffer()));
   }catch(e){httpsFailed=e;res.writeHead(500);res.end()}
 });
 httpsServer.keepAliveTimeout=120000;
 httpsServer.listen(0,'127.0.0.1');
 await once(httpsServer,'listening');
 const httpsOrigin='https://127.0.0.1:'+httpsServer.address().port;
 const operatorEnv={...process.env,NODE_EXTRA_CA_CERTS:join(tlsDir,'operator.pem')};
 const untrustedEnv={...process.env,NODE_EXTRA_CA_CERTS:join(tlsDir,'other.pem')};
 try{
   // Untrusted CA must fail before staging anything.
   const badCaStaged=join(workspace,'staged-bad-ca.json');
   await assert.rejects(()=>execFile(process.execPath,[
     '--max-old-space-size=3200','tests/release-handoff-network.mjs',
     '--modeled','--config',configFile,'--rehearsal-loopback',httpsOrigin,'--stage',badCaStaged
   ],{encoding:'utf8',maxBuffer:1<<24,env:untrustedEnv}),/UNABLE_TO_VERIFY_LEAF_SIGNATURE|UNABLE_TO_GET_ISSUER_CERT_LOCALLY|fetch failed/);
   assert.deepEqual(JSON.parse(readFileSync(badCaStaged,'utf8')).rows,[]);

   const stagedPath=join(workspace,'staged.json');
   const {stdout:stageOut}=await execFile(process.execPath,[
     '--max-old-space-size=3200','tests/release-handoff-network.mjs',
     '--modeled','--config',configFile,'--rehearsal-loopback',httpsOrigin,'--stage',stagedPath
   ],{encoding:'utf8',maxBuffer:1<<24,env:operatorEnv});
   console.log(stageOut.trim());
   const staged=JSON.parse(readFileSync(stagedPath,'utf8'));
   assert.equal(staged.scope,'local-rehearsal');
   assert.ok(staged.rows.length<=1024,'Expected <= 1024 staged records for single export read');

   // Export directly from the workspace SQLite ledger via #35 openStorage.
   const db=await openStorage(join(workspace,'ledger.sqlite'),pins.ledgerSha256);
   let entries;
   try{
     const res=await db.service.fetch(new Request('https://ledger.invalid/api/v1/log/entries/retrieve',{
       method:'POST',
       headers:{'content-type':'application/json','x-prism-ledger':pins.ledgerSha256},
       body:JSON.stringify({entryUUIDs:staged.rows.map(r=>r.artifactUuid)})
     }));
     assert.equal(res.status,200);
     entries=await res.json();
   }finally{await db.close()}
   const exported={type:'prism.testnet.ledger-export.v1',ledgerSha256:pins.ledgerSha256,entries};
   const exportPath=file('export.json',exported);

   const {stdout:compareOut}=await execFile(process.execPath,[
     '--max-old-space-size=3200','tests/release-handoff-network.mjs',
     '--modeled','--config',configFile,'--rehearsal-loopback',httpsOrigin,'--compare',stagedPath,'--records',exportPath
   ],{encoding:'utf8',maxBuffer:1<<24,env:operatorEnv});
   assert.ok(!/Bearer |"d":|signatureBase64/.test(compareOut),'Compare output holds a credential');
   const report=JSON.parse(compareOut);
   assert.equal(report.scope,'local-rehearsal');
   assert.equal(report.outcome,'incomplete-evidence');
   assert.equal(report.releaseReady,false);
   assert.equal(report.recovery.bundleSha256,candidateSha256);
   assert.equal(report.staging.comparison.heads,1);
   assert.equal(report.staging.comparison.receipts,report.staging.comparison.parts+1);
   assert.equal(report.staging.proposalRows,report.staging.comparison.receipts);
   assert.equal(report.staging.comparison.complete,false);
   assert.ok(report.staging.closure,'Expected actual closure failure message');
   assert.equal(report.staging.inventoryOrder,undefined);

   // Tampered-export / tampered-state refusals via real --compare CLI.
   const entryAt=(doc,i)=>Object.values(doc.entries[i])[0];
   const refusals=[];
   const expectCompareRefuse=async(name,stateFile,recordsFile)=>{
     await assert.rejects(()=>execFile(process.execPath,[
       '--max-old-space-size=3200','tests/release-handoff-network.mjs',
       '--modeled','--config',configFile,'--rehearsal-loopback',httpsOrigin,'--compare',stateFile,'--records',recordsFile
     ],{encoding:'utf8',maxBuffer:1<<24,env:operatorEnv}),undefined,name+' should have been refused');
     refusals.push(name);
   };
   const missing=structuredClone(exported);missing.entries.splice(3,1);
   await expectCompareRefuse('missing entry',stagedPath,file('exp-missing.json',missing));
   const alteredAtt=structuredClone(exported);entryAt(alteredAtt,3).attestation.data=entryAt(alteredAtt,4).attestation.data;
   await expectCompareRefuse('altered attestation',stagedPath,file('exp-att.json',alteredAtt));
   await expectCompareRefuse('wrong ledgerSha256',stagedPath,file('exp-ledger.json',{...exported,ledgerSha256:sha('other')}));
   const swapped=structuredClone(exported);{const [a,b]=[entryAt(swapped,3),entryAt(swapped,4)];const body=a.body;a.body=b.body;b.body=body;}
   await expectCompareRefuse('swapped entries',stagedPath,file('exp-swap.json',swapped));
   const wrongInst=structuredClone(staged);wrongInst.installation.receiptSha256=sha('other');
   await expectCompareRefuse('wrong installation receiptSha256',file('staged-wrong.json',wrongInst),exportPath);
   if(httpsFailed)throw httpsFailed;

   console.log(JSON.stringify({
     scope:report.scope,
     outcome:report.outcome,
     releaseReady:report.releaseReady,
     tls:true,
     untrustedCaRefused:true,
     changes:config.changes,
     candidateSha256,
     uploadParts:report.upload.parts,
     responses:report.responses,
     stagedReceipts:report.staging.comparison.receipts,
     stagedParts:report.staging.comparison.parts,
     proposalRows:report.staging.proposalRows,
     heads:report.staging.comparison.heads,
     complete:report.staging.comparison.complete,
     closure:report.staging.closure,
     evidenceRefused:report.staging.refusedEvidence.map(e=>e.path),
     compareRefusals:refusals.length
   },null,2));
 }finally{
   httpsServer.close();
   httpsServer.closeAllConnections();
 }
});
