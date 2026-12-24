// Run only via tests/isolated-operator.sh. Disposable issuer, two
// contributor grants, TLS loopback and an independently packaged reader.
// Never import a profile, key, or signed session from outside the fixture.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createServer} from 'node:https';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {createSessionConnection} from '../verifier/self-generation-session.mjs';
import {withDisposableWorkspace} from '/p/build/dispatch-model/tests/disposable-workspace.mjs';
import {enrollmentJourney} from '/p/build/dispatch-model/tests/enrollment-hosted.mjs';
import {storeWorkspaceAssembler} from '/r/build/dispatch-model/verifier/install-assembler.mjs';
import {withWorkspaceSession} from '/r/build/dispatch-model/verifier/workspace-evidence.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
assert.equal(process.env.PRISM_DISPOSABLE_IMAGE_SHA256,'d5e40d055a6745ce37864b92fa5153b54459ef51deb4f9492848ce4cac774fde');
assert.deepEqual(Object.keys((await import('node:os')).networkInterfaces()),['lo']);
fs.mkdirSync('/root/.pki',{recursive:true,mode:0o700});
fs.cpSync('/test-nss','/root/.pki/nssdb',{recursive:true});
const base=fs.readFileSync('/p/build/dispatch-model/build/issuer-transport.json');
assert.equal(sha(base),'e78f20a35e353aabe5e5402643c04ffc00f81ef5aaf17593b8970f8edeb82536');
const signer=generateKeyPairSync('ed25519');
const authority={subject:'uor://isolated-reviewer',publicKey:{raw:signer.publicKey.export({format:'jwk'}).x},role:'maintainer',issuer:'uor://uor.foundation',revoked:false};
const key=()=>generateKeyPairSync('ed25519').privateKey.export({format:'jwk'});
const agent=key(),reader=key();
const cli=async args=>{
 const child=spawn(process.execPath,['--max-old-space-size=3400','tests/self-generation-hosted.mjs',...args],{stdio:['ignore','pipe','pipe']});
 let out='',err='';
 child.stdout.on('data',b=>out+=b);
 child.stderr.on('data',b=>err+=b);
 const [code]=await once(child,'close');
 if(code!==0){
   // Never forward raw operator logs, including exception values.
   const missing=err.includes('The origin image has no reviewed base')&&err.includes('at verifyOriginDistribution');
   throw Error(missing?'Independent assembly refused the unreviewed origin base':'Disposable operator failed '+args[0]);
 }
 return JSON.parse(out);
};
await withDisposableWorkspace(async slot=>{
 const {model:{origin},installed,image,memberProfile,workspace,packageDirectory}=slot;
 assert.equal(origin,'https://bridge.test');
 assert.equal(sha(image),process.env.PRISM_DISPOSABLE_IMAGE_SHA256);
 const server=createServer({key:fs.readFileSync('/server.key'),cert:fs.readFileSync('/server.pem')},async(req,res)=>{
   try{
    assert.equal(req.headers.host,'bridge.test');
    const body=[];for await(const x of req)body.push(x);
    const response=await slot.fetch(new Request(origin+req.url,{method:req.method,headers:req.headers,...body.length?{body:Buffer.concat(body)}:{}}));
    res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
   }catch{res.writeHead(503);res.end()}
 });
 server.keepAliveTimeout=120000;server.listen(443,'127.0.0.1');await once(server,'listening');
 try{
 const pins={changes:['modeled-replay','separate-issuer'],modelSha256:sha(fs.readFileSync(slot.modelPath)),imageSha256:slot.imageSha256,requestSha256:slot.pins.requestSha256,receiptSha256:sha(slot.receipt)};
 if(process.argv[2]==='--preflight'){
   const {operatorPreflight}=await import('./self-generation-hosted.mjs');
   const {verifyOriginInstallation}=await import('/r/build/dispatch-model/verifier/origin-installation.mjs');
   const report=await operatorPreflight(origin+'/mcp',async(url,options)=>{
     const response=await fetch(url,options);
     assert.equal(response.headers.get('x-prism-ledger'),installed.ledger.ledgerSha256);
     assert.equal(response.headers.get('x-prism-installation'),slot.imageSha256);
     return response;
   });
   assert.deepEqual(report.missing,[]);
   const files={image,base,model:fs.readFileSync(slot.modelPath),receipt:slot.receipt,
     request:fs.readFileSync(join(packageDirectory,'publisher-installation-request.json'))};
   const result=verifyOriginInstallation(files,pins);
   assert.equal(result.bundle,slot.imageSha256);
   assert.equal(result.assets,42);
   assert.equal(result.functions,832);
   console.log('Isolated preflight',report.server.version,report.tools,'tools, no missing actions,',
     result.assets,'assets,',result.functions,'functions,',result.bundle);
   return;
 }
 const run=await enrollmentJourney({origin,identity:installed.ledger,memberProfile,restart:async()=>{console.log('reopening');await slot.restart()}});
 const member=run.browser.find(b=>b.finish==='click');
 console.log('enrolled',run.responsesChecked);
 const context=await chromium.launchPersistentContext(memberProfile,{serviceWorkers:'block',executablePath:process.env.CHROMIUM});
 const page=context.pages()[0];
 let draftKey,token;
 try{
   page.on('request',r=>{
     if(r.url()===origin+'/mcp'&&r.headers()['x-uor-draft-key']&&r.headers().authorization?.startsWith('Bearer ')){
       draftKey=r.headers()['x-uor-draft-key'];token=r.headers().authorization?.replace(/^Bearer /,'');
     }
   });
   await page.goto(origin+'/#onboarding');
   await page.waitForFunction(h=>document.querySelector('#noti-custody-text')?.textContent.includes(h),member.handle);
   for(const [alias,pair] of [['compiler',agent],['reviewer',reader]]){
     await page.locator('#onb-tab-4').click();
     await page.locator('#onb-agent-alias-input').fill(alias);
     await page.locator('#onb-agent-pk-input').fill(pair.x);
     await page.locator('#onb-register-agent-btn').click();
     await page.locator('#onb-agents-list').getByText(new RegExp(alias)).first().waitFor();
   }
   await page.goto(origin+'/#compiler');
   if(!await page.locator('#workspace-editor').evaluate(el=>el.open))await page.locator('#workspace-editor summary').click();
   await page.locator('#workspace-net-name').fill('preflight');
   await page.locator('#workspace-net-refresh').click();
   await page.waitForFunction(()=>document.querySelector('#workspace-status').textContent.includes('named Testnets'));
   assert.ok(token&&draftKey);
 }finally{await context.close()}
 console.log('both grants established');
 const conn=createSessionConnection({step:'browser',origin,identity:installed.ledger},fetch);
 const stored=await withWorkspaceSession(new URL('/mcp',origin),token,draftKey,conn.transport,storeWorkspaceAssembler);
 console.log('stored assembler',stored.parts);
 const file=(name,data)=>{const f=join(workspace,name);fs.writeFileSync(f,Buffer.isBuffer(data)?data:JSON.stringify(data),{flag:'wx',mode:0o600});return f};
 const operator=file('operator.json',{type:'prism.self-generation.operator.v1',installation:installed,expectedOwner:'uor://'+member.handle,
  trustedRoot:slot.imageSha256,expectedSource:JSON.parse(image).manifest.sourceBlake3,testnetName:'sg-'+sha(slot.receipt).slice(0,9),
  assemblerReference:stored.reference,browserProfile:memberProfile,draftKey,agent:{keyFile:file('agent.json',agent)},
  reviewer:{subject:authority.subject,keyFile:file('reader.json',reader),reviewerCheckout:'/r/build/dispatch-model',receiptFile:file('op-receipt.json',slot.receipt),directoryFile:file('op-dir.json',slot.gateway.directory)},
  originFiles:{base:file('base.json',base),model:slot.modelPath,
    request:join(packageDirectory,'publisher-installation-request.json'),pins:file('pins.json',pins)},privateHandoff:join(workspace,'private.json')});
 const {record,signingRequest:req}=await cli(['--operator',operator]);
 // The only signature here uses a fresh, disposable test key and
 // follows a successful review. It has no authority outside this slot.
 const envelope={payloadType:req.payloadType,payloadBase64:req.payloadBase64,publicKeyRaw:authority.publicKey.raw,
   signatureBase64:sign(null,Buffer.from(req.dssePaeBase64,'base64'),signer.privateKey).toString('base64')};
 const verdict=await cli(['--verify','--operator',operator,'--record',file('record.json',record),'--envelope',file('signature.json',envelope)]);
 assert.equal(verdict.signatureVerified,true);console.log('Verified disposable fixture',JSON.stringify({
   generations:record.reviews.map(({bundleSha256,kernelSha256,functions,reads,ledgerWrites,component})=>({bundleSha256,kernelSha256,functions,reads,ledgerWrites,componentSha256:component.sha256})),
   restored:record.journey.testnet.graphicalRun.kernelSha256,
   state:record.journey.testnet.readback.state,
   checked:record.publisher.sessions.map(({step,responses})=>({step,responses})),
   signatureVerified:verdict.signatureVerified
 }));
 }finally{server.close();server.closeAllConnections()}
},undefined,[{certificate:authority}]);
