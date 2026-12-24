// Read-only transport for a live projection from a trusted issuer.
// The issuer owns the path and publishes the head only after its snapshot.
import {constants,openSync,fstatSync,lstatSync,readSync,closeSync,realpathSync} from 'node:fs';
import {isAbsolute,dirname,join} from 'node:path';

const reject=()=>{throw Error('Issuer projection unavailable')};
const checked=value=>{if(!value)reject()};
export function projection(root){
 const service=process.geteuid(),group=process.getegid();
 checked(service!==0&&isAbsolute(root)&&root===realpathSync(root));
 const owner=lstatSync(root);
 function privateOrigin(){
   // No untrusted owner or writable ancestor can replace the projection.
   let dir=root;
   for(;;){
     const info=lstatSync(dir);
     checked(info.isDirectory()&&info.uid!==service&&[0,owner.uid].includes(info.uid)&&
       !(info.mode&0o022));
     if(dir===root)checked(info.ino===owner.ino&&info.dev===owner.dev&&
       info.gid===group&&(info.mode&0o7777)===0o750);
     if(dirname(dir)===dir)return;
     dir=dirname(dir);
   }
 }
 function read(name,max){
   privateOrigin();
   const fd=openSync(join(root,name),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
   try{
     const before=fstatSync(fd,{bigint:true});
     checked(before.isFile()&&before.nlink===1n&&Number(before.uid)===owner.uid&&
       Number(before.gid)===group&&[0o640,0o440].includes(Number(before.mode)&0o7777)&&
       before.size>0n&&before.size<=BigInt(max));
     const bytes=Buffer.alloc(Number(before.size));
     for(let n=0;n<bytes.length;){
       const got=readSync(fd,bytes,n,bytes.length-n,n);
       if(!got)reject();
       n+=got;
     }
     const after=lstatSync(join(root,name),{bigint:true});
     checked(['dev','ino','size','ctimeNs','mtimeNs'].every(k=>before[k]===after[k]));
     privateOrigin();
     return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
   }finally{closeSync(fd)}
 }
 function current(){
   const {head,issuedAt,expiresAt}=read('current.json',16384);
   const now=Math.floor(Date.now()/1000);
   checked(Number.isSafeInteger(issuedAt)&&Number.isSafeInteger(expiresAt)&&
     issuedAt<=now&&now<expiresAt);
   return head;
 }
 async function readDirectory(head){
   const id=head?.directorySha256;
   checked(typeof id==='string'&&/^[a-f0-9]{64}$/.test(id));
   return read(id+'.json',4*1024*1024);
 }
 return {current,readDirectory};
}
