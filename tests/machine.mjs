// ADR 42 names a group, without defining the individual numeric assignments.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import Ajv from 'ajv';
import {edgeProbe,origin} from '../verifier/transport.mjs';
const raw=fs.readFileSync('build/bundle.json'),bundleSha256=createHash('sha256').update(raw).digest('hex');
const pins=JSON.parse(fs.readFileSync('verifier/policy.json'));
assert.equal(bundleSha256,pins.seedSha256);
const bundle=JSON.parse(raw);
const doc=p=>JSON.parse(bundle.assets[p].bodyText);
const m=doc('/mcp-manifest.json'),context=doc('/artifacts/agent-operating-context.json');
const adr=doc('/mcp-snapshot.json').adrs['adr-0042-mcp-protocol-schema-and-fast-path-closure'];
const edge=edgeProbe(bundleSha256);
const headers={'content-type':'application/json',accept:'application/json, text/event-stream'};
let id=0;
const url=origin+'/mcp';
const post=async(method,params,notify=false)=>{
 const request={jsonrpc:'2.0',...notify?{}:{id:++id},method,params};
 const r=await edge.fetch(url,{method:'POST',headers,body:JSON.stringify(request)});
 if(notify){
   assert.equal(r.status,202);assert.equal(await r.text(),'');return r.status;
 }
 assert.equal(r.status,200);
 const body=await r.json();
 assert.equal(body.id,id);assert.equal(body.jsonrpc,'2.0');assert.equal(body.error,undefined);
 return body.result;
};
try{
 const get=await edge.fetch(url,{method:'GET',headers:{accept:'text/event-stream'}});
 assert.equal(get.status,405);
 const versions={};
 for(const protocolVersion of ['2024-11-05','2025-06-18','0000-00-00','2025-11-25']){
  const result=await post('initialize',{protocolVersion,capabilities:{},clientInfo:{name:'testnet-observer',version:'1.0.0'}});
  assert.deepEqual(result.serverInfo,m.initialize.serverInfo);
  const selected=result.protocolVersion;
  assert.equal(selected,protocolVersion==='0000-00-00'?m.initialize.protocolVersion:protocolVersion);
  versions[protocolVersion]=selected;
 }
 headers['mcp-protocol-version']=m.initialize.protocolVersion;
 const notification=await post('notifications/initialized',{},true);
 const ajv=new Ajv({strict:false,validateFormats:false});
 const operations=[];
 for(const tool of m.tools){
  const input=tool.inputSchema;
  assert.equal(input.type,'object');assert.ok(input.properties);
  assert.equal(ajv.validateSchema(input),true);
  ajv.compile(input);
  const items=input.properties.operations;
  if(items){
   assert.equal(items.type,'array');assert.equal(items.items.type,'object');
   const validate=ajv.compile(items);
   assert.equal(validate(['invalid']),false);assert.equal(validate([null]),false);
   assert.equal(validate([{op:'upsert_concern',prism:'prism-console',payload:{description:'Test'}}]),true);
   operations.push(tool.name);
  }
 }
 const lists={};
 for(const [method,key,field] of [['tools/list','tools','name'],['prompts/list','prompts','name'],['resources/list','resources','uri'],['resources/templates/list','resourceTemplates','uriTemplate']]){
   const entries=(await post(method,{}))[key];
   const expected=key==='tools'?m.tools.filter(t=>t.minRoleRank===0):m[key];
   assert.deepEqual(entries.map(e=>e[field]).sort(),expected.map(e=>e[field]).sort());
   for(const item of entries){
     assert.ok(Object.values(item).every(v=>v!==null));
     if(key==='tools')assert.deepEqual(item.inputSchema,expected.find(x=>x.name===item.name).inputSchema);
   }
   lists[key]=entries.length;
 }
 const outboundCount=edge.outboundCount();
 assert.equal(outboundCount,0);
 const {uri}=context;
 const read=await post('resources/read',{uri});
 assert.equal(read.contents.length,1);assert.equal(read.contents[0].uri,uri);
 assert.deepEqual(JSON.parse(read.contents[0].text),context);
 assert.deepEqual((await post('tools/call',{name:'resolve_resource',arguments:{uri}})).structuredContent,context);
 const contracts=[];
 for(const prism of doc('/artifacts/console-ui-model.json').builtInPrisms){
   const uri=prism.uri,resource=await post('resources/read',{uri});
   const contract=JSON.parse(resource.contents[0].text);
   assert.equal(resource.contents[0].uri,uri);assert.equal(contract.uri,uri);
   const tool=await post('tools/call',{name:'resolve_resource',arguments:{uri}});
   const gql=await post('tools/call',{name:'execute_graphql',arguments:{query:'query($u:String!){resolveResource(uri:$u)}',variables:{u:uri}}});
   assert.deepEqual(tool.structuredContent,contract);
   assert.deepEqual(gql.structuredContent.data.resolveResource,contract);
   contracts.push(contract);
 }
 const contractRequests=edge.outboundCount()-outboundCount;
 const report={bundleSha256,contracts,contractRequests,adr:adr.id,adrKappa:adr.kappa,scope:'Proposed ADR 42 subdivisions. Isolated HTTP transport, discovery and contract checks.',
  observations:[
   {id:'MJ-15',steps:['initialize.supported','initialize.unknown'],versions},
   {id:'MJ-16',steps:['tools.schemas','operations.items'],schemas:m.tools.length,operations},
   {id:'MJ-17',steps:['tools.list','prompts.list','resources.list','templates.list','resources.read'],lists,read:read.contents[0].uri},
   {id:'MJ-18',steps:['mcp.get','notifications.initialized','discovery.local'],get:get.status,notification,outboundCount}
  ],
  get:get.status,notification,versions,operations,schemas:m.tools.length,lists,outboundCount,context:context.kappa};
 fs.writeFileSync('build/machine-report.json',JSON.stringify(report,null,2));
 console.log('ADR 42 discovery, version negotiation, roles and schema probes passed with zero discovery requests. Contract reads used simulated ledger requests',contractRequests);
}finally{edge.close()}
