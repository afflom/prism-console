import {parentPort,workerData} from 'node:worker_threads';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {loadHost} from './runtime.mjs';
import {privateRun} from '../src/flow-resume.mjs';
const {file,publisherDirectory,database}=workerData;
const bundle=JSON.parse(readFileSync(file));
const host=await loadHost(bundle.assets['/artifacts/edge-translator-shim.js'].bodyText);
const kernel=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
kernel.compiled=await host.compileKernel(kernel.wasmBytes);
kernel.publisherDirectory=publisherDirectory;
const db=new DatabaseSync(database);
const pending=new Map();
let seq=0;
globalThis.fetch=(url,init)=>new Promise(resolve=>{
  pending.set(++seq,resolve);
  parentPort.postMessage({ledger:seq,url:String(url),init});
});
async function post(path,headers,data){
  const url=new URL(path,'https://prism.uor.foundation');
  const req=new Request(url,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(data)});
  const res=await host.runKernelRequest(kernel,null,req,url);
  return {status:res.status,body:await res.json()};
}
function viaBrowser(path,headers,data){return new Promise(resolve=>{pending.set(++seq,resolve);parentPort.postMessage({browserPost:seq,path,headers,data})})}
async function handle({path,headers,data,operation,browser,reference,flowId,args}){
  if(path)return post(path,headers,data);
  const invoke=async fields=>{
    const {body}=await (browser?viaBrowser:post)('/mcp',headers,{jsonrpc:'2.0',id:38,method:'tools/call',
      params:{name:'prism_workspace_draft',arguments:{...fields,expectedSource:bundle.manifest.sourceBlake3}}});
    if(body.error||body.result.isError)throw Error(body.error?.message??body.result.structuredContent.code);
    return body.result.structuredContent;
  };
  if(operation==='save')return (await invoke({action:'save_revision',edits:args})).reference;
  const run=privateRun({db,invoke,flowId,reference,draftKey:headers['x-uor-draft-key']});
  if(!Object.hasOwn(run,operation))throw Error('BAD_OPERATION');
  return run[operation](...args);
}
parentPort.on('message',async message=>{
  if(message.browserReply){pending.get(message.browserReply)(message.value);pending.delete(message.browserReply);return}
  if(message.ledger){
    pending.get(message.ledger)(new Response(message.text,{status:message.status,headers:{'content-type':'application/json'}}));
    pending.delete(message.ledger);return;
  }
  try{parentPort.postMessage({token:message.token,result:await handle(message)})}
  catch(error){parentPort.postMessage({token:message.token,error:error.message})}
});
