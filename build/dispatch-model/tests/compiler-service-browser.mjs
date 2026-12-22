const integrated=process.argv.includes('--runtime-integration');
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import './fixtures.mjs';
import {previewPolicy} from './browser-draft.mjs';
import edits from '../models/compiler-service.json' with {type:'json'};

const seed=readFileSync(integrated?'build/runtime-integration.json':'build/handoff-files-seed.json');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(seed),integrated?'5d28454653f4c8d950093bcdeac62025e92fd8a9070776baa4c0440309dcef4b':'41a1919f6ec65e4c5218b65c7c297ff9dbf63de341fe0a6162648bf7f0e3b53d');
const base=JSON.parse(seed);
const host=await loadHost(base.assets['/artifacts/edge-translator-shim.js'].bodyText);
const decoded=await host.decodeKernelBundle(base,null,base.manifest.sha256,0,new Set(),'fixture');
const kernel={publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes)};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
  const page=await browser.newPage({serviceWorkers:'block'});
  const errors=[],history=[];
  let candidate;
  page.setDefaultTimeout(120000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const r=route.request(),url=new URL(r.url());
    if(url.origin!=='https://prism.uor.foundation')return route.abort();
    if(url.pathname==='/mcp'){
      const request=new Request(url,{method:r.method(),body:r.postData()??undefined,headers:r.headers()});
      const response=await host.runKernelRequest(kernel,null,request,url);
      const body=await response.text();
      const result=JSON.parse(body).result?.structuredContent;
      if(result?.bundle&&result.generated){
        assert.equal(result.releaseReady,false);
        candidate=Buffer.from(JSON.stringify(result.bundle));
      }
      return route.fulfill({status:response.status,contentType:'application/json',body});
    }
    const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
    if(!asset)return route.fulfill({status:404,body:'{}'});
    return route.fulfill({contentType:asset.contentType,body:Buffer.from(asset.body)});
  });
  const {open,go}=await previewPolicy(page,kernel,true);
  const field=id=>page.locator('#workspace-'+id);
  const output=async()=>JSON.parse(await page.locator('#comp-output').textContent());
  const forms=[
    ['defineCase/defineOperator/add','Arithmetic/Combine'],
    ['case/Arithmetic/Combine','Combine'],
    ['interface/preview_revision','RevisionSize',['draft.edits','draft.bytes']],
    ['derive/Combine/custom.RevisionSize','RevisionCost','draft.edits','draft.bytes'],
    ['require/minimum/custom.RevisionSize','NonemptyRevision','RevisionCost','number.one']
  ];
  for(const [control,text,first,second] of forms){
    console.log('Authoring',control);
    await field('target').selectOption(control);
    if(first)await field('field').selectOption(first);
    if(second)await field('next-state').selectOption(second);
    await field('value').fill(text);
    await go('preview',/^Previewed/);
    const preview=await output();
    assert.deepEqual(preview.operations,edits.slice(0,history.length+1));
    const hash=sha(candidate);
    await go('save',/^Saved private/);
    const reference=await field('draft').inputValue();
    candidate=null;
    await open();
    await field('draft').fill(reference);
    await go('restore',/^Restored/);
    assert.deepEqual(await output(),preview);
    assert.equal(sha(candidate),hash);
    history.push({control,hash});
  }
  assert.deepEqual(errors,[]);
  writeFileSync(integrated?'build/integrated-compiler-browser.json':'build/compiler-service-browser.json',JSON.stringify({browser:browser.version(),history},null,2)+'\n');
}finally{await browser.close()}
