import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {fixtureDirectory,loadHost} from './runtime.mjs';
import {createHash} from 'node:crypto';
const selection=process.argv.includes('--selection');
const clock=process.argv.includes('--stream-clock');
assert.ok(!clock||!selection);
const raw=readFileSync(clock?'build/stream-clock.json':selection?'build/selection-measurement-combined-short.json':'build/draft-signing.json');
if(clock)assert.equal(createHash('sha256').update(raw).digest('hex'),'cda5d6502ac2e4980410fe7c82489dbbd8a53d6d08344bcb6f11d575136aa99f');
if(selection)assert.equal(createHash('sha256').update(raw).digest('hex'),'fe8d04ec7eafbc39189e390a46f4011831a6631c3149b2797d229544a2a55600');
const host=await loadHost(JSON.parse(raw).assets['/artifacts/edge-translator-shim.js'].bodyText);
const decode=b=>host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
const {chromium}=await import('playwright');
const {previewPolicy}=await import('./browser-draft.mjs');
await import('./fixtures.mjs');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
async function check(bytes){
  const bundle=JSON.parse(bytes),decoded=await decode(bundle);
  const kernel={publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes)};
  const page=await browser.newPage({serviceWorkers:'block'});
  const errors=[];

  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!=='https://prism.uor.foundation')return route.abort();
    if(req.method()==='POST'||bundle.manifest.dynamicPaths.includes(url.pathname)){
      const response=await host.runKernelRequest(kernel,null,new Request(url,{method:req.method(),headers:req.headers(),body:req.postData()??undefined}),url);
      const body=await response.text();
      return route.fulfill({status:response.status,contentType:'application/json',body});
    }
    const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
    if(!asset)return route.fulfill({status:404,body:'{}'});
    return route.fulfill({contentType:asset.contentType,body:Buffer.from(asset.body)});
  });
  const {go}=await previewPolicy(page,kernel,true);
  const op=clock?'setStreamKeepalive':selection?'setReleaseRefresh':'setDraftFrameLimit',value=clock?20000:selection?120:65536;
  await page.locator('#workspace-target').selectOption(op);
  await page.locator('#workspace-value').fill(String(value));
  await go('preview',/^Previewed/);
  const shown=JSON.parse(await page.locator('#comp-output').textContent());
  assert.deepEqual(shown.operations,[{op,value}]);
  assert.deepEqual(errors,[]);
  console.log(browser.version(),shown.operations);
}
try{await check(raw)}finally{await browser.close()}
