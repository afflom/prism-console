import assert from 'node:assert/strict';
export function authTransitions(sampleReply){
 const owner='uor://example',request={method:'POST',path:'/mcp',headers:{},bodyText:JSON.stringify({jsonrpc:'2.0',id:87,method:'ping'})};
 const list=[];
 const sample=(args,context,verify)=>{
   sampleReply(382,args,context);list.push({args,context,verify});
 };
 for(const reenter of [0,1]){
   for(const authorization of ['', 'Bearer other','bearer uor1.example']){
     sample([{...request,headers:{authorization}},owner,reenter],{requestId:87},({dispatch,value,mode})=>{
       assert.equal(value.status,401);assert.equal(dispatch.verified,0);assert.equal(dispatch.filter,0);
       assert.equal(mode,0);assert.equal(dispatch.body,request.bodyText);
     });
   }
   for(const requestId of [0,'token',null]){
     sample([{...request,headers:{authorization:'Bearer uor1.example'}},owner,reenter],{requestId},({dispatch,mode})=>{
       assert.equal(mode,21);assert.equal(dispatch.verified,0);
       assert.equal(dispatch.filter,1);assert.equal(dispatch.resume,reenter);assert.equal(dispatch.original,request.bodyText);
       assert.equal(dispatch.owner,owner);
       assert.deepEqual(JSON.parse(dispatch.body),{jsonrpc:'2.0',id:requestId??1,method:'tools/call',params:{name:'execute_graphql',arguments:{query:'{ whoAmI }'}}});
     });
   }
   for(const identity of [{lookupUri:'uor://another'},{verifiedOidc:true}]){
     sample([request,owner,reenter],identity,({dispatch,value,mode})=>{
       assert.equal(value.status,403);assert.equal(dispatch.verified,0);assert.equal(dispatch.filter,0);
       assert.equal(mode,0);assert.equal(dispatch.body,request.bodyText);
     });
   }
   for(const identity of [{lookupUri:owner},{verifiedOidc:true},{lookupUri:owner,lookupKey:'retain'}]){
     const headers={'x-uor-draft-key':'new'};
     sample([{...request,headers},identity.lookupUri??'',reenter],identity,({dispatch})=>{
       assert.equal(dispatch.verified,1);assert.equal(dispatch.key,identity.lookupKey||'new');
       assert.equal(dispatch.filter,0);
     });
   }
 }
 for(const query of ['{ whoAmI }','{ checkHandleAvailability }']){
   sample([request,owner,1],{savedGraph:1,savedQuery:query,savedVariables:{handle:'example'},lookupUri:owner},({dispatch})=>{
     assert.equal(dispatch.verified,1);assert.equal(dispatch.savedGraph,0);
   });
 }
 return list;
}
