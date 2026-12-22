// A disposable identity authority for tests/cross-os-identity.mjs: one
// process, one Ed25519 key, one loopback HTTP endpoint. It signs a projection
// statement only for the holder it was provisioned with.
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import http from 'node:http';
const [role,uri]=process.argv.slice(2);
const namespace='uor://uor/prisms/namespace-identity';
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const pair=generateKeyPairSync('ed25519'),stranger=generateKeyPairSync('ed25519');
let grant=null,fault=null,served=0;
const server=http.createServer((request,response)=>{
 let text='';
 request.on('data',chunk=>{text+=chunk});
 request.on('end',()=>{
   const send=(status,value)=>{response.writeHead(status,{'content-type':'application/json'});response.end(JSON.stringify(value))};
   try{
     if(request.method!=='POST'||request.url!=='/resolve')return send(405,{});
     served++;
     const {subject,nonce,challenge,step,audience}=JSON.parse(text);
     if(!grant||subject!==grant.subject||fault==='absent')return send(404,{error:'NO_RECORD'});
     const now=Math.floor(Date.now()/1000),age=fault==='expired'?31:0;
     const holder=digest([nonce,challenge,grant.subject,fault==='key'?'A'.repeat(43):grant.key]);
     const revision=digest(['grant',grant.subject,grant.key,fault==='revision'&&step===3?'next':'current']);
     const payload=['prism.identity.projection.v1',audience,fault==='namespace'?'uor://other/prisms/namespace-identity':namespace,
       uri,step,nonce,challenge,holder,revision,fault==='revoked'?'revoked':'active',now-age,now+30-age];
     const signer=fault==='signer'?stranger:pair;
     send(200,{payload,signature:sign(null,Buffer.from(JSON.stringify(payload)),signer.privateKey).toString('base64url')});
   }catch{send(400,{})}
 });
});
server.listen(0,'127.0.0.1',()=>process.send({role,port:server.address().port,key:pair.publicKey.export({format:'jwk'}).x}));
process.on('message',message=>{
 if('grant' in message)grant=message.grant;
 if('fault' in message)fault=message.fault;
 process.send({served});
});
