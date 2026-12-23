import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {observeParent,verifyParent,recoverParent,parent} from '../verifier/publisher-parent.mjs';

const bytes=recoverParent(),archive=JSON.parse(bytes);
const childBytes=readFileSync('build/handoff-files-child.json');
const sha=data=>createHash('sha256').update(data).digest('hex');
assert.equal(sha(childBytes),'197b975a8200f4cc5ea2419d84c34c2814d4bd4d7e6312cf67adc04ed07982cd');
const child=JSON.parse(childBytes);
const read=(bundle,path)=>JSON.parse(bundle.assets[path].bodyText??Buffer.from(bundle.assets[path].bodyBase64,'base64'));
const source=read(child,'/artifacts/prism-workspace-source.json');
assert.equal(source.parentRevision,parent.revision);
assert.equal(sha(Buffer.from(child.wasmBase64,'base64')),child.manifest.sha256);
const actions=(bundle,name)=>read(bundle,'/mcp-manifest.json').tools.find(t=>t.name===name).inputSchema.properties.action.enum;
const required={prism_compile:['rebuild_workspace'],prism_workspace_draft:['save_revision','open_revision','build_revision','preview_revision','run_testnet']};
const missing=bundle=>Object.entries(required).flatMap(([name,verbs])=>verbs.filter(v=>!actions(bundle,name).includes(v)));
assert.deepEqual(missing(child),[]);
assert.equal(read(archive,'/mcp-manifest.json').revision,parent.mcpRevision);
assert.deepEqual(missing(archive),Object.values(required).flat());
const report={archiveSha256:sha(bytes),assets:Object.keys(archive.assets).length,
  candidateSha256:sha(childBytes),missingFromParent:missing(archive),hostedInstallationVerified:false};

if(process.argv.includes('--live')){
  let id=0;
  const observed=await observeParent(async (name,args)=>{
    const request={jsonrpc:'2.0',id:++id,method:'tools/call',params:{name,arguments:args}};
    const response=await fetch('https://prism.uor.foundation/mcp',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(90000),
      headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},
      body:JSON.stringify(request)
    });
    assert.ok(response.ok,'MCP read failed for '+name+' ('+response.status+')');
    const message=await response.json();
    assert.equal(message.id,request.id);
    assert.ok(!message.error && !message.result.isError,'MCP read refused for '+name);
    return message.result.structuredContent;
  });
  report.live=verifyParent(observed,bytes);
  assert.throws(()=>verifyParent({...observed,workspace:{...observed.workspace,revision:'stale'}},bytes));
  assert.throws(()=>verifyParent({...observed,inspected:observed.inspected.slice(1)},bytes));
  const inventory={...observed.inventory, catalog:{...observed.inventory.catalog,channels:[]}};
  assert.throws(()=>verifyParent({...observed,inventory},bytes));
}
console.log(JSON.stringify(report,null,2));
