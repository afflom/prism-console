export function samples(){
 const rows=[];
 const add=(method,params,headers={},state={},id=123)=>rows.push({request:{method:'POST',bodyText:JSON.stringify({jsonrpc:'2.0',method,params,id}),headers},state});
 const tool=(name,args,headers={},state={})=>add('tools/call',{name,arguments:args},headers,state);
 for(const method of ['notifications/initialized','notifications/other','ping','initialize','tools/list','resources/list','resources/templates/list','prompts/list','prompts/get','no-such-method']){
  for(const [headers,state] of [[{},{}],[{authorization:'Bearer uor1.testing'},{}],[{authorization:'Bearer uor1.'},{}],[{},{verifiedOidc:true}]]){
   add(method,{cursor:'abc'},headers,state);
  }
 }
 for(const version of ['2024-11-05','2025-03-26','2025-06-18','2025-11-25',null,'0'])add('initialize',{protocolVersion:version},{},{},0);
 for(const uri of ['containers/artifacts/uorc-rule-table-v1.json','containers/artifacts/mcp-manifest.json','standards/catalog','standards/conformance-witness','context/agent-operating-context','admission/observer-model','runtime/capabilities','runtime/media-projections','runtime/emission-policy','runtime/flow-control','protocol/oauth-model','prisms/compile/standards','prisms/foo','adrs'])add('resources/read',{uri:'uor://uor/'+uri});
 const own='uor://mira',other='uor://rowan',user={lookupUri:own,verifiedRequest:true},oidc={verifiedOidc:true,lookupUri:own,verifiedRequest:true};
 const auth={authorization:'Bearer uor1.fake'},grant={'x-uor-capability':'invalid'};
 for(const [headers,state] of [[{},{}],[auth,{}],[grant,{}],[{},user],[{},oidc],[{},{verifiedGrant:true}]]){
   for(const owner of [own,other]){
    const uri=owner+'/project';
    add('resources/read',{uri},headers,state);
    for(const name of ['resolve_resource','prism_run_app','prism_render_media','prism_emit_surface','prism_compile','list_containers','get_workspace','prism_agent_message','prism_agent_storage','prism_workspace_draft','prism_mutate']){
     const params={owner,uri,agentUri:owner+'/agents/ava',prismUri:uri,namespace:owner,action:'list',operations:[]};
     tool(name,params,headers,state);
     tool(name,JSON.stringify(params),headers,state);
    }
   }
 }
 for(const name of ['prism_verify_testnet','prism_model_graph','prism_assemble_bundle','prism_verify_emission','prism_prepare_release_delta','prism_verify_standards','prism_replay_vectors','prism_mutate','prism_inspect_artifact','prism_encode_uorc_stage','prism_verify_countersign_closure','prism_verify_causal_state','prism_render_media','prism_emit_surface','prism_run_app','prism_flow_verify','prism_flow_run','prism_preview_candidate','prism_compile','prism_issue_capability_grant','prism_workspace_draft','execute_graphql','other']){
   tool(name,{});
   tool(name,{operations:[],path:'/index.html',query:'{ whoAmI }',contentText:'hello',prismUri:'uor://prism/prisms/compiler',uri:'uor://prism/prisms/compiler'});
 }
 for(const name of ['prism_render_media','prism_run_app','prism_emit_surface'])tool(name,{prismModel:{}})
 for(const action of ['chunk','chunk_plan','assemble_kernel_bundle','prepare_kernel_head','compile_wasm','project_context','project_oauth','digest','eval_rule','unknown'])tool('prism_compile',{action});
 for(const bodyText of ['{','false','null','','[]'])rows.push({request:{method:'POST',bodyText,headers:{}},state:{}});
 rows.push({request:{method:'GET',headers:{}},state:{}});
 for(const action of ['get','list','delete','invalid'])tool('prism_workspace_draft',{action,draftId:'one'},{},user);
 for(const data of [{},{draftState:{}},{prismModel:{}},{draftState:{prismModel:{},modelKappa:'invalid'}}])
   tool('prism_workspace_draft',{action:'get',draftId:'one',...data},{},user);
 for(const data of [{},{path:'/x.json'},{path:'/x.json',chunkIndex:3}]){
   tool('prism_workspace_draft',{action:'get_artifact',draftId:'one',...data},{},user);
 }
 for(const data of [{},{visibility:'private'},{path:'/index.html',contentText:'<body></body>'},{contentText:'{'},{contentText:'',contentBase64:'e30='},{chunkIndex:1,chunkCount:2},{chunkIndex:2,chunkCount:2}]){
   tool('prism_workspace_draft',{action:'put_artifact',draftId:'one',path:'/x.json',contentText:'{}',visibility:'public',...data},{},user);
 }
 for(const data of [{},{prismModel:{}},{visibility:'private',operations:[{}]},{visibility:'public',operations:[{path:'/index.html'}],summary:'Draft',expectedRevision:'abc',bundleRebuild:true}]){
   tool('prism_workspace_draft',{action:'put',draftId:'one',...data},{},user);
 }
 return rows;
}
