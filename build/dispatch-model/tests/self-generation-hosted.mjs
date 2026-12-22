// Ask the public endpoint whether a hosted run can start. This makes one
// anonymous, read-only tools/list request and changes nothing.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
const endpoint=process.env.PRISM_MCP_URL??'https://prism.uor.foundation/mcp';
const needed={prism_compile:['rebuild_workspace'],prism_workspace_draft:['put','list','get_artifact','save_revision','open_revision','run_testnet']};
const rpc=async(method,params)=>{
 const response=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(30000),
   headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})});
 assert.equal(response.status,200);
 const text=await response.text(),{result,error}=JSON.parse(text.startsWith('{')?text:text.split('\n').find(line=>line.startsWith('data:')).slice(5));
 assert.equal(error,undefined);return result;
};
const {serverInfo}=await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'prism-self-generation-preflight',version:'1.0.0'}});
const {tools}=await rpc('tools/list',{});
const missing=Object.entries(needed).flatMap(([name,actions])=>{
 const offered=tools.find(tool=>tool.name===name)?.inputSchema.properties.action?.enum??[];
 return actions.filter(action=>!offered.includes(action)).map(action=>name+'.'+action);
});
const report={type:'prism.self-generation.preflight.v1',endpoint,observedAt:new Date().toISOString(),server:serverInfo,tools:tools.length,missing,ready:missing.length===0};
writeFileSync('build/self-generation-hosted.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
