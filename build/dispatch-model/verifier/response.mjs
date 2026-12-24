// Use fixed expected public and per-account views, independently of the compiled
// field selectors and the recorded output of the migration baseline.
import assert from 'node:assert/strict';
export function responses({invoke,memory,store,get,origin='https://prism.uor.foundation'}){
 const bytes=new Uint8Array(memory.buffer),words=new DataView(memory.buffer);
 const write=(n,v)=>words.setUint32(n,store(v),true);
 const read=n=>get(words.getUint32(n,true));
 const result=[];
 const run=(effect,scope=false,owner=null,actor=null)=>{
   bytes.fill(0,1462160,1462509);
   write(1462356,owner);write(1462352,actor);bytes[1462368]=+scope;
   bytes[1462392]=1;
   words.setUint32(1462436,63,true);
   const response=invoke(effect);
   const mode=words.getUint32(1462436,true);
   result.push({response,mode});
   return response;
 };
 const msg=i=>'edge.response observation '+i;
 for(const h of [null,'bad',{}, {vary:'Authorization'}]){
   const input={op:'respond',status:401,headers:h};
   const expected={...input,headers:{...h&&typeof h==='object'?h:{},'www-authenticate':'Bearer resource_metadata="'+origin+'/.well-known/oauth-protected-resource/mcp"'}};
   assert.deepEqual(run(input),expected,msg(result.length));
   assert.equal(result.at(-1).mode,0);
 }
 for(const path of ['/mcp-manifest.json','/artifacts/standards-catalog.json','/artifacts/uorc-rule-table-v1.json','/oauth/client-metadata.json']){
   const rpc={result:{structuredContent:{data:{compiledArtifact:{path}}}}};
   assert.deepEqual(run({op:'respond',status:200,body:JSON.stringify(rpc)}),{op:'fetch_cid',path},msg(result.length));
   assert.equal(result.at(-1).mode,15);
   assert.deepEqual(read(1462268),rpc);assert.equal(read(1462272),path);
 }
 const a='uor://spruce',b='uor://pine',agent=a+'/assistant',core='uor://uor.foundation';
 const res=[{uri:b+'/private'},{uri:a+'/private'},{uri:core+'/catalog'},{uri:b+'/shared',visibility:'public',sharedStreamUri:'channel'},{uri:b+'/unshared',visibility:'public'}];
 const orgs=[{uri:b},{uri:a},{uri:core,steward:'internal'}];
 for(const [scope,owner,actor] of [[false,null,null],[false,a,agent],[true,a,agent],[true,b,null],[true,null,agent]]){
  for(const base64 of [false,true])for(const escaped of [false,true])for(const origin of [a,b]){
   const userAgents={owner:origin,agents:[{id:'private-'+origin}]};
   const roleBindings=[a,b,agent].map(subject=>({subject}));
   const data={roleBindings,organizations:orgs,userAgents,listResources:res,keep:'Δ'};
   const structuredContent={data};
   const rpc={result:{structuredContent,content:[{type:'text',text:JSON.stringify(structuredContent)}]}};
   const raw=JSON.stringify(rpc);
   // The parsed property name must govern filtering even for escaped JSON keys.
   const text=escaped?raw.replace(/"(roleBindings|userAgents|organizations|listResources)"/g,(_,k)=>'"\\u00'+k.charCodeAt(0).toString(16)+k.slice(1)+'"'):raw;
   const payload=base64?{bodyBase64:Buffer.from(text).toString('base64')}:{body:text};
   const response=run({op:'respond',status:200,...payload},scope,owner,actor);
   assert.equal(result.at(-1).mode,0);
   assert.deepEqual(Object.keys(response).sort(),['body','op','status']);
   const out=JSON.parse(response.body).result;
   const visible={
    roleBindings:scope?roleBindings.filter(x=>[owner,actor].includes(x.subject)):[],
    organizations:[...(scope&&owner?[orgs[owner===b?0:1]]:[]),scope?orgs[2]:{uri:core,steward:core}],
    userAgents:scope&&owner===origin?userAgents:{...(owner?{owner}:{}),agents:[]},
    listResources:[...(scope&&owner?[res[owner===b?0:1]]:[]),res[2],res[3],...(scope&&owner===b?[res[4]]:[])],keep:'Δ'
   };
   assert.deepEqual(out.structuredContent,{data:visible},msg(result.length));
   assert.deepEqual(JSON.parse(out.content[0].text),out.structuredContent,msg(result.length));
  }
 }
 bytes.fill(0,1462160,1462509);
 assert.equal(result.length,48);
 return result;
}
