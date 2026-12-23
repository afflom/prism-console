import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import './fixtures.mjs';
import {previewPolicy} from './browser-draft.mjs';
import {checkNamedSession} from './named-session.mjs';
import {exerciseLifecycle} from './named-lifecycle.mjs';

import {fork} from 'node:child_process';
import {once} from 'node:events';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'prism-lifecycle-'));
const directory=join(dir,'directory.json');
const workers=[];
const sessionsOnly=process.argv.includes('--sessions-only');
const image=process.argv.includes('--combined')?'build/combined-handoff.json':'build/handoff-files-child.json';
let worker,endpoint;
async function stop(){
  if(!worker)return;
  const done=once(worker,'exit');
  worker.send('stop');
  await done;
  worker=null;
}
async function restart(){
  await stop();
  worker=fork('tests/publisher-rehearsal-worker.mjs',[image,join(dir,'grants.sqlite'),
    join(dir,'ledger.sqlite'),directory,'native']);
  const [info]=await Promise.race([once(worker,'message'),once(worker,'exit').then(()=>{throw Error('Worker exited')})]);
  assert.equal(info.bundleSha256,createHash('sha256').update(bytes).digest('hex'));
  workers.push(info.pid);
  endpoint='http://127.0.0.1:'+info.port;
}
const bytes=readFileSync(image);
if(process.argv.includes('--combined'))assert.equal(createHash('sha256').update(bytes).digest('hex'),'1497af91cb96844fcb7557fe88d8a802af7667542dfcd2318e843d71c1b9728b');
const doc=JSON.parse(bytes);
const host=await loadHost(doc.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(doc,null,doc.manifest.sha256,0,new Set(),'fixture');
const kernel={...decoded,publisherDirectory:fixtureDirectory(),compiled:await host.compileKernel(decoded.wasmBytes)};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const origin='https://prism.uor.foundation';
try{
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1400,height:900}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  let credentials;
  const execute=async(url,init)=>{
    if(!endpoint)return host.runKernelRequest(kernel,null,new Request(url,init),url);
    const reply=await page.request.fetch(endpoint+url.pathname+url.search,{method:init.method,headers:init.headers,data:init.body??undefined,timeout:120000});
    return new Response(await reply.body(),{status:reply.status()});
  };
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==origin)return route.abort();
    if(req.method()==='POST'||doc.manifest.dynamicPaths.includes(url.pathname)){
      const headers=req.headers();
      if(headers['x-uor-draft-key']&&headers.authorization)credentials={authorization:headers.authorization,
        'x-uor-draft-key':headers['x-uor-draft-key'],'content-type':'application/json'};
      const reply=await execute(url,{method:req.method(),headers,body:req.postData()});
      return route.fulfill({status:reply.status,contentType:'application/json',body:await reply.text()});
    }
    const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
    if(!asset)return route.fulfill({status:404,body:'{}'});
    return route.fulfill({contentType:asset.contentType,body:Buffer.from(asset.body)});
  });
  const {go,open}=await previewPolicy(page,kernel,true);
  writeFileSync(directory,JSON.stringify(kernel.publisherDirectory),{mode:0o600});
  await restart();
  await open();
  async function rpc(name,args){
    assert.ok(credentials);
    const response=await execute(new URL('/mcp',origin),{method:'POST',headers:credentials,
      body:JSON.stringify({jsonrpc:'2.0',id:17,method:'tools/call',params:{name,arguments:args}})});
    const {result,error}=await response.json();
    if(error||result.isError)throw Error(error?.message??result.structuredContent.code);
    return result.structuredContent;
  }
  const sessions=[];
  const confirm=async()=>{
    await page.locator('#workspace-net-name').fill('trial-alpha');
    await go('net-refresh',/named Testnets/);
    sessions.push(await checkNamedSession({rpc,subject:'uor://afflom',expectedSource:doc.manifest.sourceBlake3}));
  };
  const reopen=async()=>{
    credentials=undefined;
    await restart();
    await open();
    await confirm();
  };
  await confirm();
  let report={};
  if(sessionsOnly)await reopen();
  else report=await exerciseLifecycle({page,open:reopen,go,rpc,expectedSource:doc.manifest.sourceBlake3,prefix:'trial'});
  assert.deepEqual(sessions[0],sessions[1]);
  assert.deepEqual(errors,[]);
  assert.equal(new Set(workers).size,2);
  writeFileSync(sessionsOnly?'build/named-sessions.json':'build/named-rehearsal.json',JSON.stringify({sessions,scope:'Local cold publisher workers, SQLite fixture ledger',workers:workers.length,publisherVerified:false,
    manager:createHash('sha256').update(bytes).digest('hex'),chromium:browser.version(),...report},null,2)+'\n');
}finally{await browser.close();await stop();rmSync(dir,{recursive:true,force:true})}
