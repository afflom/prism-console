// In-process check of a bound service. Never accept, print or send credentials.
export async function publicReadiness(service){
 async function observe(path,body,valid){
   const abort=new AbortController();
   let timer;
   const deadline=new Promise((_,reject)=>{
     timer=setTimeout(()=>{abort.abort();reject(Error())},30000);
   });
   async function probe(){
     const options={signal:abort.signal,headers:{accept:'application/json'}};
     if(body){
       options.method='POST';
       options.headers['content-type']='application/json';
       options.body=JSON.stringify(body);
     }
     const reply=await service.fetch(new Request(service.origin+path,options));
     const status=reply.status;
     if(status!==200){await reply.body?.cancel();return {status,ok:false}}
     try{return {status,ok:valid(await reply.json())===true}}
     catch{return {status,ok:false}}
   }
   try{return await Promise.race([probe(),deadline])}
   catch{return {ok:false}}
   finally{clearTimeout(timer)}
 }
 const version='1.52.0';
 return {
   manifest:await observe('/mcp-manifest.json',null,data=>data.version===version),
   anonymousWhoAmI:await observe('/graphql',{query:'{ whoAmI }'},
     data=>!data.errors?.length&&data.data?.whoAmI?.authenticated===false),
   workspace:await observe('/mcp',{jsonrpc:'2.0',id:1,method:'tools/call',
     params:{name:'get_workspace',arguments:{}}},data=>{
       const workspace=data.result?.structuredContent;
       return data.jsonrpc==='2.0'&&data.id===1&&!data.error&&!data.result?.isError&&
         workspace?.version===version&&/^[a-f0-9]{64}$/.test(workspace.revision)&&
         workspace.channel==='stable'&&workspace.policyPinMatches===true;
     })
 };
}
