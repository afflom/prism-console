// Only the private operator loads this hook. It has a pinned public key,
// no signing capability and no public network listener.
import assert from 'node:assert/strict';
import {createServer,request} from 'node:http';
import {once} from 'node:events';
import {join} from 'node:path';
import {lstatSync,readFileSync,unlinkSync} from 'node:fs';
import {prepareStewardApproval,reopenApprovedMember} from './founding-access.mjs';

function socket(root){
 const stat=lstatSync(root);
 assert.ok(stat.isDirectory()&&stat.uid===process.getuid()&&!(stat.mode&0o077));
 return join(root,'steward.sock');
}
const limit=1024*1024;
async function read(stream){
 let size=0;
 const chunks=[];
 for await(const chunk of stream){
   size+=chunk.length;
   assert.ok(size<=limit);
   chunks.push(chunk);
 }
 return Buffer.concat(chunks);
}
export function stewardControl(stewardKey){
 assert.match(stewardKey,/^[A-Za-z0-9_-]{43}$/);
 return async function listen({workspace,gateway,installation}){
   const path=socket(workspace);
   const stale=lstatSync(path,{throwIfNoEntry:false});
   if(stale){assert.ok(stale.isSocket());unlinkSync(path)}
   const server=createServer(async(req,res)=>{
     try{
       assert.equal(req.method,'POST');
       assert.ok(['/prepare','/apply'].includes(req.url));
       const {subject,publicKeyRaw,enrollment,signature}=JSON.parse(await read(req));
       const {verifiedPackage,installationBytes}=installation();
       const trust={enrollment,verifiedPackage,installationSha256:verifiedPackage.receiptSha256,
         sequence:gateway.nextSequence,stewardKey};
       const change={subject,publicKeyRaw,installationBytes,directory:gateway.directory};
       const response=req.url==='/prepare'?prepareStewardApproval(change,trust):
         JSON.stringify((await reopenApprovedMember(gateway,change,trust,signature)).receipt);
       res.writeHead(200,{'cache-control':'no-store'}).end(response);
     }catch{res.writeHead(403).end()}
   });
   server.requestTimeout=15000;
   server.listen(path);
   await once(server,'listening');
   return ()=>new Promise((resolve,reject)=>{
     server.close(error=>error?reject(error):resolve());
     server.closeAllConnections();
   });
 };
}
export function stewardRequest(root,action,change){
 assert.ok(['prepare','apply'].includes(action));
 return new Promise((resolve,reject)=>{
   const req=request({socketPath:socket(root),path:'/'+action,method:'POST',agent:false},res=>{
     if(res.statusCode!==200){res.resume();reject(Error('Steward request refused'));return}
     read(res).then(resolve,reject);
   });
   req.on('error',reject);
   req.end(JSON.stringify(change));
 });
}
if(process.argv[1]===import.meta.filename){
 const [action,root,account,report,detached,...extra]=process.argv.slice(2);
 assert.ok(!extra.length&&report&&(action==='apply'?detached:action==='prepare'&&!detached));
 const {subject,publicKeyRaw}=JSON.parse(readFileSync(account));
 const enrollment=JSON.parse(readFileSync(report));
 const signature=detached?readFileSync(detached,'utf8').trim():undefined;
 process.stdout.write(await stewardRequest(root,action,{subject,publicKeyRaw,enrollment,signature}));
}
