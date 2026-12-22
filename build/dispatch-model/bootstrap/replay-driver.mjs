// Frozen host capability. Only the installed instance can request a public
// ledger read. Replay checks the sequence and never runs a candidate script.
export async function compareIsolated(kernel,receipt,calls){
 const {bundle}=receipt;
 const hash=bytes=>'blake3:'+blake3Hex(bytes);
 const bytes=b64ToBytes(bundle.wasmBase64);
 if(receipt.generated!==true||receipt.releaseReady!==false||
    hash(TE.encode(JSON.stringify(bundle)))!==receipt.bundleBlake3||
    await sha256Hex(bytes)!==receipt.kernel.sha256||hash(bytes)!==receipt.kernel.blake3||
    bundle.manifest.sha256!==receipt.kernel.sha256||bundle.manifest.sourceBlake3!==receipt.sourceBlake3)
   throw Error('Changed revision');
 const compiled=kernel.compiled.parsed?{parsed:parseWasmPortable(bytes)}:await compileKernel(bytes);
 const assets=new Map();
 for(const [path,asset] of Object.entries(bundle.assets)){
   const body=asset.bodyText===undefined?b64ToBytes(asset.bodyBase64):TE.encode(asset.bodyText);
   if(hash(body)!==receipt.outputs[path])throw Error('Changed revision asset');
   assets.set(path,{body,contentType:asset.contentType});
 }
 if(assets.size!==Object.keys(receipt.outputs).length)throw Error('Missing revision asset');
 const reads=['https://rekor.sigstore.dev/api/v1/index/retrieve','https://rekor.sigstore.dev/api/v1/log/entries/retrieve'];
 const result={};
 for(const [label,params] of Object.entries(calls)){
   const tape=[];
   const inspect=async(module,record)=>{
     const env=createHostEnv(),instance=await instantiateKernel(module,env.imports);
     env.attach(instance);
     const request={method:'POST',origin:'https://prism.uor.foundation',pathname:'/mcp',search:'',query:{},
       headers:{'content-type':'application/json'},bodyText:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params})};
     const execute=async eff=>{
       if(eff.op==='batch')return {results:await Promise.all(eff.ops.map(execute))};
       if(eff.op==='fetch_cid_batch')return {results:await Promise.all(eff.paths.map(path=>execute({op:'fetch_cid',path})))};
       if(eff.op==='fetch_cid'){
         const asset=assets.get(eff.path);
         if(!asset)throw Error('Unbound local read');
         return {ok:true,status:200,headers:{'content-type':asset.contentType},bodyText:TD.decode(asset.body),bodyBase64:bytesToB64(asset.body)};
       }
       if(eff.op==='cache_get')return {hit:false,value:null};
       if(eff.op==='cache_set')return {ok:true};
       if(eff.op==='sha256')return execEffect(eff,null);
       if(eff.op==='fetch'&&eff.method==='POST'&&reads.includes(eff.url)){
         const key=JSON.stringify(eff);
         if(record){
           const item={key};tape.push(item);
           const value=await execEffect(eff,null);
           if(!value.ok)throw Error('Unavailable reference');
           item.value=structuredClone(value);
           return value;
         }
         const item=tape.shift();
         if(!item||item.key!==key)throw Error('Changed external read');
         return item.value;
       }
       throw Error('Effect not permitted in replay');
     };
     const api=instance.exports;
     let h=api.edge_init(env.alloc(request));
     for(let step=0;step<MAX_EFFECT_STEPS;step++){
       env.attach(instance);
       const effect=env.get(h);
       if(effect.op==='respond'){
         const r=JSON.parse(effect.body);
         if(effect.status!==200||r.id!==1||r.jsonrpc!=='2.0'||r.error||r.result?.isError||!r.result?.structuredContent)
          throw Error('Incomplete replay');
         return r.result.structuredContent;
       }
       h=api.edge_step(env.alloc(await execute(effect)));
     }
     throw Error('Replay exceeded step limit');
   };
   const reference=await inspect(kernel.compiled,true);
   const candidate=await inspect(compiled,false);
   if(tape.length)throw Error('External reads omitted');
   result[label]={reference,candidate};
 }
 return result;
}
