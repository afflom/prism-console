// Resolve both edit interfaces through tools/list in an isolated worker. No
// test account, provider or draft secret is available to this process.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import Ajv from 'ajv';
import formats from 'ajv-formats';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {origin,edgeProbe} from '../verifier/transport.mjs';
const pin=JSON.parse(fs.readFileSync('verifier/policy.json'));
const client=new Client({name:'prism-edit-observer',version:'1.0.0'});
const worker=edgeProbe(pin.seedSha256);
try{
 await client.connect(new StreamableHTTPClientTransport(new URL(origin+'/mcp'),{fetch:worker.fetch}));
 const api=(await client.listTools()).tools;
 const schema=name=>api.find(t=>t.name===name).inputSchema;
 const draft='prism_workspace_draft',compiler='prism_compile';
 const graph=schema(compiler).then.properties.context.properties.edits;
 assert.deepEqual(schema(draft).properties.edits,{...graph,minItems:1});
 const ajv=new Ajv({strict:false});formats(ajv);
 const validates=ajv.compile(schema(draft));
 const send=async(name,args)=>{
   const result=await client.callTool({name,arguments:args});
   assert.ok(!result.isError,result.structuredContent?.code);
   return result.structuredContent;
 };
 const request={action:'rebuild_workspace',context:{view:'model'}};
 const {sourceBlake3:expectedSource,runtime,flowPolicy}=await send(compiler,request);
 assert.equal(expectedSource,pin.source);
 const services=Object.keys(runtime.services);
 assert.deepEqual(graph.items.properties.service.enum,services);
 const edits=[{op:'setFlowPolicy',field:'initialCredits',value:2}];
 const args={action:'preview_revision',expectedSource,edits};
 assert.ok(validates(args),JSON.stringify(validates.errors));
 for(const field of graph.items.properties.field.enum){
   assert.ok(validates({...args,edits:[{op:'setFlowPolicy',field,value:flowPolicy[field]}]}));
 }
 for(const invalid of [[],[{op:'setFlowPolicy',value:1}],...['2',1.5,0].map(value=>[{...edits[0],value}]),
     [{...edits[0],field:'unknown'}],[{op:'setProjection',service:'missing',value:{}}]]){
   assert.equal(validates({...args,edits:invalid}),false);
 }
 for(const service of services){
   assert.ok(validates({...args,edits:[{op:'setProjection',service,value:runtime.services[service].output}]}));
 }
 const settings=graph.items.properties.setting.enum;
 const reader=(setting,value)=>({op:'setReaderLimit',setting,value});
 for(const setting of settings){
   const [name,key]=setting.split('.');
   const limit=runtime.spans[name][key];
   assert.equal(validates({...args,edits:[reader(setting,limit)]}),true);
   for(const bad of [0,1.2,'1',null,9999])assert.equal(validates({...args,edits:[reader(setting,bad)]}),false);
 }
 const operation=reader('releaseVersion.maxDigits',2);
 const a=await send(draft,{...args,edits:[operation]});
 const b=await send(compiler,{action:'rebuild_workspace',context:{view:'edit',expectedSource,edits:[operation]}});
 assert.deepEqual(a.checkpoint,b.checkpoint);
 assert.equal(a.checkpointBlake3,b.checkpointBlake3);
 const refused=[];
 for(const bad of [...settings.map(k=>reader(k,9999)),reader('caseFold.maxBytes',1.1),reader('queryVariable.limit','1'),
    reader('boundedBytes.capacity',1),reader('constructor.prototype',2),reader(undefined,2)]){
   assert.equal(validates({...args,edits:[bad]}),false);
   const reply=await client.callTool({name:draft,arguments:{...args,edits:[bad]}});
   assert.ok(reply.isError);
   refused.push(reply.structuredContent.code);
 }
 const readerEdit={settings,checkpoint:a.checkpoint,checkpointBlake3:a.checkpointBlake3,refused};
 const draftView=await send(draft,args);
 const direct=await send(compiler,{action:'rebuild_workspace',context:{view:'edit',expectedSource,edits}});
 assert.deepEqual(draftView.checkpoint,direct.checkpoint);
 assert.equal(draftView.checkpointBlake3,direct.checkpointBlake3);
 const failed=await client.callTool({name:draft,arguments:{...args,edits:[{...edits[0],value:0}]}});
 assert.ok(failed.isError);
 assert.equal(failed.structuredContent.code,'INVALID_FLOW_POLICY_VALUE');
 const directFailure=await client.callTool({name:compiler,arguments:{action:'rebuild_workspace',
   context:{view:'edit',expectedSource,edits:[{...edits[0],value:0}]}}});
 assert.ok(directFailure.isError);
 assert.equal(directFailure.structuredContent.code,failed.structuredContent.code);
 const observation={readerEdit,bundleSha256:pin.seedSha256,services,fields:graph.items.properties.field.enum,
   preview:draftView.checkpoint,checkpointBlake3:direct.checkpointBlake3,invalid:failed.structuredContent.code,outbound:worker.outboundCount()};
 assert.equal(observation.outbound,0);
 fs.writeFileSync('build/discovery-report.json',JSON.stringify(observation,null,2)+'\n');
 console.log('MCP SDK observed both edit interfaces,',services.length,'services, six flow settings and matching preview digests.');
}finally{await client.close();worker.close()}
