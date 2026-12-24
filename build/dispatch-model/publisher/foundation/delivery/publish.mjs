// Issuer process only. No HTTP input, identity overrides, arbitrary module
// loading or publisher state is accepted by the service entry point.
import {DatabaseSync} from 'node:sqlite';
import {constants,openSync,fstatSync,lstatSync,closeSync,realpathSync,fchmodSync,fchownSync,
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
 function replace(name,bytes,recheck){
   const path=join(root,'.publish-'+randomUUID());
   const file=openSync(path,'wx',0o600);
   try{
     try{
       writeFileSync(file,bytes);
       fchownSync(file,uid,directory.gid);
       fchmodSync(file,0o640);
       fsyncSync(file);
     }finally{closeSync(file)}
     recheck?.();
     renameSync(path,join(root,name));
   }catch(error){try{unlinkSync(path)}catch{}throw error}
   const parent=openSync(root,constants.O_DIRECTORY|constants.O_RDONLY|constants.O_NOFOLLOW);
   try{fsyncSync(parent)}finally{closeSync(parent)}
 }
 return {existing,replace};
}

// Local SQLite locking is released by the OS even if an importer exits.
// This private empty file coordinates CLI and journal writers. The durable
// watermark remains in current.json and the grant database.
function serialized(root,work){
 const target=destination(root);
 const path=join(root,'.projection-writer.sqlite');
 const fd=openSync(path,constants.O_CREAT|constants.O_RDWR|constants.O_NOFOLLOW|constants.O_NONBLOCK,0o600);
 try{
   const info=fstatSync(fd);
   check(info.uid===process.geteuid()&&info.isFile()&&info.nlink===1&&(info.mode&0o7777)===0o600);
   const db=new DatabaseSync(path);
   try{
     db.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE');
     return work(target);
   }finally{db.close()}
 }finally{closeSync(fd)}
}

// Keep the previous high-water mark while invalidating its lease. A fresh
// authenticated projection is the only way to resume private traffic.
function withdraw(root){
 return serialized(root,({existing,replace})=>{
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
 });
}

// Called by trusted issuer code only. The CLI verifies the signed envelope
// before entering this function. The journal verifies under its transaction.
export function commitProjection(root,{head,directory,issuedAt,expiresAt}){
 validateHead(head,PRIVATE_DIRECTORY);
 const body=Buffer.from(JSON.stringify(directory));
 check(body.length<=4194304&&sha(body)===head.directorySha256);
 const doc=JSON.parse(body);
 check(doc.publisher===head.publisher&&doc.type===PRIVATE_DIRECTORY.type);
 readDirectory(doc);
 const recheck=()=>{
   const now=Math.floor(Date.now()/1000);
   check(Number.isSafeInteger(issuedAt)&&Number.isSafeInteger(expiresAt)&&
     issuedAt>=0&&issuedAt<=now&&now<expiresAt);
 };
 recheck();
 serialized(root,({existing,replace})=>{
   const previous=existing('current.json',16384);
   if(previous){
     const prior=JSON.parse(previous);
     follows(head,validateHead(prior.head,PRIVATE_DIRECTORY));
     check(Number.isSafeInteger(prior.issuedAt)&&issuedAt>=prior.issuedAt);
     if(same(prior.head,head)){
       if(prior.withdrawnAt!==undefined)check(issuedAt>prior.withdrawnAt);
     }
   }
   const pointer=Buffer.from(JSON.stringify({head,issuedAt,expiresAt}));
   check(pointer.length<=16384);
   const name=head.directorySha256+'.json',stored=existing(name,4194304);
   if(stored)check(same(stored,body));
   else replace(name,body,recheck);
   recheck();
   if(!same(previous,pointer))replace('current.json',pointer,recheck);
 });
}

export async function publishCurrent({authority,root,lease}){
 try{
   const output=await authority.projectDirectory();
   let published=false;
   await output.assertCurrent(()=>{
     check(!published);
     const {issuedAt,expiresAt}=lease(structuredClone(output.head));
     commitProjection(root,{head:output.head,directory:output.directory,issuedAt,expiresAt});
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
