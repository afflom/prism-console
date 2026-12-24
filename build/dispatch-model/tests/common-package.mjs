// Exercise the actual materialized gateway with a disposable operator and ledger.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {canonical} from '../verifier/canonical.mjs';
import {commonSlotRequest} from '../verifier/publisher-installation.mjs';
import {installationDiscovery,discoveryForHandoff} from '../verifier/installation-discovery.mjs';
import {prepareReplay} from './machine-slot-replay.mjs';
import {reconstructParent151} from '../verifier/publisher-rehearsal.mjs';
import {packageCommon} from '../bootstrap/package-common.mjs';
import {createWorkspace} from '../publisher/on-demand.mjs';
import {mountTestnet} from '../publisher/gateway.mjs';
import {issueHandoff,verifyHandoff} from '../publisher/installation.mjs';
import {disposableIssuer} from './disposable-issuer.mjs';
import {fixtureDirectory} from './runtime.mjs';
import {providerTarget} from './provider-target.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const selected=process.argv.indexOf('--bundle');
const file=selected<0?'build/bound-browser.json':process.argv[selected+1];
const bytes=readFileSync(file),imageSha256=sha(bytes);
assert.ok(['07fe94c26149573d86e4c071f575ffe50c1aa712657fb9f1cf58fe50ed254416',
 'f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90',
 '505676f6b7196727afaf77a95b1e2d3049370a31a2ae2d62794dd8852603620e',
 'ffe562d178a1f627a3ad20bb24015194af09de72ee5f09c3175ebf0a9d606cc9'].includes(imageSha256),'Unreviewed machine image');
const archive=reconstructParent151();
const {model,keys}=await disposableIssuer(),{origin}=model,modelBytes=Buffer.from(JSON.stringify(model));
const modelSha256=sha(modelBytes);
const publicJwk=()=>generateKeyPairSync('ed25519').publicKey.export({format:'jwk'});
const oauthKeys={keys:[{...publicJwk(),kid:'fixture',alg:'EdDSA',use:'sig'}]};
const spec=commonSlotRequest(bytes,modelBytes,oauthKeys,{imageSha256,modelSha256},archive);
const requestSha256=sha(canonical(spec));
const dir=mkdtempSync(join(tmpdir(),'common-package-')),packageDirectory=join(dir,'package'),workspace=join(dir,'workspace');
let slot;
try{
 const review=packageCommon(packageDirectory,bytes,modelBytes,oauthKeys,{imageSha256,modelSha256,requestSha256});
 const pins=createWorkspace(workspace,{packageDirectory,review});
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const config={packageDirectory,modelBytes,oauthKeys,authorizationKey:publicKey.export({format:'jwk'}),
   authorize:message=>sign(null,message,privateKey).toString('base64url')};
 const bindings={database:join(workspace,'ledger.sqlite'),openid:{keys},directory:fixtureDirectory()};
 let active=pins;
 const mount=()=>mountTestnet({packageDirectory,pins,resolveActive:async()=>active,bindings});
 const probe=()=>providerTarget({origin,bytes,candidate:imageSha256,ledger:pins.ledgerSha256,send:(url,init)=>slot.fetch(new Request(url,init))});
 slot=await mount();
 await probe();
 for(const [method,headers,status] of [['GET',{},401],['HEAD',{},401],['GET',{authorization:'Bearer invalid'},403]]){
   const res=await slot.fetch(new Request(origin+'/proposals.json',{method,headers}));
   assert.equal(res.status,status);
   assert.equal(res.headers.get('cache-control'),'no-store');
   assert.equal(res.headers.get('x-prism-installation'),imageSha256);
   assert.equal(res.headers.get('x-prism-ledger'),pins.ledgerSha256);
   assert.equal(res.headers.get('www-authenticate'),status===401?'Bearer realm="Prism"':null);
   assert.equal((await res.arrayBuffer()).byteLength,0);
 }
 const interrupted=active;
 active=null;
 assert.equal((await slot.fetch(new Request(origin+'/proposals.json'))).status,503);
 assert.equal((await slot.fetch(new Request(origin+'/'))).status,503);
 await slot.close();
 const recovery=readFileSync(join(packageDirectory,'recovery-1.51.0.json'));
 assert.ok(archive.equals(recovery));
 const restored={imageSha256:sha(recovery),bytes:recovery.length};
 active=pins;
 slot=await mount();
 await probe();
 const handoff=await issueHandoff(config,pins,{interrupted,restored},active);
 const check=(c=config,p=pins,h=handoff)=>verifyHandoff(c,p,h);
 const verified=check();
 const projection=discoveryForHandoff(bytes,verified,config);
 assert.deepEqual(installationDiscovery(projection).jwks,oauthKeys);
 const replay=await prepareReplay(bytes,projection);
 await replay(req=>slot.fetch(req));
 assert.equal(verified.modelSha256,modelSha256);
 assert.equal(verified.oauthJwksSha256,sha(canonical(oauthKeys)));
 assert.equal(verified.requestSha256,requestSha256);
 assert.equal(verified.imageSha256,imageSha256);
 slot.assertCurrent(pins,bindings.directory);
 const changed='0'.repeat(64);
 for(const field of Object.keys(pins))assert.throws(()=>check(config,{...pins,[field]:changed}));
 for(const field of ['receipt','recovery'])assert.throws(()=>check(config,pins,{...handoff,[field]:Buffer.concat([handoff[field],Buffer.from(' ')])}));
 for(const patch of [{authorizationKey:publicJwk()},{oauthKeys:undefined},{modelBytes:Buffer.from('{}')},
   {oauthKeys:{keys:[{...oauthKeys.keys[0],...publicJwk()}]}},{oauthKeys:{keys:[model.openid.keys[1]]}}])
   assert.throws(()=>check({...config,...patch}));
 // Exercise the HTTP surface via the selected package. No MCP client
 // code supplies a GraphQL result or an authorization decision here.
 const post=(payload,headers={})=>slot.fetch(new Request(origin+'/graphql',{method:'POST',
   headers:{'content-type':'application/json',...headers},body:JSON.stringify(payload)}));
 const query='{ userAccount }';
 for(const input of [null,[],{query:5},{query,variables:'{'},{query,variables:[]},{query,method:'tools/call'},{query,operationName:7}])
   assert.equal((await post(input)).status,400);
 assert.equal((await post({query},{'content-type':'text/plain'})).status,415);
 for(const headers of [{},{authorization:'Bearer not-a-valid-credential'}]){
   const denied=await post({query},headers);
   assert.equal(denied.status,401);
   assert.equal(denied.headers.get('x-prism-installation'),imageSha256);
   assert.equal(denied.headers.get('x-prism-ledger'),pins.ledgerSha256);
   assert.equal(denied.headers.get('cache-control'),'no-store');
   assert.ok((await denied.json()).error);
 }
 console.log('GraphQL transport refused eight malformed inputs and two unauthorized reads');
 const reviewParts=[];
 let browserRoot=null;
 const member=process.argv.indexOf('--member-root');
 if(member>=0){
   browserRoot??=process.argv[member+1];
   const {reviewMember}=await import(resolve(process.argv[member+1],'tests/replay-member.mjs'));
   reviewParts.push(await reviewMember({bytes,installation:projection,gateway:req=>slot.fetch(req),
     restart:async()=>{slot=await slot.reopen(bindings.directory)}}));
 }
 const actors=process.argv.indexOf('--actor-root');
 if(actors>=0){
   browserRoot??=process.argv[actors+1];
   const {reviewActors}=await import(resolve(process.argv[actors+1],'tests/replay-actors.mjs'));
   reviewParts.push(await reviewActors({bytes,installation:projection,gateway:req=>slot.fetch(req),
     reopen:async directory=>{slot=await slot.reopen(directory)}}));
 }
 const accounts=process.argv.indexOf('--account-root');
 if(accounts>=0){
   browserRoot??=process.argv[accounts+1];
   const {reviewAccounts}=await import(resolve(process.argv[accounts+1],'tests/replay-accounts.mjs'));
   reviewParts.push(await reviewAccounts({bytes,installation:projection,gateway:req=>slot.fetch(req)}));
 }
 const navigation=process.argv.indexOf('--navigation-root');
 if(navigation>=0){
   browserRoot??=process.argv[navigation+1];
   const {reviewNavigation}=await import(resolve(process.argv[navigation+1],'tests/replay-navigation.mjs'));
   reviewParts.push(await reviewNavigation({bytes,installation:projection,gateway:req=>slot.fetch(req),
     restart:async()=>{slot=await slot.reopen(bindings.directory)}}));
 }
 const peer=process.argv.indexOf('--peer-root');
 if(peer>=0){
   browserRoot??=process.argv[peer+1];
   const {reviewPeer}=await import(resolve(process.argv[peer+1],'tests/replay-peer.mjs'));
   reviewParts.push(await reviewPeer({
     bytes,installation:projection,gateway:req=>slot.fetch(req),
     mountPeer:async(directory,identityPeer)=>{
       await slot.close();
       slot=await mountTestnet({packageDirectory,pins,resolveActive:async()=>active,
         bindings:{...bindings,directory:structuredClone(directory),...(identityPeer?{identityPeer}:{})}});
     }
   }));
 }
 if(reviewParts.length>1){
   const {composeBrowserReviews,reviewHostedBrowser}=await import(resolve(browserRoot,'verifier/hosted-browser.mjs'));
   const ids=reviewParts.flatMap(part=>JSON.parse(part.indexBytes).rows.map(row=>row.id));
   const expectedCount=new Set(ids).size;
   assert.equal(ids.length,expectedCount,'Duplicate journey rows across review parts');
   const forward=composeBrowserReviews({bytes,installation:projection},reviewParts);
   const reversed=composeBrowserReviews({bytes,installation:projection},[...reviewParts].reverse());
   assert.equal(reversed.reviewPin,forward.reviewPin);
   const stableIndex=process.argv.indexOf('--stable-root');
   if(stableIndex>=0){
     const {browserOptions}=await import('../verifier/release-evidence-handoff.mjs');
     const options=browser=>browserOptions({journeys:browserRoot,stable:process.argv[stableIndex+1],browser},bytes,projection);
     const input={parts:reviewParts.toReversed(),reviewPin:forward.reviewPin};
     await assert.rejects(options({...input,indexBytes:forward.indexBytes}),/Ambiguous browser/);
     await assert.rejects(options({parts:reviewParts}),/Missing combined/);
     await assert.rejects(options({...input,reviewPin:'0'.repeat(64)}),/Combined browser pin mismatch/);
     await assert.rejects(options({...input,parts:[reviewParts[0],reviewParts[0]]}),/Overlapping/);
     const merged=reviewHostedBrowser(await options(input));
     assert.deepEqual(merged,reviewHostedBrowser({bytes,installation:projection,...forward}));
     console.log('Private browser handoff reproduced, four invalid combinations refused');
   }
   const combined=reviewHostedBrowser({bytes,installation:projection,...reversed});
   assert.equal(combined.observed.length,expectedCount);
   assert.equal(combined.incomplete.length,37-expectedCount);
   assert.equal(combined.releaseReady,false);
   console.log('Combined signed browser review',combined.observed.length+'/37','incomplete='+combined.incomplete.length,'pin='+reversed.reviewPin,'releaseReady='+combined.releaseReady);
 }
 const preview=process.argv.indexOf('--preview-root');
 if(preview>=0){
   const entry=resolve(process.argv[preview+1],'tests/slot-preview.mjs');
   const {captureJ24}=await import(entry);
   // Keep the packaged worker's network prohibition intact. Only this
   // separate observer reads the public stable manifest and index.
   const {execFileSync}=await import('node:child_process');
   const readStable=()=>JSON.parse(execFileSync(process.execPath,['--use-env-proxy','--input-type=module','-e',
     "const {readStableSnapshot}=await import(process.argv[2]);console.log(JSON.stringify(await readStableSnapshot()))","stable-reader",entry],
     {timeout:45000,encoding:'utf8'}));
   const {chromium}=await import('playwright');
   const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
   const engine='Chromium '+browser.version();
   await browser.close();
   const directory=fixtureDirectory();
   const restart=async()=>{slot=await slot.reopen(directory)};
   const enroll=async(name,raw,role)=>{
     directory.issuedCertificates.push(...fixtureDirectory({subject:'uor://'+name,publicKey:{raw},role}).issuedCertificates);
     await restart();
   };
   const report=await captureJ24({bundleBytes:bytes,origin,installation:projection,files:new Map(),
     engine,gateway:req=>slot.fetch(req),enroll,restart,readStable});
   console.log('J-24 cold preview',report.postPromotionStatus,report.tamperedRefused,report.stableAfter.version);
 }
 if(process.argv.includes('--machine')){
   const {runMachine}=await import('./machine-journeys.mjs');
   const {signedSessions}=await import('./signed-machine-session.mjs');
   const installed=readFileSync(join(packageDirectory,'publisher-testnet.json'));
   const sessions=signedSessions(projection,bindings.database,async directory=>slot=await slot.reopen(directory));
   await assert.rejects(runMachine(sessions,recovery),/Machine bytes differ from verified package/);
   await runMachine(sessions,installed);
 }
 const file=join(packageDirectory,'pinned.mjs');
 writeFileSync(file,'changed');
 assert.throws(()=>check(),/manifest/);
 console.log('Private package, two opens, selection withdrawal, authenticated receipt and 14 substitutions checked');
}finally{await slot?.close();rmSync(dir,{recursive:true,force:true})}
