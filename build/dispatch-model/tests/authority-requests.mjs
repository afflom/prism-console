// Exercise each control with an in-range value. Require the entire group
// when either the model or one of its fields is present.
import assert from 'node:assert/strict';
export function authorityRequests({runtime,graph}){
 const fields=graph.authoring.fields,requests={};
 function include(present,changes,type='integer'){
   if(!present&&!Object.keys(changes).some(name=>Object.hasOwn(fields,name)))return;
   assert.ok(present,"Missing model for "+Object.keys(changes)[0]);
   for(const [name,value] of Object.entries(changes)){
     assert.deepEqual(fields[name]?.edit,{op:name},'Missing field '+name);
     assert.equal(fields[name].type,type,name);
     requests[name]=value;
   }
 }
 include(Object.hasOwn(runtime.directory??{},'legacyClaimsEnabled'),
   {setStreamWildcard:0,setLegacyClaims:0,setIssuerCodeLifetime:40,setPeerFreshness:15});
 // Look for the modeled limits independently of the UI so removing both
 // options and both fields cannot silently drop the expected requests.
 const windows={setIssuerRequestLifetime:120,setIssuerSessionLifetime:180};
 const ranges=[];
 function visit(node){
   if(!node||typeof node!=='object')return;
   if(node.$data){
     if(Object.keys(windows).some(k=>node.$data[k]?.length===2&&Array.isArray(node.$data[k])))ranges.push(node.$data);
     return;
   }
   for(const v of Object.values(node))visit(v);
 }
 visit(runtime.services?.['compiler.editDecision']?.output?.checks);
 if(ranges.length){
   assert.equal(ranges.length,1);
   assert.deepEqual(ranges[0].setIssuerRequestLifetime,[30,600]);
   assert.deepEqual(ranges[0].setIssuerSessionLifetime,[30,900]);
 }
 include(ranges.length===1,windows);
 include(Object.hasOwn(runtime,'accountControl'),{setProfilePhotoSize:128});
 include(['prism.account.control.v3','prism.account.control.v4','prism.account.control.v5','prism.account.control.v6','prism.account.control.v7'].includes(runtime.accountControl?.type),{setProfileInitials:3});
 include(Object.hasOwn(runtime.edgeDisplay??{},'offline'),{setBootstrapTitle:'Observation'},'text');
 return requests;
}
