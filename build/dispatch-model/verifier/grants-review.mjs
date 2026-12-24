import assert from 'node:assert/strict';

export function reviewGrants(candidate,bundleSha256,graph,sharing){
 const sharingId='J-27-capability-grant-and-stream-sharing';
 const grantSteps=['/mcp#prism_issue_capability_grant','/mcp#X-UOR-Capability','/artifacts/edge-translator-shim.js#semverIsPatch'];
 assert.deepEqual(graph.find(j=>j.id===sharingId).steps,grantSteps);
 const selection=JSON.parse(candidate.assets['/artifacts/prism-workspace-source.json'].bodyText).runtime.releaseSelection;
 const policy=['same','same','greater'];
 if(selection)assert.deepEqual(selection.signers.filter(s=>s.keys==='operator'),[{keys:'operator',version:policy}]);
 assert.deepEqual(sharing,{
   ...(selection?{patchRule:{operation:'versionAllows',policy}}:{}),
   id:sharingId,bundleSha256,steps:grantSteps,
   scope:'Isolated MCP requests with disposable keys and simulated ledger',
   cases:['owner','beforeGrant','reader','otherResource','secondReader','anonymous','expired'],
   proofs:[
     {resource:'uor://stream-owner/agents/helper/inbox',grantee:'uor://reader',stream:null,
       statuses:[200,403,200,403,403,403,403],result:'AgentInbox'},
     {resource:'uor://stream-owner/prisms/briefing',grantee:'*',stream:'uor://stream-owner/streams/briefing',
       statuses:[200,403,200,403,200,200,403],result:'Issued'}
   ],
   boundaries:['uor://stream-owner/agents/helper/inbox','uor://stream-owner/prisms/briefing'].map(resource=>({
     resource,checks:[...Array(11).fill(403),200,200,200]})),
   wildcard:'UNVERIFIED_OIDC_OR_CAPABILITY_FORBIDDEN',versions:[true,false,false,false,false]
 });
 return sharingId;
}
