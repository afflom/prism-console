// Reuse the enrolled member's separate contributor process. Only a disposable
// workspace key crosses IPC. The revision reference stays inside this run.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';

export async function foundingRevision({send,restart,identity,expectedSource}){
 const key=randomBytes(32).toString('base64url');
 const connect=async key=>{
  await send('connect',{key});
  const {value:who,isError}=await send('call',{name:'who_am_i',args:{}});
  assert.equal(isError,false);
  for(const field of ['publicKeyRaw','uri','owner','role','isMaintainer','isDelegatedAgent'])
   assert.equal(who[field],identity[field],field);
  assert.equal(who.role,'contributor');
  assert.equal(who.isMaintainer,false);
  assert.equal(who.isDelegatedAgent,true);
 };
 async function draft(action,fields){
  const reply=await send('call',{name:'prism_workspace_draft',args:{action,expectedSource,...fields}});
  assert.equal(reply.isError,false,action+' '+reply.value?.code);
  return reply.value;
 }
 await connect(key);
 const edits=[{op:'setTitle',value:'Foundation contribution'}];
 const plan=await draft('preview_revision',{edits});
 assert.deepEqual(plan.checkpoint.operations,edits);
 const {reference,sealed,checkpointBlake3}=await draft('save_revision',{edits,expectedCheckpoint:plan.checkpointBlake3});
 assert.equal(sealed,true);
 assert.ok(reference&&checkpointBlake3);
 assert.equal(checkpointBlake3,plan.checkpointBlake3);
 await send('close');
 await restart();
 await connect(randomBytes(32).toString('base64url'));
 const denied=await send('call',{name:'prism_workspace_draft',args:{action:'open_revision',expectedSource,reference}});
 assert.equal(denied.isError,true);
 assert.equal(denied.value.code,'REVISION_UNAVAILABLE');
 await connect(key);
 const resumed=await draft('open_revision',{reference});
 assert.equal(resumed.checkpointBlake3,checkpointBlake3);
 assert.deepEqual(resumed.checkpoint.operations,edits);
 console.log('Separate contributor sealed and resumed the same edit after gateway restart. Wrong draft key refused.');
}
