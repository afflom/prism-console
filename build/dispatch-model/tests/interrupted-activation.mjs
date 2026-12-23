// Interrupt the child after active file readback but before the mount.
// Only a detached statement and its signature cross the process boundary.
import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {materializedOperator} from '../publisher/adapter.mjs';
import {startWorkspace,recoverWorkspace} from '../publisher/on-demand.mjs';
import {canonical} from '../verifier/canonical.mjs';
import {verifyHandoff} from '../publisher/installation.mjs';

if(process.argv[1]===import.meta.filename){
 const [{workspace,review,packageDirectory,authorizationKey,directory}]=await once(process,'message');
 const operator=materializedOperator(workspace,{review,packageDirectory,authorizationKey,
   bindings:()=>({directory}),authorize:async bytes=>{
     process.send(bytes.toString());
     return (await once(process,'message'))[0];
   }});
 const original=operator.activate;
 operator.activate=async(pins,root)=>{
   await original(pins,root);
   process.kill(process.pid,'SIGKILL');
 };
 await startWorkspace(workspace,operator);
 throw Error('Expected interruption');
}

export async function interruptAndRecover(workspace,config,pins,operator){
 const {review,packageDirectory,authorizationKey}=config;
 const {directory}=await config.bindings(pins);
 const child=fork(import.meta.filename,[],{env:{},execArgv:[],timeout:60000});
 const exit=once(child,'exit');
 try{
   child.send({workspace,review,packageDirectory,authorizationKey,directory});
   const data=await Promise.race([once(child,'message'),exit]);
   assert.equal(typeof data[0],'string','Activation failed');
   assert.deepEqual(JSON.parse(data[0]).pins,pins);
   child.send(await config.authorize(Buffer.from(data[0])));
   assert.equal((await exit)[1],'SIGKILL');
 }finally{if(!child.signalCode&&child.exitCode===null)child.kill()}
 assert.deepEqual(operator.resolveActive(pins.origin),pins);
 await recoverWorkspace(workspace,operator);
 assert.throws(()=>operator.resolveActive(pins.origin));
 assert.ok(readFileSync(join(workspace,'slot','active.json')).equals(readFileSync(join(workspace,'recovery-1.51.0.json'))));
}
export function checkExport(workspace,config,pins){
 const output=JSON.parse(readFileSync(join(workspace,'installation.json')));
 const receipt=Buffer.from(canonical(output.receipt)),recovery=Buffer.from(canonical(output.recovery));
 const handoff={receipt,recovery,signature:output.signature};
 const installed=verifyHandoff(config,pins,handoff);
 assert.deepEqual(installed,output.installed);
 const unrelated=structuredClone(output.recovery);
 unrelated.interrupted.slotSha256='f'.repeat(64);
 assert.throws(()=>verifyHandoff(config,pins,{...handoff,recovery:Buffer.from(canonical(unrelated))}),/Unrelated recovery/);
 assert.throws(()=>verifyHandoff(config,pins,{...handoff,signature:'AA'}),/Unauthenticated/);
 return {installed,...handoff};
}
