// Operator-only storage. The reviewer supplies a separate pin on every read.
// Never infer the selected capture from filenames or a mutable latest pointer.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {constants,closeSync,fstatSync,lstatSync,openSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');

function pathFor(workspace,pin){
 assert.match(pin,/^[a-f0-9]{64}$/);
 const dir=lstatSync(workspace);
 assert.ok(dir.isDirectory()&&dir.uid===process.getuid()&&(dir.mode&0o077)===0,'Expected private operator workspace');
 return join(workspace,'machine-'+pin+'.json');
}

export function readMachineCapture(workspace,captureSha256){
 const fd=openSync(pathFor(workspace,captureSha256),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
   const stat=fstatSync(fd);
   assert.ok(stat.isFile()&&stat.uid===process.getuid()&&stat.nlink===1&&(stat.mode&0o077)===0,'Unsafe machine capture');
   const bytes=readFileSync(fd);
   assert.equal(sha(bytes),captureSha256,'Machine capture changed');
   return {bytes,captureSha256};
 }finally{closeSync(fd)}
}

export function storeMachineCapture(workspace,bytes,captureSha256){
 assert.ok(Buffer.isBuffer(bytes)&&sha(bytes)===captureSha256);
 writeFileSync(pathFor(workspace,captureSha256),bytes,{flag:'wx',mode:0o600,flush:true});
 readMachineCapture(workspace,captureSha256);
}
