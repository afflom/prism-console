// Independent browser check for handlers that return normally without applying
// an effect. The negative control changes only the emitted module in memory.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {chromium} from 'playwright';
import {loadHost,fixtureDirectory} from './runtime.mjs';
import './fixtures.mjs';
import {readContracts} from '../bootstrap/intent-contracts.mjs';
import {reviewIntentContracts,compareObservation,checkIntentDigests} from '../verifier/intent-contracts.mjs';
const expanded=process.argv.includes('--expanded');
const raw=readFileSync(expanded?'build/runtime-expanded.json':'build/intent-contracts-candidate.json');
const bundle=JSON.parse(raw),asset=path=>bundle.assets[path].bodyText;
const host=await loadHost(asset('/artifacts/edge-translator-shim.js'));
const ui=JSON.parse(asset('/artifacts/console-ui-model.json'));
const manifest=JSON.parse(asset('/mcp-manifest.json'));
const contracts=readContracts();
const origin='https://prism.uor.foundation';
const review=model=>reviewIntentContracts(ui,manifest,model).findings;
assert.deepEqual(review(contracts),[]);
checkIntentDigests(ui,contracts,text=>host.blake3Hex(Buffer.from(text)));
const report=JSON.parse(readFileSync('../../docs/evidence/intent-contracts.json'));
const bundleSha256=createHash('sha256').update(raw).digest('hex');
assert.equal(expanded?'89efdfd334f0bc5353d2978ab61ab2a458a46f1f480a168b193909e3caa92236':report.testnet.candidate.sha256,bundleSha256);
const coverage={};
for(const kind of ['actions','rowActions']){
 const names=Object.keys(contracts[kind]);
 const altered=structuredClone(contracts);
 // Even extending the list of permitted names cannot authorize a no-op.
 altered.expectations.push('settled');
 for(const name of names)altered[kind][name].expect=[['settled','return']];
 const rejected=new Set(review(altered).filter(f=>f.code==='CONTRACT_INCOMPLETE').map(f=>f.action));
 assert.deepEqual([...rejected].sort(),names.sort());
 const direct=kind==='actions'?['filterDrawer']:['drawerApp'];
 const recorded=expanded?[]:report.observations.filter(r=>r.pass&&r.wrongDeclarationRefused).map(r=>kind==='actions'?r.action:r.row).filter(Boolean);
 const observed=[...new Set([...direct,...recorded])].sort();
 coverage[kind]={total:names.length,settlementOnlyRejected:rejected.size,observed,unobserved:names.filter(name=>!observed.includes(name))};
}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM});
const results=[];
async function check(fault){
 const context=await browser.newContext({serviceWorkers:'block'});
 const page=await context.newPage(),errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 const kernel=await host.decodeKernelBundle(bundle,null,bundle.manifest.sha256,0,new Set(),'fixture');
 kernel.publisherDirectory=fixtureDirectory();
 kernel.compiled={mod:await WebAssembly.compile(kernel.wasmBytes)};
 const original=asset('/manager-app.js');
 let module=original;
 if(fault==='filterDrawer')module=original.replace("function renderDrawer(filterText=''){","$&if(filterText)return;");
 if(fault==='drawerApp')module=original.replace('case "launch":{','$&return;');
 assert.equal(module!==original,Boolean(fault));
 await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin)return route.abort();
   if(url.pathname==='/mcp'||url.pathname==='/graphql'){
     const response=await host.runKernelRequest(kernel,null,new Request(url,{method:req.method(),headers:req.headers(),body:req.postData()??undefined}),url);
     return route.fulfill({status:response.status,contentType:'application/json',body:await response.text()});
   }
   const item=bundle.assets[url.pathname==='/'?'/index.html':url.pathname];
   return item?route.fulfill({contentType:item.contentType,body:url.pathname==='/manager-app.js'?module:item.bodyText??Buffer.from(item.bodyBase64,'base64')}):route.abort();
 });
 page.setDefaultTimeout(8000);
 try{
   await page.goto(origin+'/#home');
   await page.locator('#dock-drawer-toggle').click();
   const cards=page.locator('#drawer-core-grid .drawer-item');
   await cards.first().waitFor();
   const before=await cards.locator('strong').allTextContents();
   const query='explorer';
   const expected=before.filter(name=>name.toLowerCase().includes(query));
   assert.deepEqual(expected,['Prism Explorer']);
   assert.ok(before.length>expected.length);
   await page.locator('#drawer-search-input').fill(query);
   const visible=await cards.locator('strong').allTextContents();
   const filtered=JSON.stringify(visible)===JSON.stringify(expected);
   assert.deepEqual(contracts.actions.filterDrawer.expect,[['state','drawer.visibleNames','matching installed apps']]);
   assert.equal(filtered,fault!=='filterDrawer');
   const card=cards.filter({hasText:'Prism Explorer'});
   await card.getByRole('button',{name:/^Open/}).click();
   const shown=await page.evaluate(()=>[document.getElementById('prism-app-drawer').hidden,location.hash.slice(1)]);
   const want=contracts.rowActions.drawerApp.expect.map(row=>row.map(v=>v==='{app.route}'?'explorer':v));
   const rejected=compareObservation(want,shown);
   assert.equal(rejected.length,fault==='drawerApp'?1:0,JSON.stringify({fault,shown,rejected}));
   assert.deepEqual(errors,[]);
   results.push({fault,visible,filtered,drawerHidden:shown[0],route:shown[1],rejected:!filtered?'filterDrawer':rejected.length?'drawerApp':null});
 }finally{await context.close()}
}
try{for(const fault of [null,'filterDrawer','drawerApp'])await check(fault)}finally{await browser.close()}
const evidence={bundleSha256,scope:'Isolated Chromium. The baseline uses the emitted module. Each negative changes one handler in memory.',coverage,results};
const output=JSON.stringify(evidence,null,2)+'\n';
writeFileSync(expanded?'build/expanded-effects.json':'build/intent-effects.json',output);
if(!expanded&&process.argv.includes('--write'))writeFileSync('../../docs/evidence/intent-effects.json',output);
console.log(results.map(r=>[r.fault,r.rejected]));
