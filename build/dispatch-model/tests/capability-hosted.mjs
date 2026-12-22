// Read-only observation of the real public Prism endpoint for PR #33.
// This script never signs, writes to the ledger or receives credentials.
// Run with --capture to refresh docs/evidence/capability-hosted-observation.json.
import fs from 'node:fs';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const base='https://prism.uor.foundation';
const paths=['/.well-known/oauth-authorization-server','/oauth-authorization-server.json','/.well-known/openid-configuration','/.well-known/oauth-protected-resource','/.well-known/oauth-protected-resource/mcp','/oauth-protected-resource.json','/oauth/client-metadata.json','/.well-known/jwks.json'];
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const out={type:'prism.capability-hosted-observation.v1',observedAt:new Date().toISOString(),origin:base,
  scope:'Read-only public endpoint observation; no credentials, writes, signatures or private data.',discovery:[],mcp:{},publisherRank27:null};
for(const path of paths){
  const response=await fetch(base+path,{headers:{accept:'application/json'}});
  const text=await response.text();let json=null;try{json=JSON.parse(text)}catch{}
  out.discovery.push({path,status:response.status,contentType:response.headers.get('content-type'),
    bytes:Buffer.byteLength(text),sha256:sha(text),json});
}
out.mcp.client='official @modelcontextprotocol/sdk Client + StreamableHTTPClientTransport (read-only public calls)';
const client=new Client({name:'prism-capability-hosted-observer',version:'1.0.0'});
try{
  await client.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp')));
  out.mcp.initialize=client.getServerVersion();
  const tools=await client.listTools();
  out.mcp.tools={count:tools.tools.length,names:tools.tools.map(t=>t.name)};
  const resources=await client.listResources();
  out.mcp.resources={count:resources.resources.length,uris:resources.resources.map(r=>r.uri)};
  const prompts=await client.listPrompts();
  out.mcp.prompts={count:prompts.prompts.length,names:prompts.prompts.map(p=>p.name)};
  const read=await client.readResource({uri:'uor://uor/context/agent-operating-context'});
  const text=read.contents?.[0]?.text??'';
  let context=null;try{context=JSON.parse(text)}catch{}
  out.mcp.readResource={uri:'uor://uor/context/agent-operating-context',bytes:Buffer.byteLength(text),sha256:sha(text),
    specVersion:context?.specVersion,admissionKernelVersion:context?.admissionKernelVersion,
    ranks:context?.ranks,closureGates:context?.closureGates};
  const replay=await client.callTool({name:'prism_replay_vectors',arguments:{}});
  out.mcp.replay={summary:replay.structuredContent??replay.content};
  let unknownTool;
  try{unknownTool=await client.callTool({name:'prism_does_not_exist',arguments:{}});}
  catch(error){unknownTool={error:error.message};}
  out.mcp.unknownTool=unknownTool.structuredContent??unknownTool.content??unknownTool.error;
}finally{await client.close().catch(()=>{});}
// Read-only publisher evaluation of the candidate's pending transcript (Rank 27).
const child=JSON.parse(fs.readFileSync(new URL('../build/handoff-files-child.json',import.meta.url),'utf8'));
const pending=child.assets['/artifacts/capability-conformance-transcript.json'].bodyText;
const response=await fetch(base+'/mcp',{method:'POST',headers:{'content-type':'application/json','accept':'application/json, text/event-stream'},
  body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'prism_assemble_bundle',arguments:{artifacts:[{
    path:'/artifacts/capability-conformance-transcript.json',contentType:'application/json',contentText:pending}]}}})});
const responseText=await response.text();let responseJson=null;try{responseJson=JSON.parse(responseText)}catch{}
const sc=responseJson?.result?.structuredContent;
out.publisherRank27={httpStatus:response.status,assembled:sc?.assembled,admissionPassed:sc?.admissionPassed,
  contradictions:sc?.contradictions??null,responseBytes:Buffer.byteLength(responseText),error:responseJson?.error??null};
// Also evaluate the issued candidate transcript document (read-only computation).
const issuedPath=new URL('../build/capability-conformance-transcript.json',import.meta.url);
if(fs.existsSync(issuedPath)){
  const issued=fs.readFileSync(issuedPath,'utf8');
  const issuedResponse=await fetch(base+'/mcp',{method:'POST',headers:{'content-type':'application/json','accept':'application/json, text/event-stream'},
    body:JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'prism_assemble_bundle',arguments:{artifacts:[{
      path:'/artifacts/capability-conformance-transcript.json',contentType:'application/json',contentText:issued}]}}})});
  const issuedText=await issuedResponse.text();let issuedJson=null;try{issuedJson=JSON.parse(issuedText)}catch{}
  const issuedSc=issuedJson?.result?.structuredContent;
  out.publisherRank27Issued={httpStatus:issuedResponse.status,assembled:issuedSc?.assembled,admissionPassed:issuedSc?.admissionPassed,
    contradictions:issuedSc?.contradictions??null,responseBytes:Buffer.byteLength(issuedText),error:issuedJson?.error??null};
}
assert.ok(out.discovery.every(row=>row.status===200),'hosted discovery endpoints must be reachable');
assert.ok(out.publisherRank27.contradictions?.some(issue=>issue.code==='UNVERIFIED_ADVERTISED_CAPABILITY_FORBIDDEN'&&/Rank 27/.test(issue.message)),
  'hosted Rank 27 refusal was not observed');
const target=new URL('../../../docs/evidence/capability-hosted-observation.json',import.meta.url);
if(process.argv.includes('--capture')){
  fs.writeFileSync(target,JSON.stringify(out,null,2)+'\n');
  console.log('Captured hosted capability observation to docs/evidence/capability-hosted-observation.json');
}
console.log(JSON.stringify({observedAt:out.observedAt,version:out.mcp.initialize?.version,
  kernel:out.mcp.readResource?.admissionKernelVersion,tools:out.mcp.tools.count,resources:out.mcp.resources.count,
  prompts:out.mcp.prompts.count,replay:out.mcp.replay.summary,publisherRank27:out.publisherRank27},null,2));
