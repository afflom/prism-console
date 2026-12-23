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

const input=[];
for await(const bytes of process.stdin)input.push(bytes);
const {config,phase,intent}=JSON.parse(Buffer.concat(input));
const {endpoint,loopback,keyFile,bearerToken,draftKey,expectedLedger}=config;
const hasBearer=typeof bearerToken==='string'&&bearerToken.length>0;
if(!hasBearer&&!existsSync(keyFile))writeFileSync(keyFile,JSON.stringify(generateKeyPairSync('ed25519').privateKey.export({format:'jwk'})),{mode:0o600});
const jwk=!hasBearer?JSON.parse(readFileSync(keyFile,'utf8')):null;
const privateKey=jwk?createPrivateKey({key:jwk,format:'jwk'}):null;
if(expectedLedger!==undefined){
 assert.match(String(expectedLedger),/^[0-9a-f]{64}$/,'Invalid expected ledger digest');
 const host=new URL(endpoint).hostname.replace(/\.$/,'');
 assert.notEqual(host,'prism.uor.foundation','Agent must connect to an isolated installation, not stable');
 assert.ok(!/(^|\.)workers\.dev$/.test(host),'Agent must not connect to a workers.dev origin');
}
const bearer=()=>{
 if(hasBearer)return bearerToken;
 const payload='uor1.'+Buffer.from(JSON.stringify({publicKeyRaw:jwk.x,iat:Math.floor(Date.now()/1000)})).toString('base64url');
 return payload+'.'+sign(null,Buffer.from(payload),privateKey).toString('base64url');
};
let ledgerRefusal=null,ledgerResponses=0,ledgerProbe=null;
const checkLedgerResponse=response=>{
 if(response.type==='opaqueredirect'||response.redirected||(response.status>=300&&response.status<400))
   throw Error('Unexpected redirect from installation');
 if(expectedLedger!==undefined){
   if(response.headers.get('x-prism-ledger')!==expectedLedger)
     throw Error('Worker ledger differs from expected installation');
   ledgerResponses++;
 }
 return response;
};
const targetUrl=url=>loopback?loopback+url.pathname+url.search:url;
const ensureLedgerProbe=async()=>{
 if(expectedLedger===undefined)return;
 if(!ledgerProbe){
   ledgerProbe=(async()=>{
     const url=new URL(endpoint);
     try{
       const response=await fetch(targetUrl(url),{
         method:'POST',
         headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},
         body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/list',params:{}}),
         redirect:'manual'
       });
       checkLedgerResponse(response);
       assert.equal(response.status,200,'Installation did not answer anonymous probe');
       await response.arrayBuffer();
     }catch(error){
       ledgerRefusal??=error;
       throw error;
     }
   })();
 }
 await ledgerProbe;
};
// Without a loopback the client speaks to the endpoint itself.
const exchange=async(input,init)=>{
 if(ledgerRefusal)throw ledgerRefusal;
 const url=new URL(input),headers=new Headers(init?.headers);
 assert.equal(url.origin,new URL(endpoint).origin,'Unexpected outbound request');
 await ensureLedgerProbe();
 if(ledgerRefusal)throw ledgerRefusal;
 headers.set('authorization','Bearer '+bearer());headers.set('x-uor-draft-key',draftKey);
 try{
   const response=await fetch(targetUrl(url),{...init,headers,redirect:expectedLedger!==undefined?'manual':'error'});
   return checkLedgerResponse(response);
 }catch(error){
   if(expectedLedger!==undefined)ledgerRefusal??=error;
   throw error;
 }
};
async function session(work){
 await ensureLedgerProbe();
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
   const {uri,owner,role,isDelegatedAgent,publicKeyRaw}=await call('who_am_i',{});
   const verifiedKey=publicKeyRaw??jwk?.x;
   assert.match(String(verifiedKey),/^[A-Za-z0-9_-]{43}$/,'Agent who_am_i did not provide a verified Ed25519 publicKeyRaw');
   if(publicKeyRaw&&jwk?.x)assert.equal(publicKeyRaw,jwk.x,'Agent who_am_i key differs from keyFile');
   const rebuild=context=>({action:'rebuild_workspace',context});
   const result=await work({call,refusal,rebuild,
     compile:context=>call('prism_compile',rebuild(context)),draft:args=>call('prism_workspace_draft',args)});
   if(ledgerRefusal)throw ledgerRefusal;
   return {identity:{uri,owner,role,isDelegatedAgent},publicKeyRaw:verifiedKey,...result,
     ...(expectedLedger!==undefined?{session:{ledgerSha256:expectedLedger,responses:ledgerResponses}}:{})};
 }finally{await client.close()}
}
const record=({source,name,columns})=>({op:'defineProjection',value:{contract:'factor.record.v1',source,name,columns}});
const phases={
 probe:async()=>{await ensureLedgerProbe();return {ledgerResponses}},
 key:async()=>{
   assert.ok(jwk,'key phase requires keyFile');
   return {publicKeyRaw:jwk.x};
 },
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
process.stdout.write(JSON.stringify(await phases[phase](intent)));
