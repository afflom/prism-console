import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {cpSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {request} from 'node:http';
import {generateKeyPairSync,sign} from 'node:crypto';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
const dir=mkdtempSync(join(tmpdir(),'testnet-cli-')),workspace=join(dir,'state');
const materialized=process.argv.includes('--materialized');
if(materialized){
 const pair=generateKeyPairSync('ed25519');
 const config=join(dir,'operator.mjs');
 const review={origin:'https://bridge.test',
   imageSha256:'a33a0f8cfe04a848704cd51427541db6d14675ffda0afcc89d10e1e60d6d6385',
   requestSha256:'0b713bcc661d7599b03fd53a74af99daf556eba4725e86ed3ae95754cf88640c',
   packageManifestSha256:'9c131e6621dfd30a456292b51b488e5f1c96389208ef1e40e43e1dfba73d916f'};
 writeFileSync(config,`import {sign,createPrivateKey} from 'node:crypto';
 const key=createPrivateKey({key:${JSON.stringify(pair.privateKey.export({format:'jwk'}))},format:'jwk'});
 export default {
   modelBytes:(await import('node:fs')).readFileSync('tests/peer-origin.json'),packageDirectory:'build/demand-local-1',review:${JSON.stringify(review)},
   authorizationKey:${JSON.stringify(pair.publicKey.export({format:'jwk'}))},
   authorize:bytes=>sign(null,process.env.BAD_AUTH?Buffer.alloc(1):bytes,key).toString('base64url'),
   bindings:()=>({directory:{type:'prism.publisher.directory.v1',publisher:'uor://uor.foundation',issuedCertificates:[]}})
 };`,{mode:0o600});
 process.env.PRISM_OPERATOR_CONFIG=config;
}
const args=action=>['publisher/testnet.mjs',action,workspace,...action==='stop'?[]:[materialized?'publisher/adapter.mjs':'tests/on-demand-operator.mjs']];
const run=(action,expected=0)=>{
 const result=spawnSync(process.execPath,args(action),{encoding:'utf8',timeout:60000});
 assert.equal(result.status,expected,result.stderr.slice(-500));
 return result;
};
const pair=generateKeyPairSync('ed25519'),key=pair.publicKey.export({format:'jwk'}).x;
const handle='ondemand-member';
function send(host,path,body,authorization){
 return new Promise((resolve,reject)=>{
   const req=request({socketPath:join(workspace,'testnet.sock'),path,method:'POST',
     headers:{host,'content-type':'application/json',...(authorization?{authorization}:{})}},res=>{
     const parts=[];
     res.on('data',part=>parts.push(part));
     res.on('end',()=>resolve({status:res.statusCode,ledger:res.headers['x-prism-ledger'],text:Buffer.concat(parts).toString()}));
     res.on('error',reject);
   });
   req.on('error',reject);
   req.end(body);
 });
}
async function gql(query,variables={},authorization){
 const body=JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'execute_graphql',arguments:{query,variables}}});
 const r=await send('bridge.test','/mcp',body,authorization);
 assert.equal(r.status,200);
 assert.equal(r.ledger,JSON.parse(readFileSync(join(workspace,'selection.json'))).ledgerSha256);
 const result=JSON.parse(r.text).result;
 assert.ok(!result.isError);
 return result.structuredContent.data;
}
async function readMember(){
 const msg='uor1.'+Buffer.from(JSON.stringify({sub:'uor://'+handle,publicKeyRaw:key,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 const token='Bearer '+msg+'.'+sign(null,Buffer.from(msg),pair.privateKey).toString('base64url');
 const {userAccount}=await gql('{ userAccount }',{},token);
 assert.equal(userAccount.account.handle,handle);
 assert.equal(userAccount.account.publicKeyRaw??userAccount.account.publicKey.raw,key);
 assert.equal(userAccount.account.role,'member');
}
let child,exit;
async function launch(action){
 child=spawn(process.execPath,args(action),{stdio:['ignore','pipe','inherit'],timeout:120000});
 exit=once(child,'exit');
 const lines=createInterface({input:child.stdout});
 const observed=[];
 for await(const line of lines){
   observed.push(line);
   if(line==='Running')break;
 }
 assert.deepEqual(observed,materialized?['Running']:['Disposable MCP route checked','Running']);
}
try{
 await launch('start');
 const identity=()=>readFileSync(join(workspace,'selection.json'));
 const initial=identity();
 const active=join(workspace,'slot','active.json');
 const archive=join(workspace,'recovery-1.51.0.json');
 if(materialized){
   for(const path of [active,join(workspace,'activation.json')]){
     const original=readFileSync(path);
     writeFileSync(path,path===active?readFileSync(archive):'{}');
     assert.equal((await send('bridge.test','/mcp','{}')).status,503);
     writeFileSync(path,original);
   }
 }
 assert.equal((await send('prism.uor.foundation','/mcp','{}')).status,403);
 assert.equal((await send('bridge.test','//prism.uor.foundation/mcp','{}')).status,403);
 const {prepareAccountEnrollmentStatement:p}=await gql(
   'query($h:String!,$pk:String!){prepareAccountEnrollmentStatement(handle:$h,publicKeyRaw:$pk)}',{h:handle,pk:key});
 const d={payloadType:p.payloadType,payloadBase64:p.payloadBase64,publicKeyRaw:key,
    signatureBase64:sign(null,Buffer.from(p.paeBase64,'base64'),pair.privateKey).toString('base64')};
 const {registerUserAccount}=await gql('mutation($d:JSON!){registerUserAccount(dsseEnvelope:$d)}',{d});
 assert.equal(registerUserAccount.enrolled,true);
 await readMember();
 for(const action of ['start','resume','retire','recover'])run(action,1);
 run('stop');
 assert.equal((await exit)[0],0);
 if(materialized){
   assert.ok(readFileSync(active).equals(readFileSync(archive)));
   process.env.BAD_AUTH='1';
   assert.match(run('resume',1).stderr,/Invalid Testnet authorization/);
   delete process.env.BAD_AUTH;
   assert.ok(readFileSync(active).equals(readFileSync(archive)));
 }
 await launch('resume');
 assert.ok(initial.equals(identity()));
 await readMember();
 child.kill('SIGKILL');
 assert.equal((await exit)[1],'SIGKILL');
 run('recover');
 await launch('resume');
 if(materialized){
   const result=JSON.parse(readFileSync(join(workspace,'installation.json')));
   assert.deepEqual(result.recovery.interrupted,JSON.parse(initial));
   assert.deepEqual(result.recovery.restarted,JSON.parse(initial));
   assert.equal(result.installed.ledger.ledgerSha256,JSON.parse(initial).ledgerSha256);
   assert.equal(result.installed.recoveryReportSha256,result.receipt.recoveryReportSha256);
   const out=join(dir,'export');
   const exportRun=()=>spawnSync(process.execPath,['publisher/export-installation.mjs',workspace,out],{encoding:'utf8',timeout:60000});
   const exported=exportRun();
   assert.equal(exported.status,0,exported.stderr.slice(-500));
   assert.deepEqual(JSON.parse(readFileSync(join(out,'installation.json'))),result);
   if(process.argv.includes('--package-only')){
     const {verifyHandoff}=await import('../publisher/installation.mjs');
     const {default:config}=await import(process.env.PRISM_OPERATOR_CONFIG);
     const {canonical}=await import('../verifier/canonical.mjs');
     const handoff={receipt:Buffer.from(canonical(result.receipt)),recovery:Buffer.from(canonical(result.recovery)),signature:result.signature};
     const check=()=>verifyHandoff(config,JSON.parse(initial),handoff);
     assert.deepEqual(check(),result.installed);
     const copy=join(dir,'substituted');
     cpSync(config.packageDirectory,copy,{recursive:true});
     const target=join(copy,'recovery-1.51.0.json');
     writeFileSync(target,Buffer.concat([readFileSync(target),Buffer.from(' ')]));
     assert.throws(()=>verifyHandoff({...config,packageDirectory:copy},JSON.parse(initial),handoff),/Different recovery archive/);
   }
 }
 assert.ok(initial.equals(identity()));
 await readMember();
 run('stop');
 assert.equal((await exit)[0],0);
 run('retire');
 assert.match(run('resume',1).stderr,/Workspace retired/);
 console.log('Disposable workspace started, exclusivity checked, stopped, resumed, interrupted, recovered and retired');
}finally{
 if(child&&child.exitCode===null&&!child.signalCode){child.kill('SIGKILL');await exit}
 rmSync(dir,{recursive:true,force:true});
}
