import {demandOptions,reviewDirectory} from './provider-demand-options.mjs';
import {selectedOrigin,signingBrowser,enrollmentBrowser,sharedEnrollmentBrowser} from '../verifier/combined-origin.mjs';
// Start a fresh installation, prove reachability before accepting credentials,
// and retire the workspace when the holder presses Enter or disconnects.
import assert from 'node:assert/strict';
import {createServer} from 'node:https';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {chromium} from 'playwright';
import {withDisposableWorkspace} from './disposable-workspace.mjs';
import {loopback} from './provider-loopback.mjs';
import {providerBrowser,saveOnboardingContact} from './provider-browser.mjs';
import {captureJ30} from './j30-browser-capture.mjs';
import {createSessionRecorder} from '../verifier/browser-capture.mjs';
import {googleIssuer} from '../verifier/provider-link.mjs';

const signing=process.argv[2]==='--shared-enrollment'?sharedEnrollmentBrowser:process.argv[2]==='--enrollment'?enrollmentBrowser:process.argv[2]==='--reader-signing'?signingBrowser:null;
const combined=signing||['--combined-live','--issuer-transport','--shared-browser','--combined-browser'].includes(process.argv[2]);
const {candidate,projected,projectionPath}=signing??(combined?
 selectedOrigin(process.argv[2]==='--combined-live'?[]:[process.argv[2]]):{});
const {mode,audience,evidence}=demandOptions(process.argv.slice(combined?3:2));
const expected=combined?projected:'dd10b70172628177746a221727efc2beaf82ec2873084f0966b8bade42de24f6';
assert.equal(process.env.PRISM_DISPOSABLE_IMAGE_SHA256??expected,expected,'Conflicting disposable image');
process.env.PRISM_DISPOSABLE_IMAGE_SHA256=expected;
await withDisposableWorkspace(async slot=>{
 const {installed:installation,image:bundleBytes,exportDirectory:dir,memberProfile}=slot;
 const {origin,ledger,imageSha256}=installation;
 const outDir=reviewDirectory(evidence,dir);
 providerBrowser({installation,origin,bytes:bundleBytes});
 const model=JSON.parse(JSON.parse(bundleBytes).assets['/artifacts/oauth-protocol-model.json'].bodyText);
 const clients=model.externalIdentityProviders.find(p=>p.issuer===googleIssuer).clientIds;
 assert.ok(clients.length&&clients.every(id=>typeof id==='string'&&id.length));
 assert.ok(clients.includes(audience??clients[0]),'Google audience absent from the installed policy');
 const domain=signing?'review.test':'bridge.test';
 assert.equal(origin,'https://'+domain);
 const key=join(dir,'key.pem'),cert=join(dir,'cert.pem');
 execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-days','1','-subj','/CN='+domain,
   '-addext','subjectAltName=DNS:'+domain,'-keyout',key,'-out',cert],{stdio:'ignore'});
 const server=createServer({key:readFileSync(key),cert:readFileSync(cert)},async(req,res)=>{
   try{
     if(req.headers.host!==domain||req.socket.servername!==domain||!/^\/(?![\/\\])/.test(req.url)){
       res.writeHead(421);return res.end();
     }
     const {host,connection,'content-length':length,'transfer-encoding':encoding,...headers}=req.headers;
     const chunks=[];for await(const chunk of req)chunks.push(chunk);
     const r=await slot.fetch(new Request(origin+req.url,{method:req.method,headers,body:chunks.length?Buffer.concat(chunks):undefined}));
     res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
   }catch{res.writeHead(500);res.end()}
 });
 server.listen(0,'127.0.0.1');await once(server,'listening');
 try{
   const port=server.address().port,transport=loopback(origin,port,cert,imageSha256);
   const probe=await transport.post(origin+'/mcp',{method:'POST',headers:{'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}})});
   assert.equal(probe.status,200);
   assert.equal(probe.headers.get('x-prism-ledger'),ledger.ledgerSha256);
   assert.equal(probe.headers.get('x-prism-installation'),imageSha256);
   assert.ok((await probe.json()).result.tools.length);
   console.log('Verified installed image, Google policy and HTTPS ledger',origin,imageSha256);
   if(combined){
     assert.equal(imageSha256,projected);
     console.log('Candidate and disposable projection',candidate,projected);
   }
   const r=await captureJ30({origin,bundleBytes,installation,outDir,memberProfile,loopbackTls:{port,cert},onBeforeReadback:()=>slot.restart()});
   assert.match(r.reviewPin,/^[a-f0-9]{64}$/);
   console.log('J-30 review SHA-256',r.reviewPin);
   const ctx=await chromium.launchPersistentContext(memberProfile,{args:transport.args,headless:true,executablePath:process.env.CHROMIUM,serviceWorkers:'block'});
   try{
     const rec=createSessionRecorder({bundleBytes,ledger:installation.ledger});
     const page=await ctx.newPage();
     await rec.attachPage(page,origin);
     await page.goto(origin+'/#account');
     await page.waitForFunction(h=>document.querySelector('#noti-custody-text')?.textContent.includes(h),r.memberHandle);
     await saveOnboardingContact(page,origin,'contact@example.test');
     await page.locator('#acct-providers-list').getByText(/Contact \(unverified\)/).waitFor();
     await rec.flush();
     for(const key of ['onb-tab-3','onb-prov-google-btn','onb-oidc-email-input','onb-link-oidc-btn','updateUserAccount'])assert.ok(rec.evidenceForStep(key),key);
     assert.equal(rec.evidenceForStep('updateUserAccount').ok,true);
     assert.equal(rec.evidenceForStep('acct-oidc-link-btn'),null);
     assert.ok(rec.ledgerHeaders.length&&!rec.ledgerError);
     assert.equal(rec.responsesOffLedger,0);assert.equal(rec.pageErrors.length,0);
     console.log('First five J-32 steps, no verified-link credit, ledger responses',rec.ledgerHeaders.length);
   }finally{await ctx.close()}
   if(mode==='--serve'){
     console.log('Use in a second terminal with tests/provider-link-hosted.mjs. Press Enter here to retire.');
     console.log('--origin',origin,'--installation',join(dir,'verified.json'),'--image',resolve(combined?projectionPath:'build/replay-bound/visible.json'),
       '--loopback-port',port,'--loopback-cert',cert);
     await new Promise(done=>{
       for(const event of ['SIGTERM','SIGINT'])process.once(event,done);
       process.stdin.once('data',done).once('end',done).resume();
     });
     process.stdin.pause();
   }
 }finally{server.close();server.closeAllConnections()}
});
console.log('Temporary installation retired and removed');
