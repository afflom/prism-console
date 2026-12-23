import {enrollmentBrowser,sharedEnrollmentBrowser} from '../verifier/combined-origin.mjs';
import {candidate,projected,issuerTransport,sharedBrowser,combinedBrowser} from '../verifier/combined-origin.mjs';
// Outcome matrix for the identity projection route (J-14). Three identity
// authorities run as separate processes with their own keys and loopback HTTP
// endpoints. Every scenario is observed by an MCP-authenticated client on the
// route, on both engines, and by the browser check in Chromium.
// Fixture run: in-memory ledger, disposable keys, no publisher endpoint.
import assert from 'node:assert/strict';
import {createHash,createPublicKey,randomBytes,randomUUID,verify} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {fork} from 'node:child_process';
import http from 'node:http';
import {chromium} from 'playwright';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import './fixtures.mjs';
import {expected,reviewCrossOsIdentity} from '../verifier/cross-os-identity.mjs';

const option=(name,fallback)=>{const at=process.argv.indexOf(name);return at<0?fallback:process.argv[at+1]};
const measurements=process.argv.includes('--measurements');
const promotion=process.argv.includes('--graph')?(await import('./peer-promotion.mjs')).peerPromotion():null;
const durable=process.argv.includes('--durable');
if(durable)assert.ok(promotion&&process.argv.includes('--approval')&&process.argv.includes('--personal')&&measurements);
const bound=process.argv.includes('--combined-live-origin');
const storage=durable?(await import('./peer-storage.mjs')).peerStorage(bound):null;
const personal=process.argv.includes('--personal')?(await import('./peer-personal.mjs')).peerPersonal(promotion,storage):null;
if(personal)assert.ok(measurements);
const approval=process.argv.includes('--approval')?(await import('./peer-approval.mjs')).peerApproval(storage?.delay):null;
if(approval)assert.ok(measurements,'--approval requires --measurements');
if(promotion)assert.ok(personal);
const bundlePath=option('--bundle','build/cross-os-identity.json'),evidence=option('--evidence','build/cross-os-identity-report.json');
const sha=value=>createHash('sha256').update(value).digest('hex');
const raw=readFileSync(bundlePath),doc=JSON.parse(raw);
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const signingReview='2ba3524f17974a9bb0f27667cfafd13f704c577ff9b037ce17f6a60ace284402';
const expectedOrigin=[sharedEnrollmentBrowser.projected,enrollmentBrowser.projected,signingReview].includes(sha(raw))?'https://review.test':'https://bridge.test';
const installedParents=new Map([[sharedEnrollmentBrowser.projected,sharedEnrollmentBrowser.candidate],[enrollmentBrowser.projected,enrollmentBrowser.candidate],[signingReview,'d8319ec27a0c7c5d69d7419b99f9ea6e3a72a5ae6aa91cc6d50c78c55a1e3ba0'],
 [projected,candidate],[issuerTransport.projected,issuerTransport.candidate],
 [combinedBrowser.projected,combinedBrowser.candidate], [sharedBrowser.projected,sharedBrowser.candidate]]);
const candidateSha256=installedParents.get(sha(raw));
if(bound){
 assert.ok(candidateSha256,'Unknown disposable installation');
 assert.ok(durable);
 assert.equal(JSON.parse(doc.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.interop.audience,expectedOrigin);
}else assert.equal(candidateSha256,undefined,'Use --combined-live-origin');
const origin=bound?expectedOrigin:'https://prism.uor.foundation',route='/oauth/identity/projections';
if(bound)Object.assign(decoded,storage.binding);
const kernels={
 native:{...decoded,publisherDirectory:fixtureDirectory(...(promotion?.certs??[])),compiled:await host.compileKernel(decoded.wasmBytes)},
 portable:{...decoded,publisherDirectory:fixtureDirectory(),compiled:{parsed:host.parseWasmPortable(decoded.wasmBytes)}}
};
const request=(engine,path,init)=>host.runKernelRequest(kernels[engine],null,new Request(origin+path,init),new URL(origin+path));

// Separately started authority endpoints.
const uris={namespace:'uor://uor/prisms/namespace-identity',local:'uor://prism/prisms/user',peer:'uor://test-peer/prisms/user'};
const start=role=>new Promise((resolve,reject)=>{
 const child=fork('tests/cross-os-identity-endpoint.mjs',[role,uris[role]],{stdio:['ignore','ignore','inherit','ipc']});
 child.once('error',reject);
 child.once('message',({port,key})=>resolve({role,uri:uris[role],port,key,child,
   tell:message=>new Promise(done=>{child.once('message',done);child.send(message)})}));
});
const ends=Object.fromEntries((await Promise.all(Object.keys(uris).map(start))).map(end=>[end.role,end]));
const calls=[];
function ask(end,input){
 return new Promise((resolve,reject)=>{
   const body=JSON.stringify(input);
   const down=()=>{calls.push({role:end.role,unreachable:true});reject(Error('Unavailable'))};
   const outgoing=http.request({host:'127.0.0.1',port:end.port,path:'/resolve',method:'POST',timeout:3000,
     headers:{'content-type':'application/json','content-length':Buffer.byteLength(body)}},reply=>{
     const parts=[];
     reply.on('data',part=>parts.push(part));
     reply.on('end',()=>{
       const text=Buffer.concat(parts).toString();
       calls.push({role:end.role,status:reply.statusCode,sha256:sha(text)});
       if(reply.statusCode===404)resolve(null);
       else if(reply.statusCode!==200)reject(Error('Unavailable'));
       else resolve(JSON.parse(text));
     });
   });
   outgoing.on('timeout',()=>outgoing.destroy());
   outgoing.on('error',down);
   outgoing.end(body);
 });
}
// The publisher binding: anchored keys and readers. The caller chooses none of it.
let moveAuthority=false;
function binding(){
 const source={publisher:'uor://uor.foundation'};
 for(const end of Object.values(ends))source[end.role]={uri:end.uri,key:end.key,async resolve(input){
   const record=await ask(end,input);
   if(moveAuthority&&end.role==='peer')source.peer.key=randomBytes(32).toString('base64url');
   return record;
 }};
 return source;
}
const bind=source=>{for(const kernel of Object.values(kernels))kernel.identityPeer=source};
const fault=(role,kind)=>ends[role].tell({fault:kind});

const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const errors=[],matrix=[];
let auth,subject;
// Playwright's block init script reads navigator.serviceWorker even in opaque
// sandbox frames. Refuse worker scripts at the context boundary instead.
const page=await browser.newPage(personal?{}:{serviceWorkers:'block'});
if(personal)await page.context().route('**/*',item=>item.abort());
page.setDefaultTimeout(12000);
const by=id=>page.locator('#'+id);
page.on('pageerror',error=>errors.push(error.message));
const serve=reviewer=>async item=>{
 const r=item.request(),u=new URL(r.url());
 if(u.origin!==origin||r.headers()['service-worker']==='script')return item.abort();
 const dynamic=measurements&&(!['GET','HEAD'].includes(r.method())||
   (doc.manifest.previewParam&&u.searchParams.has(doc.manifest.previewParam))||
   doc.manifest.dynamicPaths.includes(u.pathname)||doc.manifest.dynamicPrefixes.some(p=>u.pathname.startsWith(p)));
 if(u.pathname==='/mcp'||u.pathname==='/graphql'||u.pathname===route||dynamic){
   const args=approval&&u.pathname==='/mcp'&&r.method()==='POST'?r.postDataJSON()?.params?.arguments:null;
   if(args&&approval.before(args,reviewer))return item.fulfill({status:403,body:'{}'});
   const reply=await request('native',u.pathname+u.search,{method:r.method(),headers:r.headers(),body:r.postData()??undefined});
   const text=await reply.text();
   if(args)approval.after(args,JSON.parse(text),reviewer);
   if(approval&&u.pathname==='/'&&u.searchParams.has('candidate')){
     if(reviewer)approval.preview(u,reply);
     return item.fulfill({status:reply.status,headers:Object.fromEntries(reply.headers),body:text});
   }
   if(reviewer&&(u.pathname==='/mcp'||u.pathname==='/graphql')){
     if(personal&&u.pathname==='/mcp'&&r.method()==='POST')personal.observe(r,JSON.parse(text));
     const data=JSON.parse(text).result?.structuredContent?.data;
     if(data?.userAccount?.account&&r.headers().authorization)auth=r.headers().authorization;
     if(data?.registerUserAccount?.enrolled)subject=data.registerUserAccount.subject;
   }
   return item.fulfill({status:reply.status,contentType:'application/json',body:text});
 }
 const asset=decoded.assets.get(u.pathname==='/'?'/index.html':u.pathname);
 if(!asset)return item.fulfill({status:404,body:'{}'});
 return item.fulfill({contentType:asset.contentType,body:Buffer.from(asset.body)});
};
await page.route('**/*',serve(true));
const graphql=async(engine,query)=>{
 const reply=await request(engine,'/mcp',{method:'POST',headers:{'content-type':'application/json',authorization:auth},
   body:JSON.stringify({jsonrpc:'2.0',id:21,method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables:{}}}})});
 return (await reply.json()).result?.structuredContent?.data;
};
const compare=async()=>{
 await by('prof-interop-out').evaluate(node=>{node.textContent=''});
 await by('prof-interop-btn').click();
 await page.waitForFunction(()=>document.getElementById('prof-interop-out').textContent.includes('samePrincipalInvariant'));
 return JSON.parse(await by('prof-interop-out').textContent());
};
let accountKey,review;
async function observe(scenario,prepare,restore=async()=>{}){
 const row={scenario,expected:expected[scenario],route:{}};
 Object.assign(row,await prepare()??{});
 for(const engine of Object.keys(kernels)){
   // The client proves its identity through MCP, then posts to the route.
   const who=(await graphql(engine,'{ whoAmI }'))?.whoAmI;
   calls.length=0;
   const nonce=randomBytes(32).toString('base64url');
   const reply=await request(engine,route,{method:'POST',headers:{'content-type':'application/json',authorization:auth},body:JSON.stringify({nonce})});
   assert.equal(reply.headers.get('cache-control'),'private, no-store');
   const text=await reply.text(),body=JSON.parse(text);
   const seen={mcpAuthenticated:who?.authenticated===true&&who.uri===subject,status:reply.status,verdict:body.verdict??null,error:body.error??null,
     missing:body.missing??null,responseSha256:sha(text),endpointResponses:calls.splice(0)};
   if(body.statements){
     const holder=sha(JSON.stringify([nonce,body.challenge,subject,accountKey]));
     seen.statements=body.statements.map(({payload,signature})=>{
       const end=Object.values(ends).find(item=>item.uri===payload[3]);
       const key=createPublicKey({format:'jwk',key:{crv:'Ed25519',kty:'OKP',x:end.key}});
       return {provider:payload[3],step:payload[4],status:payload[9],revision:payload[8],sha256:sha(JSON.stringify({payload,signature})),
         signatureValid:verify(null,Buffer.from(JSON.stringify(payload)),key,Buffer.from(signature,'base64url'))};
     });
     seen.holderBound=body.principal===holder&&body.statements.every(({payload})=>payload[7]===holder&&payload[5]===nonce);
     seen.namespaceBound=body.statements.every(({payload})=>payload[2]===uris.namespace&&payload[1]===origin);
     seen.authorityRevision=body.revision;
   }
   row.route[engine]=seen;
 }
 calls.length=0;
 const proof=await compare();
 row.browser={verdict:proof.verdict??null,samePrincipalInvariant:proof.samePrincipalInvariant,signedPeer:proof.signedPeer,
   accountVerified:proof.accountVerified,profileProjectionVerified:proof.profileProjectionVerified,endpointResponses:calls.splice(0)};
 matrix.push(row);
 await restore();
}
try{
 await page.goto(origin+'/#home');
 const handle='test-'+randomUUID().slice(0,8),bio='bio-'+randomUUID();
 await by('home-start-onboarding-btn').click();
 await by('onb-handle-input').fill(handle);
 await by('onb-check-handle-btn').click();
 await page.waitForFunction(()=>document.getElementById('onb-handle-status').textContent.includes('is available'));
 await by('onb-create-account-btn').press('Enter');
 await page.locator('#onb-tab-2[aria-selected=true]').waitFor();
 assert.equal(subject,'uor://'+handle);
 await page.reload();
 for(let i=0;!auth&&i<100;i++)await page.waitForTimeout(100);
 assert.ok(auth);
 await by('onb-tab-2').click();
 await by('onb-bio-input').fill(bio);
 if(measurements)await by('onb-visibility-select').selectOption('private');
 await by('onb-save-profile-btn').click();
 await page.waitForFunction(()=>/published/i.test(document.getElementById('onb-profile-status').textContent));
 if(measurements){
   await page.evaluate(()=>localStorage.clear());
   await page.goto(origin+'/#profile');await page.reload();
   await page.waitForFunction(v=>document.getElementById('prof-bio-input')?.value===v,bio);
 }
 accountKey=(await graphql('native','{ userAccount }')).userAccount.account.publicKeyRaw;
 // The isolated directory must issue the enrolled public key before SCM writes.
 if(promotion){
   assert.ok(accountKey&&subject==='uor://'+handle);
   for(const kernel of Object.values(kernels))kernel.publisherDirectory=fixtureDirectory(...promotion.certs,{subject,publicKey:{raw:accountKey},role:'contributor'});
 }
 await page.goto(origin+'/#home');
 await by('noti-profile-btn').click();await by('pdrawer-nav-profile').click();
 const detail=page.locator('details:has(#prof-interop-btn)');
 if(!await detail.evaluate(node=>node.open))await detail.locator('summary').click();

 await observe('unconfigured-binding',async()=>bind(undefined));
 for(const end of Object.values(ends))await end.tell({grant:{subject,key:accountKey}});
 await observe('missing-peer',async()=>{const {peer,...rest}=binding();bind(rest)});
 bind(binding());
 await observe('both-endpoints-agree',async()=>{});
 for(const [scenario,role,kind] of [['inconsistent-namespace','peer','namespace'],['mismatched-key','peer','key'],['unanchored-signer','peer','signer'],
     ['expired','peer','expired'],['absent-record','peer','absent'],['authority-revision-changed','namespace','revision']])
   await observe(scenario,()=>fault(role,kind),()=>fault(role,null));
 await observe('authority-moved',async()=>{moveAuthority=true},async()=>{moveAuthority=false;bind(binding())});
 await observe('revoked-after-success',async()=>{
   const nonce=randomBytes(32).toString('base64url');
   const prior=await request('native',route,{method:'POST',headers:{'content-type':'application/json',authorization:auth},body:JSON.stringify({nonce})});
   const priorSuccess=prior.status===200;
   await fault('peer','revoked');
   return {priorSuccess};
 },()=>fault('peer',null));
 let probes;
 if(measurements){
   const {peerMeasurements}=await import('./peer-measurements.mjs');
   const review=approval?workspace=>approval.exercise({workspace,browser,page,origin,subject,accountKey,kernels,serve}):null;
   probes=await peerMeasurements({review,page,doc,raw,origin,subject,calls,fault,personal,request,workspace:async()=>(await graphql('native','{ workspace { version revision } }')).workspace});
   await page.goto(origin+'/#home');
   await by('noti-profile-btn').click();await by('pdrawer-nav-profile').click();
   if(!await detail.evaluate(node=>node.open))await detail.locator('summary').click();
 }
 await storage?.restart();
 const peerServed=(await ends.peer.tell({})).served;
 await observe('unavailable-peer',()=>new Promise(done=>{ends.peer.child.once('exit',done);ends.peer.child.kill()}));

 const endpoints=[];
 for(const end of Object.values(ends)){
   const served=end.role==='peer'?peerServed:(await end.tell({})).served;
   endpoints.push({role:end.role,uri:end.uri,address:'127.0.0.1:'+end.port,pid:end.child.pid,publicKey:end.key,served});
 }
 const record={journey:'J-14',probes,...bound?{candidateSha256,origin}:{},bundle:bundlePath,bundleSha256:sha(raw),kernelSha256:sha(Buffer.from(decoded.wasmBytes)),
   ...storage?{persistence:storage.evidence}:{},
   scope:bound?'Disposable HTTPS projection, local SQLite service binding, intercepted browser transport and three loopback authorities. No hosted verdict.':storage?'Local SQLite publisher storage, intercepted transport, disposable keys and three loopback authorities. No hosted verdict.':'Fixture: in-memory ledger, disposable account key, three disposable authorities on loopback. No publisher endpoint was queried.',
   mcpClient:'No separate MCP tool; the MCP row is an MCP-authenticated client on the same route.',
   browserEngine:'Chromium '+browser.version(),node:process.version,endpoints,matrix,pageErrors:errors};
 const save=()=>{
   const text=JSON.stringify(record,null,1)+'\n';
   for(const secret of [subject,auth,accountKey,bio,handle])assert.ok(!text.includes(secret),'Private value in the record');
   writeFileSync(evidence,text);
 };
 save();
 review=reviewCrossOsIdentity(record);
 // The review must notice a changed record.
 const changed=[
   r=>{r.matrix.find(row=>row.scenario==='unavailable-peer').route.native.verdict='failed'},
   r=>{r.matrix.find(row=>row.scenario==='unavailable-peer').browser.verdict='verified'},
   r=>{r.matrix.find(row=>row.scenario==='revoked-after-success').route.portable.status=200},
   r=>{r.matrix.find(row=>row.scenario==='both-endpoints-agree').route.native.statements[2].signatureValid=false},
   r=>{r.matrix.find(row=>row.scenario==='expired').browser.samePrincipalInvariant=true},
   r=>{r.matrix=r.matrix.filter(row=>row.scenario!=='mismatched-key')},
   r=>{r.endpoints[2].pid=r.endpoints[1].pid},
   r=>{r.matrix.find(row=>row.scenario==='missing-peer').route.native.missing=null}
 ].map(change=>{const copy=structuredClone(record);change(copy);return reviewCrossOsIdentity(copy).open.length>0});
 record.review={...review,changedRecordsCaught:changed.filter(Boolean).length+' of '+changed.length};
 save();
 assert.ok(changed.every(Boolean),'A changed record passed review');
 assert.deepEqual(errors,[]);
}finally{
 await storage?.close();
 await browser.close();
 for(const end of Object.values(ends))end.child.kill();
}
for(const row of matrix)console.log(row.scenario.padEnd(28),'route',row.route.native.status,String(row.route.native.verdict).padEnd(10),
 'portable',row.route.portable.status,String(row.route.portable.verdict).padEnd(10),'browser',row.browser.verdict);
console.log('cross-OS identity record:',review.open.length?review.open.length+' open difference(s)':'all scenarios as expected',JSON.stringify(review.items));
for(const entry of review.open.slice(0,12))console.log(' open',entry.item,entry.scenario,entry.what);
process.exit(review.open.length?1:0);
