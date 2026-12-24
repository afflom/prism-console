import {navigationCases} from './navigation-cases.mjs';
import {expectedBundle,development} from './probe-subject.mjs';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {blake3} from '@noble/hashes/blake3';
import {edgeProbe,origin} from '../verifier/transport.mjs';
const raw=fs.readFileSync('build/bundle.json'),doc=JSON.parse(raw);
const bundleSha256=createHash('sha256').update(raw).digest('hex');
assert.equal(bundleSha256,expectedBundle);
const hash=x=>'blake3:'+Buffer.from(blake3(x)).toString('hex');
const model=name=>JSON.parse(doc.assets['/artifacts/'+name+'.json'].bodyText);
const ui=model('console-ui-model');
const probe=edgeProbe(bundleSha256);
const browser=await chromium.launch();
const observations=[];
const uri='uor://uor/context/agent-operating-context';
const errors=[];
const page=await browser.newPage({serviceWorkers:'block',permissions:['clipboard-read','clipboard-write']});
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
page.setDefaultTimeout(5500);
const resolved=[];
await page.route('**/*',async route=>{
 const r=route.request(),u=new URL(r.url());
 if(u.origin!==origin)return route.abort();
 if(u.pathname==='/mcp'||u.pathname==='/graphql'){
   const res=await probe.fetch(u,{method:r.method(),headers:r.headers(),body:r.postData()});
   const text=await res.text(),body=JSON.parse(text);
   const resource=body.result?.structuredContent?.data?.resolveResource;
   if(resource)resolved.push(resource);
   return route.fulfill({status:res.status,contentType:'application/json',body:text});
 }
 const a=doc.assets[u.pathname==='/'?'/index.html':u.pathname];
 return a?route.fulfill({contentType:a.contentType,body:a.bodyText??Buffer.from(a.bodyBase64,'base64')}):route.fulfill({status:404,body:'{}'});
});
const by=id=>page.locator('#'+id);
const seen=async id=>by(id).waitFor({state:'visible'});
const gone=async id=>by(id).waitFor({state:'hidden'});
const focused=async id=>assert.equal(await page.evaluate(()=>document.activeElement.id),id);
const attr=async(id,name,v)=>assert.equal(await by(id).getAttribute(name),v);
let steps;
const click=async id=>{await by(id).click();steps.push(id)};
const fill=async(id,v)=>{await by(id).fill(v);steps.push(id)};
async function journey(prefix,run){
 const j=ui.userJourneys.find(j=>j.id.startsWith(prefix+'-'));
 steps=[];
 const evidence=await run();
 assert.deepEqual([...new Set(steps)].filter(x=>j.steps.includes(x)).sort(),[...j.steps].sort(),j.id);
 assert.deepEqual(errors,[],j.id);
 observations.push({id:j.id,steps,evidence});
 console.log(j.id,'observed');
}
const navigate=id=>journey(id,()=>navigationCases[id]({page,origin,seen,gone,focused,click,attr,by,fill,record:id=>steps.push(id)}));
try{
 await navigate('J-01');
 const resolve=async()=>{await fill('home-address-input',uri);await click('home-address-submit');await page.locator('#browser-stage .reader-hero').waitFor()};
 await journey('J-02',()=>navigationCases['J-02']({resolve,seen,by,click,uri,resolved,model}));
 await journey('J-18',()=>navigationCases['J-18']({resolve,page,by,click,uri,model}));
 await navigate('J-03');
 const catalog=JSON.parse(doc.assets['/catalog/uor-foundation.json'].bodyText);
 const dispatch=catalog.items.find(x=>x.embeds?.some(e=>e['@type']==='PrismApp'));
 const app=dispatch.embeds.find(e=>e['@type']==='PrismApp');
 const audio=dispatch.embeds.find(e=>e['@type']==='AudioObject');
 const explorer=by('explorer-items');
 const card=name=>explorer.locator('article').filter({hasText:name});
 await journey('J-04',()=>navigationCases['J-04']({explorer,fill,click,card,app,page,dispatch,catalog,audio}));
 await journey('J-05',()=>navigationCases['J-05']({click,card,app,seen,by,audio,page,gone}));
 await navigate('J-15');
 await navigate('J-19');
 await journey('J-06',()=>navigationCases['J-06']({click,by,attr,page,origin,card,catalog}));
 await journey('J-11',()=>navigationCases['J-11']({page,origin,click,development,by,hash,raw,doc}));
 fs.writeFileSync('build/navigation-report.json',JSON.stringify({bundleSha256,observations,errors},null,2));
}finally{await browser.close();probe.close()}
