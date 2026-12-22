import {previewPolicy} from './browser-draft.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {fixtureDirectory} from './runtime.mjs';

export async function observe(browser,host,decoded,control,destination,expectedBundle){
  const kernel={publisherDirectory:fixtureDirectory(),...decoded,compiled:await host.compileKernel(decoded.wasmBytes)};
  const page=await browser.newPage({serviceWorkers:'block'});
  page.setDefaultTimeout(10000);
  const errors=[];
  page.on('pageerror',error=>errors.push(error.stack));
  await page.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    if(url.origin!=='https://prism.uor.foundation')return route.abort();
    if(url.pathname==='/mcp'){
      const req=new Request(url,{method:request.method(),body:request.postData(),headers:request.headers()});
      const r=await host.runKernelRequest(kernel,null,req,url);
      return route.fulfill({status:r.status,contentType:'application/json',body:await r.text()});
    }
    const asset=decoded.assets.get(url.pathname==='/'?'/index.html':url.pathname);
    if(!asset)return route.fulfill({status:404,body:'{}'});
    return route.fulfill({contentType:asset.contentType,body:Buffer.from(asset.body)});
  });
  const results=[];
  for(const mode of ['pointer','keyboard']){
    await page.goto('https://prism.uor.foundation/#home');
    await page.reload();
    assert.deepEqual(errors,[]);
    const target=page.locator('#'+control);
    await page.locator('body[data-prism-surface=home]').waitFor();
    if(mode==='keyboard'){
      await target.focus();
      await page.keyboard.press('Enter');
    }else await target.click();
    await page.waitForURL('**/#'+destination);
    await page.locator('body[data-prism-surface='+destination+']').waitFor();
    await page.locator('#prism-viewport-'+destination).waitFor({state:'visible'});
    results.push({mode,url:page.url()});
  }
  if(expectedBundle){
    const {go}=await previewPolicy(page,kernel,true);
    await page.locator('#workspace-target').selectOption('setRoute/'+control);
    await page.locator('#workspace-value').fill('testnet');
    await go('preview',/^Previewed/);
    const preview=JSON.parse(await page.locator('#comp-output').textContent());
    assert.deepEqual(preview.operations,[{op:'setRoute',control,value:'testnet'}]);
    assert.equal(preview.bundle,expectedBundle);
    results.push({mode:'workspace',preview});
    await page.locator('#workspace-reset').click();
    assert.equal(await page.locator('#workspace-target').inputValue(),'setTitle');
  }
  await page.close();
  assert.deepEqual(errors,[]);
  return results;
}
export const launch=()=>chromium.launch({executablePath:process.env.CHROMIUM});
