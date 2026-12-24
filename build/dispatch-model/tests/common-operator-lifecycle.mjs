// End-to-end on-demand operator lifecycle for packageCommon (f2d080a8) through
// publisher/adapter.mjs: missing/mismatched binding refusals before signing,
// activation + SIGKILL interruption -> recovery -> resume -> signed
// installation.json export & verification -> clean stop -> retirement.
// Preserves legacy --model-materialized behavior and refuses unexpected oauthKeys.
import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,sign} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {canonical} from '../verifier/canonical.mjs';
import {commonSlotRequest} from '../verifier/publisher-installation.mjs';
import {reconstructParent151} from '../verifier/publisher-rehearsal.mjs';
import {packageCommon} from '../bootstrap/package-common.mjs';
import {materializedOperator} from '../publisher/adapter.mjs';
import {createWorkspace,recoverWorkspace,startWorkspace} from '../publisher/on-demand.mjs';
import {exportInstallation,readInstallation} from '../publisher/export-installation.mjs';
import {verifyHandoff} from '../publisher/installation.mjs';
import {checkHolderRoute} from '../publisher/holder-preflight.mjs';
import {providerTarget} from './provider-target.mjs';
import {disposableIssuer} from './disposable-issuer.mjs';
import {fixtureDirectory} from './runtime.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');

const consent=process.argv.includes('--consent-inventory');
const peer=process.argv.includes('--peer-inventory');
assert.ok(!(consent&&peer));
const bytes=readFileSync(consent?'build/consent-inventory.json':peer?'build/peer-inventory.json':'build/inventory-browser.json');
const imageSha256=sha(bytes);
assert.equal(imageSha256,consent?'505676f6b7196727afaf77a95b1e2d3049370a31a2ae2d62794dd8852603620e':peer?'ffe562d178a1f627a3ad20bb24015194af09de72ee5f09c3175ebf0a9d606cc9':'f2d080a85569535c09ac5972db1135cccc88dc5972b41549147c4bd13c442f90');
const archive=reconstructParent151();
const parentSha256=sha(archive);
const {model,keys}=await disposableIssuer();
const modelBytes=Buffer.from(JSON.stringify(model));
const modelSha256=sha(modelBytes);
const makeOauthKeys=()=>({keys:[{...generateKeyPairSync('ed25519').publicKey.export({format:'jwk'}),kid:'fixture',alg:'EdDSA',use:'sig'}]});
const oauthKeys=makeOauthKeys();
const spec=commonSlotRequest(bytes,modelBytes,oauthKeys,{imageSha256,modelSha256},archive);
const requestSha256=sha(canonical(spec));

const dir=mkdtempSync(join(tmpdir(),'common-operator-'));
const packageDirectory=join(dir,'package'),workspace=join(dir,'workspace'),exported=join(dir,'exported');
try{
 const review=packageCommon(packageDirectory,bytes,modelBytes,oauthKeys,{imageSha256,modelSha256,requestSha256});
 const pins=createWorkspace(workspace,{packageDirectory,review});
 const {privateKey,publicKey}=generateKeyPairSync('ed25519');
 const authorizationKey=publicKey.export({format:'jwk'});
 const directory=fixtureDirectory();
 // Staging pins the entire reviewer directory, including the exchange test actor.
 const tapActor=generateKeyPairSync('ed25519');
 const tapKey=tapActor.publicKey.export({format:'jwk'}).x;
 directory.issuedCertificates.push(...fixtureDirectory({subject:'uor://tap-check',publicKey:{raw:tapKey},role:'contributor'}).issuedCertificates);
 const retention=process.argv.includes('--machine-capture');
 const actors=new Map();
 if(retention){
   for(const subject of ['uor://afflom/agents/antigravity','uor://afflom','uor://bob']){
     const {privateKey,publicKey}=generateKeyPairSync('ed25519');
     actors.set(subject,privateKey);
     const role=subject==='uor://bob'?'contributor':'maintainer';
     directory.issuedCertificates.push(...fixtureDirectory({subject,role,publicKey:{raw:publicKey.export({format:'jwk'}).x}}).issuedCertificates);
   }
 }
 let signed=0;
 const authorize=async msg=>{signed++;return sign(null,msg,privateKey).toString('base64url')};
 const baseConfig={review,packageDirectory,authorizationKey,modelBytes,oauthKeys,authorize,
   bindings:()=>({directory,openid:{keys}})};

 // 1. Negative controls: all must fail BEFORE signing or activating.
 const badCases=[
   ['missing oauthKeys',{...baseConfig,oauthKeys:undefined},/Missing oauthKeys for common-slot package/],
   ['wrong oauthKeys',{...baseConfig,oauthKeys:makeOauthKeys()},/oauthKeys differ from common-slot request/],
   ['wrong modelBytes',{...baseConfig,modelBytes:Buffer.from('{}')},/Model differs from installation request/],
 ];
 for(const [label,cfg,pattern] of badCases){
   const before=signed;
   await assert.rejects(materializedOperator(workspace,cfg).activate(pins,packageDirectory),pattern,label);
   assert.equal(signed,before,'Signing must not run on '+label);
 }
 // Mutated pinned.mjs (legacy 3-arg call on a common-slot package) refused before signing.
 const badPkg=join(dir,'bad-pkg');
 mkdirSync(badPkg,{mode:0o700});
 for(const name of ['publisher-testnet.json','publisher-installation-request.json'])
   writeFileSync(join(badPkg,name),readFileSync(join(packageDirectory,name)));
 writeFileSync(join(badPkg,'pinned.mjs'),'await openMaterialized(image,edge,imageSha256)');
 {
   const before=signed;
   await assert.rejects(materializedOperator(workspace,baseConfig).activate(pins,badPkg),/Package with packageCommon/);
   assert.equal(signed,before,'Signing must not run on mutated pinned.mjs');
 }
 // Legacy mode (no oauthJwksSha256) refuses unexpected oauthKeys before signing.
 const legacyPkg=join(dir,'legacy-pkg');
 mkdirSync(legacyPkg,{mode:0o700});
 writeFileSync(join(legacyPkg,'publisher-testnet.json'),bytes);
 writeFileSync(join(legacyPkg,'publisher-installation-request.json'),JSON.stringify({imageSha256,modelSha256}));
 writeFileSync(join(legacyPkg,'pinned.mjs'),'await openMaterialized(image,edge,imageSha256)');
 {
   const before=signed;
   await assert.rejects(materializedOperator(workspace,baseConfig).activate(pins,legacyPkg),/Unexpected oauthKeys for legacy package/);
   assert.equal(signed,before,'Signing must not run on unexpected legacy oauthKeys');
 }
 // Legacy mode without oauthKeys still succeeds (reaches signing & activation).
 const legacyDir=join(dir,'legacy-ws'),legacySlot=join(legacyDir,'slot');
 mkdirSync(legacySlot,{recursive:true,mode:0o700});
 writeFileSync(join(legacyDir,'recovery-1.51.0.json'),archive);
 const legacyOp=materializedOperator(legacyDir,{...baseConfig,oauthKeys:undefined});
 await legacyOp.activate(pins,legacyPkg);
 assert.deepEqual(legacyOp.resolveActive(pins.origin),pins);
 console.log('1. All 5 binding/mode negative controls refused before signing; legacy 3-arg activation preserved');

 // 2. Interruption during real common-slot activation -> recovery to 1.51.0.
 //    (Note: fork uses crypto keys only across IPC? Pass model/oauthKeys;
 //     since openid private keys are non-cloneable CryptoKeys, interrupt directly
 //     in-process via activate -> resolveActive -> recoverWorkspace!)
 const staging=process.argv.indexOf('--staging-root');
 if(staging>=0){
   const {localStaging}=await import(resolve(process.argv[staging+1],'tests/replay-staging.mjs'));
   const {stagingSuccessor}=await localStaging({root:process.cwd(),origin:model.origin,imageSha256,
     ledgerSha256:pins.ledgerSha256,modelBytes,directory,doc:JSON.parse(bytes),compact:true,peer,pins});
   baseConfig.stagingSuccessor=stagingSuccessor;
 }
 const exchanges=[];
 baseConfig.onExchange=async(req,res)=>{
   exchanges.push({url:req.url,method:req.method,status:res.status,
     installation:res.headers.get('x-prism-installation'),ledger:res.headers.get('x-prism-ledger'),
     body:await res.text()});
 };
 const op=materializedOperator(workspace,baseConfig);
 await op.activate(pins,packageDirectory);
 assert.deepEqual(op.resolveActive(pins.origin),pins);
 assert.ok(op.interrupted(pins));
 await recoverWorkspace(workspace,op);
 assert.throws(()=>op.resolveActive(pins.origin));
 assert.ok(readFileSync(join(workspace,'slot','active.json')).equals(archive));
 assert.ok(existsSync(join(workspace,'recovered.json')));
 console.log('2. Interrupted activation recovered cleanly to 1.51.0');

 // 3. Resume via startWorkspace -> mount -> signed installation.json export & verification.
 const running=await startWorkspace(workspace,op);
 try{
   assert.deepEqual(op.resolveActive(pins.origin),pins);
   assert.ok(existsSync(join(workspace,'installation.json')));
   const read=readInstallation(workspace,baseConfig);
   assert.equal(read.installed.imageSha256,imageSha256);
   assert.equal(read.installed.oauthJwksSha256,spec.oauthJwksSha256);
   assert.deepEqual(verifyHandoff(baseConfig,pins,{receipt:read.receipt,recovery:read.recovery,signature:read.data.signature}),read.installed);
   exportInstallation(workspace,baseConfig,exported);
   assert.equal(readFileSync(join(exported,'receipt.sha256'),'utf8'),read.installed.receiptSha256);
   assert.equal(readFileSync(join(exported,'ledger.sha256'),'utf8'),pins.ledgerSha256);
   const probe=target=>providerTarget({...target,send:(url,init)=>running.route.fetch(new Request(url,init))});
   await checkHolderRoute(workspace,baseConfig,bytes,probe);
   let calls=0;
   const reject=()=>{calls++};
   await assert.rejects(checkHolderRoute(workspace,baseConfig,archive,reject));
   await assert.rejects(checkHolderRoute(workspace,{...baseConfig,oauthKeys:makeOauthKeys()},bytes,reject));
   assert.equal(calls,0);
   await assert.rejects(checkHolderRoute(workspace,baseConfig,bytes,target=>probe({...target,ledger:sha('other-ledger')})));
   console.log('Active holder target verified, wrong image, key set and ledger refused');
   // An approved attachment still requires a credentialed maintainer.
   const attachment=await running.route.fetch(new Request(model.origin+'/reviewed-successor',{method:'POST'}));
   assert.equal(attachment.status,staging>=0?403:404);
   console.log('Anonymous successor request refused',attachment.status);
   const regRes=await running.route.fetch(new Request(model.origin+'/oauth/register',{method:'POST'}));
   assert.equal(regRes.status,410);
   // Verify optional onExchange tap fires only on authenticated 200 POST /mcp.
   const beforeTap=exchanges.length;
   assert.equal((await running.route.fetch(new Request(model.origin+'/mcp-manifest.json'))).status,200);
   const anonWho=await running.route.fetch(new Request(model.origin+'/mcp',{method:'POST',
     headers:{'content-type':'application/json'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'who_am_i',arguments:{}}})}));
   assert.equal(anonWho.status,200);
   assert.equal((await anonWho.json()).result.structuredContent.authenticated,false);
   assert.equal((await running.route.fetch(new Request(model.origin+'/mcp',{method:'POST',
     headers:{'content-type':'application/json',authorization:'Bearer invalid'},
     body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'execute_graphql',arguments:{query:'{ userAgents }'}}})}))).status,401);
   assert.equal(exchanges.length,beforeTap);
   await running.gateway.reopen(structuredClone(directory),running.gateway.nextSequence);
   const tapMsg='uor1.'+Buffer.from(JSON.stringify({sub:'uor://tap-check',publicKeyRaw:tapKey,aud:model.origin+'/mcp',iat:Math.floor(Date.now()/1000)})).toString('base64url');
   const tapBearer='Bearer '+tapMsg+'.'+sign(null,Buffer.from(tapMsg),tapActor.privateKey).toString('base64url');
   const authMcp=await running.route.fetch(new Request(model.origin+'/mcp',{method:'POST',
     headers:{'content-type':'application/json',authorization:tapBearer},
     body:JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'who_am_i',arguments:{}}})}));
   assert.equal(authMcp.status,200);
   assert.equal(exchanges.length,beforeTap+1);
   assert.equal(exchanges.at(-1).installation,imageSha256);
   assert.equal(exchanges.at(-1).ledger,pins.ledgerSha256);
   assert.equal(JSON.parse(exchanges.at(-1).body).result.structuredContent.uri,'uor://tap-check');
   assert.equal(JSON.parse(await authMcp.text()).result.structuredContent.uri,'uor://tap-check');
   console.log('Optional onExchange tap preserved across reopen, ignores GET and 401, captures authenticated 200 POST /mcp');
   if(retention){
     const {runOperatorMachine}=await import('../publisher/operator-machine.mjs');
     const {readMachineCapture}=await import('../publisher/machine-capture.mjs');
     const {discoveryForHandoff}=await import('../verifier/installation-discovery.mjs');
     const {reviewPublisherMachine}=await import('../verifier/publisher-machine.mjs');
     const options={workspace,config:baseConfig,running};
     await assert.rejects(runOperatorMachine({...options,signer:()=>Buffer.alloc(64)}),/Wrong machine signer/);
     const captured=await runOperatorMachine({...options,signer:(id,message)=>sign(null,message,actors.get(id))});
     const installation=discoveryForHandoff(bytes,readInstallation(workspace,baseConfig).installed,baseConfig);
     const machine=readMachineCapture(workspace,captured.captureSha256);
     const checked=await reviewPublisherMachine(bytes,machine.bytes,{installation,captureSha256:captured.captureSha256,jwksSha256:installation.jwksSha256});
     assert.equal(sha(checked.result),captured.reviewSha256);
     console.log('Operator capture reproduced independently',captured.reviewSha256);
   }
   console.log('3. Resume, mount, signed installation.json export, and verifyHandoff passed');
 }finally{
   await running.stop();
 }
 assert.throws(()=>op.resolveActive(pins.origin));
 assert.equal(sha(readFileSync(join(workspace,'slot','active.json'))),parentSha256);

 // 4. Retire workspace cleanly; subsequent startWorkspace must refuse.
 await recoverWorkspace(workspace,op,true);
 assert.throws(()=>op.resolveActive(pins.origin));
 await assert.rejects(startWorkspace(workspace,op));
 console.log('4. Clean stop, retirement, and restart refusal passed (1.51.0 restored)');
}finally{
 rmSync(dir,{recursive:true,force:true});
}
