// Called by the interaction replay so the same extracted functions and
// expression interpreter are exercised with controlled asynchronous effects.
import assert from 'node:assert/strict';

export async function checkPrivateEffects(make){
 const agent={agentAlias:'worker',agentPublicKeyRaw:'selected',source:'user-account'};
 const other={...agent,agentPublicKeyRaw:'other'};
 const ledger={...agent,source:'ledger',delegatorUri:'uor://ada/device'};
 function session(fault){
  const calls=[];
  const state={userAccount:{agents:[agent,other]},custody:{publicKeyRaw:'owner'}};
  const api=make({
   state,
   deriveDraftKey:async()=> 'draft',
   mcpCall:async(...args)=>{
    calls.push(args);
    return {isError:fault==='tool',structuredContent:{isError:fault==='nested',
     executionResult:fault==='missing'?{}:{nextState:0}}};
   },
   commitAccountUpdate:async value=>{
    calls.push(['update',value]);
    return {account:fault==='unchanged'?state.userAccount:value};
   },
   gql:async(query,variables,options)=>{
    assert.deepEqual(options,{requireAuth:true});
    if(query.includes('prepareAgentRevocationStatement')){
     calls.push(['prepare',variables]);
     if(fault==='lock')state.sessionLocked=true;
     return {prepareAgentRevocationStatement:{paeBase64:'sign',payloadType:'type',payloadBase64:'bytes'}};
    }
    calls.push(['submit',variables]);
    return {revokeAgentDelegation:fault==='receipt'?{}:{revocationUuid:'ack'}};
   },
   preparedStatement:()=>({predicate:{type:'uor.agent.revocation.v1',agentAlias:fault==='alias'?'other':'worker',ownerAlias:'ada'}}),
   signPaeB64:async value=>{
    calls.push(['sign',value]);
    if(fault==='switch')state.custody.publicKeyRaw='replacement';
    return 'signature';
   },
   pushNotification:topic=>calls.push(['notice',topic])
  });
  return {api,calls,state};
 }
 const {api,calls}=session(),status={};
 await api.runPrivateRow('uor://app',status);
 assert.deepEqual(calls.pop(),['tools/call',{name:'prism_run_app',arguments:{uri:'uor://app'}},
  {requireAuth:true,headers:{'x-uor-draft-key':'draft'}}]);
 assert.match(status.textContent,/0/);
 for(const fault of ['tool','nested','missing'])
  await assert.rejects(session(fault).api.runPrivateRow('uor://app'),/no transition/);
 await api.revokeSelectedAssistant(agent);
 assert.deepEqual(calls.splice(0),[['update',{agents:[{...agent,revoked:true},other]}],['notice','account']]);
 for(const agents of [[other],[agent,agent]]){
  const changed=session();
  changed.state.userAccount.agents=agents;
  await assert.rejects(changed.api.revokeSelectedAssistant(agent),/Assistant changed/);
  assert.deepEqual(changed.calls,[]);
 }
 await assert.rejects(session('unchanged').api.revokeSelectedAssistant(agent),/unconfirmed/);
 await api.revokeSelectedAssistant(ledger);
 assert.deepEqual(calls,[['prepare',{o:'ada',a:'worker'}],['sign','sign'],
  ['submit',{d:{payloadType:'type',payloadBase64:'bytes',signatureBase64:'signature',publicKeyRaw:'owner'}}],['notice','account']]);
 for(const [fault,last] of [['alias','prepare'],['lock','prepare'],['switch','sign'],['receipt','submit']]){
  const changed=session(fault);
  await assert.rejects(changed.api.revokeSelectedAssistant(ledger),/Revocation does not identify|Signer changed|Missing revocation receipt/);
  assert.equal(changed.calls.at(-1)[0],last);
 }
 console.log('Private run, both revocations and ten refusal paths verified');
}
