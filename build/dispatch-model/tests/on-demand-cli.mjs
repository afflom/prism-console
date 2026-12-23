import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {request} from 'node:http';
import {generateKeyPairSync,sign} from 'node:crypto';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
const dir=mkdtempSync(join(tmpdir(),'testnet-cli-')),workspace=join(dir,'state');
const args=action=>['publisher/testnet.mjs',action,workspace,...action==='stop'?[]:['tests/on-demand-operator.mjs']];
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
 assert.deepEqual(observed,['Disposable MCP route checked','Running']);
}
try{
 await launch('start');
 const identity=()=>readFileSync(join(workspace,'selection.json'));
 const initial=identity();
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
 await launch('resume');
 assert.ok(initial.equals(identity()));
 await readMember();
 child.kill('SIGKILL');
 assert.equal((await exit)[1],'SIGKILL');
 run('recover');
 await launch('resume');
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
