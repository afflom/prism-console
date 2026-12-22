// A newly enrolled agent that changes the compiler through MCP. Each sign-in is
// a separate process. It starts with an endpoint, the account's draft key and an
// intent, and keeps only its own identity key between sign-ins. It reads the
// inherited rule from Prism, so it needs no source file, layout or report.
import assert from 'node:assert/strict';
import {createPrivateKey,generateKeyPairSync,sign} from 'node:crypto';
import {existsSync,readFileSync,writeFileSync} from 'node:fs';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {policyPath,replaceWidth,reviseWidth} from './chunk-policy-inputs.mjs';

const {endpoint,loopback,keyFile,draftKey}=JSON.parse(process.argv[2]);
if(!existsSync(keyFile))writeFileSync(keyFile,JSON.stringify(generateKeyPairSync('ed25519').privateKey.export({format:'jwk'})),{mode:0o600});
const jwk=JSON.parse(readFileSync(keyFile,'utf8')),privateKey=createPrivateKey({key:jwk,format:'jwk'});
const bearer=()=>{
 const payload='uor1.'+Buffer.from(JSON.stringify({publicKeyRaw:jwk.x,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 return payload+'.'+sign(null,Buffer.from(payload),privateKey).toString('base64url');
};
// Without a loopback the client speaks to the endpoint itself.
const exchange=(input,init)=>{
 const url=new URL(input),headers=new Headers(init?.headers);
 assert.equal(url.origin,new URL(endpoint).origin,'Unexpected outbound request');
 headers.set('authorization','Bearer '+bearer());headers.set('x-uor-draft-key',draftKey);
 return fetch(loopback?loopback+url.pathname+url.search:url,{...init,headers,redirect:'error'});
};
async function session(work){
 const client=new Client({name:'prism-compiler-agent',version:'1.0.0'});
 await client.connect(new StreamableHTTPClientTransport(new URL(endpoint),{fetch:exchange}));
 const request=async(name,args)=>{
   const {isError,structuredContent:value}=await client.callTool({name,arguments:args},undefined,{timeout:600000});
   return {isError:!!isError,value};
 };
 const call=async(name,args)=>{
   const {isError,value}=await request(name,args);
   assert.ok(!isError,value?.code??name+' failed');return value;
 };
 const refusal=async(name,args)=>{
   // An HTTP refusal reaches the SDK as an error, a compiler refusal as a result.
   const reply=await request(name,args).catch(error=>({isError:true,value:{code:/[A-Z]{2,}(_[A-Z]+)+/.exec(error.message)?.[0]??error.message}}));
   assert.ok(reply.isError,'Expected a refusal');return reply.value.code;
 };
 try{
   const {uri,owner,role,isDelegatedAgent}=await call('who_am_i',{});
   const rebuild=context=>({action:'rebuild_workspace',context});
   return {identity:{uri,owner,role,isDelegatedAgent},...await work({call,refusal,rebuild,
     compile:context=>call('prism_compile',rebuild(context)),draft:args=>call('prism_workspace_draft',args)})};
 }finally{await client.close()}
}
const record=({source,name,columns})=>({op:'defineProjection',value:{contract:'factor.record.v1',source,name,columns}});
const phases={
 key:async()=>({publicKeyRaw:jwk.x}),
 // Name a new compiler record and replace the body of the inherited chunk planner.
 author:intent=>session(async({compile,draft})=>{
   const model=await compile({view:'model'}),expectedSource=intent.expectedSource;
   assert.ok(!Object.hasOwn(model.runtime.services,'compiler.record.'+intent.record.name),'The definition already exists');
   const edits=[record(intent.record),replaceWidth(model.runtime.services['compiler.chunks'])];
   const {checkpointBlake3}=await compile({view:'edit',expectedSource,edits});
   const {reference,sealed}=await draft({action:'save_revision',expectedSource,edits,expectedCheckpoint:checkpointBlake3});
   return {reference,sealed,checkpointBlake3,edits};
 }),
 // A new process knows only the receipt. It reads its first change back from
 // the private checkpoint and asks the running child for the next one.
 extend:intent=>session(async({call,refusal,rebuild,draft})=>{
   const {name,reference,expectedSource}=intent;
   const {checkpoint}=await draft({action:'open_revision',expectedSource,reference});
   const planner=checkpoint.operations.find(edit=>edit.service==='compiler.chunks');
   assert.equal(typeof policyPath.reduce((node,key)=>node[key],planner.value),'number');
   const edits=[record(intent.record),reviseWidth];
   // The installed manager is the parent. It lacks both definitions.
   const parentRefusals=[];
   for(const attempt of [[edits[0]],[edits[1]],edits])
     parentRefusals.push(await refusal('prism_compile',rebuild({view:'bundle',expectedSource,edits:attempt})));
   const {owner,instances}=await draft({action:'list',kind:'testnet-instances'});
   const {head,state,selected}=instances.find(row=>row.name===name);
   assert.deepEqual([state,selected.reference],['Running',reference]);
   const run=(revision,more={})=>({action:'run_testnet',draftId:name,expectedSource,expectedRevision:revision,draftState:{owner,head:revision},...more});
   const observe=async revision=>{
     const {instance,subject,startup,releaseReady}=await draft(run(revision));
     return {head:revision,instance,kernelSha256:subject.kernelSha256,startup:startup.nextState,releaseReady};
   };
   const built=await draft(run(head,{edits})),{successor,compiler}=built;
   const saved=await draft({action:'save_revision',reference,expectedSource,edits});
   const command=async(revision,event,fields={})=>(await draft({action:'put',visibility:'private',kind:'testnet-instance-event.v1',
     draftId:name,expectedRevision:revision,operations:[{event,...fields}]})).rekorUuid;
   const upgraded=await command(head,'upgrade',{reference:saved.reference,instance:successor.bundleBlake3});
   const child=await observe(upgraded),staleHead=await refusal('prism_workspace_draft',run(head));
   const restored=await command(upgraded,'rollback'),recovered=await observe(restored);
   return {parentRefusals,edits,reference:saved.reference,builtOn:{head:built.head,instance:compiler.bundleBlake3,kernelSha256:compiler.kernelSha256},
     successor:{bundleBlake3:successor.bundleBlake3,sourceBlake3:successor.sourceBlake3,baseSource:successor.baseSource,kernelSha256:successor.kernel.sha256},
     staleHead,upgraded:child,recovered};
 })
};
const [,,,phase,intent]=process.argv;
process.stdout.write(JSON.stringify(await phases[phase](intent&&JSON.parse(intent))));
