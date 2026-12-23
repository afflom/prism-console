import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {boot,loadHost,sourcePath} from './runtime.mjs';
import {capturedPosts} from './fixtures.mjs';
import {publisherResolver,origin} from './publisher-resolver.mjs';
import {images} from '../verifier/publisher-images.mjs';
import {runtimeReview} from '../verifier/runtime-interface.mjs';
import {edgeProtocol} from '../verifier/protocol.mjs';

const portable=process.argv.includes('--portable');
const read=key=>readFileSync((key==='combined'?'build/':'build/publisher-')+images[key][0]+'.json');
const sha=x=>createHash('sha256').update(x).digest('hex');
const raw=read('view');
assert.equal(sha(raw),images.view[1]);
const b=JSON.parse(raw),source=JSON.parse(b.assets[sourcePath].bodyText);
const view=source.runtime.edgeDisplay;
assert.deepEqual(view,{...JSON.parse(readFileSync('models/edge-display.json')),
 ...JSON.parse(readFileSync('models/publisher-view.json'))});
const review=runtimeReview(b);
assert.equal(review.interfaceSha256,runtimeReview(JSON.parse(read('combined'))).interfaceSha256);
const changed=structuredClone(source.runtime);
changed.edgeDisplay.running.links.pop();
assert.throws(()=>edgeProtocol(changed));
const setup=await publisherResolver(raw,globalThis.fetch,false);
const send=await setup.open(portable?'portable':'native');
const installed=await send('/?bootstrap=1');
assert.equal(installed.status,200);
assert.equal(installed.headers.get('cache-control'),'no-store');
const active=await installed.text();
assert.ok(!active.includes('indexedDB')&&!active.includes('<script'));
assert.deepEqual(setup.unknown,[]);
const edge='/artifacts/edge-translator-shim.js';
const host=await loadHost(b.assets[edge].bodyText);
// Disconnected resolver. No UOR head, no IPFS fallback and no network.
globalThis.fetch=async()=>new Response(null,{status:404});
const missing=await host.default.fetch(new Request(origin+'/',{headers:{accept:'text/html'}}),{});
assert.equal(missing.status,503);
const cold=await missing.text();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},serviceWorkers:'block'});
 const errors=[],calls=[];
 page.on('pageerror',error=>errors.push(error.message));
 let current=active,status=200;
 await page.route('**/*',route=>{
   const req=route.request();
   if(!req.isNavigationRequest()||new URL(req.url()).origin!==origin){
     calls.push(req.method());return route.abort();
   }
   return route.fulfill({status,contentType:'text/html; charset=utf-8',body:current});
 });
 async function verify(pageModel){
   await page.goto(origin+'/?bootstrap');
   assert.equal(await page.locator('h1').textContent(),pageModel.title);
   assert.deepEqual(await page.locator('dt').allTextContents(),pageModel.facts.map(x=>x[0]));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 }
 await verify(view.running);
 assert.deepEqual(await page.locator('nav a').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('href'))),['/#scm','/#testnet']);
 assert.equal(await page.locator('dd').first().textContent(),b.manifest.sha256);
 assert.equal(await page.locator('button,input,textarea').count(),0);
 current=cold;status=503;
 await page.goto(origin+'/?bootstrap');
 assert.equal(await page.locator('h1').textContent(),view.title);
 assert.equal(await page.locator('#pkgText').getAttribute('placeholder'),view.paste);
 const prior=JSON.parse(read('combined'));
 const old=await loadHost(prior.assets[edge].bodyText+'\nexport {renderBootstrapAnchorHtml};');
 const now=await loadHost(b.assets[edge].bodyText+'\nexport {renderBootstrapAnchorHtml};');
 const args=['name','tag',[],'offline'];
 assert.equal(now.renderBootstrapAnchorHtml(...args),old.renderBootstrapAnchorHtml(...args));
 assert.ok(await page.locator('#pkgFile').isVisible());
 assert.ok(await page.locator('#anchorBtn').isDisabled());
 assert.deepEqual(errors,[]);
 assert.deepEqual(calls,[]);
}finally{await browser.close()}
console.log('Verified active and cold views',browser.version());
const kernel=await host.decodeKernelBundle(b,null,b.manifest.sha256,0,new Set(),'fixture');
const driver='/artifacts/prism-runtime-library.json';
const title='Publisher service overview';
const operation=value=>({op:'setPublisherTitle',value});
const schema=JSON.parse(b.assets['/mcp-manifest.json'].bodyText).tools.find(t=>t.name==='prism_compile').inputSchema;
assert.ok(JSON.stringify(schema).includes('"setPublisherTitle"'));
assert.ok(b.assets['/index.html'].bodyText.includes('value="setPublisherTitle"'));
globalThis.gc?.();
const run=await boot(host,kernel.wasmBytes,kernel.assets,portable);
async function compile(edit,mode){
 return run({action:'rebuild_workspace',context:{view:mode,expectedSource:b.manifest.sourceBlake3,edits:[edit]}});
}
for(const value of ['<script>', 'x'.repeat(65), '', 7]){
 const denied=await compile(operation(value),'edit');
 assert.equal(denied.isError,true);
 assert.match(denied.structuredContent.code,/^(INVALID_TITLE|INVALID_EDIT_TEXT|MISSING_TEXT)$/);
 globalThis.gc?.();
}
const result=await compile(operation(title),'bundle');
assert.ok(!result.isError,result.structuredContent?.code);
assert.deepEqual(result.structuredContent.checkpoint.operations,[operation(title)]);
const child=result.structuredContent.bundle;
assert.equal(child.assets[driver].bodyText,b.assets[driver].bodyText);
assert.notEqual(child.assets[edge].bodyText,b.assets[edge].bodyText);
assert.equal(child.wasmBase64,b.wasmBase64);
assert.equal(runtimeReview(child).interfaceSha256,review.interfaceSha256);
const childHost=await loadHost(child.assets[edge].bodyText+'\nexport {renderBootstrapAnchorHtml};');
const html=childHost.renderBootstrapAnchorHtml('name','tag',[],'offline',child.manifest);
assert.ok(html.includes('<h1>'+title+'</h1>'));
const next=JSON.parse(child.assets[sourcePath].bodyText);
assert.equal(next.title,source.title);
assert.deepEqual(next.runtime.edgeDisplay,{...view,running:{...view.running,title}});
assert.equal(capturedPosts.length,0);
const report={bundleSha256:sha(raw),bytes:raw.length,kernelSha256:b.manifest.sha256,
 interfaceSha256:review.interfaceSha256,callbacks:review.decisions.counts,active:installed.status,
 unavailable:missing.status,browser:browser.version(),modelEdit:{sha256:sha(JSON.stringify(child)),
 driverUnchanged:true,wasmUnchanged:true,operation:operation(title),refusals:4},
 ledgerWrites:0,hostedInstallationVerified:false};
const output='build/publisher-view-report.json';
if(portable)assert.deepEqual(JSON.parse(readFileSync(output)),report);
else writeFileSync(output,JSON.stringify(report,null,2)+'\n');
console.log(report);
