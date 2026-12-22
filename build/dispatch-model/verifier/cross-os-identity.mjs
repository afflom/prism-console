// Review of a cross-OS identity record written by tests/cross-os-identity.mjs.
// The expected outcome of every scenario is fixed here, not read from the
// record. A difference is listed under the acceptance item it belongs to.
export const expected={
 'both-endpoints-agree':'verified',
 'unconfigured-binding':'incomplete',
 'missing-peer':'incomplete',
 'inconsistent-namespace':'failed',
 'mismatched-key':'failed',
 'unanchored-signer':'failed',
 'expired':'failed',
 'absent-record':'failed',
 'authority-revision-changed':'failed',
 'authority-moved':'failed',
 'revoked-after-success':'failed',
 'unavailable-peer':'incomplete'
};
const item={'both-endpoints-agree':1,'authority-revision-changed':1,'authority-moved':1,'unavailable-peer':3};
const status={verified:200,failed:403,incomplete:503};
const hex=/^[a-f0-9]{64}$/;
export function reviewCrossOsIdentity(record){
 const open=[],note=(n,scenario,what)=>open.push({item:n,scenario,what});
 const rows=new Map((record.matrix??[]).map(row=>[row.scenario,row]));
 const endpoints=record.endpoints??[];
 if(endpoints.length!==3||new Set(endpoints.map(e=>e.pid)).size!==3||new Set(endpoints.map(e=>e.address)).size!==3||
    new Set(endpoints.map(e=>e.publicKey)).size!==3)note(1,'endpoints','three separate endpoint processes with separate keys are required');
 for(const end of endpoints)if(!(end.served>=1))note(1,'endpoints',end.role+' endpoint was never queried');
 for(const [scenario,want] of Object.entries(expected)){
   const row=rows.get(scenario),n=item[scenario]??2;
   if(!row){note(n,scenario,'scenario missing');continue}
   for(const engine of ['native','portable']){
     const seen=row.route?.[engine];
     if(!seen){note(n,scenario,engine+' route observation missing');continue}
     if(seen.mcpAuthenticated!==true)note(3,scenario,engine+' client was not authenticated through MCP');
     if(seen.verdict!==want||seen.status!==status[want])note(n,scenario,engine+' route gave '+seen.status+' '+seen.verdict+', expected '+status[want]+' '+want);
     if(!hex.test(seen.responseSha256??''))note(n,scenario,engine+' response digest missing');
     if(want==='verified'){
       const made=seen.statements??[];
       if(made.length!==4||made.some((s,i)=>s.step!==i||s.status!=='active'||s.signatureValid!==true||!hex.test(s.sha256??''))||
          new Set(made.map(s=>s.revision)).size!==1||made.map(s=>s.provider).join()!==[0,1,2,0].map(i=>endpoints[i]?.uri).join()||
          seen.holderBound!==true||seen.namespaceBound!==true)note(1,scenario,engine+' statements do not bind both endpoints to the namespace');
       if(!hex.test(seen.authorityRevision??''))note(1,scenario,engine+' authority revision missing');
     }else{
       if(seen.statements)note(n,scenario,engine+' statements returned without a verified verdict');
       if(want==='incomplete'&&!seen.missing)note(3,scenario,engine+' incomplete result does not name what is missing');
     }
   }
   const browser=row.browser;
   if(!browser)note(3,scenario,'browser observation missing');
   else{
     if(browser.verdict!==want)note(3,scenario,'browser verdict '+browser.verdict+' differs from '+want);
     if(browser.samePrincipalInvariant!==(want==='verified')||Boolean(browser.signedPeer)!==(want==='verified'))
       note(3,scenario,'browser success flag disagrees with its verdict');
   }
   if(scenario==='revoked-after-success'&&row.priorSuccess!==true)note(2,scenario,'no success was observed before the revocation');
   if(scenario==='unavailable-peer'&&!(row.route?.native?.endpointResponses??[]).some(call=>call.role==='peer'&&call.unreachable===true))
     note(3,scenario,'the peer endpoint was reachable');
 }
 for(const scenario of rows.keys())if(!(scenario in expected))note(2,scenario,'unknown scenario');
 const text=JSON.stringify(record);
 if(/Bearer |uor1\./.test(text))note(1,'record','a credential appears in the record');
 const met=n=>({met:!open.some(entry=>entry.item===n)});
 return {items:{1:met(1),2:met(2),3:met(3)},open};
}
