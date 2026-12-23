// Rehearsal on #35's corrected Studio package. No live receipt or steward action.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {mkdtempSync,readFileSync,rmSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {enrollmentJourney} from './enrollment-hosted.mjs';
import {checkHostedReport,enrollmentPackage,verifiedInstallation} from '../verifier/enrollment-journey.mjs';
import {canonical} from '../verifier/canonical.mjs';
const bridge=resolve(process.argv[2]);
const {publisherResolver}=await import(join(bridge,'tests/publisher-resolver.mjs'));
const {fixtureDirectory}=await import(join(bridge,'tests/runtime.mjs'));
const {verifyModeledInstallation,bindSlotPackage}=await import(join(bridge,'verifier/publisher-installation.mjs'));
const control={imageSha256:'31f2e08775bd2c5b9ecf1fe37d7bee8404cdf4e71ed51e9e095979d781000744',
 modelSha256:'8829fb49d2aeab4b7460cd7739fa1db7dac3660ee42228f67af85dee5f07f10c',
 requestSha256:'1b4000fb2b6f1662949dab8685e6653132c798b36ba0c4e3fc788ab4b89a08e3'};
const journeys=process.argv[3]&&resolve(process.argv[3]);
const sha=x=>createHash('sha256').update(x).digest('hex');
const dir=mkdtempSync(join(tmpdir(),'enrollment-slot-'));
try{
 process.chdir(bridge);
 const issuer=journeys&&await (await import(join(bridge,'tests/issuer-peer.mjs'))).buildIssuerPeer(join(dir,'issuer'),journeys);
 const root=issuer?.root??join(bridge,'build/ownership-slot');
 const image=readFileSync(join(root,'publisher-testnet.json'));
 const model=readFileSync(issuer?join(dir,'issuer/origin.json'):join(bridge,'tests/review-origin.json'));
 const request=JSON.parse(readFileSync(join(root,'publisher-installation-request.json')));
 // The disposable issuer keys vary per run. Pin the exact reviewed image in both cases.
 const pins=issuer?{imageSha256:'9657c7658720a644db2f1d6f363b07c497b053e94a60f5ea814f88e307648ad6',
   modelSha256:sha(model),requestSha256:sha(canonical(request))}:control;
 const manifest=issuer?.manifest??'199e0159d098d5d827c8eecd86922247830d4ae833a0a38f72b96e6d6da4349d';
 const slotSha256=sha(randomBytes(32)),ledgerSha256=sha(randomBytes(32));
 const receipt=Buffer.from(canonical({type:'prism.publisher.installation.v1',publisher:request.publisher,
  requestSha256:pins.requestSha256,scope:'isolated-testnet',status:'installed',bundleSha256:pins.imageSha256,
  entryPointSha256:request.entryPointSha256,ledgerSha256,slotSha256,recoveryReportSha256:sha('fixture')}));
 const proof=verifyModeledInstallation(image,model,pins,receipt,sha(receipt));
 const installation=verifiedInstallation(bindSlotPackage(proof,pins.requestSha256,{
  PRISM_SLOT_PIN:slotSha256,PRISM_PACKAGE_DIR:root,PRISM_PACKAGE_PIN:manifest}));
 await publisherResolver(image,async()=>{throw Error('Unexpected external call')},false,undefined,false,undefined,issuer?'issuer-peer':{fixtureIssuer:pins.imageSha256});
 const {initialize}=await import(join(root,'storage.mjs'));
 const {openSlot}=await import(join(root,'slot.mjs'));
 const database=join(dir,'ledger.sqlite'),memberProfile=join(dir,'member');
 const open=()=>openSlot({origin:installation.origin,database,ledgerSha256,directory:fixtureDirectory(),openid:issuer?{keys:issuer.keys}:undefined});
 let slot,failed,restarts=0;
 const server=createServer(async(req,res)=>{
  try{
   assert.equal(req.headers.host,'127.0.0.1:'+server.address().port);
   const headers=new Headers(req.headers);
   for(const key of ['host','connection','content-length'])headers.delete(key);
   const chunks=[];for await(const c of req)chunks.push(c);
   const reply=await slot.fetch(new Request(installation.origin+req.url,{method:req.method,headers,
     body:chunks.length?Buffer.concat(chunks):undefined}));
   res.writeHead(reply.status,Object.fromEntries(reply.headers));
   res.end(Buffer.from(await reply.arrayBuffer()));
  }catch(e){failed=e;res.writeHead(500);res.end()}
 });
 try{
  mkdirSync(memberProfile,{mode:0o700});
  initialize(database,ledgerSha256);
  slot=await open();
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const run=await enrollmentJourney({origin,identity:installation.ledger,memberProfile,
   restart:async()=>{await slot.close();slot=await open();restarts++}});
  if(failed)throw failed;
  const member=run.browser.find(b=>b.finish==='click').memberProfile;
  assert.ok(member.persisted&&member.reopenedInNewProcess);
  assert.equal(restarts,3);
  // Exercise report verification in memory only. Never emit a hosted report.
  const report={type:'prism.enrollment.hosted.v1',scope:'publisher-testnet',
   environment:{origin:installation.origin,...enrollmentPackage(installation),candidateSha256:installation.imageSha256,
    receiptSha256:installation.receiptSha256,ledger:run.ledger,responsesChecked:run.responsesChecked,responsesOffLedger:run.responsesOffLedger},
   api:run.api,browser:run.browser};
  assert.equal(checkHostedReport(report,installation),true);
  console.log('Disconnected Studio enrollment',run.responsesChecked,'responses,',restarts,'reopens, member readback',member.readback.responsesChecked);
 }finally{
  server.close();await slot?.close();
 }
}finally{rmSync(dir,{recursive:true,force:true})}
