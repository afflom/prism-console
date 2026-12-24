// An independent contributor agent. It runs in its own process, creates its own
// Ed25519 key and speaks MCP through the published SDK client. It receives the
// endpoint and, for private drafts, a workspace draft key. It never receives a
// human signing key and only reports its public key and observed responses.
import {generateKeyPairSync,sign} from 'node:crypto';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const [,,endpoint,loopback,ledger]=process.argv;
const {publicKey,privateKey}=generateKeyPairSync('ed25519');
const publicKeyRaw=publicKey.export({format:'jwk'}).x;
const signed=claims=>{
 const payload='uor1.'+Buffer.from(JSON.stringify(claims)).toString('base64url');
 return payload+'.'+sign(null,Buffer.from(payload),privateKey).toString('base64url');
};
const mint=(claims={})=>signed({publicKeyRaw,...(new URL(endpoint).origin!=='https://prism.uor.foundation'?{aud:endpoint}:{}),iat:Math.floor(Date.now()/1000),...claims});
let checked=0,offLedger=false;
let client,draftKey,bearer=mint,retained,last;
// The public endpoint is the only MCP address. The loopback listener carries it
// to the isolated worker because this fixture has no external network.
const exchange=async(input,init)=>{
 if(offLedger)throw Error('Ledger mismatch');
 const url=new URL(input);
 if(url.origin!==new URL(endpoint).origin)throw Error('Unexpected outbound request');
 const headers=new Headers(init?.headers);
 const token=bearer();
 if(token)headers.set('authorization','Bearer '+token);
 if(draftKey)headers.set('x-uor-draft-key',draftKey);
 const response=await fetch(loopback+url.pathname+url.search,{...init,headers,redirect:'error'});
 if(ledger){
   if(response.headers.get('x-prism-ledger')!==ledger){
     offLedger=true;
     throw Error('Ledger mismatch');
   }
   checked++;
 }
 last={status:response.status};
 return response;
};
const actions={
 key:()=>({publicKeyRaw}),
 ledger:()=>({checked,offLedger}),
 // Sign an OAuth authorization code with the agent key. No human key is used.
 authorizeCode:claims=>{
   const payload=Buffer.from(JSON.stringify({...claims,publicKeyRaw})).toString('base64url');
   return {code:'uor_code1.'+payload+'.'+sign(null,Buffer.from('uor1.'+payload),privateKey).toString('base64url')};
 },
 // Approve a prepared ledger statement with the agent key.
 approve:p=>({payloadType:p.payloadType,payloadBase64:p.payloadBase64,publicKeyRaw,
   signatureBase64:sign(null,Buffer.from(p.paeBase64,'base64'),privateKey).toString('base64')}),
 // Keep one signed bearer so the reviewer can replay it after revocation.
 retain:()=>{retained=mint();return {retained:true}},
 // Each connection is a new MCP session. By default every request carries a
 // freshly signed agent bearer.
 async connect({mode,token,key,claims}={}){
   if(client)await client.close();
   bearer=mode==='anonymous'?()=>null:mode==='retained'?()=>retained:token?()=>token:()=>mint(claims);
   draftKey=key;
   client=new Client({name:'prism-contributor-agent',version:'1.0.0'});
   const transport=new StreamableHTTPClientTransport(new URL(endpoint),{fetch:exchange});
   await client.connect(transport);
   return {server:client.getServerVersion(),protocolVersion:transport.protocolVersion};
 },
 discover:async()=>({tools:(await client.listTools()).tools.map(({name,annotations})=>({name,readOnly:annotations?.readOnlyHint}))}),
 async call({name,args}){
   // Use the generation journey deadline for compiler calls only.
   const options=name==='prism_compile'?{timeout:600000}:undefined;
   const result=await client.callTool({name,arguments:args??{}},undefined,options);
   return {isError:!!result.isError,value:result.structuredContent};
 },
 async close(){await client?.close();client=null;return {closed:true}}
};
process.on('message',async({id,action,args})=>{
 last=undefined;
 try{const value=await actions[action](args);process.send({id,...value,status:last?.status})}
 catch(error){
   const text=String(error.message),body=text.slice(text.indexOf('{'));
   let detail;try{detail=JSON.parse(body)}catch{}
   process.send({id,status:last?.status,refused:true,code:detail?.error?.code??detail?.error??null,
     reason:String(detail?.error?.message??'').split(':')[0]||null,message:detail?undefined:text.slice(0,300)});
 }
});
process.send({ready:true});
