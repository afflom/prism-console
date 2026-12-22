// Boot the actual adapter and policy. Substitute the planner and downstream
// I/O, to observe every call and the precise headers that leave the host.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {authorityCases} from './authority-cases.mjs';
import {loadHost} from './runtime.mjs';
const protocol=process.argv.includes('--protocol');
const raw=fs.readFileSync(protocol?'build/protocol-seed.json':'build/bundle.json'),b=JSON.parse(raw);
if(protocol)assert.equal(createHash('sha256').update(raw).digest('hex'),(await import('../verifier/protocol.mjs')).protocolSeed);
const body=name=>b.assets['/artifacts/'+name].bodyText;
const host=await loadHost(body('edge-translator-shim.js')+`
 export {createHostEnv,instantiateKernel,runWorkspaceFlow};
 export function intercept(fn,child){runKernelRequest=fn;runSavedMachine=child}
`);
const kernel=Buffer.from(b.wasmBase64,'base64');
const permitted=authorityCases(JSON.parse(body('prism-workspace-source.json')).parentRevision)
 .filter(t=>t.name==='agent.permit'&&t.want.channel);
function pick(channel,index=0){
 const row=permitted.filter(x=>x.want.channel===channel)[index];
 assert.ok(row,channel);
 const [request,packet]=row.args;
 return {request,plan:packet.plan,reply:packet.reply};
}
const compile=pick('public'),load=pick('public',1),evaluate=pick('public',2),save=pick('save'),open=pick('open'),
 verify=pick('open',1),patch=pick('patch'),inbox=pick('inbox'),machine=pick('machine'),flow=pick('flow');
const url=new URL('https://prism.uor.foundation/mcp');
const bearer='Bearer disposable.test.identity',key=Buffer.alloc(32,13).toString('base64url');
const privateHeaders={authorization:bearer,'x-uor-draft-key':key},auth={authorization:bearer};
const bad='WORKSPACE_CALL_DENIED',denied='WORKSPACE_WRITE_DENIED';
for(const portable of [false,true]){
 const compiled=portable?{parsed:host.parseWasmPortable(kernel)}:await host.compileKernel(kernel);
 let checks=0,omitReceipt=false;
 async function exercise(start,steps,changes={},expected,headers=privateHeaders,noPolicy=false,embedded=false){
   checks++;
   const env=host.createHostEnv(),instance=await host.instantiateKernel(compiled,env.imports);
   env.attach(instance);
   const deliveries=[],runs=[];
   const rpc={jsonrpc:'2.0',method:'tools/call',id:'caller',params:structuredClone(start.request)};
   if(embedded)rpc.params.arguments.draftKey=key;
   const request={method:'POST',pathname:'/mcp',headers,bodyText:JSON.stringify(rpc)};
   let calls=0;
   const secrets=value=>{
     const data=JSON.stringify(value);
     assert.ok(!data.includes(bearer)&&!data.includes(key),'Credential was supplied to a model');
   };
   const exports={
     workspace_dispatch:(params,frame)=>{
       const step=calls++;
       const pair=[env.get(params),env.get(frame)];
       secrets(pair);
       if(step>=steps.length)return env.alloc({result:{done:true}});
       const plan=structuredClone(steps[step].plan);
       changes[step]?.(plan,...pair);
       return env.alloc(plan);
     },
     ...noPolicy?{}:{workspace_permit:(request,frame)=>{
       secrets([env.get(request),env.get(frame)]);
       return instance.exports.workspace_permit(request,frame);
     }}
   };
   host.intercept(async(k,cid,req,target,internal)=>{
     assert.equal(internal,true);assert.equal(target,url);
     const {id,params}=await req.json();
     secrets(params);
     assert.equal(id,rpc.id);
     const sent=Object.fromEntries(req.headers);
     assert.equal(sent['content-type'],'application/json');delete sent['content-type'];
     deliveries.push(sent);
     const next=steps[calls];
     const structuredContent=structuredClone(next?.reply??{});
     if(protocol&&params.arguments?.action==='put_artifact'&&!omitReceipt){
       const {draftId,path,visibility,contentType,chunkIndex,chunkCount}=save.plan.invoke.arguments;
       Object.assign(structuredContent,{draftId,path,visibility,contentType,chunkIndex,chunkCount,stored:true,sealed:true,durable:true});
     }
     return Response.json({id,jsonrpc:'2.0',result:{structuredContent}});
   },async(k,r,input,isFlow)=>{runs.push(isFlow?'flow':'machine');return {ok:true}});
   const response=await host.runWorkspaceFlow({},null,url,request,env,exports);
   assert.ok(response,'Unexpected fallthrough '+checks);
   assert.equal(response.headers.get('cache-control'),'private, no-store');
   const answer=await response.json();
   assert.equal(answer.id,rpc.id);secrets(answer);
   const code=answer.result.structuredContent.code;
   assert.deepEqual({deliveries,runs,code},{deliveries:expected[0],runs:expected[2]??[],code:expected[1]},'transport case '+checks);
   assert.equal(Boolean(answer.result.isError),Boolean(expected[1]));
 }
 if(protocol){
   omitReceipt=true;
   await exercise(compile,[compile,save,verify],{},[[{},privateHeaders],'REVISION_CONFIRMATION_MISMATCH']);
   omitReceipt=false;
 }
 await exercise(compile,[compile,save,verify],{},[[{},privateHeaders,privateHeaders]]);
 await exercise(compile,[compile,save,verify],{},[[{},privateHeaders,privateHeaders]],auth,false,true);
 await exercise(compile,[compile,save],{},[[{}],'AUTHENTICATION_REQUIRED'],{});
 await exercise(compile,[compile,save],{},[[{}],'INVALID_DRAFT_KEY'],auth);
 await exercise(compile,[compile,save],{},[[{}],'INVALID_DRAFT_KEY'],{...auth,'x-uor-draft-key':'wrong'},false,true);
 await exercise(compile,[compile],{},[[],bad],privateHeaders,true);
 await exercise(compile,[compile],{0:(p,r)=>{r.arguments.edits[0].value='other';p.invoke.arguments.context.edits[0].value='other'}},[[],bad]);
 await exercise(compile,[compile,save],{1:p=>p.invoke.arguments.visibility='public'},[[{}],denied]);
 await exercise(compile,[compile,save],{1:p=>p.invoke.arguments.contentText+=' '},[[{}],denied]);
 await exercise(compile,[compile,save],{1:(p,r,f)=>{f.reply.releaseReady=false;p.invoke.arguments.path='/elsewhere'}},[[{}],bad]);
 await exercise(compile,[compile,save,save],{},[[{},privateHeaders],denied]);
 await exercise(open,[open],{0:p=>p.invoke.arguments.recordUuid='d'.repeat(80)},[[],bad]);
 await exercise(open,[open],{0:p=>p.invoke.arguments.recordUuid='bogus'},[[],'INVALID_REVISION_REFERENCE']);
 await exercise(open,[open,load,machine],{},[[privateHeaders,{}],undefined,['machine']]);
 await exercise(open,[open,load,machine],{2:p=>p.invoke.arguments.event='other'},[[privateHeaders,{}],bad]);
 await exercise(flow,[open,load,flow],{},[[privateHeaders,{}],undefined,['flow']]);
 await exercise(flow,[open,load,flow],{2:p=>p.invoke.arguments.flowId='other'},[[privateHeaders,{}],bad]);
 await exercise(patch,[patch,evaluate],{},[[auth,{}]]);
 await exercise(patch,[patch,evaluate],{1:p=>p.invoke.arguments.variables.ops=[]},[[auth],bad]);
 await exercise(patch,[patch,evaluate],{1:(p,r,f)=>{f.reply.activeRevision="other";p.invoke.arguments.variables.r="other"}},[[auth],bad]);
 await exercise(inbox,[inbox],{},[[auth]]);
 await exercise(inbox,[inbox],{},[[],'AUTHENTICATION_REQUIRED'],{});
 await exercise(inbox,[inbox],{0:p=>p.invoke.arguments.agentUri='uor://other'},[[],bad]);
 console.log(portable?'Portable':'Native','verified',checks,'credential and effect traces.');
}
console.log('Bundle SHA-256',createHash('sha256').update(raw).digest('hex'));
