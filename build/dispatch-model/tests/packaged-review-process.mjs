import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

// A fresh reader can only call the fixture endpoint. Each caller specifies
// the permitted MCP operations independently of the CLI under test.
export async function runPackagedReview(pkg,cwd,{token,draftKey,url,transport,executablePath=process.env.PATH},args,authorize,observe,input){
 const calls=[];
 const child=fork(join(pkg,'verifier','workspace-revision.mjs'),args,{
   cwd,execArgv:['--max-old-space-size=1400','--import',fileURLToPath(new URL('./review-fetch.mjs',import.meta.url))],
   env:{PATH:executablePath,PRISM_ACCESS_TOKEN:token,PRISM_DRAFT_KEY:draftKey,PRISM_MCP_URL:url.href},
   serialization:'advanced',stdio:[input===undefined?'ignore':'pipe','pipe','pipe','ipc']
 });
 if(input!==undefined)child.stdin.end(input);
 let output='',errors='';
 child.stdout.setEncoding('utf8').on('data',chunk=>{output+=chunk});
 child.stderr.setEncoding('utf8').on('data',chunk=>{errors+=chunk});
 child.on('message',async m=>{
   try{
     assert.equal(m.url,url.href);
     const req=new Request(m.url,{method:m.method,headers:m.headers,...(m.body?{body:m.body}:{})});
     const json=m.body&&JSON.parse(m.body);
     if(json?.method==='tools/call'){
       const {name,arguments:args}=json.params;
       authorize(name,args);
       calls.push([name,args.action]);
     }
     globalThis.gc?.();
     const result=await transport(req);
     const body=await result.text();
     if(observe)observe(json,body);
     child.send({id:m.id,status:result.status,headers:[...result.headers],body});
   }catch(error){child.send({id:m.id,error:error.message});}
 });
 const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',resolve)});
 assert.equal(code,0,errors.slice(-3000));
 const review=JSON.parse(output);
 return {calls,review};
}
