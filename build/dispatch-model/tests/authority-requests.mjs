// Exercise each control with an in-range value. Require the entire group
// when either the model or one of its fields is present.
import assert from 'node:assert/strict';
export function authorityRequests({runtime,graph}){
 const fields=graph.authoring.fields,requests={};
 function include(present,changes){
   if(!present&&!Object.keys(changes).some(name=>Object.hasOwn(fields,name)))return;
   assert.ok(present,"Missing model for "+Object.keys(changes)[0]);
   for(const [name,value] of Object.entries(changes)){
     assert.deepEqual(fields[name]?.edit,{op:name},'Missing field '+name);
     assert.equal(fields[name].type,'integer',name);
     requests[name]=value;
   }
 }
 include(Object.hasOwn(runtime.directory??{},'legacyClaimsEnabled'),
   {setStreamWildcard:0,setLegacyClaims:0,setIssuerCodeLifetime:40,setPeerFreshness:15});
 include(Object.hasOwn(runtime,'accountControl'),{setProfilePhotoSize:128});
 return requests;
}
