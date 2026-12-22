// Verify that a named Testnet speaks both the compiler and private revision
// protocols. An older translator can serve one but reject the other.
import assert from 'node:assert/strict';
import {digest} from '../verifier/lowering.mjs';
import {verifySession} from '../verifier/publisher-session.mjs';
export async function checkNamedSession({rpc,subject,expectedSource}){
 const edits=[{op:'setTitle',value:'Named Testnet preview'}];
 const options={subject,expectedSource,edits};
 const replies=new Map();
 const call=async(name,args={})=>{
   const result=await rpc(name,args);
   replies.set(args.action??name,result);
   return result;
 };
 const result=await verifySession(call,options);
 // Mutate only the in-memory observations. Never write or preview as
 // another principal. A passing compiler alone cannot satisfy this test.
 const original=replies.get('rebuild_workspace').checkpoint;
 const changed={...original,baseSource:'blake3:'+'f'.repeat(64)};
 const stale={checkpoint:changed,checkpointBlake3:'blake3:'+digest(changed)};
 const wrong={checkpointBlake3:'blake3:'+'1'.repeat(64)};
 const faults=[
  {rebuild_workspace:stale,preview_revision:stale},
  {rebuild_workspace:wrong,preview_revision:wrong},
  {preview_revision:{checkpoint:{...original,unexpected:true}}},
  {who_am_i:{uri:'uor://other'}},
  {list:{owner:'uor://other'}},
  {rebuild_workspace:{checkpointBlake3:'invalid'}},
  {preview_revision:{error:'draftId required'}},
  {preview_revision:{checkpointBlake3:'blake3:'+'0'.repeat(64)}},
  {preview_revision:{checkpoint:{operations:[]}}}
 ];
 for(const changes of faults){
   await assert.rejects(verifySession(async(name,args={})=>{
     const id=args.action??name;
     return {...replies.get(id),...changes[id]};
   },options),assert.AssertionError);
 }
 return {...result,refused:faults.length};
}
