// Issuer process only. No HTTP input, identity overrides, arbitrary module
// loading or publisher state is accepted by the service entry point.
import {constants,openSync,lstatSync,closeSync,realpathSync,fchmodSync,fchownSync,
  fsyncSync,readFileSync,writeFileSync,renameSync,unlinkSync} from 'node:fs';
import {join,isAbsolute,dirname} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {publisherHost} from './host.mjs';
import {validateHead,follows} from './issuer-snapshot.mjs';

const {PRIVATE_DIRECTORY,readDirectory}=publisherHost(null);
const check=x=>{if(!x)throw Error('Projection publication refused')};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function destination(root){
 check(isAbsolute(root)&&root===realpathSync(root));
 const uid=process.geteuid(),directory=lstatSync(root);
 check(directory.uid===uid&&(directory.mode&0o7777)===0o750);
 for(let path=root;;path=dirname(path)){
   const info=lstatSync(path);
   check(info.isDirectory()&&[0,uid].includes(info.uid)&&!(info.mode&0o022));
   if(dirname(path)===path)break;
 }
 function existing(name,max){
   const path=join(root,name);
   const info=lstatSync(path,{throwIfNoEntry:false});
   if(!info)return;
   check(info.isFile()&&info.nlink===1&&info.uid===uid&&info.gid===directory.gid&&
     [0o640,0o440].includes(info.mode&0o7777)&&info.size>0&&info.size<=max);
   return readFileSync(path,{flag:constants.O_RDONLY|constants.O_NOFOLLOW});
 }
 function replace(name,bytes){
   const path=join(root,'.publish-'+randomUUID());
   const file=openSync(path,'wx',0o600);
   try{
     try{
       writeFileSync(file,bytes);
       fchownSync(file,uid,directory.gid);
       fchmodSync(file,0o640);
       fsyncSync(file);
     }finally{closeSync(file)}
     renameSync(path,join(root,name));
   }catch(error){try{unlinkSync(path)}catch{}throw error}
   const parent=openSync(root,constants.O_DIRECTORY|constants.O_RDONLY|constants.O_NOFOLLOW);
   try{fsyncSync(parent)}finally{closeSync(parent)}
 }
 return {existing,replace};
}

// Keep the previous high-water mark while invalidating its lease. A fresh
// authenticated projection is the only way to resume private traffic.
function withdraw(root){
 const {existing,replace}=destination(root);
 const bytes=existing('current.json',16384);
 if(!bytes)return;
 const prior=JSON.parse(bytes);
 validateHead(prior.head,PRIVATE_DIRECTORY);
 check(Number.isSafeInteger(prior.issuedAt));
 const withdrawnAt=Math.max(prior.withdrawnAt??0,Math.floor(Date.now()/1000));
 const body=Buffer.from(JSON.stringify({head:prior.head,issuedAt:prior.issuedAt,
   expiresAt:prior.issuedAt,withdrawnAt}));
 check(body.length<=16384);
 replace('current.json',body);
}

// The journal calls commit synchronously under its write transaction only
// after rechecking the authenticated head, receipt and approvals.
export async function publishCurrent({authority,root,lease}){
 try{
   const output=await authority.projectDirectory();
   const head=validateHead(structuredClone(output.head),PRIVATE_DIRECTORY);
   const body=Buffer.from(JSON.stringify(output.directory));
   check(body.length<=4194304&&sha(body)===head.directorySha256);
   const doc=JSON.parse(body);
   check(doc.publisher===head.publisher&&doc.type===PRIVATE_DIRECTORY.type);
   readDirectory(doc);
   let published=false;
   await output.assertCurrent(()=>{
     check(!published);
     const {existing,replace}=destination(root);
     const previous=existing('current.json',16384);
     const prior=previous&&JSON.parse(previous);
     if(previous)follows(head,validateHead(prior.head,PRIVATE_DIRECTORY));
     const {issuedAt,expiresAt}=lease(structuredClone(head));
     const now=Math.floor(Date.now()/1000);
     check(Number.isSafeInteger(issuedAt)&&Number.isSafeInteger(expiresAt)&&
       issuedAt<=now&&now<expiresAt&&(!prior||issuedAt>=prior.issuedAt));
     if(prior?.withdrawnAt!==undefined&&same(prior.head,head))check(issuedAt>prior.withdrawnAt);
     const pointer=Buffer.from(JSON.stringify({head,issuedAt,expiresAt}));
     check(pointer.length<=16384);
     const name=head.directorySha256+'.json',stored=existing(name,4194304);
     if(stored)check(same(stored,body));
     else replace(name,body);
     check(Math.floor(Date.now()/1000)<expiresAt);
     if(!same(previous,pointer))replace('current.json',pointer);
     published=true;
   });
   check(published);
 }catch{throw Error('Issuer publication refused. Check authority, continuity, lease and projection storage.')}
}

// Register before initial catch-up. A change signal never supplies an
// appointment, a head or lease. Fetch all three from the trusted issuer.
export async function connectPublisher({root,lease,currentAuthority,onConfirmed}){
 let tail=Promise.resolve(),stopped=false;
 const refresh=()=>{
   check(!stopped);
   const run=tail.then(async()=>{
     try{await publishCurrent({authority:await currentAuthority(),root,lease})}
     catch{
       try{withdraw(root)}
       catch{throw Error('Cannot withdraw the prior projection. Isolate private traffic immediately.')}
       throw Error('Issuer publication failed. Previous lease withdrawn. Reconcile before acknowledgment.');
     }
   });
   tail=run.catch(()=>{});
   return run;
 };
 const unsubscribe=onConfirmed(refresh);
 check(typeof unsubscribe==='function');
 async function close(){stopped=true;unsubscribe();await tail}
 try{await refresh()}catch(error){await close();throw error}
 return {refresh,close};
}
