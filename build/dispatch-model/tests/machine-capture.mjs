import assert from 'node:assert/strict';
import {chmodSync,linkSync,mkdtempSync,rmSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {readMachineCapture,storeMachineCapture} from '../publisher/machine-capture.mjs';

const workspace=mkdtempSync(join(tmpdir(),'capture-test-'));
try{
 const bytes=Buffer.from('private test record');
 const pin=createHash('sha256').update(bytes).digest('hex');
 const file=join(workspace,'machine-'+pin+'.json');
 const read=()=>readMachineCapture(workspace,pin);
 assert.throws(()=>readMachineCapture(workspace,'../capture'));
 assert.throws(()=>storeMachineCapture(workspace,bytes,'0'.repeat(64)));
 storeMachineCapture(workspace,bytes,pin);
 assert.deepEqual(read(),{bytes,captureSha256:pin});
 assert.throws(()=>storeMachineCapture(workspace,bytes,pin),{code:'EEXIST'});
 chmodSync(file,0o644);
 assert.throws(read,/Unsafe machine capture/);
 chmodSync(file,0o600);
 chmodSync(workspace,0o755);
 assert.throws(read,/private operator workspace/);
 chmodSync(workspace,0o700);
 linkSync(file,file+'.link');
 assert.throws(read,/Unsafe machine capture/);
 unlinkSync(file+'.link');
 writeFileSync(file,'changed');
 assert.throws(read,/capture changed/);
 unlinkSync(file);
 symlinkSync('missing',file);
 assert.throws(read,{code:'ELOOP'});
 console.log('Private machine capture round trip and eight refusals passed');
}finally{rmSync(workspace,{recursive:true,force:true})}
