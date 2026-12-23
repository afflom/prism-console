// A clean Chromium process per route. The requests only reach the local
// publisher entry. No DNS, browser cache, service worker or remote asset.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
const sha=x=>createHash('sha256').update(x).digest('hex');
export async function browserReadback(origin,entry,bytes,stage){
 const hash=sha(bytes),doc=JSON.parse(bytes);
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
 try{
   const page=await browser.newPage({serviceWorkers:'block'});
   const errors=[];
   await page.route('**/*',async route=>{
     const req=route.request(),url=new URL(req.url());
     if(url.origin!==origin)return route.abort();
     try{
       const response=await entry.fetch(new Request(url,{method:req.method(),headers:req.headers(),body:req.postDataBuffer()??undefined}));
       return await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
     }catch(error){errors.push(error.message);await route.abort()}
   });
   const first=await page.goto(origin+'/');
   assert.equal(first.status(),200);
   assert.equal(first.headers()['x-prism-installation'],hash);
   assert.ok(await page.locator('body').isVisible());
   const paths=Object.keys(doc.assets).filter(p=>!doc.manifest.dynamicPaths.includes(p)&&
     !doc.manifest.dynamicPrefixes?.some(prefix=>p.startsWith(prefix)));
   assert.ok(paths.includes('/index.html')&&paths.includes('/artifacts/edge-translator-shim.js'));
   const result=await page.evaluate(async paths=>{
     const assets={};
     for(const path of paths){
       // A query keeps Chromium from treating favicon.ico as a browser-managed request.
       const response=await fetch(path+'?publisher-readback=1',{cache:'no-store'}).catch(()=>{throw Error('Fetch failed '+path)});
       const digest=await crypto.subtle.digest('SHA-256',await response.arrayBuffer());
       assets[path]=[response.status,response.headers.get('x-prism-installation'),Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('')];
     }
     const reply=await fetch('/mcp',{method:'POST',headers:{'content-type':'application/json'},
       body:JSON.stringify({jsonrpc:'2.0',id:7,method:'tools/list',params:{}})});
     return {assets,installation:reply.headers.get('x-prism-installation'),tools:(await reply.json()).result.tools.map(t=>t.name)};
   },paths);
   assert.equal(result.installation,hash);
   assert.ok(result.tools.includes('prism_compile'));
   for(const path of paths){
     const asset=doc.assets[path];
     const digest=sha(Buffer.from(asset.bodyText??asset.bodyBase64,asset.bodyText===undefined?'base64':'utf8'));
     assert.deepEqual(result.assets[path],[200,hash,digest],path);
   }
   assert.deepEqual(errors,[]);
   console.log('Publisher readback',stage,browser.version(),hash,paths.length,result.tools.length);
 }finally{await browser.close()}
}
