export const paths=['mcp-manifest','oauth/client-metadata','oauth-authorization-server','oauth-protected-resource',...['uorc-rule-table-v1','oauth-protocol-model','admission-observer-model','capability-conformance-transcript','standards-catalog','standards-conformance-witness','agent-operating-context','runtime-capabilities','prism-media-projections','emission-policy','flow-control-model'].map(x=>'artifacts/'+x)].map(x=>'/'+x+'.json');
export function responseExamples(){
 const examples=[],add=(effect,state={})=>examples.push({effect,state});
 const respond=payload=>({op:'respond',status:200,...payload});
 const rpc=data=>JSON.stringify({result:{content:[{type:'text',text:'previous'},{type:'text',text:'unchanged'}],structuredContent:{data}}});
 const owner='uor://test-person',other='uor://other-profile',actor=owner+'/agent';
 const own={lookupUri:owner,publisherUri:actor,filterUserScope:true,agentsMerged:true};
 const fields={
   userAgents:{owner:other,agents:[{id:'hidden'}]},roleBindings:[actor,owner,other].map(subject=>({subject})),
   organizations:[owner,other,'uor://uor.foundation'].map(uri=>({uri,steward:'steward'})),
   listResources:[{uri:owner+'/draft'},{uri:other+'/draft'},{uri:other+'/shared',visibility:'public',sharedStreamUri:'stream'},{uri:'uor://uor/catalog'}],
   releaseProposals:[],whoAmI:{authenticated:false},keep:41
 };
 for(const effect of [null,{}, {op:'cache_get'}, {op:'batch'}, {op:'cache_del'}])for(const resetCache of [true,false])add(effect,{resetCache});
 for(const headers of [undefined,{},'wrong',{vary:'Accept'}])for(const state of [{},{omitAuthorization:true},{verifiedOidc:true},{incoming:{headers:{authorization:'Bearer uor1.invalid'}}}])add({op:'respond',status:401,...(headers===undefined?{}:{headers})},state);
 for(const body of ['','hello','1.34.0','1.40.3','1.42.0','1.48.0','|wasi.p2|','|wasi.p2| ietf.oauth-cimd','{','null','[]',rpc({}),rpc({userAgents:null})])add(respond({body}));
 for(const path of [...paths,'/private','',null])add(respond({body:rpc({compiledArtifact:{path}})}));
 for(const state of [{},own,{...own,filterUserScope:false},{...own,verifiedOidc:true},{...own,omitAuthorization:true},{...own,agentsMerged:false},{...own,sessionAccount:{agents:[]}}]){
   for(const data of [fields,...Object.entries(fields).map(([k,v])=>({[k]:v})),{userAgents:{owner,agents:[]}}]){
     const body=rpc(data);
     add(respond({body}),state);
     add(respond({bodyBase64:Buffer.from(body).toString('base64')}),state);
   }
 }
 return examples;
}
