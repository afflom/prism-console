import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import './fixtures.mjs';
import {previewPolicy} from './browser-draft.mjs';
import {exerciseLifecycle} from './named-lifecycle.mjs';

const bytes=readFileSync('build/handoff-files-child.json');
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
  const execute=(url,init)=>host.runKernelRequest(kernel,null,new Request(url,init),url);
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
  async function rpc(name,args){
    assert.ok(credentials);
    const response=await execute(new URL('/mcp',origin),{method:'POST',headers:credentials,
      body:JSON.stringify({jsonrpc:'2.0',id:17,method:'tools/call',params:{name,arguments:args}})});
    const {result,error}=await response.json();
    if(error||result.isError)throw Error(error?.message??result.structuredContent.code);
    return result.structuredContent;
  }
  const report=await exerciseLifecycle({page,open,go,rpc,expectedSource:doc.manifest.sourceBlake3,prefix:'trial'});
  assert.deepEqual(errors,[]);
  writeFileSync('build/named-rehearsal.json',JSON.stringify({scope:'Isolated ledger fixture',publisherVerified:false,
    manager:createHash('sha256').update(bytes).digest('hex'),chromium:browser.version(),...report},null,2)+'\n');
}finally{await browser.close()}
