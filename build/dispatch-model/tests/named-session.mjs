// Verify that a named Testnet speaks both the compiler and private revision
// protocols. An older translator can serve one but reject the other.
import assert from 'node:assert/strict';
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
 const faults=[
  ['who_am_i',{uri:'uor://other'}],
  ['list',{owner:'uor://other'}],
  ['rebuild_workspace',{checkpointBlake3:'invalid'}],
  ['preview_revision',{error:'draftId required'}],
  ['preview_revision',{checkpointBlake3:'blake3:'+'0'.repeat(64)}],
  ['preview_revision',{checkpoint:{operations:[]}}]
 ];
 for(const [key,change] of faults){
   await assert.rejects(verifySession(async(name,args={})=>{
     const id=args.action??name;
     return {...replies.get(id),...id===key?change:{}};
   },options),assert.AssertionError);
 }
 return {...result,refused:faults.length};
}
